import { createHmac, timingSafeEqual } from "crypto";
import { AttendanceType, Prisma, PunchMethod } from "@prisma/client";
import { prisma } from "../config/prisma";
import { getDistanceMeters } from "../utils/geo";

/** The phone makes a new code every 30 seconds, also without internet. apps/web/lib/attendanceQr.ts makes the same code. */
export const QR_PREFIX = "ADAM-ATT:1";
export const QR_STEP_MS = 30_000;
/** A phone clock may be this many steps (2 minutes) off, because an offline phone cannot check the time. */
const QR_STEPS_OFF = 4;

/** An open punch older than this is a forgotten punch out, not a long shift. */
const OPEN_SHIFT_MS = 16 * 60 * 60 * 1000;
/** A GPS reading vaguer than this (or than the site's radius) cannot say where the phone is. */
const MAX_ACCURACY_M = 100;

const hmac = (key: string, text: string) => createHmac("sha256", key).update(text).digest("base64url");

/** Each person's own key. It is worked out from the server secret, so nothing extra is stored. */
export const qrKey = (userId: string) => hmac(process.env.JWT_SECRET || "change-me", `attendance-qr:1:${userId}`);

export const makeQr = (key: string, userId: string, at: number) => {
  const step = Math.floor(at / QR_STEP_MS);
  return `${QR_PREFIX}:${userId}:${step}:${hmac(key, `${userId}.${step}`)}`;
};

export const readQr = (code: string, now: number): { userId: string } | { refused: "NOT_A_CODE" | "EXPIRED" } => {
  const match = /^ADAM-ATT:1:([a-z0-9-]{1,64}):(\d{1,12}):([\w-]{43})$/i.exec(code);
  if (!match) return { refused: "NOT_A_CODE" };
  const [, userId, step, signature] = match;
  const expected = hmac(qrKey(userId), `${userId}.${step}`);
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return { refused: "NOT_A_CODE" };
  if (Math.abs(Math.floor(now / QR_STEP_MS) - Number(step)) > QR_STEPS_OFF) return { refused: "EXPIRED" };
  return { userId };
};

export type Site = { id: string; title: string; latitude: number; longitude: number; radiusMeters: number };

/** The closest site whose radius holds the point, or else the closest site of all with `inside: false`. */
export const nearestSite = (sites: Site[], latitude: number, longitude: number) => {
  const byDistance = sites
    .map((site) => ({ site, distance: getDistanceMeters(latitude, longitude, site.latitude, site.longitude) }))
    .sort((a, b) => a.distance - b.distance);
  const inside = byDistance.find(({ site, distance }) => distance <= site.radiusMeters);
  if (inside) return { ...inside, inside: true };
  return byDistance[0] ? { ...byDistance[0], inside: false } : null;
};

/** YYYY-MM-DD in the company's time zone. */
const dayIn = (timeZone: string, date: Date) => {
  try {
    return date.toLocaleDateString("en-CA", { timeZone });
  } catch {
    return date.toLocaleDateString("en-CA", { timeZone: "Asia/Qatar" });
  }
};

const getConfig = async () => {
  const config = await prisma.systemConfig.findUnique({
    where: { id: "global" },
    select: { timezone: true, workerSelfPunch: true },
  });
  return config ?? { timezone: "Asia/Qatar", workerSelfPunch: false };
};

/** Only employees can lose the punch button. Drivers, supervisors and admins keep it. */
export const selfPunchAllowed = async (role: string) =>
  role !== "EMPLOYEE" || (await getConfig()).workerSelfPunch;

export class PunchRefused extends Error {
  constructor(public code: string, message: string, public person?: string) {
    super(message);
  }
}

const latestPunch = (now: Date) => ({
  // Some old records carry a date in the future. They must not block today's punch.
  where: { punchedAt: { lte: now } },
  orderBy: { punchedAt: "desc" as const },
  take: 1,
  include: { markedBy: { select: { name: true } } },
});

const isOpen = (punch: { type: AttendanceType; punchedAt: Date } | undefined, now: Date) =>
  punch?.type === "PUNCH_IN" && now.getTime() - punch.punchedAt.getTime() < OPEN_SHIFT_MS;

/** Everyone the signed-in person can mark by name. */
export const listPeople = async (markerId: string) => {
  const now = new Date();
  const people = await prisma.user.findMany({
    where: { status: "ACTIVE", id: { not: markerId } },
    select: { id: true, name: true, role: true, department: true, attendance: latestPunch(now) },
    orderBy: { name: "asc" },
  });
  return people.map(({ attendance: [last], ...person }) => ({
    ...person,
    openPunch: isOpen(last, now)
      ? { punchedAt: last.punchedAt, site: last.site, markedBy: last.markedBy?.name ?? null }
      : null,
  }));
};

export interface MarkInput {
  userId: string;
  markerId: string;
  type: AttendanceType;
  method: PunchMethod;
  latitude: number;
  longitude: number;
  accuracy: number;
  locationText?: string | null;
}

/** Saves a punch for someone else. The time is the server's, and the place must be a site assigned to that person. */
export const markAttendance = async (input: MarkInput) => {
  const { userId, markerId, type, method, latitude, longitude, accuracy } = input;
  if (userId === markerId) {
    throw new PunchRefused("OWN_CODE", "You cannot mark your own attendance here. Ask another driver or supervisor.");
  }

  const { timezone } = await getConfig();

  return prisma.$transaction(async (db: Prisma.TransactionClient) => {
    // Two drivers may scan one person at the same moment. The second one waits and then sees the first punch.
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    const now = new Date();

    const person = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, status: true, attendance: latestPunch(now) },
    });
    if (!person || person.status !== "ACTIVE") {
      throw new PunchRefused("NOT_ACTIVE", "This person's account is not active.", person?.name);
    }
    const refuse = (code: string, message: string) => new PunchRefused(code, message, person.name);

    const last = person.attendance[0];
    const open = isOpen(last, now) ? last : null;
    if (type === "PUNCH_IN" && open) {
      throw refuse("ALREADY_IN", `${person.name} is already punched in${open.markedBy ? ` by ${open.markedBy.name}` : ""}.`);
    }
    if (type === "PUNCH_OUT" && !open) {
      throw refuse("NOT_IN", `${person.name} is not punched in, so there is nothing to punch out.`);
    }

    const assigned = await db.job.findMany({
      where: {
        latitude: { not: null },
        longitude: { not: null },
        OR: [
          { assignments: { some: { userId } }, status: { in: ["PENDING", "ASSIGNED", "IN_PROGRESS"] } },
          // The job may be finished, or given to someone else, before the person punches out.
          ...(open
            ? [
                { id: open.jobId ?? "" },
                { assignments: { some: { userId } }, status: "COMPLETED" as const, updatedAt: { gte: open.punchedAt } },
              ]
            : []),
        ],
      },
      select: { id: true, title: true, latitude: true, longitude: true, radiusMeters: true, startDate: true },
    });
    const today = dayIn(timezone, now);
    const sites = assigned.filter(
      (job) => job.id === open?.jobId || !job.startDate || dayIn(timezone, job.startDate) <= today
    ) as (Site & { startDate: Date | null })[];

    const nearest = nearestSite(sites, latitude, longitude);
    if (!nearest) {
      throw refuse("NO_SITE", `${person.name} has no job with a location for today. Assign one in Jobs Management first.`);
    }
    const { site, distance, inside } = nearest;
    if (accuracy > Math.max(MAX_ACCURACY_M, site.radiusMeters)) {
      throw refuse("WEAK_LOCATION", "Your phone does not know exactly where it is. Turn on GPS, wait a moment and try again.");
    }
    if (!inside) {
      throw refuse(
        "OUTSIDE",
        `You are ${distance.toLocaleString("en-US")} m from ${site.title}. Attendance works only within ${site.radiusMeters.toLocaleString("en-US")} m.`
      );
    }

    const record = await db.attendanceRecord.create({
      data: {
        userId,
        type,
        method,
        markedById: markerId,
        jobId: site.id,
        site: site.title,
        latitude,
        longitude,
        accuracyMeters: accuracy,
        distanceMeters: distance,
        locationText: input.locationText || `GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
        punchedAt: now,
      },
      include: { markedBy: { select: { id: true, name: true, role: true } } },
    });
    await db.locationPing.create({ data: { userId, latitude, longitude, recordedAt: now } });

    return {
      record,
      person: { id: person.id, name: person.name, email: person.email, role: person.role },
      punchIn: open ? { punchedAt: open.punchedAt, markedBy: open.markedBy?.name ?? null } : null,
    };
  });
};
