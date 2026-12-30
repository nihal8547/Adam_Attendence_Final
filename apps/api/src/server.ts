import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import path from "path";
import fs from "fs";
import { errorHandler } from "./middlewares/error.middleware";

// Routes
import authRoutes from "./routes/auth.routes";
import attendanceRoutes from "./routes/attendance.routes";
import jobsRoutes from "./routes/jobs.routes";
import usersRoutes from "./routes/users.routes";
import trackingRoutes from "./routes/tracking.routes";
import settingsRoutes from "./routes/settings.routes";
import integrationsRoutes from "./routes/integrations.routes";
import externalRoutes from "./routes/external.routes";

dotenv.config();

// Ensure critical environment variables exist
if (!process.env.DATABASE_URL) {
  console.error("FATAL: DATABASE_URL is not set.");
  process.exit(1);
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET === "change-me") {
  console.warn("WARNING: JWT_SECRET is unset or using default fallback. Configure a secure secret in production.");
}

const app = express();

// Global Middlewares
app.use(helmet({ crossOriginResourcePolicy: false }));

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map(o => o.trim())
  : [
      "http://localhost:3000",
      "http://localhost:3101",
      "https://attendance.webbea.qa",
      "https://attendence.webbea.qa",
      "http://attendance.webbea.qa",
      "http://attendence.webbea.qa"
    ];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== "production") {
        return callback(null, true);
      }
      return callback(new Error("CORS policy violation: Origin not allowed"), false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));

// Uploads directory resolution and creation
export const uploadsDir = process.env.UPLOADS_DIR || path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use("/uploads", express.static(uploadsDir));

// Rate Limiting
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 attempts per 15 mins per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again after 15 minutes." }
});
app.use("/api/auth/login", authLimiter);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3000, // Generous window to permit continuous GPS background tracking
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/", apiLimiter);

// Health Check
app.get("/api/health", (_req, res) => res.json({ ok: true, service: "adam-attendance-api", uptime: process.uptime() }));

// Mount Routers
app.use("/api/auth", authRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/jobs", jobsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/tracking", trackingRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/integrations", integrationsRoutes);
app.use("/api/v1/external", externalRoutes);

// Global Error Handler
app.use(errorHandler);

const PORT = process.env.PORT || 4000;
app.listen(Number(PORT), () => console.log(`Adam Attendance API running on port ${PORT}`));

