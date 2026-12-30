import { describe, it, expect } from "vitest";
import { getDistanceMeters } from "../utils/geo";

describe("GPS Geofence Utility", () => {
  it("should accurately calculate 0 meters between identical coordinates", () => {
    const lat = 25.2048;
    const lng = 55.2708;
    const distance = getDistanceMeters(lat, lng, lat, lng);
    expect(distance).toBe(0);
  });

  it("should calculate distance within expected range between known Qatar locations", () => {
    // West Bay Doha (25.321, 51.528) to Souq Waqif (25.2867, 51.5333) is ~4km
    const distance = getDistanceMeters(25.321, 51.528, 25.2867, 51.5333);
    expect(distance).toBeGreaterThan(3500);
    expect(distance).toBeLessThan(4500);
  });

  it("should correctly identify a coordinate within 200m buffer", () => {
    const baseLat = 25.2854;
    const baseLng = 51.5310;
    // ~50 meters offset
    const nearbyLat = 25.2857;
    const nearbyLng = 51.5312;
    const distance = getDistanceMeters(baseLat, baseLng, nearbyLat, nearbyLng);
    expect(distance).toBeLessThan(200);
  });

  it("should correctly identify a coordinate outside 1000m (1 km) buffer", () => {
    const baseLat = 25.2854;
    const baseLng = 51.5310;
    // ~1.5 km offset
    const farLat = 25.2990;
    const farLng = 51.5310;
    const distance = getDistanceMeters(baseLat, baseLng, farLat, farLng);
    expect(distance).toBeGreaterThan(1000);
  });
});
