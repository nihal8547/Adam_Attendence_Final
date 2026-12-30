import { describe, it, expect } from "vitest";
import { makeQr, nearestSite, qrKey, readQr, QR_STEP_MS } from "../services/attendance-qr.service";

const now = Date.UTC(2026, 11, 30, 5, 0, 0);
const userId = "cmjs0abc1230000xyz";

describe("Attendance QR code", () => {
  it("reads a code made by the right person's phone", () => {
    expect(readQr(makeQr(qrKey(userId), userId, now), now)).toEqual({ userId });
  });

  it("accepts a phone clock that is up to two minutes off, and no more", () => {
    const key = qrKey(userId);
    expect(readQr(makeQr(key, userId, now - 4 * QR_STEP_MS), now)).toEqual({ userId });
    expect(readQr(makeQr(key, userId, now + 4 * QR_STEP_MS), now)).toEqual({ userId });
    expect(readQr(makeQr(key, userId, now - 5 * QR_STEP_MS), now)).toEqual({ refused: "EXPIRED" });
    expect(readQr(makeQr(key, userId, now + 5 * QR_STEP_MS), now)).toEqual({ refused: "EXPIRED" });
  });

  it("refuses a code signed with another person's key, or changed text", () => {
    expect(readQr(makeQr(qrKey("someoneelse"), userId, now), now)).toEqual({ refused: "NOT_A_CODE" });
    expect(readQr("https://example.com", now)).toEqual({ refused: "NOT_A_CODE" });
    const [a, b, id, step, sig] = makeQr(qrKey(userId), userId, now - 60 * QR_STEP_MS).split(":");
    expect(readQr([a, b, id, Number(step) + 60, sig].join(":"), now)).toEqual({ refused: "NOT_A_CODE" });
  });
});

describe("Assigned site radius", () => {
  const westBay = { id: "a", title: "West Bay", latitude: 25.3215, longitude: 51.5284, radiusMeters: 200 };
  const lusail = { id: "b", title: "Lusail", latitude: 25.385, longitude: 51.5365, radiusMeters: 1000 };

  it("finds the site that holds the point", () => {
    expect(nearestSite([lusail, westBay], 25.3218, 51.5284)).toMatchObject({ site: westBay, inside: true });
  });

  it("uses each site's own radius", () => {
    // About 500 m north of each site.
    expect(nearestSite([westBay], 25.326, 51.5284)).toMatchObject({ inside: false });
    expect(nearestSite([lusail], 25.3895, 51.5365)).toMatchObject({ inside: true });
  });

  it("prefers a site that holds the point over a closer one that does not", () => {
    const tiny = { ...lusail, id: "c", latitude: 25.3894, radiusMeters: 30 };
    expect(nearestSite([tiny, lusail], 25.3898, 51.5365)).toMatchObject({ site: { id: "b" }, inside: true });
  });

  it("gives nothing when no site is assigned", () => {
    expect(nearestSite([], 25.3, 51.5)).toBeNull();
  });
});
