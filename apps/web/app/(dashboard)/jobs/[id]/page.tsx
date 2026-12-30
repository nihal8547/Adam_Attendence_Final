"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "../../../../lib/api";
import { getCurrentCoordinates, reverseGeocode, calculateDistanceMeters } from "../../../../lib/geolocation";
import { loadQrSetup, savedQrSetup } from "../../../../lib/attendanceQr";
import UserGuard from "../../../../components/UserGuard";
import dynamic from "next/dynamic";

const MapSelector = dynamic(() => import("../../../../components/MapSelector"), {
  ssr: false,
  loading: () => <div style={{ height: "338px", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center" }}>Loading Map...</div>
});

type ChecklistItem = {
  id: string;
  item: string;
  completed: boolean;
};

type Assignment = {
  user: { id: string; name: string; role: string };
};

type JobFile = {
  id: string;
  url?: string;
  fileUrl?: string;
  name?: string;
  mimeType?: string;
  fileType?: string;
  uploadedAt?: string;
  createdAt?: string;
};

type Job = {
  id: string;
  title: string;
  jobNumber: string | null;
  description: string;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  locationName: string | null;
  latitude: number | null;
  longitude: number | null;
  scopeComplete: boolean | null;
  scopePendingReason: string | null;
  assignments: Assignment[];
  checklists: ChecklistItem[];
  files: JobFile[];
};

const SCOPE_PENDING_REASONS: { value: string; label: string; color: string; bg: string }[] = [
  { value: "TECHNICALLY_PENDING",      label: "Technically Pending",         color: "#7c3aed", bg: "#ede9fe" },
  { value: "MATERIALS_PENDING",        label: "Materials Pending",            color: "#d97706", bg: "#fef3c7" },
  { value: "SITE_ACCESS_ISSUES",       label: "Site Access Issues",           color: "#dc2626", bg: "#fee2e2" },
  { value: "WORK_PENDING_EXTRA_HOURS", label: "Work Pending (Extra Hours)",   color: "#0369a1", bg: "#e0f2fe" },
];

function getScopeBadge(job: Job) {
  if (job.scopeComplete === true) {
    return { label: "Scope: Complete", color: "#15803d", bg: "#dcfce7", border: "#86efac" };
  }
  if (job.scopeComplete === false && job.scopePendingReason) {
    const reason = SCOPE_PENDING_REASONS.find(r => r.value === job.scopePendingReason);
    return {
      label: `Scope: ${reason?.label || job.scopePendingReason}`,
      color: reason?.color || "#92400e",
      bg: reason?.bg || "#fef3c7",
      border: "#fcd34d"
    };
  }
  return null;
}

export default function JobDetailsPage() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showStartConfirm, setShowStartConfirm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // Scope completion modal state
  const [showScopeModal, setShowScopeModal] = useState(false);
  const [scopeSelection, setScopeSelection] = useState<"complete" | "incomplete" | null>(null);
  const [scopePendingReason, setScopePendingReason] = useState("");
  const [scopeSubmitting, setScopeSubmitting] = useState(false);

  useEffect(() => {
    const fetchJob = async () => {
      try {
        const res = await api.get(`/jobs/${id}`);
        setJob(res.data);
      } catch (err) {
        console.error("Failed to fetch job", err);
      } finally {
        setLoading(false);
      }
    };
    fetchJob();
  }, [id]);

  const updateStatus = async (
    newStatus: string,
    extra?: {
      scopeComplete?: boolean;
      scopePendingReason?: string;
      startLatitude?: number;
      startLongitude?: number;
      startLocationText?: string;
      startNotes?: string;
    }
  ) => {
    if (!job) return;
    try {
      await api.patch(`/jobs/${id}/status`, { status: newStatus, ...extra });
      setJob({ ...job, status: newStatus, scopeComplete: extra?.scopeComplete ?? null, scopePendingReason: extra?.scopePendingReason ?? null });
    } catch (err) {
      console.error("Failed to update status", err);
      throw err;
    }
  };

  // Start Task pre-flight & modal state
  const [startFetchState, setStartFetchState] = useState<"idle" | "fetching" | "ready" | "error">("idle");
  const [startFetchError, setStartFetchError] = useState("");
  const [startLocationInfo, setStartLocationInfo] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    address: string;
    distanceMeters: number | null;
  } | null>(null);
  const [startAttendanceInfo, setStartAttendanceInfo] = useState<{
    alreadyPunchedIn: boolean;
    lastPunchSite: string | null;
    lastPunchTime: string | null;
    userName: string;
    userRole: string;
  } | null>(null);
  const [markAttendanceOnStart, setMarkAttendanceOnStart] = useState(true);
  // Employees who are marked by QR code cannot punch in from here.
  const [selfPunch, setSelfPunch] = useState(true);
  const [startNotes, setStartNotes] = useState("");
  const [isStartingTask, setIsStartingTask] = useState(false);
  const [startSuccessSummary, setStartSuccessSummary] = useState<{
    address: string;
    attendanceMarked: boolean;
    startedAt: string;
  } | null>(null);

  const fetchStartTaskContext = async () => {
    if (!job) return;
    setStartFetchState("fetching");
    setStartFetchError("");

    try {
      const [position, jobRes, attendanceRes] = await Promise.all([
        getCurrentCoordinates(),
        api.get(`/jobs/${id}`).catch(() => null),
        api.get("/attendance/me?limit=5").catch(() => null),
      ]);

      const latestJob: Job = jobRes?.data || job;
      if (jobRes?.data) {
        setJob(jobRes.data);
      }

      const address = await reverseGeocode(position.latitude, position.longitude);
      const distanceMeters =
        latestJob.latitude != null && latestJob.longitude != null
          ? calculateDistanceMeters(
              position.latitude,
              position.longitude,
              latestJob.latitude,
              latestJob.longitude
            )
          : null;

      setStartLocationInfo({
        lat: position.latitude,
        lng: position.longitude,
        accuracy: Math.round(position.accuracy || 0),
        address,
        distanceMeters,
      });

      let userName = "Field Operative";
      let userRole = "";
      if (typeof window !== "undefined") {
        try {
          const userStr = localStorage.getItem("user");
          if (userStr) {
            const parsed = JSON.parse(userStr);
            userName = parsed.name || parsed.email || userName;
            userRole = parsed.role || "";
          }
        } catch {
          // ignore
        }
      }

      const records = Array.isArray(attendanceRes?.data) ? attendanceRes.data : [];
      const latestPunch = records[0];
      const alreadyPunchedIn = latestPunch?.type === "PUNCH_IN";

      setStartAttendanceInfo({
        alreadyPunchedIn,
        lastPunchSite: latestPunch?.site || null,
        lastPunchTime: latestPunch?.punchedAt
          ? new Date(latestPunch.punchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : null,
        userName,
        userRole,
      });

      setStartFetchState("ready");
    } catch (err: any) {
      console.warn("Could not fetch start task details:", err);
      setStartFetchError(
        err?.message || "Location access and task details are required to start this task."
      );
      setStartFetchState("error");
    }
  };

  const handleStartTaskClick = async () => {
    setStartNotes("");
    const me = JSON.parse(localStorage.getItem("user") || "null");
    const canPunch =
      me?.role !== "EMPLOYEE" ||
      (await loadQrSetup(me.id).then((setup) => setup.selfPunch).catch(() => savedQrSetup(me.id)?.selfPunch ?? false));
    setSelfPunch(canPunch);
    setMarkAttendanceOnStart(canPunch);
    setShowStartConfirm(true);
    await fetchStartTaskContext();
  };

  const executeStartTask = async () => {
    if (!job || !startLocationInfo) return;

    setIsStartingTask(true);
    setStartFetchError("");
    const { lat: latitude, lng: longitude, address: locationText } = startLocationInfo;
    const nowIso = new Date().toISOString();

    try {
      if (markAttendanceOnStart) {
        const punchData = {
          type: "PUNCH_IN",
          latitude,
          longitude,
          site: job.title,
          siteId: job.id,
          locationText,
          timestamp: nowIso,
        };
        await api.post("/attendance/punch", punchData);

        if (typeof window !== "undefined") {
          try {
            const userStr = localStorage.getItem("user");
            const uId = userStr ? JSON.parse(userStr).id : "";
            if (uId) {
              localStorage.setItem(
                `adam_active_punch_${uId}`,
                JSON.stringify({
                  siteId: job.id,
                  siteName: job.title,
                  timestamp: punchData.timestamp,
                })
              );
            }
          } catch {
            // ignore
          }
        }
      }

      await updateStatus("IN_PROGRESS", {
        startLatitude: latitude,
        startLongitude: longitude,
        startLocationText: locationText,
        startNotes: startNotes.trim() || undefined,
      });

      setStartSuccessSummary({
        address: locationText,
        attendanceMarked: markAttendanceOnStart,
        startedAt: new Date(nowIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
      setShowStartConfirm(false);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 5000);
    } catch (err: any) {
      console.error("Failed to start task / mark attendance", err);
      setStartFetchError(
        err?.response?.data?.error ||
          "Failed to start task or record attendance. Please try again."
      );
    } finally {
      setIsStartingTask(false);
    }
  };

  const handleScopeSubmit = async () => {
    if (!scopeSelection) return;
    if (scopeSelection === "incomplete" && !scopePendingReason) {
      alert("Please select a reason for incomplete scope.");
      return;
    }

    setScopeSubmitting(true);
    try {
      if (scopeSelection === "complete") {
        await updateStatus("COMPLETED", { scopeComplete: true });
      } else {
        await updateStatus("RESOLVED", { scopeComplete: false, scopePendingReason });
      }
      setShowScopeModal(false);
      setScopeSelection(null);
      setScopePendingReason("");
    } finally {
      setScopeSubmitting(false);
    }
  };

  const toggleChecklist = async (itemId: string, currentStatus: boolean) => {
    if (!job) return;
    try {
      await api.patch(`/checklists/${itemId}`, { isCompleted: !currentStatus });
      setJob({
        ...job,
        checklists: job.checklists.map(c => 
          c.id === itemId ? { ...c, completed: !currentStatus } : c
        )
      });
    } catch (err) {
      console.error("Failed to toggle checklist", err);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !job) return;

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await api.post(`/jobs/${job.id}/files`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setJob({ ...job, files: [...(job.files || []), res.data] });
    } catch (err) {
      console.error("Failed to upload file", err);
      alert("Failed to upload file");
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center" }}>Loading job details...</div>;
  }

  if (!job) {
    return <div style={{ padding: "40px", textAlign: "center" }}>Job not found</div>;
  }

  const scopeBadge = getScopeBadge(job);
  const isJobDone = job.status === "COMPLETED" || job.status === "RESOLVED";

  return (
    <UserGuard allowedRoles={["EMPLOYEE", "DRIVER", "SUPERVISOR", "ADMIN"]}>
      <div>
        <div className="page-head">
      <div>
        <span className="eyebrow">Jobs</span>
        <h1>Job Details</h1>
        <p className="muted">Manage and execute field task requirements.</p>
      </div>
      <button className="primary-btn" onClick={() => router.back()}>Back</button>
    </div>
    
    <div className="detail-grid">
      <div>
        <div className="panel" style={{ borderTop: `4px solid ${job.priority === 'URGENT' ? '#dc2626' : '#ca8a04'}` }}>
          <div className="panel-head">
            <h3>{job.title}</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span className={`status ${job.status === 'COMPLETED' ? 'green' : job.status === 'RESOLVED' ? 'orange' : job.status === 'IN_PROGRESS' ? 'blue' : 'orange'}`}>
                {job.status.replace('_', ' ')}
              </span>
              {scopeBadge && (
                <span style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  padding: "3px 10px",
                  borderRadius: "20px",
                  color: scopeBadge.color,
                  background: scopeBadge.bg,
                  border: `1px solid ${scopeBadge.border}`,
                  whiteSpace: "nowrap"
                }}>
                  {scopeBadge.label}
                </span>
              )}
            </div>
          </div>
          <div style={{ marginTop: "10px", color: "#64748b", display: "flex", flexDirection: "column", gap: "8px" }}>
            <p>
              {job.jobNumber ? `Job #${job.jobNumber}` : 'No Job Number'} 
              {job.locationName && ` · Location: ${job.locationName}`}
              {job.latitude && job.longitude && ` (${job.latitude}, ${job.longitude})`}
            </p>
            <div style={{ display: "flex", gap: "16px", color: "#334155", flexWrap: "wrap" }}>
              <div>
                <strong>Start Date:</strong> {job.startDate ? new Date(job.startDate).toLocaleDateString('en-GB') : 'Not set'}
              </div>
              <div>
                <strong>Due Date:</strong> {job.dueDate ? new Date(job.dueDate).toLocaleDateString('en-GB') : 'Not set'}
              </div>
              <div>
                <strong>Priority:</strong> <span style={{ color: job.priority === 'URGENT' ? '#dc2626' : job.priority === 'HIGH' ? '#ea580c' : job.priority === 'MEDIUM' ? '#eab308' : '#16a34a', fontWeight: 700 }}>{job.priority}</span>
              </div>
            </div>
          </div>
          
          <div style={{ marginTop: 20, marginBottom: 20, background: "#f8fafc", padding: 15, borderRadius: 8 }}>
            <h4 style={{ color: "#334155" }}>Description</h4>
            <p style={{ marginTop: 10, whiteSpace: "pre-wrap", color: "#475569" }}>{job.description}</p>
          </div>

          {job.latitude && job.longitude && (
            <div style={{ marginBottom: 25 }}>
              <h4 style={{ marginBottom: 10, color: "#334155" }}>Map Location</h4>
              <MapSelector onLocationSelect={() => {}} externalCenter={[job.latitude, job.longitude]} />
            </div>
          )}

          <div className="form-actions" style={{ justifyContent: "flex-start", flexWrap: "wrap", gap: "10px" }}>
            {job.status === 'ASSIGNED' || job.status === 'PENDING' ? (
              <button className="primary-btn" onClick={handleStartTaskClick}>Start Task</button>
            ) : job.status === 'IN_PROGRESS' ? (
              <button className="primary-btn" style={{ background: '#16a34a' }} onClick={() => {
                setScopeSelection(null);
                setScopePendingReason("");
                setShowScopeModal(true);
              }}>Mark Completed</button>
            ) : (
              <span style={{ color: '#16a34a', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                Job Completed
              </span>
            )}
            
            <label className="secondary-btn" style={{ cursor: 'pointer', display: 'inline-block' }}>
              {uploading ? 'Uploading...' : 'Upload Image'}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileUpload} disabled={uploading} />
            </label>
          </div>
        </div>
        
        {job.checklists && job.checklists.length > 0 && (
          <div className="panel">
            <h3>Checklist</h3>
            <div style={{ marginTop: 15, display: "flex", flexDirection: "column", gap: 10 }}>
              {job.checklists.map(cItem => (
                <label key={cItem.id} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", padding: "10px", background: "#f8fafc", borderRadius: 6 }}>
                  <input 
                    type="checkbox" 
                    checked={cItem.completed} 
                    onChange={() => toggleChecklist(cItem.id, cItem.completed)}
                    disabled={isJobDone}
                    style={{ width: 18, height: 18 }}
                  />
                  <span style={{ textDecoration: cItem.completed ? 'line-through' : 'none', color: cItem.completed ? '#94a3b8' : '#334155' }}>
                    {cItem.item}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
      
      <aside>
        <div className="panel">
          <h3>Team</h3>
          {job.assignments.length === 0 ? (
            <p className="muted">No one assigned yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 15 }}>
              {job.assignments.map(a => (
                <p key={a.user.id}>
                  <b>{a.user.role}:</b> {a.user.name}
                </p>
              ))}
            </div>
          )}
        </div>
        <div className="panel">
          <h3>Files</h3>
          {!job.files || job.files.length === 0 ? (
            <p className="muted" style={{ marginBottom: 15 }}>No files uploaded.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 15 }}>
              {job.files.map((f) => {
                const fileUrl = f.url || f.fileUrl || "";
                const fileName = f.name || fileUrl.split("/").pop()?.split("-").pop() || "Attachment";
                const baseUrl = api.defaults.baseURL?.replace("/api", "") ?? "";
                return (
                  <a
                    key={f.id}
                    href={`${baseUrl}${fileUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "10px",
                      background: "#f1f5f9",
                      borderRadius: 6,
                      textDecoration: "none",
                      color: "#334155",
                    }}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                    </svg>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {fileName}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
          
          <label className="secondary-btn full" style={{ cursor: 'pointer', display: 'block', textAlign: 'center' }}>
            {uploading ? 'Uploading...' : 'Upload File'}
            <input type="file" style={{ display: 'none' }} onChange={handleFileUpload} disabled={uploading} />
          </label>
        </div>
      </aside>
    </div>

    {/* ─── Start Task Confirm Modal ─── */}
    {showStartConfirm && (
      <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(4px)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 9999, padding: "16px" }}>
        <div style={{ backgroundColor: "#fff", padding: "24px", borderRadius: "16px", width: "520px", maxWidth: "100%", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.06)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
            <h2 style={{ margin: 0, fontSize: "19px", color: "#0f172a", display: "flex", alignItems: "center", gap: "10px", fontWeight: 700 }}>
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "36px", height: "36px", background: "#ede9fe", borderRadius: "8px", color: "#7c3aed" }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              </span>
              Start Task &amp; Verify Details
            </h2>
            <button
              onClick={() => !isStartingTask && setShowStartConfirm(false)}
              disabled={isStartingTask}
              style={{ background: "none", border: "none", fontSize: "22px", cursor: isStartingTask ? "not-allowed" : "pointer", color: "#94a3b8", lineHeight: 1 }}
            >
              &times;
            </button>
          </div>

          {startFetchState === "fetching" && (
            <div style={{ padding: "28px 16px", textAlign: "center", background: "#f8fafc", borderRadius: "12px", border: "1px solid #e2e8f0", marginBottom: "18px" }}>
              <div style={{ width: "34px", height: "34px", border: "3px solid #e2e8f0", borderTopColor: "#7c3aed", borderRadius: "50%", margin: "0 auto 14px", animation: "spin 0.8s linear infinite" }} />
              <div style={{ fontWeight: 600, color: "#0f172a", fontSize: "15px", marginBottom: "6px" }}>
                Fetching Live Location &amp; Task Details...
              </div>
              <div style={{ fontSize: "13px", color: "#64748b", lineHeight: "1.6" }}>
                Acquiring GPS coordinates, resolving address, and checking attendance status.
              </div>
            </div>
          )}

          {startFetchState === "error" && (
            <div style={{ padding: "16px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "12px", marginBottom: "18px" }}>
              <div style={{ fontWeight: 700, color: "#991b1b", fontSize: "14px", marginBottom: "6px" }}>
                Unable to Verify Location or Details
              </div>
              <p style={{ margin: 0, fontSize: "13px", color: "#b91c1c", lineHeight: "1.5" }}>
                {startFetchError}
              </p>
              <button
                type="button"
                onClick={fetchStartTaskContext}
                style={{ marginTop: "12px", padding: "8px 14px", borderRadius: "8px", border: "1px solid #fca5a5", background: "#fff", color: "#991b1b", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
              >
                Retry Fetch
              </button>
            </div>
          )}

          {startFetchState === "ready" && startLocationInfo && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "18px" }}>
              {startFetchError && (
                <div style={{ padding: "10px 12px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#b91c1c", fontSize: "13px", fontWeight: 500 }}>
                  {startFetchError}
                </div>
              )}

              {/* Live Location Card */}
              <div style={{ padding: "14px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#475569" }}>
                    Live GPS Location
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {startLocationInfo.distanceMeters !== null && (
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "3px 8px",
                          borderRadius: "999px",
                          background: startLocationInfo.distanceMeters <= 200 ? "#dcfce7" : startLocationInfo.distanceMeters <= 1000 ? "#fef3c7" : "#fee2e2",
                          color: startLocationInfo.distanceMeters <= 200 ? "#15803d" : startLocationInfo.distanceMeters <= 1000 ? "#92400e" : "#b91c1c",
                        }}
                      >
                        {startLocationInfo.distanceMeters <= 200
                          ? `On Site (${startLocationInfo.distanceMeters}m)`
                          : startLocationInfo.distanceMeters <= 1000
                            ? `${startLocationInfo.distanceMeters}m from site`
                            : `${(startLocationInfo.distanceMeters / 1000).toFixed(2)} km from site`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={fetchStartTaskContext}
                      disabled={isStartingTask}
                      style={{ fontSize: "11px", fontWeight: 600, color: "#4f46e5", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                    >
                      Refresh
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: "14px", fontWeight: 600, color: "#0f172a", marginBottom: "4px" }}>
                  {startLocationInfo.address}
                </div>
                <div style={{ fontSize: "12px", color: "#64748b" }}>
                  Coords: {startLocationInfo.lat.toFixed(5)}, {startLocationInfo.lng.toFixed(5)} &middot; Accuracy: &plusmn;{startLocationInfo.accuracy}m
                </div>
                {startLocationInfo.distanceMeters !== null && startLocationInfo.distanceMeters > 1000 && (
                  <div style={{ marginTop: "8px", padding: "8px 10px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", fontSize: "12px", color: "#92400e" }}>
                    You are outside the expected site radius ({job.locationName || "job coordinates"}). Your actual GPS location will be recorded.
                  </div>
                )}
              </div>

              {/* Job & Team Summary Card */}
              <div style={{ padding: "14px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#475569", marginBottom: "8px" }}>
                  Task Details
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: "13px", color: "#334155" }}>
                  <div><strong>Job:</strong> {job.jobNumber ? `#${job.jobNumber}` : job.title}</div>
                  <div><strong>Priority:</strong> {job.priority}</div>
                  <div><strong>Site:</strong> {job.locationName || "Not specified"}</div>
                  <div><strong>Checklist:</strong> {job.checklists?.length || 0} item(s)</div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <strong>Assigned:</strong>{" "}
                    {job.assignments?.length
                      ? job.assignments.map((a) => a.user.name).join(", ")
                      : "Unassigned"}
                  </div>
                </div>
              </div>

              {/* Attendance Marking Card */}
              <div style={{ padding: "14px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#166534" }}>
                    Attendance Marking
                  </span>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#15803d" }}>
                    {startAttendanceInfo?.userName}
                    {startAttendanceInfo?.userRole ? ` (${startAttendanceInfo.userRole})` : ""}
                  </span>
                </div>
                {startAttendanceInfo?.alreadyPunchedIn && (
                  <div style={{ fontSize: "12px", color: "#166534", marginBottom: "8px" }}>
                    Note: Already punched in at <strong>{startAttendanceInfo.lastPunchSite || "previous site"}</strong> ({startAttendanceInfo.lastPunchTime}).
                  </div>
                )}
                {selfPunch ? <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600, color: "#14532d", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={markAttendanceOnStart}
                    onChange={(e) => setMarkAttendanceOnStart(e.target.checked)}
                    disabled={isStartingTask}
                    style={{ width: "16px", height: "16px", accentColor: "#16a34a" }}
                  />
                  Mark Attendance (Punch In) at this GPS location
                </label> : (
                  <div style={{ fontSize: "13px", color: "#14532d" }}>
                    Starting the task does not punch you in. Show your QR code to your driver or supervisor.
                  </div>
                )}
              </div>

              {/* Optional Pre-Start Notes */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                  Pre-Start Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  value={startNotes}
                  onChange={(e) => setStartNotes(e.target.value)}
                  disabled={isStartingTask}
                  placeholder="Add site arrival or access notes..."
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", resize: "vertical", boxSizing: "border-box" }}
                />
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
            <button
              onClick={() => setShowStartConfirm(false)}
              disabled={isStartingTask}
              style={{ padding: "10px 20px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#fff", color: "#475569", fontWeight: 600, cursor: isStartingTask ? "not-allowed" : "pointer", transition: "all 0.2s" }}
            >
              Cancel
            </button>
            <button
              onClick={executeStartTask}
              disabled={startFetchState !== "ready" || isStartingTask}
              className="primary-btn"
              style={{
                padding: "10px 24px",
                borderRadius: "8px",
                border: "none",
                opacity: startFetchState !== "ready" || isStartingTask ? 0.6 : 1,
                cursor: startFetchState !== "ready" || isStartingTask ? "not-allowed" : "pointer",
              }}
            >
              {isStartingTask ? "Starting Task..." : "Confirm & Start Task"}
            </button>
          </div>
        </div>
      </div>
    )}

    {/* ─── Scope Completion Modal ─── */}
    {showScopeModal && (
      <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(5px)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 9999, padding: "16px" }}>
        <div style={{ backgroundColor: "#fff", borderRadius: "20px", width: "480px", maxWidth: "100%", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.3)" }}>
          
          {/* Header */}
          <div style={{ padding: "22px 26px 18px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "38px", height: "38px", background: "#dcfce7", borderRadius: "10px", color: "#15803d" }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </span>
              <div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#0f172a" }}>Mark Job Complete</h2>
                <p style={{ margin: 0, fontSize: "12px", color: "#94a3b8", marginTop: "2px" }}>{job.title}</p>
              </div>
            </div>
            <button onClick={() => setShowScopeModal(false)} style={{ background: "none", border: "none", fontSize: "22px", cursor: "pointer", color: "#94a3b8", lineHeight: 1 }}>&times;</button>
          </div>

          {/* Body */}
          <div style={{ padding: "24px 26px" }}>
            <p style={{ fontSize: "14px", fontWeight: 600, color: "#334155", marginBottom: "14px" }}>
              Is the scope of work fully complete?
            </p>

            {/* Scope Selection Cards */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "20px" }}>
              
              {/* YES - Scope Complete */}
              <div
                onClick={() => { setScopeSelection("complete"); setScopePendingReason(""); }}
                style={{
                  display: "flex", alignItems: "center", gap: "14px",
                  padding: "14px 16px", borderRadius: "12px", cursor: "pointer",
                  border: scopeSelection === "complete" ? "2px solid #16a34a" : "2px solid #e2e8f0",
                  background: scopeSelection === "complete" ? "#f0fdf4" : "#fafafa",
                  transition: "all 0.15s ease"
                }}
              >
                <span style={{
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  width: "32px", height: "32px", borderRadius: "50%", flexShrink: 0,
                  background: scopeSelection === "complete" ? "#16a34a" : "#e2e8f0",
                  color: scopeSelection === "complete" ? "#fff" : "#64748b",
                  transition: "all 0.15s ease"
                }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: "14px", color: scopeSelection === "complete" ? "#15803d" : "#334155" }}>
                    Yes — Scope Complete
                  </div>
                  <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                    All work has been fully finished as planned
                  </div>
                </div>
              </div>

              {/* NO - Scope Incomplete */}
              <div
                onClick={() => setScopeSelection("incomplete")}
                style={{
                  display: "flex", alignItems: "center", gap: "14px",
                  padding: "14px 16px", borderRadius: "12px", cursor: "pointer",
                  border: scopeSelection === "incomplete" ? "2px solid #dc2626" : "2px solid #e2e8f0",
                  background: scopeSelection === "incomplete" ? "#fff7f7" : "#fafafa",
                  transition: "all 0.15s ease"
                }}
              >
                <span style={{
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  width: "32px", height: "32px", borderRadius: "50%", flexShrink: 0,
                  background: scopeSelection === "incomplete" ? "#dc2626" : "#e2e8f0",
                  color: scopeSelection === "incomplete" ? "#fff" : "#64748b",
                  transition: "all 0.15s ease"
                }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: "14px", color: scopeSelection === "incomplete" ? "#dc2626" : "#334155" }}>
                    No — Scope Incomplete
                  </div>
                  <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                    Work is pending for a specific reason
                  </div>
                </div>
              </div>
            </div>

            {/* Reason selector — only shown when "incomplete" is selected */}
            {scopeSelection === "incomplete" && (
              <div style={{ marginBottom: "20px", animation: "fadeIn 0.2s ease" }}>
                <style dangerouslySetInnerHTML={{__html: `@keyframes fadeIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }`}} />
                <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "8px", display: "block" }}>
                  Select Pending Reason <span style={{ color: "#dc2626" }}>*</span>
                </label>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {SCOPE_PENDING_REASONS.map(r => (
                    <div
                      key={r.value}
                      onClick={() => setScopePendingReason(r.value)}
                      style={{
                        display: "flex", alignItems: "center", gap: "10px",
                        padding: "11px 14px", borderRadius: "9px", cursor: "pointer",
                        border: scopePendingReason === r.value ? `2px solid ${r.color}` : "2px solid #e2e8f0",
                        background: scopePendingReason === r.value ? r.bg : "#fff",
                        transition: "all 0.12s ease"
                      }}
                    >
                      <span style={{
                        width: "16px", height: "16px", borderRadius: "50%", flexShrink: 0,
                        border: `2px solid ${scopePendingReason === r.value ? r.color : "#cbd5e1"}`,
                        background: scopePendingReason === r.value ? r.color : "transparent",
                        display: "inline-block", transition: "all 0.12s ease"
                      }} />
                      <span style={{ fontSize: "13px", fontWeight: 600, color: scopePendingReason === r.value ? r.color : "#334155" }}>
                        {r.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Info note */}
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px 14px", fontSize: "12px", color: "#64748b", marginBottom: "20px", lineHeight: "1.6" }}>
              <strong style={{ color: "#334155" }}>Note:</strong>{" "}
              {scopeSelection === "complete"
                ? "Job will be marked as COMPLETED and the scope recorded as complete."
                : scopeSelection === "incomplete"
                ? "Job will be marked as RESOLVED with the selected pending reason. Admin can review and re-open if needed."
                : "Select an option above to proceed."}
            </div>

            {/* Actions */}
            <div style={{ display: "flex", gap: "12px" }}>
              <button
                onClick={() => setShowScopeModal(false)}
                style={{ flex: 1, padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", background: "#fff", color: "#475569", fontWeight: 600, cursor: "pointer", fontSize: "14px" }}
              >
                Cancel
              </button>
              <button
                onClick={handleScopeSubmit}
                disabled={!scopeSelection || (scopeSelection === "incomplete" && !scopePendingReason) || scopeSubmitting}
                style={{
                  flex: 1, padding: "12px", borderRadius: "10px", border: "none",
                  fontWeight: 700, fontSize: "14px", cursor: (!scopeSelection || (scopeSelection === "incomplete" && !scopePendingReason) || scopeSubmitting) ? "not-allowed" : "pointer",
                  color: "#fff",
                  background: scopeSubmitting ? "#94a3b8"
                    : scopeSelection === "complete" ? "linear-gradient(135deg, #16a34a 0%, #15803d 100%)"
                    : scopeSelection === "incomplete" ? "linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)"
                    : "#cbd5e1",
                  opacity: (!scopeSelection || (scopeSelection === "incomplete" && !scopePendingReason)) ? 0.6 : 1,
                  transition: "all 0.15s ease"
                }}
              >
                {scopeSubmitting ? "Saving..." : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* ─── Start Task Success Toast ─── */}
    {showSuccess && (
      <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(15, 23, 42, 0.4)", backdropFilter: "blur(2px)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 9999 }}>
        <div style={{ backgroundColor: "#fff", padding: "40px", borderRadius: "20px", width: "400px", maxWidth: "90%", boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)", textAlign: "center", animation: "popIn 0.3s ease-out" }}>
          <div style={{ width: "80px", height: "80px", background: "#dcfce7", color: "#16a34a", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h2 style={{ marginBottom: "10px", fontSize: "22px", color: "#0f172a", fontWeight: 700 }}>
            Success!
          </h2>
          <p style={{ color: "#475569", marginBottom: "24px", lineHeight: "1.6", fontSize: "15px" }}>
            {startSuccessSummary?.attendanceMarked
              ? "Task started and Attendance marked (Punched In) successfully!"
              : "Task started successfully!"}
            {startSuccessSummary && (
              <span style={{ display: "block", marginTop: "10px", fontSize: "13px", color: "#64748b" }}>
                Location: <strong>{startSuccessSummary.address}</strong> ({startSuccessSummary.startedAt})
              </span>
            )}
          </p>
          <button 
            onClick={() => setShowSuccess(false)}
            className="primary-btn"
            style={{ padding: "12px 30px", borderRadius: "10px", width: "100%", fontSize: "16px", border: "none" }}
          >
            Awesome
          </button>
        </div>
      </div>
    )}

  </div>
  </UserGuard>
  );
}
