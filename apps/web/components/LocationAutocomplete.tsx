"use client";
import { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";

const GOOGLE_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "AIzaSyBQge9JoAA3boJfgj96Umq3pzvdIa4hUVg";

interface SearchResult {
  place_id: number | string;
  display_name: string;
  lat: string;
  lon: string;
}

export default function LocationAutocomplete({ 
  onSelect, 
  initialValue = "",
  placeholder = "Search location or address (e.g. West Bay, Lusail, Doha)..."
}: { 
  onSelect: (name: string, lat: number, lng: number) => void;
  initialValue?: string;
  placeholder?: string;
}) {
  const [query, setQuery] = useState(initialValue);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load Google Maps SDK once
  useEffect(() => {
    if (typeof window === "undefined" || (window as any).google?.maps) return;
    const scriptId = "google-maps-api-script";
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_API_KEY}&libraries=places`;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }, []);

  // Sync external initialValue if it arrives late (e.g., in Edit Job mode)
  useEffect(() => {
    if (initialValue && initialValue !== query && !showDropdown) {
      setQuery(initialValue);
    }
  }, [initialValue]);

  // Debounced search with Google Maps and graceful fallback
  useEffect(() => {
    if (query.trim().length < 3 || !showDropdown) {
      setResults([]);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setLoading(true);
      let foundResults: SearchResult[] = [];

      // 1. Try Google Maps Geocoding service first
      if ((window as any).google?.maps?.Geocoder) {
        try {
          const geocoder = new (window as any).google.maps.Geocoder();
          const googleRes = await new Promise<any>((resolve) => {
            geocoder.geocode(
              { address: query, componentRestrictions: { country: "QA" } },
              (res: any, status: string) => {
                if (status === "OK" && Array.isArray(res) && res.length > 0) {
                  resolve(res);
                } else {
                  resolve(null);
                }
              }
            );
          });

          if (googleRes) {
            foundResults = googleRes.map((r: any, idx: number) => ({
              place_id: `g_${idx}`,
              display_name: r.formatted_address,
              lat: r.geometry.location.lat().toString(),
              lon: r.geometry.location.lng().toString()
            }));
          }
        } catch (e) {
          console.warn("Google Maps Geocoder lookup warning:", e);
        }
      }

      // 2. If Google Maps didn't return results (e.g. pending billing setup), use OpenStreetMap fallback
      if (foundResults.length === 0) {
        try {
          let res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=6&countrycodes=qa`);
          let data = res.ok ? await res.json() : [];

          if (!data || data.length === 0) {
            res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=6`);
            data = res.ok ? await res.json() : [];
          }

          foundResults = Array.isArray(data) ? data : [];
        } catch (err) {
          console.warn("Fallback geocoding lookup error:", err);
        }
      }

      setResults(foundResults);
      setLoading(false);
    }, 350);

    return () => clearTimeout(delayDebounceFn);
  }, [query, showDropdown]);

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div style={{ position: "relative", width: "100%" }} ref={dropdownRef}>
      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <span style={{ position: "absolute", left: "14px", fontSize: "16px", color: "#64748b", pointerEvents: "none", display: "flex", alignItems: "center" }}>
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
        </span>
        <input 
          type="text" 
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => {
            if (query.length >= 3) setShowDropdown(true);
          }}
          placeholder={placeholder}
          style={{ 
            width: "100%", 
            padding: "13px 40px 13px 40px", 
            borderRadius: "8px", 
            border: "1px solid #cbd5e1",
            fontSize: "15px",
            background: "#ffffff"
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              setShowDropdown(false);
            }}
            style={{
              position: "absolute",
              right: "12px",
              background: "transparent",
              border: "none",
              color: "#94a3b8",
              cursor: "pointer",
              fontSize: "14px",
              padding: "4px"
            }}
            title="Clear location search"
          >
            <X size={14} />
          </button>
        )}
      </div>
      
      {showDropdown && (results.length > 0 || loading) && (
        <div style={{ 
          position: "absolute", 
          top: "100%", 
          left: 0, 
          right: 0, 
          background: "white", 
          border: "1px solid #cbd5e1", 
          borderRadius: "8px", 
          marginTop: "4px", 
          zIndex: 9999, 
          maxHeight: "240px", 
          overflowY: "auto",
          boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)"
        }}>
          {loading && (
            <div style={{ padding: "12px 16px", color: "#64748b", fontSize: "14px", display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="spinner" style={{ display: "inline-block", width: "14px", height: "14px", border: "2px solid #cbd5e1", borderTopColor: "#3b82f6", borderRadius: "50%", animation: "spin 1s linear infinite" }}></span>
              Searching location...
            </div>
          )}
          {!loading && results.map(r => (
            <div 
              key={r.place_id}
              onClick={() => {
                setQuery(r.display_name);
                setShowDropdown(false);
                onSelect(r.display_name, parseFloat(r.lat), parseFloat(r.lon));
              }}
              style={{ 
                padding: "11px 15px", 
                borderBottom: "1px solid #f1f5f9", 
                cursor: "pointer",
                fontSize: "14px",
                color: "#1e293b",
                display: "flex",
                alignItems: "flex-start",
                gap: "8px"
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#f0fdf4"}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "white"}
            >
              <span style={{ display: "flex", alignItems: "center", marginTop: "2px" }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
              </span>
              <div style={{ flex: 1, wordBreak: "break-word" }}>
                <div style={{ fontWeight: 500 }}>{r.display_name.split(",")[0]}</div>
                <div style={{ fontSize: "12px", color: "#64748b" }}>{r.display_name}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
