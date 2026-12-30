"use client";
import dynamic from "next/dynamic";

const Map = dynamic(() => import("./Map"), { 
  ssr: false, 
  loading: () => <div style={{ height: "100%", width: "100%", background: "#f1f5f9", display: "grid", placeItems: "center", color: "#64748b" }}>Loading map...</div> 
});

export default function LocationMap({ lat, lng }: { lat: number; lng: number }) {
  return <Map lat={lat} lng={lng} />;
}
