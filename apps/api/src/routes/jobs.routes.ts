import { Router } from "express";
import { 
  createJob, 
  getJobs, 
  createJobSchema,
  updateJobSchema,
  getMyJobs,
  getJobDetails,
  updateJobStatus,
  toggleChecklist,
  uploadFile,
  assignJob,
  updateJob,
  deleteJob
} from "../controllers/jobs.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRole } from "../middlewares/role.middleware";
import { validate } from "../middlewares/validate.middleware";

const router = Router();

// Global jobs list (for now, only ADMIN and SUPERVISOR can view all)
router.get("/", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), getJobs);

// My assigned jobs
router.get("/me", authenticate, getMyJobs);

// Job details
router.get("/:id", authenticate, getJobDetails);

// Update job status
router.patch("/:id/status", authenticate, updateJobStatus);

// Edit an entire job
router.put("/:id", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), validate(updateJobSchema), updateJob);

// Delete a job
router.delete("/:id", authenticate, requireRole(["ADMIN"]), deleteJob);

// Toggle checklist item
router.patch("/checklists/:id", authenticate, toggleChecklist);

// Assign a user to a job
router.post("/:id/assign", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), assignJob);

import multer from "multer";
import path from "path";
import fs from "fs";

const uploadDestination = process.env.UPLOADS_DIR || path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadDestination)) {
  fs.mkdirSync(uploadDestination, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDestination);
  },
  filename: function (req, file, cb) {
    const cleanExt = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, "");
    const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".pdf"].includes(cleanExt) ? cleanExt : ".bin";
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `job-${uniqueSuffix}${safeExt}`);
  },
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB max file size
  fileFilter: (req, file, cb) => {
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only JPEG, PNG, WEBP, and PDF files are allowed."));
    }
  },
});

// Upload a file to a job
router.post("/:id/files", authenticate, upload.single("file"), uploadFile);

// Only ADMIN or SUPERVISOR can create jobs
router.post("/", authenticate, requireRole(["ADMIN", "SUPERVISOR"]), validate(createJobSchema), createJob);

export default router;
