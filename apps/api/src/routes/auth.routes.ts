import { Router } from "express";
import { login, loginSchema, getMe } from "../controllers/auth.controller";
import { validate } from "../middlewares/validate.middleware";
import { authenticate } from "../middlewares/auth.middleware";

const router = Router();

router.post("/login", validate(loginSchema), login);
router.get("/me", authenticate, getMe);

export default router;
