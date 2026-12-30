"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import api from "../../../lib/api";
import UserGuard from "../../../components/UserGuard";
import { PageHeader } from "../../../components/ui/PageHeader";
import { StatCard } from "../../../components/ui/StatCard";
import { Card } from "../../../components/ui/Card";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import {
  Briefcase,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Search,
  ArrowRight,
  MapPin,
  Calendar,
} from "lucide-react";

type Job = {
  id: string;
  title: string;
  jobNumber?: string;
  locationName?: string;
  status: string;
  priority: string;
  startDate?: string | null;
  dueDate: string | null;
  createdAt: string;
};

export default function AssignedJobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const res = await api.get("/jobs/me");
        setJobs(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error("Failed to fetch my jobs", err);
      } finally {
        setLoading(false);
      }
    };
    fetchJobs();
  }, []);

  const filteredJobs = jobs.filter((j) => {
    if (filter !== "All" && j.status !== filter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        (j.title && j.title.toLowerCase().includes(q)) ||
        (j.jobNumber && j.jobNumber.toLowerCase().includes(q)) ||
        (j.locationName && j.locationName.toLowerCase().includes(q))
      );
    }
    return true;
  });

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
      case "ASSIGNED":
      case "PENDING":
        return <Badge variant="warning">Assigned</Badge>;
      default:
        return <Badge variant="neutral">{status.replace("_", " ")}</Badge>;
    }
  };

  return (
    <UserGuard allowedRoles={["EMPLOYEE", "DRIVER", "SUPERVISOR", "ADMIN"]}>
      <div className="space-y-8">
        <PageHeader
          title="My Assigned Tasks"
          subtitle="Manage your field tasks, operational work orders, and completion checkpoints."
        />

        {/* 4-Stat Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Open Action Items"
            value={
              loading
                ? "..."
                : jobs.filter((j) => j.status === "ASSIGNED" || j.status === "PENDING").length
            }
            hint="Awaiting start or dispatch"
            icon={<Briefcase size={18} />}
          />
          <StatCard
            label="In Progress"
            value={loading ? "..." : jobs.filter((j) => j.status === "IN_PROGRESS").length}
            hint="Active work currently ongoing"
            icon={<Clock size={18} />}
            badge={<Badge variant="info">Active</Badge>}
          />
          <StatCard
            label="Completed Tasks"
            value={loading ? "..." : jobs.filter((j) => j.status === "COMPLETED").length}
            hint="Successfully finished orders"
            icon={<CheckCircle2 size={18} />}
          />
          <StatCard
            label="Urgent Priority"
            value={
              loading
                ? "..."
                : jobs.filter((j) => j.priority === "URGENT" && j.status !== "COMPLETED").length
            }
            hint="Immediate operational attention"
            icon={<AlertTriangle size={18} />}
            badge={
              jobs.filter((j) => j.priority === "URGENT" && j.status !== "COMPLETED").length > 0 ? (
                <Badge variant="error">Critical</Badge>
              ) : undefined
            }
          />
        </div>

        {/* Filter Toolbar */}
        <Card className="p-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search job title, number, site..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              >
                <option value="All">All Statuses</option>
                <option value="ASSIGNED">Assigned</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
              {filter !== "All" && (
                <Button variant="secondary" size="sm" onClick={() => setFilter("All")}>
                  Reset
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Job Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="col-span-full py-16 text-center text-sm text-slate-400">
              Loading your assignments...
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="col-span-full py-16 text-center rounded-xl border border-dashed border-slate-200 p-8 space-y-2">
              <div className="text-sm font-semibold text-slate-900">No assignments found</div>
              <p className="text-xs text-slate-500">
                You currently have no tasks assigned matching this filter criteria.
              </p>
            </div>
          ) : (
            filteredJobs.map((job) => (
              <Card
                key={job.id}
                className="flex flex-col justify-between hover:border-slate-300 transition-colors p-5 space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-400 uppercase">
                      {job.jobNumber ? `#${job.jobNumber}` : "TASK"}
                    </span>
                    {getPriorityBadge(job.priority)}
                  </div>

                  <h3 className="text-base font-semibold text-slate-950 tracking-tight leading-snug">
                    {job.title}
                  </h3>

                  {job.locationName && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin size={13} className="text-slate-400 shrink-0" />
                      <span className="truncate">{job.locationName}</span>
                    </div>
                  )}

                  {/* Scheduled Time & Deadline Section */}
                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5 space-y-1.5 text-xs">
                    {job.startDate && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="flex items-center gap-1.5 text-slate-500 font-medium">
                          <Clock size={12} className="text-blue-600" />
                          Start Time:
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {new Date(job.startDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })},{" "}
                          {new Date(job.startDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-slate-600">
                      <span className="flex items-center gap-1.5 text-slate-500 font-medium">
                        <Calendar size={12} className="text-amber-600" />
                        Due / Deadline:
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {job.dueDate ? (
                          <>
                            {new Date(job.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })},{" "}
                            {new Date(job.dueDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </>
                        ) : (
                          "No deadline"
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  {getStatusBadge(job.status)}
                  <Link href={`/jobs/${job.id}`}>
                    <Button variant="secondary" size="sm" icon={<ArrowRight size={12} />}>
                      Open Details
                    </Button>
                  </Link>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </UserGuard>
  );
}
