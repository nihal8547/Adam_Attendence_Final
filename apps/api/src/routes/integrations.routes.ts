import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRole } from "../middlewares/role.middleware";
import {
  getApiKeys,
  createApiKey,
  revokeApiKey,
  deleteApiKey,
  getWebhooks,
  createWebhook,
  updateWebhook,
  deleteWebhook,
  testWebhook,
  getWebhookDeliveries
} from "../controllers/integrations.controller";

const router = Router();

// All management routes require Admin authentication
router.use(authenticate as any);
router.use(requireRole(["ADMIN"]) as any);

// API Keys
router.get("/keys", getApiKeys);
router.post("/keys", createApiKey);
router.patch("/keys/:id/revoke", revokeApiKey);
router.delete("/keys/:id", deleteApiKey);

// Webhooks
router.get("/webhooks", getWebhooks);
router.post("/webhooks", createWebhook);
router.patch("/webhooks/:id", updateWebhook);
router.delete("/webhooks/:id", deleteWebhook);
router.post("/webhooks/:id/test", testWebhook);
router.get("/webhooks/:id/deliveries", getWebhookDeliveries);

export default router;
