"use client";

import { useState, useEffect } from "react";
import api from "../lib/api";
import { getCurrentCoordinates } from "../lib/geolocation";
import {
  Clock,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  X,
  ShieldCheck,
  Loader2,
  ArrowRight,
  Briefcase,
  Play,
  Square,
  FileText
} from "lucide-react";

// Haversine formula to calculate distance between two lat/lng pairs in meters
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // in metres
}

const GENERAL_SITES = [
  { id: "SITE_HQ", name: "Main Office Tower", lat: 25.2048, lng: 55.2708 },
  { id: "SITE_BRANCH", name: "Downtown Branch", lat: 25.1972, lng: 55.2744 }
];

const groupJobsByDate = (jobs: any[]) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const groups = {
    Today: [] as any[],
    Tomorrow: [] as any[],
    Upcoming: [] as any[],
    Past: [] as any[],
    Unscheduled: [] as any[],
  };

  jobs.forEach((job) => {
    if (!job.startDate) {
      groups.Unscheduled.push(job);
      return;
    }
    const d = new Date(job.startDate);
    d.setHours(0, 0, 0, 0);

    if (d.getTime() === today.getTime()) {
      groups.Today.push(job);
    } else if (d.getTime() === tomorrow.getTime()) {
      groups.Tomorrow.push(job);
    } else if (d.getTime() > tomorrow.getTime()) {
      groups.Upcoming.push(job);
    } else {
      groups.Past.push(job);
    }
  });

  return groups;
};

function LiveClock() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const timeString = time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateString = time.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div className="text-3xl font-extrabold tracking-tight text-slate-950 font-mono">
        {timeString}
      </div>
      <div className="text-xs font-medium text-slate-500 mt-0.5">
        {dateString}
      </div>
    </div>
  );
}

export default function PunchAction({ userId }: { userId: string }) {
  const [status, setStatus] = useState<"idle" | "locating" | "saving" | "success" | "error" | "offline">("idle");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [lastPunch, setLastPunch] = useState<{ type: string; time: string; site: string; siteId: string; locationText?: string } | null>(null);
  const [jobs, setJobs] = useState<any[]>([]);

  // Confirmation Popup Modal State
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmStage, setConfirmStage] = useState<"REVIEW" | "PROCESSING" | "SUCCESS" | "GEOFENCE_ALERT">("REVIEW");
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [punchType, setPunchType] = useState<"PUNCH_IN" | "PUNCH_OUT">("PUNCH_IN");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  // In-modal warning details
  const [geofenceDistance, setGeofenceDistance] = useState<number>(0);
  const [pendingPunchData, setPendingPunchData] = useState<any>(null);
  const [successSummary, setSuccessSummary] = useState<{ type: string; time: string; site: string } | null>(null);

  useEffect(() => {
    const fetchInitialData = async () => {
      let fetchedJobs: any[] = [];
      try {
        const res = await api.get("/jobs/me");
        fetchedJobs = res.data || [];
        setJobs(fetchedJobs);
      } catch (err) {
        console.error("Failed to fetch jobs for punch modal", err);
      }

      try {
        const punchRes = await api.get("/attendance/me");
        if (Array.isArray(punchRes.data) && punchRes.data.length > 0) {
          const latest = punchRes.data[0];
          const punchDate = new Date(latest.punchedAt || latest.timestamp);

          let resolvedSiteId = "";
          let resolvedSiteName = latest.site || "";

          if (typeof window !== "undefined") {
            try {
              const cached = localStorage.getItem(`adam_active_punch_${userId}`);
              if (cached) {
                const parsed = JSON.parse(cached);
                if (parsed.siteId && (fetchedJobs.some((j: any) => j.id === parsed.siteId) || GENERAL_SITES.some((s) => s.id === parsed.siteId))) {
                  resolvedSiteId = parsed.siteId;
                  if (parsed.siteName) resolvedSiteName = parsed.siteName;
                }
              }
            } catch (e) {
              // ignore
            }
          }

          if (!resolvedSiteId && latest.site) {
            const foundJob = fetchedJobs.find(
              (j: any) =>
                j.id === latest.site ||
                j.title?.toLowerCase() === latest.site.toLowerCase() ||
                (j.jobNumber && latest.site.includes(j.jobNumber)) ||
                latest.site.toLowerCase().includes(j.title?.toLowerCase())
            );
            if (foundJob) {
              resolvedSiteId = foundJob.id;
              resolvedSiteName = foundJob.title;
            } else {
              const foundGeneral = GENERAL_SITES.find(
                (s) => s.id === latest.site || s.name?.toLowerCase() === latest.site.toLowerCase()
              );
              if (foundGeneral) {
                resolvedSiteId = foundGeneral.id;
                resolvedSiteName = foundGeneral.name;
              }
            }
          }

          if (!resolvedSiteId && latest.type === "PUNCH_IN" && fetchedJobs.length > 0) {
            const inProgressJob = fetchedJobs.find((j: any) => j.status === "IN_PROGRESS") || fetchedJobs[0];
            if (inProgressJob) {
              resolvedSiteId = inProgressJob.id;
              if (!resolvedSiteName) resolvedSiteName = inProgressJob.title;
            }
          }

          setLastPunch({
            type: latest.type,
            time: !isNaN(punchDate.getTime())
              ? punchDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "Recently",
            site: resolvedSiteName || latest.site || "Authorized Site",
            siteId: resolvedSiteId,
            locationText: latest.locationText,
          });

          if (latest.type === "PUNCH_IN" && resolvedSiteId) {
            setSelectedSiteId(resolvedSiteId);
          }

          if (latest.latitude && latest.longitude) {
            setCoords({ lat: latest.latitude, lng: latest.longitude });
          }
        }
      } catch (e) {
        console.error("Failed to restore latest punch status", e);
      }
    };

    fetchInitialData();
  }, [userId]);

  // Offline sync listener
  useEffect(() => {
    const syncOffline = async () => {
      const offlineData = localStorage.getItem("adam_offline_punches");
      if (!offlineData) return;

      try {
        const records = JSON.parse(offlineData);
        if (records.length === 0) return;

        const healthCheck = await api.get("/health").catch(() => null);
        if (!healthCheck || healthCheck.status !== 200) return;

        const res = await api.post(`/attendance/sync?_t=${Date.now()}`, { records });
        if (res.status === 201 || res.status === 200) {
          console.log("Successfully synced offline punches!");
          localStorage.removeItem("adam_offline_punches");
        }
      } catch (e) {
        console.error("Sync process failed:", e);
      }
    };

    window.addEventListener("online", syncOffline);
    if (navigator.onLine) syncOffline();
    return () => window.removeEventListener("online", syncOffline);
  }, []);

  const openConfirmationModal = (type: "PUNCH_IN" | "PUNCH_OUT") => {
    setPunchType(type);
    setConfirmStage("REVIEW");
    setUploadFile(null);
    setGeofenceDistance(0);
    setPendingPunchData(null);
    setSuccessSummary(null);

    if (type === "PUNCH_OUT") {
      const autoSiteId = lastPunch?.siteId || selectedSiteId;
      if (autoSiteId) {
        setSelectedSiteId(autoSiteId);
      } else if (jobs.length > 0) {
        const matched =
          jobs.find((j) => j.title?.toLowerCase() === lastPunch?.site?.toLowerCase()) ||
          jobs.find((j) => j.status === "IN_PROGRESS") ||
          jobs[0];
        if (matched) setSelectedSiteId(matched.id);
      }
    } else {
      if (!selectedSiteId) {
        const todayJob = jobs.find((j) => j.status === "IN_PROGRESS") || jobs[0];
        if (todayJob) setSelectedSiteId(todayJob.id);
      }
    }

    setShowConfirmModal(true);
  };

  const handleExecuteConfirmedPunch = async (overrideGeofence = false) => {
    let targetSiteId = selectedSiteId;
    if (!targetSiteId && punchType === "PUNCH_OUT") {
      targetSiteId = lastPunch?.siteId || "";
      if (!targetSiteId && lastPunch?.site) {
        const fallback =
          jobs.find((j) => j.title?.toLowerCase() === lastPunch.site.toLowerCase()) ||
          GENERAL_SITES.find((s) => s.name.toLowerCase() === lastPunch.site.toLowerCase());
        if (fallback) targetSiteId = fallback.id;
      }
    }

    if (!targetSiteId) {
      alert("Please choose a job or site location before confirming.");
      return;
    }

    const selectedJob = jobs.find((j) => j.id === targetSiteId);
    const selectedGeneral = GENERAL_SITES.find((s) => s.id === targetSiteId);

    setConfirmStage("PROCESSING");
    setStatus("locating");

    try {
      const position = await getCurrentCoordinates();
      const { latitude, longitude } = position;
      setCoords({ lat: latitude, lng: longitude });

      let siteName = "Authorized Field Site";
      let expectedLat: number | null = null;
      let expectedLng: number | null = null;

      if (selectedJob) {
        siteName = selectedJob.title;
        if (selectedJob.latitude && selectedJob.longitude) {
          expectedLat = selectedJob.latitude;
          expectedLng = selectedJob.longitude;
        }
      } else if (selectedGeneral) {
        siteName = selectedGeneral.name;
        expectedLat = selectedGeneral.lat;
        expectedLng = selectedGeneral.lng;
      }

      // Check geofence distance if not overridden
      if (!overrideGeofence && expectedLat !== null && expectedLng !== null) {
        const dist = Math.round(getDistance(latitude, longitude, expectedLat, expectedLng));
        const radius = selectedJob?.radiusMeters ?? 1000;
        if (dist > radius) {
          setGeofenceDistance(dist);
          setPendingPunchData({
            targetSiteId,
            siteName,
            latitude,
            longitude,
            selectedJob,
            radius
          });
          setConfirmStage("GEOFENCE_ALERT");
          return;
        }
      }

      await commitPunchRecord(targetSiteId, siteName, latitude, longitude, selectedJob);
    } catch (locErr: any) {
      console.warn("Location error:", locErr.message);
      alert(locErr.message || "Failed to retrieve device GPS coordinates. Please ensure location permissions are granted.");
      setConfirmStage("REVIEW");
      setStatus("error");
    }
  };

  const commitPunchRecord = async (
    targetSiteId: string,
    siteName: string,
    latitude: number,
    longitude: number,
    selectedJob: any
  ) => {
    setStatus("saving");
    let locationText = `GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

    try {
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
        { headers: { "Accept-Language": "en" } }
      );
      if (geoRes.ok) {
        const geoData = await geoRes.json();
        if (geoData.display_name) locationText = geoData.display_name;
      }
    } catch {
      // fallback to GPS coordinates
    }

    const punchData = {
      userId,
      type: punchType,
      latitude,
      longitude,
      site: siteName,
      locationText,
      timestamp: new Date().toISOString(),
    };

    const formattedTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    try {
      if (!navigator.onLine) {
        throw new TypeError("Offline");
      }

      await api.post(`/attendance/punch?_t=${Date.now()}`, punchData);

      if (punchType === "PUNCH_OUT" && uploadFile && selectedJob) {
        const formData = new FormData();
        formData.append("file", uploadFile);
        api.post(`/jobs/${selectedJob.id}/files`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        }).catch((err) => console.error("Proof file upload error", err));
      }

      if (typeof window !== "undefined") {
        if (punchType === "PUNCH_IN") {
          localStorage.setItem(
            `adam_active_punch_${userId}`,
            JSON.stringify({
              siteId: targetSiteId,
              siteName: punchData.site,
              timestamp: punchData.timestamp,
            })
          );
        } else {
          localStorage.removeItem(`adam_active_punch_${userId}`);
        }
        window.dispatchEvent(new Event("adam_punch_changed"));
      }

      setLastPunch({
        type: punchType,
        time: formattedTime,
        site: punchData.site,
        siteId: targetSiteId,
        locationText: punchData.locationText,
      });

      setSuccessSummary({
        type: punchType,
        time: formattedTime,
        site: punchData.site,
      });

      setStatus("success");
      setConfirmStage("SUCCESS");

      setTimeout(() => {
        setShowConfirmModal(false);
      }, 1600);
    } catch (err: any) {
      if (err instanceof TypeError || err.message === "Offline" || err.message === "Network Error") {
        const existing = localStorage.getItem("adam_offline_punches");
        const queue = existing ? JSON.parse(existing) : [];
        queue.push(punchData);
        localStorage.setItem("adam_offline_punches", JSON.stringify(queue));

        if (typeof window !== "undefined") {
          if (punchType === "PUNCH_IN") {
            localStorage.setItem(
              `adam_active_punch_${userId}`,
              JSON.stringify({
                siteId: targetSiteId,
                siteName: punchData.site,
                timestamp: punchData.timestamp,
              })
            );
          } else {
            localStorage.removeItem(`adam_active_punch_${userId}`);
          }
          window.dispatchEvent(new Event("adam_punch_changed"));
        }

        setLastPunch({
          type: punchType,
          time: formattedTime,
          site: punchData.site,
          siteId: targetSiteId,
          locationText: punchData.locationText,
        });

        setSuccessSummary({
          type: punchType,
          time: formattedTime,
          site: `${punchData.site} (Queued Offline)`,
        });

        setStatus("offline");
        setConfirmStage("SUCCESS");

        setTimeout(() => {
          setShowConfirmModal(false);
        }, 1600);
      } else {
        alert(`Failed to save punch: ${err.message || "Unknown server error"}`);
        setStatus("error");
        setConfirmStage("REVIEW");
      }
    }
  };

  const activeJobDetails = jobs.find(
    (j) =>
      j.id === selectedSiteId ||
      j.id === lastPunch?.siteId ||
      (lastPunch?.site &&
        (j.title?.toLowerCase() === lastPunch.site.toLowerCase() ||
          (j.jobNumber && lastPunch.site.includes(j.jobNumber))))
  );

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* Active Shift Summary Banner */}
      {lastPunch?.type === "PUNCH_IN" && (
        <div className="w-full max-w-lg p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse ring-4 ring-emerald-200" />
            <div>
              <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                Shift Active • On Duty
              </div>
              <div className="text-sm font-semibold text-slate-900 leading-tight">
                {activeJobDetails ? activeJobDetails.title : lastPunch.site || "Authorized Job"}
                {activeJobDetails?.jobNumber ? ` (#${activeJobDetails.jobNumber})` : ""}
              </div>
            </div>
          </div>
          <div className="text-xs font-semibold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-md">
            Since {lastPunch.time}
          </div>
        </div>
      )}

      {/* Primary Trigger Buttons */}
      <div className="w-full max-w-lg flex flex-col gap-3">
        {lastPunch?.type !== "PUNCH_IN" ? (
          <button
            onClick={() => openConfirmationModal("PUNCH_IN")}
            className="w-full py-4 px-6 rounded-xl font-bold text-base text-white flex items-center justify-center gap-2.5 shadow-lg shadow-blue-500/20 hover:shadow-xl hover:shadow-blue-500/30 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 active:scale-[0.99] transition-all cursor-pointer"
          >
            <Play size={18} className="fill-white" />
            <span>Punch In</span>
          </button>
        ) : (
          <button
            onClick={() => openConfirmationModal("PUNCH_OUT")}
            className="w-full py-4 px-6 rounded-xl font-bold text-base text-white flex items-center justify-center gap-2.5 shadow-lg shadow-rose-500/20 hover:shadow-xl hover:shadow-rose-500/30 bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 active:scale-[0.99] transition-all cursor-pointer"
          >
            <Square size={18} className="fill-white" />
            <span>Punch Out</span>
          </button>
        )}

        {/* Global Feedback message */}
        {status === "success" && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg w-full">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>Punch recorded successfully!</span>
          </div>
        )}
        {status === "offline" && (
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-lg w-full">
            <Clock size={16} className="text-amber-600 shrink-0" />
            <span>Saved offline — will automatically sync when network returns.</span>
          </div>
        )}
        {status === "error" && (
          <div className="flex items-center gap-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 p-2.5 rounded-lg w-full">
            <AlertTriangle size={16} className="text-red-600 shrink-0" />
            <span>Failed to record punch. Please try again.</span>
          </div>
        )}
      </div>

      {/* ==================== CONFIRMATION POPUP MODAL ==================== */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl transition-all duration-200">
            
            {/* SUCCESS STAGE */}
            {confirmStage === "SUCCESS" && (
              <div className="p-8 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-inner animate-bounce">
                  <CheckCircle2 size={36} />
                </div>
                <h3 className="text-lg font-bold text-slate-950">
                  {punchType === "PUNCH_IN" ? "Punch In Confirmed!" : "Punch Out Confirmed!"}
                </h3>
                <p className="text-xs text-slate-600">
                  {successSummary?.type === "PUNCH_IN"
                    ? "Your shift session is active and GPS tracking has started."
                    : "Shift concluded. Rest well and see you next shift!"}
                </p>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800">
                  <span>{successSummary?.time}</span>
                  <span>•</span>
                  <span>{successSummary?.site}</span>
                </div>
              </div>
            )}

            {/* PROCESSING STAGE */}
            {confirmStage === "PROCESSING" && (
              <div className="p-8 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Loader2 size={30} className="animate-spin text-blue-600" />
                </div>
                <div>
                  <h4 className="text-base font-semibold text-slate-900">
                    {status === "locating" ? "Acquiring GPS Fix..." : "Saving Shift Record..."}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Validating geofence radius and securing encrypted timestamp.
                  </p>
                </div>
              </div>
            )}

            {/* GEOFENCE ALERT STAGE */}
            {confirmStage === "GEOFENCE_ALERT" && (
              <div className="p-6 space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                    <AlertTriangle size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Off-Site Location Alert</h3>
                    <p className="text-xs text-slate-500">Geofence boundary deviation detected</p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <p className="leading-relaxed">
                    You are <b>{geofenceDistance.toLocaleString()}m</b> away from{" "}
                    <b>{pendingPunchData?.siteName}</b> (allowed radius: {pendingPunchData?.radius?.toLocaleString()}m).
                  </p>
                  <p className="text-[11px] text-amber-800">
                    If you are working remotely or on a dispatch call, you may proceed. This record will be marked as an <b>Off-Site Punch</b>.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => setConfirmStage("REVIEW")}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Change Location
                  </button>
                  <button
                    onClick={() => handleExecuteConfirmedPunch(true)}
                    className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer shadow-sm"
                  >
                    Proceed with Off-Site Punch
                  </button>
                </div>
              </div>
            )}

            {/* MAIN REVIEW & CONFIRMATION STAGE */}
            {confirmStage === "REVIEW" && (
              <div>
                {/* Modal Header */}
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-xs ${
                        punchType === "PUNCH_IN"
                          ? "bg-emerald-600 shadow-emerald-500/20"
                          : "bg-rose-600 shadow-rose-500/20"
                      }`}
                    >
                      {punchType === "PUNCH_IN" ? <Play size={16} className="fill-white" /> : <Square size={16} className="fill-white" />}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-950">
                        {punchType === "PUNCH_IN" ? "Confirm Shift Punch In" : "Confirm Shift Punch Out"}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {punchType === "PUNCH_IN" ? "Clock in to start active duty" : "Clock out to conclude shift"}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setShowConfirmModal(false)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 space-y-4">
                  {/* Digital Clock Box */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <LiveClock />
                  </div>

                  {/* Auto-Fetched Active Job Notice (Punch Out) */}
                  {punchType === "PUNCH_OUT" && (
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Briefcase size={15} className="text-blue-600 shrink-0" />
                        <div>
                          <div className="text-[11px] font-semibold text-blue-900">
                            Active Shift: {activeJobDetails?.title || lastPunch?.site || "Assigned Job"}
                          </div>
                          <div className="text-[10px] text-blue-600">Punched in at {lastPunch?.time || "Today"}</div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                        Auto-Selected
                      </span>
                    </div>
                  )}

                  {/* Site / Job Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {punchType === "PUNCH_OUT" ? "Job / Location to Clock Out From" : "Select Job / Location"}
                    </label>
                    <select
                      value={selectedSiteId}
                      onChange={(e) => setSelectedSiteId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 outline-none focus:border-black focus:ring-1 focus:ring-black"
                    >
                      <option value="" disabled>-- Select Site / Job --</option>
                      {(() => {
                        const activeJobs = jobs.filter((j) => j.status !== "RESOLVED" && j.status !== "COMPLETED");
                        const grouped = groupJobsByDate(activeJobs);
                        return (
                          <>
                            {grouped.Today.length > 0 && (
                              <optgroup label="Today's Scheduled Jobs">
                                {grouped.Today.map((j) => (
                                  <option key={j.id} value={j.id}>
                                    {j.title} {j.jobNumber ? `(#${j.jobNumber})` : ""}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {grouped.Tomorrow.length > 0 && (
                              <optgroup label="Tomorrow's Jobs">
                                {grouped.Tomorrow.map((j) => (
                                  <option key={j.id} value={j.id}>
                                    {j.title} {j.jobNumber ? `(#${j.jobNumber})` : ""}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {grouped.Upcoming.length > 0 && (
                              <optgroup label="Upcoming Scheduled Jobs">
                                {grouped.Upcoming.map((j) => (
                                  <option key={j.id} value={j.id}>
                                    {j.title} {j.jobNumber ? `(#${j.jobNumber})` : ""}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {grouped.Past.length > 0 && (
                              <optgroup label="Past / Ongoing Jobs">
                                {grouped.Past.map((j) => (
                                  <option key={j.id} value={j.id}>
                                    {j.title} {j.jobNumber ? `(#${j.jobNumber})` : ""}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {grouped.Unscheduled.length > 0 && (
                              <optgroup label="General Assigned Queue">
                                {grouped.Unscheduled.map((j) => (
                                  <option key={j.id} value={j.id}>
                                    {j.title} {j.jobNumber ? `(#${j.jobNumber})` : ""}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        );
                      })()}
                      <optgroup label="Headquarters & Branches">
                        {GENERAL_SITES.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  {/* Optional File Upload (Punch Out) */}
                  {punchType === "PUNCH_OUT" && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Proof of Work Attachment (Optional)
                      </label>
                      <label className="flex items-center gap-2 p-2.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer text-xs text-slate-600">
                        <UploadCloud size={16} className="text-slate-400" />
                        <span className="truncate">
                          {uploadFile ? uploadFile.name : "Attach photo proof or site sign-off"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  )}

                  {/* Geofence notice */}
                  <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                    <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                    <span>Device GPS coordinates will be verified against the radius set for this site.</span>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowConfirmModal(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      disabled={!selectedSiteId || status === "locating" || status === "saving"}
                      onClick={() => handleExecuteConfirmedPunch(false)}
                      className={`px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-md transition-all flex items-center gap-2 cursor-pointer ${
                        punchType === "PUNCH_IN"
                          ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-500/20"
                          : "bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 shadow-rose-500/20"
                      }`}
                    >
                      {punchType === "PUNCH_IN" ? (
                        <>
                          <Play size={13} className="fill-white" />
                          <span>Yes, Confirm Punch In</span>
                        </>
                      ) : (
                        <>
                          <Square size={13} className="fill-white" />
                          <span>Yes, Confirm Punch Out</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
