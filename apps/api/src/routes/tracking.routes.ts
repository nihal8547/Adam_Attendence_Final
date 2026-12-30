import { Router } from "express";
import {
  pingLocation,
  getActiveLocations,
  getUserRouteHistory,
  pingSchema,
} from "../controllers/tracking.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRole } from "../middlewares/role.middleware";
import { validate } from "../middlewares/validate.middleware";

const router = Router();

// Endpoint for mobile devices/web apps to send location updates
router.post("/ping", authenticate, validate(pingSchema), pingLocation);

// Endpoint for admin dashboard to see everyone's current location
router.get("/active", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getActiveLocations);

// Endpoint for admin to see historical route trajectory for a user
router.get("/history/:userId", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getUserRouteHistory);

export default router;
