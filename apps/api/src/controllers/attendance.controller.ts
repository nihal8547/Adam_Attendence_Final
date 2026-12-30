import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { z } from "zod";
import { dispatchWebhook } from "../services/webhook.service";
import { selfPunchAllowed } from "../services/attendance-qr.service";

const SELF_PUNCH_OFF = {
  code: "SELF_PUNCH_OFF",
  error: "Your attendance is marked by QR code. Show your QR code to a driver or supervisor.",
};

const punchedBy = (r: any) =>
  r?.markedBy ? { name: r.markedBy.name, role: r.markedBy.role, method: r.method } : null;

export const punchSchema = z.object({
  body: z.object({
    type: z.enum(["PUNCH_IN", "PUNCH_OUT"]),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    site: z.string().nullable().optional(),
    locationText: z.string().nullable().optional(),
    timestamp: z.string().datetime().optional(), // allow custom timestamp if from offline sync
  }),
});

export const syncSchema = z.object({
  body: z.object({
    records: z.array(
      z.object({
        type: z.enum(["PUNCH_IN", "PUNCH_OUT"]),
        latitude: z.number().nullable().optional(),
        longitude: z.number().nullable().optional(),
        site: z.string().nullable().optional(),
        locationText: z.string().nullable().optional(),
        timestamp: z.string().datetime().optional(),
      })
    ).min(1),
  })
});

export const punch = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { type, latitude, longitude, site, locationText, timestamp } = req.body;
    const userId = req.user?.id;

    if (!(await selfPunchAllowed(req.user?.role))) {
      return res.status(409).json(SELF_PUNCH_OFF);
    }

    const record = await prisma.attendanceRecord.create({
      data: {
        userId,
        type,
        method: "SELF",
        latitude: latitude != null ? parseFloat(latitude.toString()) : null,
        longitude: longitude != null ? parseFloat(longitude.toString()) : null,
        site: site || null,
        locationText: locationText || null,
        punchedAt: timestamp ? new Date(timestamp) : new Date(),
      }
    });

    if (userId && latitude != null && longitude != null) {
      await prisma.locationPing.create({
        data: {
          userId,
          latitude: parseFloat(latitude.toString()),
          longitude: parseFloat(longitude.toString()),
        }
      }).catch(e => console.warn("Failed to create location ping on punch", e));
    }

    // Real-time Webhook dispatch to external systems
    dispatchWebhook(type === "PUNCH_IN" ? "attendance.punch_in" : "attendance.punch_out", {
      recordId: record.id,
      userId: record.userId,
      user: req.user ? { id: req.user.id, email: req.user.email, role: req.user.role } : null,
      type: record.type,
      punchedAt: record.punchedAt.toISOString(),
      site: record.site,
      locationText: record.locationText,
      latitude: record.latitude,
      longitude: record.longitude,
    });

    res.status(201).json(record);
  } catch (error) {
    next(error);
  }
};

export const sync = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { records } = req.body;
    const userId = req.user?.id;

    if (!(await selfPunchAllowed(req.user?.role))) {
      return res.status(409).json(SELF_PUNCH_OFF);
    }
    
    const createdRecords = await prisma.$transaction(
      records.map((r: any) => prisma.attendanceRecord.create({
        data: {
          userId,
          type: r.type,
          method: "SELF",
          latitude: r.latitude != null ? parseFloat(r.latitude.toString()) : null,
          longitude: r.longitude != null ? parseFloat(r.longitude.toString()) : null,
          site: r.site || null,
          locationText: r.locationText || null,
          punchedAt: r.timestamp ? new Date(r.timestamp) : new Date(),
        }
      }))
    );

    res.status(201).json({ syncedCount: createdRecords.length });
  } catch (error) {
    next(error);
  }
};

export const getAllAttendance = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = req.query.limit ? Math.min(500, Math.max(1, parseInt(req.query.limit as string))) : 200;
    const attendance = await prisma.attendanceRecord.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        markedBy: { select: { name: true, role: true } },
      },
      orderBy: { punchedAt: "desc" },
      take: limit
    });
    res.json(attendance);
  } catch (error) {
    next(error);
  }
};

export const getMyAttendance = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    const limit = req.query.limit ? Math.min(200, Math.max(1, parseInt(req.query.limit as string))) : 100;
    const attendance = await prisma.attendanceRecord.findMany({
      where: { userId },
      include: { markedBy: { select: { name: true, role: true } } },
      orderBy: { punchedAt: "desc" },
      take: limit
    });
    res.json(attendance);
  } catch (error) {
    next(error);
  }
};

export const getAttendanceSummary = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const targetDateStr = req.query.date as string;
    let todayStart: Date;
    let todayEnd: Date;
    if (targetDateStr) {
      const d = new Date(targetDateStr);
      if (!isNaN(d.getTime())) {
        const y = d.getUTCFullYear();
        const m = d.getUTCMonth();
        const day = d.getUTCDate();
        todayStart = new Date(Date.UTC(y, m, day, 0, 0, 0, 0));
        todayEnd = new Date(Date.UTC(y, m, day, 23, 59, 59, 999));
      } else {
        todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        todayEnd = new Date(todayStart);
        todayEnd.setDate(todayEnd.getDate() + 1);
      }
    } else {
      todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      todayEnd = new Date(todayStart);
      todayEnd.setDate(todayEnd.getDate() + 1);
    }

    // Fetch all records for today
    const records = await prisma.attendanceRecord.findMany({
      where: {
        punchedAt: {
          gte: todayStart,
          lte: todayEnd,
        },
      },
      include: {
        user: { select: { id: true, name: true, role: true } },
        markedBy: { select: { name: true, role: true } },
      },
      orderBy: { punchedAt: "asc" }
    });

    const userPunches: Record<string, { user: any, in: any, out: any, durationMs: number, notes: string[] }> = {};
    
    records.forEach(r => {
      const uId = r.userId;
      if (!userPunches[uId]) {
        userPunches[uId] = { user: r.user, in: null, out: null, durationMs: 0, notes: [] };
      }
      
      if (r.type === 'PUNCH_IN' && !userPunches[uId].in) {
        userPunches[uId].in = r;
      } else if (r.type === 'PUNCH_OUT' && userPunches[uId].in && !userPunches[uId].out) {
        userPunches[uId].out = r;
        userPunches[uId].durationMs = r.punchedAt.getTime() - userPunches[uId].in.punchedAt.getTime();
      }
      
      if (r.locationText) {
        userPunches[uId].notes.push(r.locationText);
      }
    });

    // Formatting for the UI table
    const tableData = Object.values(userPunches).map(up => {
      const inTime = up.in ? up.in.punchedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '-';
      const outTime = up.out ? up.out.punchedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '-';
      let durationStr = '-';
      let overtimeStr = '-';
      if (up.durationMs > 0) {
        const hours = Math.floor(up.durationMs / (1000 * 60 * 60));
        const minutes = Math.floor((up.durationMs % (1000 * 60 * 60)) / (1000 * 60));
        durationStr = `${hours}h ${minutes}m`;
        
        // Calculate overtime (assuming standard 8 hour shift)
        const standardShiftMs = 8 * 60 * 60 * 1000;
        if (up.durationMs > standardShiftMs) {
          const otMs = up.durationMs - standardShiftMs;
          const otHours = Math.floor(otMs / (1000 * 60 * 60));
          const otMins = Math.floor((otMs % (1000 * 60 * 60)) / (1000 * 60));
          overtimeStr = `${otHours}h ${otMins}m`;
        }
      }
      
      return {
        user: up.user,
        clockInTime: inTime,
        clockOutTime: outTime,
        clockInBy: punchedBy(up.in),
        clockOutBy: punchedBy(up.out),
        durationStr: durationStr,
        overtimeStr: overtimeStr,
        location: up.in ? up.in.locationText || 'Location logged' : '-',
        note: up.notes.length > 0 ? up.notes[up.notes.length - 1] : '-'
      };
    });

    // Query active field staff (Employees & Drivers) to compute true absenteeism
    const activeStaff = await prisma.user.findMany({
      where: { role: { in: ['EMPLOYEE', 'DRIVER'] }, status: "ACTIVE" },
      select: { id: true }
    });

    const punchedUserIds = new Set(
      Object.values(userPunches)
        .filter(up => up.in)
        .map(up => up.user.id)
    );

    const absent = activeStaff.filter(s => !punchedUserIds.has(s.id)).length;

    // Compute punctuality stats
    let onTime = 0;
    let late = 0;
    let early = 0;

    Object.values(userPunches).forEach(up => {
      if (up.in) {
        const hour = up.in.punchedAt.getHours();
        const min = up.in.punchedAt.getMinutes();
        const timeVal = hour + (min / 60); // 9.25 = 9:15 AM
        
        if (timeVal > 9.25) late++; // after 9:15 AM
        else if (timeVal < 8.75) early++; // before 8:45 AM
        else onTime++;
      }
    });

    const noClockOut = tableData.filter(t => t.clockInTime !== '-' && t.clockOutTime === '-').length;

    const stats = {
      present: { onTime, late, early },
      notPresent: { absent, noClockIn: absent, noClockOut, invalid: 0 },
      away: { dayOff: 0, timeOff: 0 }
    };

    res.json({ tableData, stats });
  } catch (error) {
    next(error);
  }
};

export const getUserAttendanceDetails = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.params.userId as string;
    
    // Fetch the user
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, role: true, department: true }
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Fetch all records for this user (could limit by date range in future)
    const records = await prisma.attendanceRecord.findMany({
      where: { userId },
      include: { markedBy: { select: { name: true, role: true } } },
      orderBy: { punchedAt: "asc" }
    });

    // Group by day (YYYY-MM-DD string)
    const days: Record<string, { in: any, out: any, durationMs: number, notes: string[] }> = {};

    records.forEach(r => {
      const dayStr = r.punchedAt.toISOString().split('T')[0];
      if (!days[dayStr]) {
        days[dayStr] = { in: null, out: null, durationMs: 0, notes: [] };
      }
      
      if (r.type === 'PUNCH_IN' && !days[dayStr].in) {
        days[dayStr].in = r;
      } else if (r.type === 'PUNCH_OUT' && days[dayStr].in && !days[dayStr].out) {
        days[dayStr].out = r;
        days[dayStr].durationMs = r.punchedAt.getTime() - days[dayStr].in.punchedAt.getTime();
      }

      if (r.locationText) {
        days[dayStr].notes.push(r.locationText);
      }
    });

    let totalDurationMs = 0;
    let totalOvertimeMs = 0;
    const standardShiftMs = 8 * 60 * 60 * 1000;

    const timecardData = Object.entries(days).map(([dateStr, data]) => {
      totalDurationMs += data.durationMs;
      
      let otMs = 0;
      if (data.durationMs > standardShiftMs) {
        otMs = data.durationMs - standardShiftMs;
        totalOvertimeMs += otMs;
      }

      const inTime = data.in ? data.in.punchedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '-';
      const outTime = data.out ? data.out.punchedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '-';

      const formatMs = (ms: number) => {
        if (ms <= 0) return '-';
        const h = (ms / (1000 * 60 * 60)).toFixed(2);
        return `${h} hrs`;
      };

      const dateObj = new Date(dateStr);
      const dayName = dateObj.toLocaleDateString('en-GB', { weekday: 'short' });
      const formattedDate = dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

      return {
        id: dateStr,
        dayName,
        date: formattedDate,
        checkin: inTime,
        checkout: outTime,
        checkinBy: punchedBy(data.in),
        checkoutBy: punchedBy(data.out),
        workHours: formatMs(data.durationMs),
        overtime: formatMs(otMs),
        note: data.notes.length > 0 ? data.notes[data.notes.length - 1] : '-'
      };
    }).sort((a, b) => new Date(b.id).getTime() - new Date(a.id).getTime()); // descending

    const totalHours = (totalDurationMs / (1000 * 60 * 60)).toFixed(2);
    const regularHours = ((totalDurationMs - totalOvertimeMs) / (1000 * 60 * 60)).toFixed(2);
    const overtimeHours = (totalOvertimeMs / (1000 * 60 * 60)).toFixed(2);

    res.json({
      user,
      stats: {
        totalHours,
        regularHours,
        overtimeHours,
        ptoHours: "0.00",
        holidayHours: "0.00"
      },
      timecard: timecardData
    });
  } catch (error) {
    next(error);
  }
};
