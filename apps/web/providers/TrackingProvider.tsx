"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { useAuth } from "./AuthProvider";
import api from "../lib/api";
import { getCurrentCoordinates, watchCoordinates, reverseGeocode, PositionResult } from "../lib/geolocation";

export type TrackingStatus = "idle" | "active" | "broadcasting" | "off_duty" | "error" | "buffered_offline";

export interface LastPingData {
  latitude: number;
  longitude: number;
  accuracy: number;
  speed: number | null;
  heading: number | null;
  locationText?: string;
  timestamp: Date;
}

interface TrackingContextType {
  isShiftActive: boolean;
  isLiveBroadcasting: boolean;
  toggleLiveBroadcasting: () => void;
  trackingStatus: TrackingStatus;
  lastPing: LastPingData | null;
  lastError: string | null;
  sendManualPing: () => Promise<void>;
  refreshShiftStatus: () => Promise<void>;
}

const TrackingContext = createContext<TrackingContextType | undefined>(undefined);

// Heartbeat ping interval: 20 seconds when on active shift or live broadcast
const HEARTBEAT_INTERVAL_MS = 20 * 1000;
// Minimum throttle time between consecutive GPS stream pings: 8 seconds
const MIN_PING_INTERVAL_MS = 8 * 1000;

export function TrackingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isShiftActive, setIsShiftActive] = useState<boolean>(false);
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("adam_live_broadcast") === "true";
    }
    return false;
  });
  const [trackingStatus, setTrackingStatus] = useState<TrackingStatus>("idle");
  const [lastPing, setLastPing] = useState<LastPingData | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const lastPingTimeRef = useRef<number>(0);
  const lastCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const isPingingRef = useRef<boolean>(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const unwatchRef = useRef<(() => void) | null>(null);

  // Toggle explicit Live GPS Broadcast
  const toggleLiveBroadcasting = useCallback(() => {
    setIsLiveBroadcasting((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("adam_live_broadcast", String(next));
      }
      return next;
    });
  }, []);

  // Check if current user is on an active shift (PUNCH_IN)
  const refreshShiftStatus = useCallback(async () => {
    if (!user) {
      setIsShiftActive(false);
      setTrackingStatus("idle");
      return;
    }

    try {
      // 1. Check local fast-path key
      const localActive = localStorage.getItem(`adam_active_punch_${user.id}`);

      // 2. Fetch ground truth from backend
      const res = await api.get(`/attendance/me?limit=1&_t=${Date.now()}`);
      if (Array.isArray(res.data) && res.data.length > 0) {
        const latest = res.data[0];
        const isActive = latest.type === "PUNCH_IN";
        setIsShiftActive(isActive);
        if (isActive) {
          setTrackingStatus("active");
        } else if (isLiveBroadcasting) {
          setTrackingStatus("broadcasting");
        } else {
          setTrackingStatus("off_duty");
        }
        return;
      }

      if (localActive) {
        setIsShiftActive(true);
        setTrackingStatus("active");
        return;
      }

      setIsShiftActive(false);
      setTrackingStatus(isLiveBroadcasting ? "broadcasting" : "off_duty");
    } catch (err) {
      console.warn("Could not determine shift status, falling back to local storage:", err);
      const localActive = localStorage.getItem(`adam_active_punch_${user?.id}`);
      setIsShiftActive(!!localActive);
      setTrackingStatus(localActive ? "active" : isLiveBroadcasting ? "broadcasting" : "off_duty");
    }
  }, [user, isLiveBroadcasting]);

  // Flush any offline-stored pings
  const flushOfflinePings = async () => {
    if (typeof window === "undefined" || !navigator.onLine) return;
    try {
      const stored = localStorage.getItem("adam_offline_pings");
      if (!stored) return;
      const pings: any[] = JSON.parse(stored);
      if (!Array.isArray(pings) || pings.length === 0) return;

      for (const p of pings.slice(0, 10)) {
        await api.post("/tracking/ping", {
          latitude: p.latitude,
          longitude: p.longitude,
          accuracy: p.accuracy,
          speed: p.speed,
          heading: p.heading,
          locationText: p.locationText,
          status: p.status || "BUFFERED_REPLAY"
        });
      }
      localStorage.removeItem("adam_offline_pings");
    } catch (e) {
      console.warn("Failed to flush offline location pings:", e);
    }
  };

  // Perform a single GPS ping to the backend with throttling
  const sendLocationPing = useCallback(
    async (forcePos?: PositionResult) => {
      if (isPingingRef.current) return;
      const now = Date.now();
      if (!forcePos && now - lastPingTimeRef.current < MIN_PING_INTERVAL_MS) {
        return;
      }

      isPingingRef.current = true;
      try {
        const pos: PositionResult = forcePos || (await getCurrentCoordinates());
        lastPingTimeRef.current = Date.now();
        lastCoordsRef.current = { lat: pos.latitude, lng: pos.longitude };

        // Quick reverse geocode
        const locationText = await reverseGeocode(pos.latitude, pos.longitude);

        if (navigator.onLine) {
          await api.post("/tracking/ping", {
            latitude: pos.latitude,
            longitude: pos.longitude,
            accuracy: pos.accuracy,
            speed: pos.speed,
            heading: pos.heading,
            locationText,
            status: isLiveBroadcasting ? "LIVE_BROADCAST" : isShiftActive ? "ON_DUTY" : "STANDBY"
          });

          setLastPing({
            latitude: pos.latitude,
            longitude: pos.longitude,
            accuracy: pos.accuracy,
            speed: pos.speed,
            heading: pos.heading,
            locationText,
            timestamp: new Date(),
          });
          setTrackingStatus(isShiftActive ? "active" : "broadcasting");
          setLastError(null);

          // Flush offline queue if any
          flushOfflinePings().catch(() => {});
        } else {
          // Buffer offline
          const stored = localStorage.getItem("adam_offline_pings");
          const pings = stored ? JSON.parse(stored) : [];
          pings.push({
            latitude: pos.latitude,
            longitude: pos.longitude,
            accuracy: pos.accuracy,
            speed: pos.speed,
            heading: pos.heading,
            locationText,
            status: "OFFLINE_PING",
            timestamp: new Date().toISOString(),
          });
          localStorage.setItem("adam_offline_pings", JSON.stringify(pings.slice(-30)));
          setTrackingStatus("buffered_offline");
        }
      } catch (err: any) {
        console.warn("Location ping skipped or failed:", err.message);
        setLastError(err.message || "GPS capture error");
        setTrackingStatus("error");
      } finally {
        isPingingRef.current = false;
      }
    },
    [isShiftActive, isLiveBroadcasting]
  );

  // Monitor shift status and online events
  useEffect(() => {
    refreshShiftStatus();

    const onPunchChange = () => refreshShiftStatus();
    window.addEventListener("adam_punch_changed", onPunchChange);
    window.addEventListener("online", flushOfflinePings);

    return () => {
      window.removeEventListener("adam_punch_changed", onPunchChange);
      window.removeEventListener("online", flushOfflinePings);
    };
  }, [refreshShiftStatus]);

  // Continuous GPS watch stream & heartbeat loop when active or broadcasting
  useEffect(() => {
    const shouldTrack = (isShiftActive || isLiveBroadcasting) && !!user;

    if (!shouldTrack) {
      if (timerRef.current) clearInterval(timerRef.current);
      if (unwatchRef.current) {
        unwatchRef.current();
        unwatchRef.current = null;
      }
      setTrackingStatus(user ? "off_duty" : "idle");
      return;
    }

    setTrackingStatus(isShiftActive ? "active" : "broadcasting");

    // Immediate initial position transmission
    sendLocationPing();

    // 1. Continuous high-accuracy GPS watchPosition stream
    unwatchRef.current = watchCoordinates(
      (streamPos) => {
        // Calculate distance moved if we have last coordinates
        let hasMoved = true;
        if (lastCoordsRef.current) {
          const dLat = Math.abs(streamPos.latitude - lastCoordsRef.current.lat);
          const dLng = Math.abs(streamPos.longitude - lastCoordsRef.current.lng);
          // Roughly ~10 meters threshold
          if (dLat < 0.0001 && dLng < 0.0001) {
            hasMoved = false;
          }
        }

        const elapsed = Date.now() - lastPingTimeRef.current;
        if (hasMoved || elapsed >= MIN_PING_INTERVAL_MS) {
          sendLocationPing(streamPos);
        }
      },
      (err) => {
        console.warn("Continuous GPS watch stream error:", err.message);
        setLastError(err.message);
      }
    );

    // 2. Heartbeat timer fallback
    timerRef.current = setInterval(() => {
      sendLocationPing();
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (unwatchRef.current) {
        unwatchRef.current();
        unwatchRef.current = null;
      }
    };
  }, [isShiftActive, isLiveBroadcasting, user, sendLocationPing]);

  return (
    <TrackingContext.Provider
      value={{
        isShiftActive,
        isLiveBroadcasting,
        toggleLiveBroadcasting,
        trackingStatus,
        lastPing,
        lastError,
        sendManualPing: () => sendLocationPing(),
        refreshShiftStatus,
      }}
    >
      {children}
    </TrackingContext.Provider>
  );
}

export function useTracking() {
  const context = useContext(TrackingContext);
  if (!context) {
    throw new Error("useTracking must be used within a TrackingProvider");
  }
  return context;
}

