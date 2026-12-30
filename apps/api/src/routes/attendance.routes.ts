import { Router } from "express";
import { punch, sync, getAllAttendance, getMyAttendance, getAttendanceSummary, getUserAttendanceDetails, punchSchema, syncSchema } from "../controllers/attendance.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRole } from "../middlewares/role.middleware";
import { validate } from "../middlewares/validate.middleware";

const router = Router();

// Only authenticated users can punch or sync
router.post("/punch", authenticate, validate(punchSchema), punch);
router.post("/sync", authenticate, validate(syncSchema), sync);

// Employee can get their own attendance
router.get("/me", authenticate, getMyAttendance);

// Only ADMIN or SUPERVISOR can view all attendance records
router.get("/summary", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getAttendanceSummary);
router.get("/user/:userId/details", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getUserAttendanceDetails);
router.get("/", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getAllAttendance);

export default router;
