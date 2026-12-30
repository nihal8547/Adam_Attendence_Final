import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { dispatchWebhook } from "../services/webhook.service";
import { AuthenticatedApiKeyRequest } from "../middlewares/apiKeyAuth";

// ==================== EXTERNAL ATTENDANCE ====================

export const getExternalAttendance = async (
  req: AuthenticatedApiKeyRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { startDate, endDate, userId, role, type, limit = "100" } = req.query;

    const where: any = {};
    if (userId) where.userId = String(userId);
    if (type) where.type = String(type).toUpperCase();

    if (startDate || endDate) {
      where.punchedAt = {};
      if (startDate) where.punchedAt.gte = new Date(String(startDate));
      if (endDate) where.punchedAt.lte = new Date(String(endDate));
    }

    if (role) {
      where.user = { role: String(role).toUpperCase() };
    }

    const records = await prisma.attendanceRecord.findMany({
      where,
      orderBy: { punchedAt: "desc" },
      take: Math.min(500, Math.max(1, parseInt(String(limit)))),
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            department: true
          }
        }
      }
    });

    res.json({
      success: true,
      count: records.length,
      data: records.map((r) => ({
        id: r.id,
        user: r.user,
        type: r.type,
        punchedAt: r.punchedAt.toISOString(),
        site: r.site,
        locationText: r.locationText,
        latitude: r.latitude,
        longitude: r.longitude,
        createdAt: r.createdAt.toISOString()
      }))
    });
  } catch (error) {
    next(error);
  }
};

export const createExternalPunch = async (
  req: AuthenticatedApiKeyRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { userId, type, site, locationText, latitude, longitude, timestamp } = req.body;

    if (!userId || !type) {
      return res.status(400).json({ error: "userId and type ('PUNCH_IN' | 'PUNCH_OUT') are required" });
    }

    const normalizedType = String(type).toUpperCase();
    if (normalizedType !== "PUNCH_IN" && normalizedType !== "PUNCH_OUT") {
      return res.status(400).json({ error: "type must be 'PUNCH_IN' or 'PUNCH_OUT'" });
    }

    const user = await prisma.user.findUnique({
      where: { id: String(userId) },
      select: { id: true, name: true, email: true, role: true, department: true }
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const punchedAt = timestamp ? new Date(timestamp) : new Date();

    const record = await prisma.attendanceRecord.create({
      data: {
        userId: user.id,
        type: normalizedType as any,
        punchedAt,
        site: site || "External Integration",
        locationText: locationText || site || "External API Source",
        latitude: typeof latitude === "number" ? latitude : null,
        longitude: typeof longitude === "number" ? longitude : null
      }
    });

    // Dispatch webhook for external punch
    dispatchWebhook(
      normalizedType === "PUNCH_IN" ? "attendance.punch_in" : "attendance.punch_out",
      {
        recordId: record.id,
        user,
        type: record.type,
        punchedAt: record.punchedAt.toISOString(),
        site: record.site,
        location: {
          latitude: record.latitude,
          longitude: record.longitude,
          text: record.locationText
        },
        source: `API_KEY_${req.apiKey?.name || "EXTERNAL"}`
      }
    );

    res.status(201).json({
      success: true,
      message: `Punch ${normalizedType} successfully logged`,
      data: {
        id: record.id,
        user,
        type: record.type,
        punchedAt: record.punchedAt.toISOString(),
        site: record.site
      }
    });
  } catch (error) {
    next(error);
  }
};

// ==================== EXTERNAL USERS ====================

export const getExternalUsers = async (
  req: AuthenticatedApiKeyRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { role, department, status = "ACTIVE" } = req.query;

    const where: any = {};
    if (status && status !== "ALL") where.status = String(status).toUpperCase();
    if (role) where.role = String(role).toUpperCase();
    if (department) where.department = String(department);

    const users = await prisma.user.findMany({
      where,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        phone: true,
        status: true,
        createdAt: true
      }
    });

    res.json({
      success: true,
      count: users.length,
      data: users
    });
  } catch (error) {
    next(error);
  }
};

// ==================== EXTERNAL JOBS ====================

export const getExternalJobs = async (
  req: AuthenticatedApiKeyRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { status, priority, limit = "50" } = req.query;

    const where: any = {};
    if (status) where.status = String(status).toUpperCase();
    if (priority) where.priority = String(priority).toUpperCase();

    const jobs = await prisma.job.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(200, Math.max(1, parseInt(String(limit)))),
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        assignments: {
          include: {
            user: { select: { id: true, name: true, role: true, department: true } }
          }
        }
      }
    });

    res.json({
      success: true,
      count: jobs.length,
      data: jobs
    });
  } catch (error) {
    next(error);
  }
};

export const createExternalJob = async (
  req: AuthenticatedApiKeyRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const {
      title,
      description,
      priority = "MEDIUM",
      dueDate,
      locationName,
      latitude,
      longitude,
      assignedUserIds
    } = req.body;

    if (!title) {
      return res.status(400).json({ error: "Job title is required" });
    }

    // Assign to first admin in system as creator if not specified
    const defaultAdmin = await prisma.user.findFirst({
      where: { role: "ADMIN" }
    });

    if (!defaultAdmin) {
      return res.status(500).json({ error: "No system administrator found to associate job" });
    }

    const count = await prisma.job.count();
    const jobNumber = `JOB-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

    const job = await prisma.job.create({
      data: {
        jobNumber,
        title: title.trim(),
        description: description?.trim() || null,
        priority: String(priority).toUpperCase() as any,
        status: Array.isArray(assignedUserIds) && assignedUserIds.length > 0 ? "ASSIGNED" : "PENDING",
        dueDate: dueDate ? new Date(dueDate) : null,
        locationName: locationName || "Client Site",
        latitude: typeof latitude === "number" ? latitude : null,
        longitude: typeof longitude === "number" ? longitude : null,
        createdById: defaultAdmin.id,
        assignments: Array.isArray(assignedUserIds) && assignedUserIds.length > 0 ? {
          create: assignedUserIds.map((uid: string) => ({ userId: uid }))
        } : undefined
      },
      include: {
        assignments: {
          include: {
            user: { select: { id: true, name: true, role: true } }
          }
        }
      }
    });

    // Dispatch webhook for newly created job
    dispatchWebhook("job.created", {
      jobId: job.id,
      jobNumber: job.jobNumber,
      title: job.title,
      status: job.status,
      priority: job.priority,
      locationName: job.locationName,
      assignedCount: job.assignments.length,
      source: `API_KEY_${req.apiKey?.name || "EXTERNAL"}`
    });

    res.status(201).json({
      success: true,
      message: "Job created successfully from external system",
      data: job
    });
  } catch (error) {
    next(error);
  }
};

// ==================== EXTERNAL TRACKING ====================

export const getExternalLiveTracking = async (
  req: AuthenticatedApiKeyRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const users = await prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        role: true,
        department: true,
        locations: {
          orderBy: { recordedAt: "desc" },
          take: 1
        },
        attendance: {
          orderBy: { punchedAt: "desc" },
          take: 1
        }
      }
    });

    const liveStaff = users.map((u) => {
      const ping = u.locations[0] || null;
      const punch = u.attendance[0] || null;
      const isPunchedIn = !!(punch && punch.type === "PUNCH_IN");

      return {
        id: u.id,
        name: u.name,
        role: u.role,
        department: u.department,
        isPunchedIn,
        lastLocation: ping ? {
          latitude: ping.latitude,
          longitude: ping.longitude,
          recordedAt: ping.recordedAt.toISOString(),
          status: ping.status
        } : null
      };
    });

    res.json({
      success: true,
      count: liveStaff.length,
      data: liveStaff
    });
  } catch (error) {
    next(error);
  }
};
