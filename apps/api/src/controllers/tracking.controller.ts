import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { z } from "zod";

export const pingSchema = z.object({
  body: z.object({
    latitude: z.number(),
    longitude: z.number(),
    accuracy: z.number().optional(),
    heading: z.number().optional(),
    speed: z.number().optional(),
    status: z.string().optional(),
    locationText: z.string().optional(),
  })
});

export const pingLocation = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const { latitude, longitude, status, locationText } = req.body;

    const ping = await prisma.locationPing.create({
      data: {
        userId,
        latitude,
        longitude,
        status: locationText || status || "LIVE_GPS"
      }
    });

    res.status(201).json(ping);
  } catch (error) {
    next(error);
  }
};

export const getActiveLocations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const roleFilter = req.query.role as string | undefined;

    // Fetch active operatives (Employees, Drivers, Supervisors, Admins)
    const users = await prisma.user.findMany({
      where: {
        status: "ACTIVE",
        ...(roleFilter ? { role: roleFilter.toUpperCase() as any } : {})
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        phone: true,
        locations: {
          orderBy: { recordedAt: 'desc' },
          take: 1
        },
        attendance: {
          orderBy: { punchedAt: 'desc' },
          take: 1
        },
        assignments: {
          where: {
            job: {
              status: { in: ["IN_PROGRESS", "ASSIGNED", "PENDING"] }
            }
          },
          include: {
            job: {
              select: {
                id: true,
                title: true,
                jobNumber: true,
                locationName: true,
                latitude: true,
                longitude: true,
                status: true
              }
            }
          },
          take: 1
        }
      },
      orderBy: { name: 'asc' }
    });

    const activeUsers = users.map((u) => {
      const ping = u.locations[0] || null;
      const punch = u.attendance[0] || null;
      const activeJob = u.assignments[0]?.job || null;

      const isPunchedIn = !!(punch && punch.type === "PUNCH_IN");

      // Decide which location source is best and most recent
      let latitude: number | null = null;
      let longitude: number | null = null;
      let recordedAt: Date | null = null;
      let locationText = u.department || "Headquarters";
      let source: "GPS_PING" | "PUNCH_RECORD" | "ASSIGNED_JOB" | "NONE" = "NONE";

      const pingTime = ping ? new Date(ping.recordedAt).getTime() : 0;
      const punchTime = punch && punch.latitude != null && punch.longitude != null ? new Date(punch.punchedAt).getTime() : 0;

      if (pingTime > 0 && pingTime >= punchTime) {
        latitude = ping.latitude;
        longitude = ping.longitude;
        recordedAt = ping.recordedAt;
        source = "GPS_PING";
        if (ping.status) {
          locationText = ping.status;
        } else if (punch?.site) {
          locationText = punch.site;
        } else if (activeJob?.locationName) {
          locationText = activeJob.locationName;
        }
      } else if (punchTime > 0 && punch) {
        latitude = punch.latitude;
        longitude = punch.longitude;
        recordedAt = punch.punchedAt;
        source = "PUNCH_RECORD";
        locationText = punch.site || punch.locationText || locationText;
      } else if (activeJob && activeJob.latitude != null && activeJob.longitude != null) {
        latitude = activeJob.latitude;
        longitude = activeJob.longitude;
        recordedAt = new Date();
        source = "ASSIGNED_JOB";
        locationText = activeJob.locationName || activeJob.title;
      }

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        department: u.department,
        phone: u.phone,
        isPunchedIn,
        currentJob: activeJob ? {
          id: activeJob.id,
          title: activeJob.title,
          jobNumber: activeJob.jobNumber,
          status: activeJob.status
        } : null,
        lastLocation: latitude !== null && longitude !== null ? {
          latitude,
          longitude,
          locationText,
          status: ping?.status || (isPunchedIn ? "Punched In" : "Off Duty"),
          source,
          recordedAt: recordedAt?.toISOString(),
          timestamp: recordedAt?.toISOString()
        } : null
      };
    });

    res.json(activeUsers);
  } catch (error) {
    next(error);
  }
};

export const getUserRouteHistory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.params.userId as string;
    const dateParam = req.query.date as string | undefined;

    let dayStart: Date;
    let dayEnd: Date;
    if (dateParam) {
      const d = new Date(dateParam);
      if (!isNaN(d.getTime())) {
        const y = d.getUTCFullYear();
        const m = d.getUTCMonth();
        const day = d.getUTCDate();
        dayStart = new Date(Date.UTC(y, m, day, 0, 0, 0, 0));
        dayEnd = new Date(Date.UTC(y, m, day, 23, 59, 59, 999));
      } else {
        dayStart = new Date();
        dayStart.setHours(0, 0, 0, 0);
        dayEnd = new Date(dayStart);
        dayEnd.setDate(dayEnd.getDate() + 1);
      }
    } else {
      dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
    }

    const [user, pings, punches] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, role: true, department: true }
      }),
      prisma.locationPing.findMany({
        where: {
          userId,
          recordedAt: {
            gte: dayStart,
            lte: dayEnd
          }
        },
        orderBy: { recordedAt: "asc" }
      }),
      prisma.attendanceRecord.findMany({
        where: {
          userId,
          punchedAt: {
            gte: dayStart,
            lte: dayEnd
          }
        },
        orderBy: { punchedAt: "asc" }
      })
    ]);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({
      user,
      date: dayStart.toISOString().split("T")[0],
      pings: pings.map(p => ({
        id: p.id,
        latitude: p.latitude,
        longitude: p.longitude,
        recordedAt: p.recordedAt.toISOString(),
        status: p.status
      })),
      punches: punches.map(pu => ({
        id: pu.id,
        type: pu.type,
        punchedAt: pu.punchedAt.toISOString(),
        site: pu.site,
        locationText: pu.locationText,
        latitude: pu.latitude,
        longitude: pu.longitude
      }))
    });
  } catch (error) {
    next(error);
  }
};
