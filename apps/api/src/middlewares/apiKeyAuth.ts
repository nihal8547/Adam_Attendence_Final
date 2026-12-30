import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";

export interface AuthenticatedApiKeyRequest extends Request {
  apiKey?: {
    id: string;
    name: string;
    key: string;
    permissions: string[];
  };
}

export const apiKeyAuth = async (
  req: AuthenticatedApiKeyRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const rawHeader = req.header("X-API-Key") || req.header("Authorization");
    if (!rawHeader) {
      return res.status(401).json({
        error: "Missing API Key. Provide via 'X-API-Key' header or 'Authorization: Bearer <key>'"
      });
    }

    const key = rawHeader.startsWith("Bearer ")
      ? rawHeader.replace("Bearer ", "").trim()
      : rawHeader.trim();

    if (!key.startsWith("adam_live_")) {
      return res.status(401).json({ error: "Invalid API key format" });
    }

    const apiKey = await prisma.apiKey.findUnique({
      where: { key }
    });

    if (!apiKey) {
      return res.status(401).json({ error: "Invalid API Key" });
    }

    if (apiKey.status !== "ACTIVE") {
      return res.status(403).json({ error: "API Key has been revoked or disabled" });
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return res.status(403).json({ error: "API Key has expired" });
    }

    // Touch lastUsedAt asynchronously
    prisma.apiKey
      .update({
        where: { id: apiKey.id },
        data: { lastUsedAt: new Date() }
      })
      .catch((err) => console.error("Failed updating API key lastUsedAt", err));

    req.apiKey = {
      id: apiKey.id,
      name: apiKey.name,
      key: apiKey.key,
      permissions: apiKey.permissions
    };

    next();
  } catch (error) {
    next(error);
  }
};

export const requirePermission = (permission: string) => {
  return (req: AuthenticatedApiKeyRequest, res: Response, next: NextFunction) => {
    if (!req.apiKey) {
      return res.status(401).json({ error: "Unauthenticated API key request" });
    }

    const hasWildcard = req.apiKey.permissions.includes("*");
    const hasPermission = req.apiKey.permissions.includes(permission);

    if (!hasWildcard && !hasPermission) {
      return res.status(403).json({
        error: `Insufficient permissions. Key requires '${permission}' scope.`
      });
    }

    next();
  };
};
