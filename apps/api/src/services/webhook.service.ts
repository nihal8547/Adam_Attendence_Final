import crypto from "crypto";
import { prisma } from "../config/prisma";

export interface WebhookPayload {
  event: string;
  timestamp: string;
  data: Record<string, any>;
}

export const dispatchWebhook = async (event: string, data: Record<string, any>) => {
  try {
    const endpoints = await prisma.webhookEndpoint.findMany({
      where: {
        status: "ACTIVE"
      }
    });

    const matchingEndpoints = endpoints.filter(
      (ep) => ep.events.includes(event) || ep.events.includes("*")
    );

    if (matchingEndpoints.length === 0) return;

    const payload: WebhookPayload = {
      event,
      timestamp: new Date().toISOString(),
      data
    };

    const payloadString = JSON.stringify(payload);

    // Fire webhooks asynchronously in background without blocking main request
    for (const ep of matchingEndpoints) {
      sendWebhookPing(ep, event, payloadString).catch((err) => {
        console.error(`[Webhook] Failed sending to ${ep.url}:`, err.message);
      });
    }
  } catch (error: any) {
    console.error("[Webhook] Dispatch error:", error.message);
  }
};

export const sendWebhookPing = async (
  ep: { id: string; url: string; secret: string },
  event: string,
  payloadString: string
) => {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHmac("sha256", ep.secret)
    .update(`${timestamp}.${payloadString}`)
    .digest("hex");

  const startTime = Date.now();
  let statusCode: number | null = null;
  let responseText: string | null = null;
  let success = false;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(ep.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Adam-ERP-Webhook/1.0",
        "X-Adam-Event": event,
        "X-Adam-Signature": `t=${timestamp},v1=${signature}`
      },
      body: payloadString,
      signal: controller.signal
    });

    clearTimeout(timeout);
    statusCode = res.status;
    success = res.ok;
    responseText = await res.text();
    if (responseText.length > 500) {
      responseText = responseText.substring(0, 500) + "... [truncated]";
    }
  } catch (err: any) {
    responseText = err.name === "AbortError" ? "Delivery timed out after 8s" : err.message;
  } finally {
    const durationMs = Date.now() - startTime;

    await prisma.webhookDelivery.create({
      data: {
        webhookId: ep.id,
        event,
        payload: payloadString,
        statusCode,
        response: responseText,
        success,
        durationMs
      }
    });

    return { success, statusCode, response: responseText, durationMs };
  }
};
