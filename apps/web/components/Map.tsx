"use client";
import { MapContainer, TileLayer, Marker, Circle, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const GOOGLE_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "AIzaSyBQge9JoAA3boJfgj96Umq3pzvdIa4hUVg";

const customIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41]
});

export default function Map({ lat, lng }: { lat: number; lng: number }) {
  return (
    <MapContainer center={[lat, lng]} zoom={15} style={{ height: "100%", width: "100%", zIndex: 1 }}>
      <TileLayer
        attribution='&copy; <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer">Google Maps</a>'
        url={`https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${GOOGLE_API_KEY}`}
        subdomains={["mt0", "mt1", "mt2", "mt3"]}
        maxZoom={20}
      />
      <Marker position={[lat, lng]} icon={customIcon}>
        <Popup>Recorded Location ({lat.toFixed(4)}, {lng.toFixed(4)})</Popup>
      </Marker>
      <Circle 
        center={[lat, lng]} 
        radius={1000} 
        pathOptions={{ color: "#10b981", fillColor: "#10b981", fillOpacity: 0.15, weight: 2, dashArray: "6, 6" }} 
      />
    </MapContainer>
  );
}
