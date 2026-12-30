export interface PositionResult {
  latitude: number;
  longitude: number;
  accuracy: number;
  speed: number | null;
  heading: number | null;
}

/**
 * Robust geolocation retrieval that tries high accuracy GPS first,
 * and automatically falls back to network/wifi triangulation if GPS times out or is unavailable (common on laptops/desktops).
 */
export function getCurrentCoordinates(): Promise<PositionResult> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      return reject(new Error("Location services are not supported by this browser."));
    }

    if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return reject(new Error("Geolocation requires a secure HTTPS connection. Please use https://attendence.webbea.qa."));
    }

    // Try high accuracy first (e.g. mobile GPS hardware)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
        });
      },
      (firstError) => {
        // If code === 1 (PERMISSION_DENIED), retry won't help; user denied permission.
        if (firstError.code === 1) {
          return reject(new Error("Location permission denied. Please click the lock/tune icon in your browser address bar and allow Location access."));
        }

        // If TIMEOUT (code 3) or POSITION_UNAVAILABLE (code 2), fallback to network/low accuracy
        console.warn("High-accuracy location timed out or unavailable, falling back to network triangulation:", firstError.message);
        
        navigator.geolocation.getCurrentPosition(
          (fallbackPos) => {
            resolve({
              latitude: fallbackPos.coords.latitude,
              longitude: fallbackPos.coords.longitude,
              accuracy: fallbackPos.coords.accuracy,
              speed: fallbackPos.coords.speed,
              heading: fallbackPos.coords.heading,
            });
          },
          (secondError) => {
            let msg = "Unable to determine device location.";
            if (secondError.code === 1) {
              msg = "Location permission denied. Please allow location permissions.";
            } else if (secondError.code === 2) {
              msg = "Location is currently unavailable on this device. Please verify your device GPS/Location service is turned ON.";
            } else if (secondError.code === 3) {
              msg = "Location request timed out. Please check your network and GPS signal, then try again.";
            }
            reject(new Error(msg));
          },
          { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  });
}

/**
 * Continuous geolocation streaming with high accuracy.
 * Returns an unwatch cleanup callback.
 */
export function watchCoordinates(
  onPosition: (pos: PositionResult) => void,
  onError?: (err: Error) => void
): () => void {
  if (typeof window === "undefined" || !navigator.geolocation) {
    onError?.(new Error("Location services not supported on this device."));
    return () => {};
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onPosition({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        speed: pos.coords.speed,
        heading: pos.coords.heading,
      });
    },
    (err) => {
      console.warn("watchPosition stream update warning:", err.message);
      onError?.(new Error(err.message));
    },
    {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    }
  );

  return () => {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {
      // ignore
    }
  };
}

/**
 * Fast client-side reverse geocoding with caching
 */
const geocodeCache = new Map<string, string>();

export async function reverseGeocode(latitude: number, longitude: number): Promise<string> {
  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey)!;
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
      { headers: { "Accept-Language": "en" } }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.display_name) {
        // Clean display name (take first 3 parts)
        const parts = data.display_name.split(",").map((s: string) => s.trim());
        const cleaned = parts.slice(0, 3).join(", ");
        geocodeCache.set(cacheKey, cleaned);
        return cleaned;
      }
    }
  } catch {
    // fallback
  }

  const fallback = `GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
  geocodeCache.set(cacheKey, fallback);
  return fallback;
}

/**
 * Haversine distance between two lat/lng coordinates in meters.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

