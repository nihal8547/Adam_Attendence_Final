import { Router } from "express";
import { apiKeyAuth, requirePermission } from "../middlewares/apiKeyAuth";
import {
  getExternalAttendance,
  createExternalPunch,
  getExternalUsers,
  getExternalJobs,
  createExternalJob,
  getExternalLiveTracking
} from "../controllers/external.controller";

const router = Router();

// Secure all external endpoints with API Key authentication
router.use(apiKeyAuth as any);

// Attendance
router.get("/attendance", requirePermission("attendance:read"), getExternalAttendance as any);
router.post("/attendance/punch", requirePermission("attendance:write"), createExternalPunch as any);

// Users / Operatives
router.get("/users", requirePermission("users:read"), getExternalUsers as any);

// Jobs
router.get("/jobs", requirePermission("jobs:read"), getExternalJobs as any);
router.post("/jobs", requirePermission("jobs:write"), createExternalJob as any);

// Live GPS Tracking
router.get("/tracking/live", requirePermission("tracking:read"), getExternalLiveTracking as any);

export default router;
