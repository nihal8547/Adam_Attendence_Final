import { Router } from "express";
import { getUsers, getSummary, createUser } from "../controllers/users.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRole } from "../middlewares/role.middleware";

const router = Router();

router.get("/", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getUsers);
router.post("/", authenticate, requireRole(["ADMIN"]), createUser);
router.get("/summary", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getSummary);

export default router;
