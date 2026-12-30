"use client";

import Link from "next/link";
import React, { useState, useEffect, useMemo } from "react";
import api from "../../../../lib/api";
import { getCurrentCoordinates } from "../../../../lib/geolocation";
import UserGuard from "../../../../components/UserGuard";
import { useAuth } from "../../../../providers/AuthProvider";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { Card } from "../../../../components/ui/Card";
import { Badge } from "../../../../components/ui/Badge";
import { Button } from "../../../../components/ui/Button";
import {
  Plus,
  Search,
  MapPin,
  Calendar,
  Clock,
  ExternalLink,
  Check,
  Play,
  Edit2,
  Info,
  X,
  User as UserIcon,
} from "lucide-react";

type Assignment = {
  user: { id: string; name: string; role?: string };
};

type Job = {
  id: string;
  title: string;
  jobNumber: string | null;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  locationName: string | null;
  latitude: number | null;
  longitude: number | null;
  assignments: Assignment[];
  createdAt: string;
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("All");

  // Search & Filter State
  const [locationQuery, setLocationQuery] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const res = await api.get("/jobs");
        setJobs(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error("Failed to fetch jobs", err);
      } finally {
        setLoading(false);
      }
    };
    fetchJobs();
  }, []);

  const uniqueLocations = useMemo(() => {
    const locSet = new Set<string>();
    jobs.forEach((j) => {
      if (j.locationName && j.locationName.trim()) {
        const primary = j.locationName.split(",")[0].trim();
        if (primary) locSet.add(primary);
      }
    });
    return Array.from(locSet).slice(0, 8);
  }, [jobs]);

  const handleResolve = async (jobId: string) => {
    if (window.confirm("Mark this job as completed?")) {
      try {
        await api.put(`/jobs/${jobId}`, { status: "COMPLETED" });
        setJobs(jobs.map((j) => (j.id === jobId ? { ...j, status: "COMPLETED" } : j)));
      } catch (err) {
        alert("Failed to mark resolved");
      }
    }
  };

  const handleStartJob = async (job: Job) => {
    if (
      !window.confirm(
        `Are you sure you want to start "${job.title}"?\nThis will automatically record your attendance Punch In.`
      )
    ) {
      return;
    }

    try {
      const position = await getCurrentCoordinates();
      const { latitude, longitude } = position;
      let locationText = job.locationName || "Unknown Address";

      try {
        const geoRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`
        );
        if (geoRes.ok) {
          const geoData = await geoRes.json();
          locationText = geoData.display_name || locationText;
        }
      } catch (e) {
        console.warn("Geocoding failed", e);
      }

      await api.post(`/attendance/punch`, {
        userId: user?.id,
        type: "PUNCH_IN",
        latitude,
        longitude,
        site: job.title,
        siteId: job.id,
        locationText,
        timestamp: new Date().toISOString(),
      });

      if (typeof window !== "undefined" && user?.id) {
        try {
          localStorage.setItem(`adam_active_punch_${user.id}`, JSON.stringify({
            siteId: job.id,
            siteName: job.title,
            timestamp: new Date().toISOString()
          }));
        } catch (e) {
          // ignore
        }
      }

      await api.put(`/jobs/${job.id}`, { status: "IN_PROGRESS" });
      setJobs(jobs.map((j) => (j.id === job.id ? { ...j, status: "IN_PROGRESS" } : j)));

      alert("Job started and attendance recorded successfully!");
    } catch (err: any) {
      console.warn("Failed to get location or start job:", err);
      alert(err.message || "Failed to start job. Please check location permissions.");
    }
  };

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (activeTab === "Pending" && !(job.status === "PENDING" || job.status === "ASSIGNED"))
        return false;
      if (activeTab === "In Progress" && job.status !== "IN_PROGRESS") return false;
      if (activeTab === "Resolved" && job.status !== "COMPLETED") return false;

      if (locationQuery.trim()) {
        const lq = locationQuery.trim().toLowerCase();
        const loc = (job.locationName || "").toLowerCase();
        if (!loc.includes(lq)) return false;
      }

      if (searchQuery.trim()) {
        const sq = searchQuery.trim().toLowerCase();
        const titleMatch = (job.title || "").toLowerCase().includes(sq);
        const numMatch = (job.jobNumber || "").toLowerCase().includes(sq);
        const descMatch = (job.description || "").toLowerCase().includes(sq);
        const locMatch = (job.locationName || "").toLowerCase().includes(sq);
        const userMatch = job.assignments?.some((a) =>
          a.user?.name?.toLowerCase().includes(sq)
        );

        if (!titleMatch && !numMatch && !descMatch && !locMatch && !userMatch) {
          return false;
        }
      }

      return true;
    });
  }, [jobs, activeTab, locationQuery, searchQuery]);

  const clearFilters = () => {
    setLocationQuery("");
    setSearchQuery("");
  };

  const getPriorityBadge = (priority: string) => {
    const p = (priority || "").toUpperCase();
    if (p === "URGENT" || p === "HIGH") {
      return <Badge variant="error">High Priority</Badge>;
    }
    if (p === "MEDIUM") {
      return <Badge variant="warning">Medium</Badge>;
    }
    return <Badge variant="neutral">Normal</Badge>;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return <Badge variant="success">Completed</Badge>;
      case "IN_PROGRESS":
        return <Badge variant="info">In Progress</Badge>;
      case "PENDING":
      case "ASSIGNED":
        return <Badge variant="warning">Pending</Badge>;
      default:
        return <Badge variant="neutral">{status.replace("_", " ")}</Badge>;
    }
  };

  return (
    <UserGuard allowedRoles={["ADMIN", "SUPERVISOR"]}>
      <div className="space-y-8">
        <PageHeader
          title="Job Management"
          subtitle="Track, assign, and manage field jobs and location sites."
          actions={
            <Link href="/admin/jobs/new">
              <Button variant="primary" size="sm" icon={<Plus size={14} />}>
                Create Job
              </Button>
            </Link>
          }
        />

        {/* Status Tab Navigation */}
        <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2 overflow-x-auto no-scrollbar">
          {[
            { id: "All", label: "All Jobs", count: jobs.length },
            {
              id: "Pending",
              label: "Pending Review",
              count: jobs.filter((j) => j.status === "PENDING" || j.status === "ASSIGNED").length,
            },
            {
              id: "In Progress",
              label: "In Progress",
              count: jobs.filter((j) => j.status === "IN_PROGRESS").length,
            },
            {
              id: "Resolved",
              label: "Completed",
              count: jobs.filter((j) => j.status === "COMPLETED").length,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`h-8 px-3 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-2 ${
                activeTab === tab.id
                  ? "bg-[#0A0A0A] text-white"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums font-semibold ${
                  activeTab === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600 border border-slate-200"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Location Filter Panel */}
        <Card className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                placeholder="Filter by site, area, or geofence..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              />
              {locationQuery && (
                <button
                  onClick={() => setLocationQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search job title, Job #, staff name..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Quick Location Pills */}
          {uniqueLocations.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100 text-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                Quick Sites:
              </span>
              <button
                type="button"
                onClick={() => setLocationQuery("")}
                className={`px-2 py-0.5 rounded-md border text-xs font-medium transition-colors ${
                  !locationQuery
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                All Sites
              </button>
              {uniqueLocations.map((loc) => {
                const isSelected = locationQuery.toLowerCase() === loc.toLowerCase();
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocationQuery(isSelected ? "" : loc)}
                    className={`px-2 py-0.5 rounded-md border text-xs font-medium transition-colors ${
                      isSelected
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Jobs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="col-span-full py-16 text-center text-sm text-slate-400">
              Loading work orders...
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="col-span-full py-16 text-center rounded-xl border border-dashed border-slate-200 p-8 space-y-3">
              <div className="text-sm font-semibold text-slate-900">No matching jobs found</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {locationQuery || searchQuery
                  ? "No jobs match your current search query. Try resetting filters."
                  : "No jobs have been created in this category yet."}
              </p>
              {(locationQuery || searchQuery) && (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear Search Filters
                </Button>
              )}
            </div>
          ) : (
            filteredJobs.map((job) => (
              <Card
                key={job.id}
                className="flex flex-col justify-between hover:border-slate-300 transition-colors p-5 space-y-4"
              >
                <div className="space-y-3">
                  {/* Top Bar: Title & Priority */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono font-medium text-slate-400 uppercase">
                        {job.jobNumber ? `#${job.jobNumber}` : "TASK"}
                      </span>
                      <h3 className="text-base font-semibold text-slate-950 tracking-tight leading-snug">
                        {job.title}
                      </h3>
                    </div>
                    <div className="shrink-0">{getPriorityBadge(job.priority)}</div>
                  </div>

                  {/* Location strip */}
                  <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin size={13} className="text-slate-500 shrink-0" />
                      <span className="truncate font-medium text-slate-800">
                        {job.locationName || "No location specified"}
                      </span>
                    </div>
                    {job.latitude && job.longitude && (
                      <a
                        href={`https://www.google.com/maps?q=${job.latitude},${job.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-slate-600 hover:text-slate-950 font-medium shrink-0 flex items-center gap-0.5"
                      >
                        Map <ExternalLink size={10} />
                      </a>
                    )}
                  </div>

                  {/* Description preview */}
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {job.description || "No specific instructions recorded."}
                  </p>

                  {/* Meta stats */}
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                    <div>
                      <div className="text-[10px] uppercase font-semibold text-slate-400">Status</div>
                      <div className="mt-0.5">{getStatusBadge(job.status)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-semibold text-slate-400">Due Date</div>
                      <div className="text-slate-800 font-medium tabular-nums mt-0.5">
                        {job.dueDate
                          ? new Date(job.dueDate).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                            })
                          : "None"}
                      </div>
                    </div>
                  </div>

                  {/* Assigned Team */}
                  {job.assignments && job.assignments.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 text-xs">
                      <span className="text-[11px] text-slate-400">Assigned:</span>
                      {job.assignments.map((a) => (
                        <span
                          key={a.user?.name}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                        >
                          <UserIcon size={10} />
                          {a.user?.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Link href={`/jobs/${job.id}`}>
                      <Button variant="secondary" size="sm" icon={<Info size={12} />}>
                        Details
                      </Button>
                    </Link>
                    <Link href={`/admin/jobs/${job.id}/edit`}>
                      <Button variant="secondary" size="sm" icon={<Edit2 size={12} />}>
                        Edit
                      </Button>
                    </Link>
                  </div>

                  <div>
                    {(job.status === "PENDING" || job.status === "ASSIGNED") && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Play size={12} />}
                        onClick={() => handleStartJob(job)}
                      >
                        Start
                      </Button>
                    )}
                    {job.status === "IN_PROGRESS" && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Check size={12} />}
                        onClick={() => handleResolve(job.id)}
                      >
                        Resolve
                      </Button>
                    )}
                    {job.status === "COMPLETED" && (
                      <Badge variant="success">Resolved</Badge>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </UserGuard>
  );
}
