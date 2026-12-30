import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import crypto from "crypto";
import { sendWebhookPing } from "../services/webhook.service";

// ==================== API KEYS CONTROLLER ====================

export const getApiKeys = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const keys = await prisma.apiKey.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        prefix: true,
        status: true,
        permissions: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true
      }
    });
    res.json(keys);
  } catch (error) {
    next(error);
  }
};

export const createApiKey = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, permissions, expiresInDays } = req.body;

    if (!name || typeof name !== "string") {
      return res.status(400).json({ error: "API Key name is required" });
    }

    const randomSecret = crypto.randomBytes(24).toString("hex");
    const rawKey = `adam_live_${randomSecret}`;
    const prefix = `adam_live_${randomSecret.substring(0, 4)}...${randomSecret.substring(randomSecret.length - 4)}`;

    let expiresAt: Date | null = null;
    if (expiresInDays && Number(expiresInDays) > 0) {
      expiresAt = new Date(Date.now() + Number(expiresInDays) * 24 * 60 * 60 * 1000);
    }

    const validPermissions = Array.isArray(permissions) && permissions.length > 0
      ? permissions
      : ["attendance:read", "jobs:read", "users:read", "tracking:read"];

    const apiKey = await prisma.apiKey.create({
      data: {
        name: name.trim(),
        key: rawKey,
        prefix,
        permissions: validPermissions,
        expiresAt,
        status: "ACTIVE"
      }
    });

    // Return the RAW key ONCE so user can copy it!
    res.status(201).json({
      id: apiKey.id,
      name: apiKey.name,
      prefix: apiKey.prefix,
      rawKey,
      permissions: apiKey.permissions,
      expiresAt: apiKey.expiresAt,
      createdAt: apiKey.createdAt
    });
  } catch (error) {
    next(error);
  }
};

export const revokeApiKey = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const apiKey = await prisma.apiKey.update({
      where: { id },
      data: { status: "REVOKED" }
    });
    res.json({ message: "API key revoked successfully", apiKey });
  } catch (error) {
    next(error);
  }
};

export const deleteApiKey = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    await prisma.apiKey.delete({ where: { id } });
    res.json({ message: "API key deleted successfully" });
  } catch (error) {
    next(error);
  }
};

// ==================== WEBHOOKS CONTROLLER ====================

export const getWebhooks = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const webhooks = await prisma.webhookEndpoint.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        deliveries: {
          orderBy: { deliveredAt: "desc" },
          take: 5,
          select: {
            id: true,
            event: true,
            statusCode: true,
            success: true,
            durationMs: true,
            deliveredAt: true
          }
        }
      }
    });
    res.json(webhooks);
  } catch (error) {
    next(error);
  }
};

export const createWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, url, events } = req.body;

    if (!name || !url) {
      return res.status(400).json({ error: "Name and target URL are required" });
    }

    try {
      new URL(url);
    } catch {
      return res.status(400).json({ error: "Target URL must be a valid HTTP or HTTPS URL" });
    }

    const validEvents = Array.isArray(events) && events.length > 0
      ? events
      : ["attendance.punch_in", "attendance.punch_out", "job.created", "job.status_updated"];

    const secret = `whsec_${crypto.randomBytes(20).toString("hex")}`;

    const webhook = await prisma.webhookEndpoint.create({
      data: {
        name: name.trim(),
        url: url.trim(),
        secret,
        events: validEvents,
        status: "ACTIVE"
      }
    });

    res.status(201).json(webhook);
  } catch (error) {
    next(error);
  }
};

export const updateWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const { name, url, events, status } = req.body;

    const updated = await prisma.webhookEndpoint.update({
      where: { id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(url ? { url: url.trim() } : {}),
        ...(Array.isArray(events) ? { events } : {}),
        ...(status ? { status } : {})
      }
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
};

export const deleteWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    await prisma.webhookEndpoint.delete({ where: { id } });
    res.json({ message: "Webhook endpoint deleted successfully" });
  } catch (error) {
    next(error);
  }
};

export const testWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const webhook = await prisma.webhookEndpoint.findUnique({ where: { id } });

    if (!webhook) {
      return res.status(404).json({ error: "Webhook not found" });
    }

    const testPayload = JSON.stringify({
      event: "ping.test",
      timestamp: new Date().toISOString(),
      data: {
        message: "Adam Attendance ERP Test Webhook Ping",
        webhookId: webhook.id,
        webhookName: webhook.name,
        systemVersion: "1.0.0",
        triggeredBy: req.user?.email || "Admin User"
      }
    });

    const result = await sendWebhookPing(webhook, "ping.test", testPayload);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getWebhookDeliveries = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const deliveries = await prisma.webhookDelivery.findMany({
      where: { webhookId: id },
      orderBy: { deliveredAt: "desc" },
      take: 30
    });
    res.json(deliveries);
  } catch (error) {
    next(error);
  }
};
