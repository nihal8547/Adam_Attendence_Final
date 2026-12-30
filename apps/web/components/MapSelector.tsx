"use client";
import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Circle, useMapEvents, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const GOOGLE_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "AIzaSyBQge9JoAA3boJfgj96Umq3pzvdIa4hUVg";

// Fix Leaflet's default icon issue with webpack
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

function LocationPicker({ position, radius, setPosition }: { position: [number, number] | null, radius: number, setPosition: (pos: [number, number]) => void }) {
  useMapEvents({
    click(e) {
      setPosition([e.latlng.lat, e.latlng.lng]);
    },
  });
  return position ? (
    <>
      <Marker position={position} />
      <Circle 
        center={position} 
        radius={radius} 
        pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.15, weight: 2, dashArray: "6, 6" }} 
      />
    </>
  ) : null;
}

function MapUpdater({ center, setPosition }: { center: [number, number] | null, setPosition: (pos: [number, number]) => void }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, 15);
      setPosition(center);
    }
  }, [center, map, setPosition]);
  return null;
}

export default function MapSelector({ onLocationSelect, externalCenter, radius = 1000 }: { onLocationSelect: (lat: number, lng: number) => void, externalCenter?: [number, number] | null, radius?: number }) {
  // Default to Doha, Qatar
  const [position, setPosition] = useState<[number, number] | null>(null);
  
  useEffect(() => {
    if (position) onLocationSelect(position[0], position[1]);
  }, [position, onLocationSelect]);

  return (
    <div style={{ height: "350px", width: "100%", borderRadius: "10px", overflow: "hidden", border: "1px solid #cbd5e1", zIndex: 1, position: "relative" }}>
      <MapContainer center={[25.2854, 51.5310]} zoom={12} style={{ height: "100%", width: "100%", zIndex: 1 }}>
        <TileLayer
          attribution='&copy; <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer">Google Maps</a>'
          url={`https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${GOOGLE_API_KEY}`}
          subdomains={["mt0", "mt1", "mt2", "mt3"]}
          maxZoom={20}
        />
        <LocationPicker position={position} radius={radius} setPosition={setPosition} />
        <MapUpdater center={externalCenter || null} setPosition={setPosition} />
      </MapContainer>
    </div>
  );
}
