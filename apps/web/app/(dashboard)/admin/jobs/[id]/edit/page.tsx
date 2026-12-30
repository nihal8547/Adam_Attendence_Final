"use client";
import { useState, useEffect, useCallback, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import api from "../../../../../../lib/api";
import LocationAutocomplete from "../../../../../../components/LocationAutocomplete";
import UserGuard from "../../../../../../components/UserGuard";

const MapSelector = dynamic(() => import("../../../../../../components/MapSelector"), {
  ssr: false,
  loading: () => <div style={{ height: "338px", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center" }}>Loading Map...</div>
});

export default function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id } = use(params);
  const [loading, setLoading] = useState(false);
  const [isFetchingJob, setIsFetchingJob] = useState(true);
  const [users, setUsers] = useState<any[]>([]);
  const [isFetchingUsers, setIsFetchingUsers] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [mapCenter, setMapCenter] = useState<[number, number] | null>(null);
  const [formData, setFormData] = useState({
    jobNumber: "",
    title: "",
    description: "",
    priority: "MEDIUM",
    startDate: "",
    dueDate: "",
    locationName: "",
    latitude: "",
    longitude: "",
    radiusMeters: "1000",
    assignedUserIds: [] as string[]
  });

  useEffect(() => {
    // Fetch users
    api.get(`/users?_t=${Date.now()}`)
      .then(res => {
        setUsers(Array.isArray(res.data) ? res.data : []);
        setIsFetchingUsers(false);
      })
      .catch(err => {
        console.error(err);
        setFetchError("Could not connect to server");
        setIsFetchingUsers(false);
      });

    // Fetch job details
    api.get(`/jobs/${id}?_t=${Date.now()}`)
      .then(res => {
        const job = res.data;
        const formatForInput = (isoDate: string | null) => {
          if (!isoDate) return "";
          // Return YYYY-MM-DDThh:mm format expected by datetime-local
          return new Date(isoDate).toISOString().slice(0, 16);
        };

        setFormData({
          jobNumber: job.jobNumber || "",
          title: job.title || "",
          description: job.description || "",
          priority: job.priority || "MEDIUM",
          startDate: formatForInput(job.startDate),
          dueDate: formatForInput(job.dueDate),
          locationName: job.locationName || "",
          latitude: job.latitude ? job.latitude.toString() : "",
          longitude: job.longitude ? job.longitude.toString() : "",
          radiusMeters: String(job.radiusMeters ?? 1000),
          assignedUserIds: job.assignments?.map((a: any) => a.user.id) || []
        });

        if (job.latitude && job.longitude) {
          setMapCenter([job.latitude, job.longitude]);
        }
        setIsFetchingJob(false);
      })
      .catch(err => {
        console.error(err);
        alert("Failed to load job details");
        setIsFetchingJob(false);
      });
  }, [id]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleLocationSelect = useCallback((lat: number, lng: number) => {
    setFormData(prev => ({ ...prev, latitude: lat.toString(), longitude: lng.toString() }));
  }, []);

  const handleUserToggle = (userId: string) => {
    setFormData(prev => {
      const isSelected = prev.assignedUserIds.includes(userId);
      if (isSelected) {
        return { ...prev, assignedUserIds: prev.assignedUserIds.filter(id => id !== userId) };
      } else {
        return { ...prev, assignedUserIds: [...prev.assignedUserIds, userId] };
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload: any = { ...formData };
      if (!payload.startDate) delete payload.startDate;
      else payload.startDate = new Date(payload.startDate).toISOString();

      if (!payload.dueDate) delete payload.dueDate;
      else payload.dueDate = new Date(payload.dueDate).toISOString();
      if (!payload.locationName) delete payload.locationName;
      if (!payload.jobNumber) delete payload.jobNumber;
      
      if (payload.latitude) payload.latitude = parseFloat(payload.latitude);
      else delete payload.latitude;
      
      if (payload.longitude) payload.longitude = parseFloat(payload.longitude);
      else delete payload.longitude;

      payload.radiusMeters = Number(payload.radiusMeters);

      await api.put(`/jobs/${id}`, payload);
      router.push("/admin/jobs");
      router.refresh();
    } catch (err: any) {
      alert(err.response?.data?.error || err.message);
      setLoading(false);
    }
  };

  if (isFetchingJob) {
    return <div style={{ padding: 40, textAlign: "center" }}>Loading Job Details...</div>;
  }

  return (
    <UserGuard allowedRoles={["ADMIN", "SUPERVISOR"]}>
      <div>
        <div className="page-head">
          <div>
            <span className="eyebrow">Jobs</span>
            <h1>Edit Job</h1>
            <p className="muted">Update details and assignments for this job.</p>
          </div>
          <Link className="secondary-btn" href="/admin/jobs">Cancel</Link>
        </div>

        <div className="panel" style={{ maxWidth: "900px", margin: "0 auto", padding: "27px" }}>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "27px" }}>
            
            <div className="form-grid-2-custom">
              <div className="field">
                <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>Job Number <span style={{color: "red"}}>*</span></label>
                <input 
                  type="text" 
                  name="jobNumber" 
                  required
                  value={formData.jobNumber}
                  onChange={handleChange}
                  placeholder="e.g. AD-2405"
                  style={{ width: "100%", padding: "14px", borderRadius: "9px", border: "1px solid #cbd5e1" }}
                />
              </div>

              <div className="field">
                <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>Job Name <span style={{color: "red"}}>*</span></label>
                <input 
                  type="text" 
                  name="title" 
                  required
                  value={formData.title}
                  onChange={handleChange}
                  placeholder="e.g. HVAC Maintenance"
                  style={{ width: "100%", padding: "14px", borderRadius: "9px", border: "1px solid #cbd5e1" }}
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>Priority</label>
                <select 
                  name="priority" 
                  value={formData.priority}
                  onChange={handleChange}
                  style={{ width: "100%", padding: "14px", borderRadius: "9px", border: "1px solid #cbd5e1", backgroundColor: "#fff" }}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>

              <div className="field">
                <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>Start Date & Time</label>
                <input 
                  type="datetime-local" 
                  name="startDate" 
                  value={formData.startDate}
                  onChange={handleChange}
                  style={{ width: "100%", padding: "14px", borderRadius: "9px", border: "1px solid #cbd5e1" }}
                />
              </div>

              <div className="field">
                <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>Due Date & Time</label>
                <input 
                  type="datetime-local" 
                  name="dueDate" 
                  value={formData.dueDate}
                  onChange={handleChange}
                  style={{ width: "100%", padding: "14px", borderRadius: "9px", border: "1px solid #cbd5e1" }}
                />
              </div>
            </div>

            <div className="field">
              <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>Description <span style={{color: "red"}}>*</span></label>
              <textarea 
                name="description" 
                required
                value={formData.description}
                onChange={handleChange}
                placeholder="Job details, instructions, etc."
                rows={4}
                style={{ width: "100%", padding: "14px", borderRadius: "9px", border: "1px solid #cbd5e1", resize: "vertical" }}
              />
            </div>

            <div className="field">
              <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>Assign To (Multiple)</label>
              <div style={{ display: "flex", flexDirection: "column", gap: "9px", padding: "14px", border: "1px solid #cbd5e1", borderRadius: "9px", maxHeight: "225px", overflowY: "auto", background: "#f8fafc" }}>
                <input 
                  type="text" 
                  placeholder="Search users by name or role..." 
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  style={{ width: "100%", padding: "9px", borderRadius: "7px", border: "1px solid #cbd5e1", marginBottom: "5px", fontSize: "16px" }}
                />
                {isFetchingUsers && <span style={{ color: "#64748b", fontSize: "16px" }}>Loading users...</span>}
                {fetchError && <span style={{ color: "red", fontSize: "16px" }}>{fetchError} (Check API Server)</span>}
                {!isFetchingUsers && !fetchError && users.length === 0 && <span style={{ color: "#64748b", fontSize: "16px" }}>No users found in database.</span>}
                {users
                  .filter(u => u.name.toLowerCase().includes(userSearch.toLowerCase()) || u.role.toLowerCase().includes(userSearch.toLowerCase()))
                  .map(u => (
                  <label key={u.id} style={{ display: "flex", alignItems: "center", gap: "9px", cursor: "pointer", fontSize: "16px", color: "#334155" }}>
                    <input 
                      type="checkbox" 
                      checked={formData.assignedUserIds.includes(u.id)}
                      onChange={() => handleUserToggle(u.id)}
                      style={{ width: "18px", height: "18px" }}
                    />
                    {u.name} <span style={{ color: "#94a3b8" }}>({u.role})</span>
                  </label>
                ))}
                {!isFetchingUsers && !fetchError && users.length > 0 && users.filter(u => u.name.toLowerCase().includes(userSearch.toLowerCase()) || u.role.toLowerCase().includes(userSearch.toLowerCase())).length === 0 && (
                  <span style={{ color: "#64748b", fontSize: "16px", marginTop: "5px" }}>No users match your search.</span>
                )}
              </div>
            </div>

            <div className="field">
              <label style={{ fontSize: "16px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "9px" }}>
                Search & Update Location <span style={{ color: "red" }}>*</span>
              </label>
              <div style={{ marginBottom: "12px" }}>
                <LocationAutocomplete 
                  initialValue={formData.locationName}
                  onSelect={(name, lat, lng) => {
                    setFormData(prev => ({
                      ...prev,
                      locationName: name,
                      latitude: lat.toString(),
                      longitude: lng.toString()
                    }));
                    setMapCenter([lat, lng]);
                  }}
                  placeholder="Search Qatar location (e.g. West Bay, Lusail, Industrial Area, Doha)..."
                />
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label style={{ fontSize: "13px", fontWeight: 500, color: "#64748b", display: "block", marginBottom: "4px" }}>
                  Location Label / Custom Name
                </label>
                <input 
                  type="text" 
                  name="locationName"
                  required
                  value={formData.locationName}
                  onChange={handleChange}
                  placeholder="e.g. Project Site A / Tower 3 Floor 5"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 500, color: "#64748b", display: "block", marginBottom: "4px" }}>Latitude (GPS)</label>
                  <input 
                    type="number" 
                    step="any" 
                    name="latitude" 
                    value={formData.latitude} 
                    onChange={handleChange} 
                    placeholder="e.g. 25.2854" 
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "13px" }} 
                  />
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 500, color: "#64748b", display: "block", marginBottom: "4px" }}>Longitude (GPS)</label>
                  <input 
                    type="number" 
                    step="any" 
                    name="longitude" 
                    value={formData.longitude} 
                    onChange={handleChange} 
                    placeholder="e.g. 51.5310" 
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "13px" }} 
                  />
                </div>
                <div>
                  <label htmlFor="radiusMeters" style={{ fontSize: "12px", fontWeight: 500, color: "#64748b", display: "block", marginBottom: "4px" }}>Attendance Radius (metres)</label>
                  <input 
                    type="number" 
                    id="radiusMeters"
                    name="radiusMeters" 
                    required
                    min={30}
                    max={5000}
                    step={1}
                    value={formData.radiusMeters} 
                    onChange={handleChange} 
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "13px" }} 
                  />
                </div>
              </div>
              
              <label style={{ fontSize: "14px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "6px" }}>
                Pin Location on Map
              </label>
              <MapSelector onLocationSelect={handleLocationSelect} externalCenter={mapCenter} radius={Number(formData.radiusMeters) || 0} />
              <div style={{ marginTop: "9px", fontSize: "13px", color: "#64748b" }}>
                {formData.latitude && formData.longitude 
                  ? `Selected GPS Coordinates: ${formData.latitude}, ${formData.longitude}` 
                  : "Click anywhere on the map above or search a location to set pin coordinates."}
              </div>
            </div>

            <div className="form-actions" style={{ marginTop: "12px", justifyContent: "flex-end", display: "flex", gap: "14px" }}>
              <Link href="/admin/jobs" className="secondary-btn" style={{ padding: "14px 28px", fontSize: "18px" }}>Cancel</Link>
              <button 
                type="submit" 
                className="primary-btn"
                disabled={loading}
                style={{ padding: "14px 28px", fontSize: "18px" }}
              >
                {loading ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </UserGuard>
  );
}
