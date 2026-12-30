import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { z } from "zod";
import { dispatchWebhook } from "../services/webhook.service";

const radiusMeters = z.number().int().min(30, "The radius must be at least 30 metres").max(5000, "The radius can be at most 5000 metres");

export const updateJobSchema = z.object({
  body: z.object({ radiusMeters: radiusMeters.optional() }).passthrough(),
});

export const createJobSchema = z.object({
  body: z.object({
    title: z.string().min(1, "Title is required"),
    description: z.string().optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
    startDate: z.string().datetime().optional(),
    dueDate: z.string().datetime().optional(),
    jobNumber: z.string().optional(),
    locationName: z.string().optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    radiusMeters: radiusMeters.optional(),
    assignedUserIds: z.array(z.string()).optional(),
  }),
});

export const createJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { title, description, priority, startDate, dueDate, jobNumber, locationName, latitude, longitude, radiusMeters, assignedUserIds } = req.body;
    // @ts-ignore
    const userId = req.user.id;

    const job = await prisma.job.create({
      data: {
        title,
        jobNumber: jobNumber || null,
        description: description || null,
        priority: priority || "MEDIUM",
        startDate: startDate ? new Date(startDate) : null,
        dueDate: dueDate ? new Date(dueDate) : null,
        locationName: locationName || null,
        latitude: latitude != null && latitude !== "" ? parseFloat(latitude.toString()) : null,
        longitude: longitude != null && longitude !== "" ? parseFloat(longitude.toString()) : null,
        radiusMeters,
        createdById: userId,
      }
    });

    if (Array.isArray(assignedUserIds) && assignedUserIds.length > 0) {
      await prisma.jobAssignment.createMany({
        data: assignedUserIds.map((uId: string) => ({
          jobId: job.id,
          userId: uId
        }))
      });
    }

    const createdJob = await prisma.job.findUnique({
      where: { id: job.id },
      include: { assignments: true }
    });

    if (createdJob) {
      dispatchWebhook("job.created", {
        jobId: createdJob.id,
        jobNumber: createdJob.jobNumber,
        title: createdJob.title,
        status: createdJob.status,
        priority: createdJob.priority,
        locationName: createdJob.locationName,
        assignments: createdJob.assignments.map(a => a.userId)
      });
    }

    res.status(201).json(createdJob);
  } catch (error) {
    next(error);
  }
};

export const getJobs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = req.query.limit ? Math.min(200, Math.max(1, parseInt(req.query.limit as string))) : 200;
    const jobs = await prisma.job.findMany({
      include: { assignments: { include: { user: { select: { id: true, name: true, role: true } } } } },
      orderBy: { createdAt: "desc" },
      take: limit
    });
    res.json(jobs);
  } catch (error) {
    next(error);
  }
};

export const getMyJobs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // @ts-ignore
    const userId = req.user.id;
    const jobs = await prisma.job.findMany({
      where: {
        assignments: {
          some: { userId }
        }
      },
      include: {
        assignments: { include: { user: { select: { id: true, name: true } } } },
        checklists: true
      },
      orderBy: { createdAt: "desc" }
    });
    res.json(jobs);
  } catch (error) {
    next(error);
  }
};

export const getJobDetails = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const userRole = req.user?.role;
    const userId = req.user?.id;

    const job = await prisma.job.findUnique({
      where: { id },
      include: {
        assignments: { include: { user: { select: { id: true, name: true, role: true } } } },
        checklists: true,
        files: true,
        supplementary: true
      }
    });

    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (userRole !== "ADMIN" && userRole !== "SUPERVISOR") {
      const isAssigned = job.assignments.some(a => a.userId === userId);
      if (!isAssigned) {
        return res.status(403).json({ error: "Forbidden: Access denied to this job" });
      }
    }

    res.json(job);
  } catch (error) {
    next(error);
  }
};

export const updateJobStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const {
      status,
      scopeComplete,
      scopePendingReason,
      startLatitude,
      startLongitude,
      startLocationText,
      startNotes,
    } = req.body;
    const userRole = req.user?.role;
    const userId = req.user?.id;
    
    if (!["PENDING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "RESOLVED"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    // Validate scope fields when completing/resolving
    if ((status === "COMPLETED" || status === "RESOLVED") && scopeComplete === false) {
      const VALID_REASONS = [
        "TECHNICALLY_PENDING",
        "MATERIALS_PENDING",
        "SITE_ACCESS_ISSUES",
        "WORK_PENDING_EXTRA_HOURS",
      ];
      if (scopePendingReason && !VALID_REASONS.includes(scopePendingReason)) {
        return res.status(400).json({ error: "Invalid scopePendingReason" });
      }
    }

    const job = await prisma.job.findUnique({
      where: { id },
      include: { assignments: true }
    });

    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (userRole !== "ADMIN" && userRole !== "SUPERVISOR") {
      const isAssigned = job.assignments.some(a => a.userId === userId);
      if (!isAssigned) {
        return res.status(403).json({ error: "Forbidden: You are not assigned to this job" });
      }
    }

    const isStartingTask =
      status === "IN_PROGRESS" &&
      (job.status === "PENDING" || job.status === "ASSIGNED");

    if (isStartingTask) {
      if (
        typeof startLatitude !== "number" ||
        !Number.isFinite(startLatitude) ||
        typeof startLongitude !== "number" ||
        !Number.isFinite(startLongitude)
      ) {
        return res.status(400).json({
          error: "Location coordinates (startLatitude, startLongitude) are required to start a task.",
        });
      }
    }

    const updatedJob = await prisma.job.update({
      where: { id },
      data: {
        status,
        ...(scopeComplete !== undefined && scopeComplete !== null && { scopeComplete: Boolean(scopeComplete) }),
        ...(scopePendingReason !== undefined && { scopePendingReason: scopePendingReason || null }),
      }
    });

    if (isStartingTask && userId) {
      const trimmedNotes = typeof startNotes === "string" ? startNotes.trim() : "";
      const pingStatus = trimmedNotes
        ? `TASK_STARTED: ${job.title} (${trimmedNotes})`
        : `TASK_STARTED: ${job.title}`;

      await prisma.locationPing.create({
        data: {
          userId,
          latitude: startLatitude,
          longitude: startLongitude,
          status: pingStatus,
        },
      }).catch((e) => console.warn("Failed to create location ping on task start", e));
    }

    dispatchWebhook("job.status_updated", {
      jobId: updatedJob.id,
      jobNumber: updatedJob.jobNumber,
      title: updatedJob.title,
      status: updatedJob.status,
      scopeComplete: updatedJob.scopeComplete,
      scopePendingReason: updatedJob.scopePendingReason,
      ...(isStartingTask && {
        startedAt: new Date().toISOString(),
        startLatitude,
        startLongitude,
        startLocationText: startLocationText || null,
        startNotes: typeof startNotes === "string" ? startNotes.trim() || null : null,
      }),
    });

    res.json(updatedJob);
  } catch (error) {
    next(error);
  }
};

export const toggleChecklist = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const { isCompleted } = req.body;
    const userRole = req.user?.role;
    const userId = req.user?.id;
    
    const item = await prisma.checklistItem.findUnique({
      where: { id },
      include: { job: { include: { assignments: true } } }
    });

    if (!item) {
      return res.status(404).json({ error: "Checklist item not found" });
    }

    if (userRole !== "ADMIN" && userRole !== "SUPERVISOR") {
      const isAssigned = item.job.assignments.some(a => a.userId === userId);
      if (!isAssigned) {
        return res.status(403).json({ error: "Forbidden: You are not assigned to this job" });
      }
    }

    const updatedItem = await prisma.checklistItem.update({
      where: { id },
      data: { completed: isCompleted, completedAt: isCompleted ? new Date() : null }
    });
    res.json(updatedItem);
  } catch (error) {
    next(error);
  }
};

export const uploadFile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const file = req.file;
    const userRole = req.user?.role;
    const userId = req.user?.id;

    if (!file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const job = await prisma.job.findUnique({
      where: { id },
      include: { assignments: true }
    });

    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }

    if (userRole !== "ADMIN" && userRole !== "SUPERVISOR") {
      const isAssigned = job.assignments.some(a => a.userId === userId);
      if (!isAssigned) {
        return res.status(403).json({ error: "Forbidden: You are not assigned to this job" });
      }
    }

    const fileUrl = `/uploads/${file.filename}`;

    const jobFile = await prisma.jobFile.create({
      data: {
        jobId: id,
        name: file.originalname,
        url: fileUrl,
        mimeType: file.mimetype,
      }
    });

    res.status(201).json(jobFile);
  } catch (error) {
    next(error);
  }
};

export const assignJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const jobId = req.params.id as string;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }

    // Check if assignment already exists
    const existing = await prisma.jobAssignment.findUnique({
      where: { jobId_userId: { jobId, userId } }
    });

    if (existing) {
      return res.status(400).json({ error: "User is already assigned to this job" });
    }

    const assignment = await prisma.jobAssignment.create({
      data: {
        jobId,
        userId
      },
      include: {
        user: { select: { id: true, name: true, role: true } }
      }
    });
    
    // Update job status to ASSIGNED if it was PENDING
    const job = await prisma.job.findUnique({ where: { id: jobId }});
    if (job && job.status === "PENDING") {
      await prisma.job.update({ where: { id: jobId }, data: { status: "ASSIGNED" } });
    }

    res.status(201).json(assignment);
  } catch (error) {
    next(error);
  }
};

export const updateJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const { title, description, priority, startDate, dueDate, jobNumber, locationName, latitude, longitude, radiusMeters, assignedUserIds } = req.body;

    // Update basic details
    const updatedJob = await prisma.job.update({
      where: { id },
      data: {
        title,
        description,
        priority,
        startDate: startDate ? new Date(startDate) : null,
        dueDate: dueDate ? new Date(dueDate) : null,
        jobNumber,
        locationName,
        radiusMeters,
        latitude: latitude !== undefined ? (latitude != null && latitude !== "" ? parseFloat(latitude.toString()) : null) : undefined,
        longitude: longitude !== undefined ? (longitude != null && longitude !== "" ? parseFloat(longitude.toString()) : null) : undefined
      }
    });

    // If assignedUserIds is provided, sync the assignments
    if (Array.isArray(assignedUserIds)) {
      // Delete existing
      await prisma.jobAssignment.deleteMany({
        where: { jobId: id }
      });
      // Add new
      if (assignedUserIds.length > 0) {
        await prisma.jobAssignment.createMany({
          data: assignedUserIds.map((uId: string) => ({
            jobId: id,
            userId: uId
          }))
        });
        
        // Auto update status if pending
        if (updatedJob.status === "PENDING") {
          await prisma.job.update({ where: { id }, data: { status: "ASSIGNED" } });
        }
      } else {
        // If empty, revert to pending if it was assigned
        if (updatedJob.status === "ASSIGNED") {
          await prisma.job.update({ where: { id }, data: { status: "PENDING" } });
        }
      }
    }

    res.json(updatedJob);
  } catch (error) {
    next(error);
  }
};

export const deleteJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    await prisma.job.delete({
      where: { id }
    });
    res.json({ success: true, message: "Job deleted successfully" });
  } catch (error) {
    next(error);
  }
};
