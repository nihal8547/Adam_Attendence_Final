import api from "./api";

/** Must match apps/api/src/services/attendance-qr.service.ts, which reads these codes. */
const QR_PREFIX = "ADAM-ATT:1";
const QR_STEP_MS = 30_000;

export interface QrSetup {
  key: string;
  /** Server clock minus this phone's clock, so a phone with a wrong clock still makes a good code. */
  clockOffset: number;
  /** False: this person has no punch button and is marked by QR code. */
  selfPunch: boolean;
}

const storageKey = (userId: string) => `adam_qr_${userId}`;

export function savedQrSetup(userId: string): QrSetup | null {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userId)) || "null");
  } catch {
    return null;
  }
}

/** Gets the person's key once there is internet and keeps it on the phone for later. */
export async function loadQrSetup(userId: string): Promise<QrSetup> {
  const sentAt = Date.now();
  const { data } = await api.get(`/attendance/my-qr?_t=${sentAt}`);
  if (data.userId !== userId) throw new Error("Signed in as someone else");
  const setup: QrSetup = {
    key: data.key,
    clockOffset: Math.round(data.serverTime - (sentAt + Date.now()) / 2),
    selfPunch: data.selfPunch,
  };
  localStorage.setItem(storageKey(userId), JSON.stringify(setup));
  return setup;
}

/** Takes every saved QR key off this phone, so the next person who signs in cannot show it. */
export function forgetQrSetups() {
  Object.keys(localStorage)
    .filter((name) => name.startsWith("adam_qr_"))
    .forEach((name) => localStorage.removeItem(name));
}

/** The code to show now. Works without internet. */
export async function makeQrCode(userId: string, setup: QrSetup) {
  const now = Date.now() + setup.clockOffset;
  const step = Math.floor(now / QR_STEP_MS);
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(setup.key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, text.encode(`${userId}.${step}`)));
  const base64url = btoa(String.fromCharCode(...signature)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return {
    code: `${QR_PREFIX}:${userId}:${step}:${base64url}`,
    changesInMs: (step + 1) * QR_STEP_MS - now,
  };
}

/** The person a scanned code belongs to, or null when it is some other QR code. The server checks the signature. */
export const qrOwner = (code: string) => (code.startsWith(`${QR_PREFIX}:`) ? code.split(":")[2] || null : null);

export type PunchedBy = { name: string; role: string; method: "SELF" | "QR" | "MANUAL" | null } | null;

/** "Mike Johnson (QR scan)", or null when the person punched themselves. */
export const punchedByText = (by: PunchedBy | undefined) =>
  by ? `${by.name} (${by.method === "MANUAL" ? "marked by hand" : "QR scan"})` : null;
