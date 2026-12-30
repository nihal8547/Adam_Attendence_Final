// Haversine formula to compute distance between two GPS coordinates in meters
export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in metres
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export const KNOWN_OFFICE_SITES = [
  { id: "SITE_HQ", name: "Main Office Tower", lat: 25.2048, lng: 55.2708, radiusMeters: 1000 },
  { id: "SITE_BRANCH", name: "Downtown Branch", lat: 25.1972, lng: 55.2744, radiusMeters: 1000 }
];
