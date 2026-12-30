"use client";
import { useEffect, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const GOOGLE_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "AIzaSyBQge9JoAA3boJfgj96Umq3pzvdIa4hUVg";

// Fix Leaflet's default icon issue with webpack
if (typeof window !== "undefined" && L?.Icon?.Default?.prototype) {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  });
}

export type MapUser = {
  id: string;
  name: string;
  role: string;
  department?: string | null;
  phone?: string | null;
  isPunchedIn?: boolean;
  currentJob?: {
    id: string;
    title: string;
    jobNumber?: string | null;
    status: string;
  } | null;
  lastLocation: {
    latitude: number;
    longitude: number;
    locationText?: string;
    source?: string;
    recordedAt?: string;
    timestamp?: string;
  } | null;
};

export type RouteTrajectoryPoint = {
  id?: string;
  latitude: number;
  longitude: number;
  recordedAt?: string;
  status?: string;
};

export type RoutePunchPoint = {
  id: string;
  type: string;
  punchedAt: string;
  site?: string | null;
  locationText?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

// Standard vector icons for each operational role
function getRoleSvg(role: string): string {
  if (role === "DRIVER") {
    // Lucide Truck
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`;
  }
  if (role === "SUPERVISOR") {
    // Lucide UserCheck
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></svg>`;
  }
  if (role === "ADMIN") {
    // Lucide ShieldCheck
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`;
  }
  // Lucide User (EMPLOYEE / Operative)
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
}

// Custom Role SVG Map Markers
function createRoleIcon(role: string, isPunchedIn: boolean) {
  const isDriver = role === "DRIVER";
  const isSupervisor = role === "SUPERVISOR";
  const isAdmin = role === "ADMIN";
  
  const bgColor = isDriver ? "#2563eb" : isSupervisor ? "#d97706" : isAdmin ? "#7c3aed" : "#059669";
  const svgIcon = getRoleSvg(role);
  const statusColor = isPunchedIn ? "#22c55e" : "#94a3b8";

  return L.divIcon({
    className: "custom-map-marker",
    html: `
      <div style="
        position: relative;
        background: ${bgColor};
        color: white;
        border: 2px solid white;
        border-radius: 50%;
        width: 38px;
        height: 38px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3);
      ">
        ${svgIcon}
        <span style="
          position: absolute;
          top: -2px;
          right: -2px;
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: ${statusColor};
          border: 2px solid white;
        "></span>
      </div>
    `,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -20]
  });
}

function createStartIcon() {
  return L.divIcon({
    className: "custom-route-start-marker",
    html: `
      <div style="
        background: #16a34a;
        color: white;
        border: 2.5px solid white;
        border-radius: 50%;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 13px;
        box-shadow: 0 4px 10px rgba(22,163,74,0.45);
      ">
        A
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18]
  });
}

function createEndIcon() {
  return L.divIcon({
    className: "custom-route-end-marker",
    html: `
      <div style="
        background: #2563eb;
        color: white;
        border: 2.5px solid white;
        border-radius: 50%;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 13px;
        box-shadow: 0 4px 10px rgba(37,99,235,0.45);
      ">
        B
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18]
  });
}

function createPunchBadgeIcon(type: string) {
  const isPunchIn = type === "PUNCH_IN";
  const iconSvg = isPunchIn
    ? `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>`
    : `<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>`;

  return L.divIcon({
    className: "custom-punch-marker",
    html: `
      <div style="
        background: ${isPunchIn ? "#059669" : "#dc2626"};
        color: white;
        border: 1.5px solid white;
        border-radius: 6px;
        padding: 3px 8px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-weight: 700;
        font-size: 10px;
        letter-spacing: 0.02em;
        box-shadow: 0 3px 6px rgba(0,0,0,0.3);
        white-space: nowrap;
      ">
        ${iconSvg}
        <span>${isPunchIn ? "PUNCH IN" : "PUNCH OUT"}</span>
      </div>
    `,
    iconSize: [88, 24],
    iconAnchor: [44, 12],
    popupAnchor: [0, -14]
  });
}

// Controller to pan/zoom when a worker is focused
function MapCenterController({ focusedPosition }: { focusedPosition: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (focusedPosition) {
      map.flyTo(focusedPosition, 16, { duration: 1.2 });
    }
  }, [focusedPosition, map]);
  return null;
}

// Controller to zoom to fit full trajectory bounds
function TrajectoryBoundsController({ trajectory }: { trajectory?: RouteTrajectoryPoint[] | null }) {
  const map = useMap();
  useEffect(() => {
    if (trajectory && trajectory.length > 0) {
      const coords = trajectory.map(p => [p.latitude, p.longitude] as [number, number]);
      if (coords.length === 1) {
        map.setView(coords[0], 15);
      } else {
        const bounds = L.latLngBounds(coords);
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
        }
      }
    }
  }, [trajectory, map]);
  return null;
}

// Controller to auto-frame all active trackable operatives on initial load
function AutoFitUsersController({ users, hasTrajectory }: { users: MapUser[]; hasTrajectory: boolean }) {
  const map = useMap();
  const hasFittedRef = useRef(false);

  useEffect(() => {
    if (hasTrajectory || hasFittedRef.current || users.length === 0) return;

    const coords = users
      .map((u) => (u.lastLocation ? ([u.lastLocation.latitude, u.lastLocation.longitude] as [number, number]) : null))
      .filter((c): c is [number, number] => c !== null);

    if (coords.length === 1) {
      map.setView(coords[0], 13);
      hasFittedRef.current = true;
    } else if (coords.length > 1) {
      const bounds = L.latLngBounds(coords);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
        hasFittedRef.current = true;
      }
    }
  }, [users, hasTrajectory, map]);

  return null;
}

export default function GlobalMapViewer({ 
  users,
  focusedUserId,
  trajectory,
  trajectoryPunches,
  selectedUserName
}: { 
  users: MapUser[];
  focusedUserId?: string | null;
  trajectory?: RouteTrajectoryPoint[] | null;
  trajectoryPunches?: RoutePunchPoint[] | null;
  selectedUserName?: string | null;
}) {
  // Center on Doha, Qatar
  const defaultCenter: [number, number] = [25.2854, 51.5310];

  // Filter users that have valid coordinates
  const trackableUsers = users.filter(
    (u): u is MapUser & { lastLocation: NonNullable<MapUser["lastLocation"]> } =>
      u.lastLocation !== null &&
      typeof u.lastLocation.latitude === "number" &&
      typeof u.lastLocation.longitude === "number"
  );

  const focusedUser = trackableUsers.find(u => u.id === focusedUserId);
  const focusedPosition: [number, number] | null = focusedUser
    ? [focusedUser.lastLocation.latitude, focusedUser.lastLocation.longitude]
    : null;

  const validTrajectory = trajectory && trajectory.length > 0 ? trajectory : null;
  const polylineCoords: [number, number][] = validTrajectory
    ? validTrajectory.map(p => [p.latitude, p.longitude])
    : [];

  const startPoint = validTrajectory && validTrajectory.length > 0 ? validTrajectory[0] : null;
  const endPoint = validTrajectory && validTrajectory.length > 1 ? validTrajectory[validTrajectory.length - 1] : null;

  const validPunches = (trajectoryPunches || []).filter(
    (p): p is RoutePunchPoint & { latitude: number; longitude: number } =>
      typeof p.latitude === "number" && typeof p.longitude === "number"
  );

  return (
    <div style={{ height: "460px", width: "100%", borderRadius: "12px", overflow: "hidden", border: "1px solid #cbd5e1", zIndex: 1, position: "relative" }}>
      <MapContainer center={defaultCenter} zoom={11} style={{ height: "100%", width: "100%", zIndex: 1 }}>
        <TileLayer
          attribution='&copy; <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer">Google Maps</a>'
          url={`https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${GOOGLE_API_KEY}`}
          subdomains={["mt0", "mt1", "mt2", "mt3"]}
          maxZoom={20}
        />
        
        <MapCenterController focusedPosition={focusedPosition} />
        <TrajectoryBoundsController trajectory={validTrajectory} />
        <AutoFitUsersController users={trackableUsers} hasTrajectory={!!validTrajectory} />

        {/* Route Polylines */}
        {polylineCoords.length >= 2 && (
          <>
            {/* Outer Glow */}
            <Polyline
              positions={polylineCoords}
              pathOptions={{
                color: "#60a5fa",
                weight: 7,
                opacity: 0.5,
                lineCap: "round",
                lineJoin: "round"
              }}
            />
            {/* Core Trajectory Path */}
            <Polyline
              positions={polylineCoords}
              pathOptions={{
                color: "#1d4ed8",
                weight: 4,
                opacity: 0.95,
                lineCap: "round",
                lineJoin: "round"
              }}
            />
          </>
        )}

        {/* Start Waypoint Marker */}
        {startPoint && (
          <Marker position={[startPoint.latitude, startPoint.longitude]} icon={createStartIcon()}>
            <Popup>
              <div style={{ padding: "4px", minWidth: "150px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#16a34a", textTransform: "uppercase" }}>Route Origin (A)</span>
                <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#334155" }}>
                  {startPoint.recordedAt ? new Date(startPoint.recordedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Start"}
                </p>
                {selectedUserName && <p style={{ margin: "2px 0 0 0", fontSize: "11px", color: "#64748b" }}>{selectedUserName}</p>}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Intermediate Trail Dots */}
        {validTrajectory && validTrajectory.length > 2 && validTrajectory.slice(1, -1).map((point, index) => {
          // Render waypoint dots every 2nd or 3rd point if many, or all if <= 30
          if (validTrajectory.length > 40 && index % 3 !== 0) return null;
          return (
            <CircleMarker
              key={point.id || index}
              center={[point.latitude, point.longitude]}
              radius={4}
              pathOptions={{
                fillColor: "#3b82f6",
                color: "#ffffff",
                weight: 1.5,
                fillOpacity: 0.9
              }}
            >
              <Tooltip direction="top" offset={[0, -4]} opacity={0.9}>
                <span style={{ fontSize: "11px" }}>
                  {point.recordedAt ? new Date(point.recordedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : `Point ${index + 1}`}
                </span>
              </Tooltip>
            </CircleMarker>
          );
        })}

        {/* End / Latest Waypoint Marker */}
        {endPoint && (
          <Marker position={[endPoint.latitude, endPoint.longitude]} icon={createEndIcon()}>
            <Popup>
              <div style={{ padding: "4px", minWidth: "150px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#2563eb", textTransform: "uppercase" }}>Latest Waypoint (B)</span>
                <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#334155" }}>
                  {endPoint.recordedAt ? new Date(endPoint.recordedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Latest"}
                </p>
                {selectedUserName && <p style={{ margin: "2px 0 0 0", fontSize: "11px", color: "#64748b" }}>{selectedUserName}</p>}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Punches overlay along route */}
        {validPunches.map((punch) => (
          <Marker
            key={punch.id}
            position={[punch.latitude, punch.longitude]}
            icon={createPunchBadgeIcon(punch.type)}
          >
            <Popup>
              <div style={{ padding: "4px", minWidth: "160px" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: punch.type === "PUNCH_IN" ? "#059669" : "#dc2626" }}>
                  {punch.type === "PUNCH_IN" ? "Punch In Event" : "Punch Out Event"}
                </div>
                <div style={{ fontSize: "12px", color: "#1e293b", margin: "3px 0" }}>
                  {punch.site || punch.locationText || "Field Site"}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  {new Date(punch.punchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Live Operatives on Duty (shown unless viewing a specific user's route) */}
        {trackableUsers.map(u => {
          const rawDate = u.lastLocation.recordedAt || u.lastLocation.timestamp;
          const pingDate = rawDate ? new Date(rawDate) : null;
          const timeStr = pingDate && !isNaN(pingDate.getTime()) 
            ? pingDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
            : 'Recent';

          const markerIcon = createRoleIcon(u.role, !!u.isPunchedIn);

          return (
            <Marker 
              key={u.id} 
              position={[u.lastLocation.latitude, u.lastLocation.longitude]}
              icon={markerIcon}
            >
              <Popup>
                <div style={{ minWidth: "190px", padding: "4px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                    <div style={{
                      background: u.role === "DRIVER" ? "#dbeafe" : "#dcfce7",
                      color: u.role === "DRIVER" ? "#1d4ed8" : "#15803d",
                      padding: "2px 8px",
                      borderRadius: "12px",
                      fontSize: "11px",
                      fontWeight: 600
                    }}>
                      {u.role === "DRIVER" ? "Driver" : u.role === "SUPERVISOR" ? "Supervisor" : "Employee"}
                    </div>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: 600, color: u.isPunchedIn ? "#16a34a" : "#64748b" }}>
                        <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", background: u.isPunchedIn ? "#16a34a" : "#94a3b8", boxShadow: u.isPunchedIn ? "0 0 0 3px rgba(22,163,74,0.2)" : "none" }} />
                        {u.isPunchedIn ? "Punched In" : "Punched Out"}
                      </span>
                  </div>

                  <h4 style={{ margin: "0 0 4px 0", fontSize: "15px", color: "#0f172a" }}>{u.name}</h4>
                  
                  {u.lastLocation.locationText && (
                    <div style={{ fontSize: "12px", color: "#334155", marginBottom: "4px", display: "flex", alignItems: "flex-start", gap: "4px" }}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: "2px" }}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                      <b>{u.lastLocation.locationText}</b>
                    </div>
                  )}

                  {u.currentJob && (
                    <div style={{ fontSize: "11px", color: "#2563eb", background: "#eff6ff", padding: "4px 6px", borderRadius: "4px", marginBottom: "6px" }}>
                      Job: {u.currentJob.title}
                    </div>
                  )}

                  <div style={{ fontSize: "11px", color: "#64748b", borderTop: "1px solid #f1f5f9", paddingTop: "4px", marginTop: "4px" }}>
                    Last update: {timeStr}
                  </div>

                  <a 
                    href={`https://www.google.com/maps?q=${u.lastLocation.latitude},${u.lastLocation.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      marginTop: "6px",
                      fontSize: "12px",
                      color: "#2563eb",
                      fontWeight: 600,
                      textDecoration: "none"
                    }}
                  >
                    <span>Open in Google Maps</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                      <polyline points="15 3 21 3 21 9"/>
                      <line x1="10" y1="14" x2="21" y2="3"/>
                    </svg>
                  </a>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
