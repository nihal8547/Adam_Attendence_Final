import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { PunchMethod } from "@prisma/client";
import { dispatchWebhook } from "../services/webhook.service";
import { listPeople, markAttendance, PunchRefused, qrKey, readQr, selfPunchAllowed } from "../services/attendance-qr.service";

const place = {
  type: z.enum(["PUNCH_IN", "PUNCH_OUT"]),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative(),
  locationText: z.string().max(500).nullish(),
};

export const scanSchema = z.object({ body: z.object({ code: z.string().min(1).max(300), ...place }) });
export const markSchema = z.object({ body: z.object({ userId: z.string().min(1).max(64), ...place }) });

const REFUSED_CODE = {
  NOT_A_CODE: "This is not an attendance QR code from this app.",
  EXPIRED: "This QR code is too old. Ask them to open the app and show the code again.",
};

/** The phone keeps this and then makes its own codes without internet. */
export const getMyQr = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json({
      userId: req.user.id,
      key: qrKey(req.user.id),
      serverTime: Date.now(),
      selfPunch: await selfPunchAllowed(req.user.role),
    });
  } catch (error) {
    next(error);
  }
};

export const getPeople = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await listPeople(req.user.id));
  } catch (error) {
    next(error);
  }
};

const save = async (req: Request, res: Response, next: NextFunction, userId: string, method: PunchMethod) => {
  try {
    const { type, latitude, longitude, accuracy, locationText } = req.body;
    const { record, person, punchIn } = await markAttendance({
      userId, markerId: req.user.id, type, method, latitude, longitude, accuracy, locationText,
    });

    dispatchWebhook(type === "PUNCH_IN" ? "attendance.punch_in" : "attendance.punch_out", {
      recordId: record.id,
      userId: record.userId,
      user: person,
      type: record.type,
      punchedAt: record.punchedAt.toISOString(),
      site: record.site,
      locationText: record.locationText,
      latitude: record.latitude,
      longitude: record.longitude,
      method: record.method,
      markedBy: record.markedBy,
    });

    res.status(201).json({
      id: record.id,
      person: person.name,
      type: record.type,
      punchedAt: record.punchedAt,
      site: record.site,
      locationText: record.locationText,
      distanceMeters: record.distanceMeters,
      punchIn,
    });
  } catch (error) {
    if (error instanceof PunchRefused) {
      return res.status(409).json({ code: error.code, error: error.message, person: error.person });
    }
    next(error);
  }
};

export const scan = async (req: Request, res: Response, next: NextFunction) => {
  const read = readQr(req.body.code, Date.now());
  if ("refused" in read) {
    return res.status(409).json({ code: read.refused, error: REFUSED_CODE[read.refused] });
  }
  return save(req, res, next, read.userId, "QR");
};

export const markByHand = (req: Request, res: Response, next: NextFunction) =>
  save(req, res, next, req.body.userId, "MANUAL");
