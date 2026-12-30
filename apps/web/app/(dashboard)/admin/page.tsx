"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import UserGuard from "../../../components/UserGuard";
import api from "../../../lib/api";
import { PageHeader } from "../../../components/ui/PageHeader";
import { StatCard } from "../../../components/ui/StatCard";
import { Card, CardHeader } from "../../../components/ui/Card";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
  EmptyTableRow,
} from "../../../components/ui/Table";
import {
  Users,
  Briefcase,
  Clock,
  Activity,
  Plus,
  ArrowRight,
  MapPin,
  Calendar,
  CheckCircle2,
} from "lucide-react";

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState({ users: 0, jobs: 0, attendance: 0 });
  const [recentJobs, setRecentJobs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [summaryRes, jobsRes] = await Promise.all([
          api.get("/users/summary"),
          api.get("/jobs"),
        ]);
        setSummary(summaryRes.data || { users: 0, jobs: 0, attendance: 0 });
        setRecentJobs(jobsRes.data?.slice(0, 5) || []);
      } catch (err) {
        console.error("Failed to load dashboard data", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const getJobStatusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return <Badge variant="success">Completed</Badge>;
      case "IN_PROGRESS":
        return <Badge variant="info">In Progress</Badge>;
      case "PENDING":
        return <Badge variant="warning">Pending</Badge>;
      case "CANCELLED":
        return <Badge variant="error">Cancelled</Badge>;
      default:
        return <Badge variant="neutral">{status?.replace("_", " ") || "Draft"}</Badge>;
    }
  };

  return (
    <UserGuard allowedRoles={["ADMIN"]}>
      <div className="space-y-8">
        <PageHeader
          title="Admin Overview"
          subtitle="Real-time workforce attendance, job dispatch, and operational telemetry."
          badge={<Badge variant="neutral">Workspace HQ</Badge>}
          actions={
            <div className="flex items-center gap-2">
              <Link href="/admin/location-status">
                <Button variant="secondary" size="sm" icon={<MapPin size={14} />}>
                  Live Tracking
                </Button>
              </Link>
              <Link href="/admin/jobs/new">
                <Button variant="primary" size="sm" icon={<Plus size={14} />}>
                  Create New Job
                </Button>
              </Link>
            </div>
          }
        />

        {/* 4-Stat Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Total Users"
            value={isLoading ? "..." : summary.users}
            hint="Active employees, supervisors, drivers"
            icon={<Users size={18} />}
          />
          <StatCard
            label="Total Jobs"
            value={isLoading ? "..." : summary.jobs}
            hint="Dispatched and completed operations"
            icon={<Briefcase size={18} />}
          />
          <StatCard
            label="Attendance Punches"
            value={isLoading ? "..." : summary.attendance}
            hint="Logged time-clock events this cycle"
            icon={<Clock size={18} />}
          />
          <StatCard
            label="System Health"
            value="99.9%"
            hint="Operational uptime & GPS syncing"
            icon={<Activity size={18} />}
            badge={<Badge variant="success">Active</Badge>}
          />
        </div>

        {/* Main Grid: Data Table + Quick Action Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader
                title="Recent Dispatched Jobs"
                subtitle="Latest work orders assigned across active sites."
                action={
                  <Link
                    href="/admin/jobs"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-slate-600 transition-colors"
                  >
                    View All <ArrowRight size={13} />
                  </Link>
                }
              />

              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Job Title</TableHeaderCell>
                    <TableHeaderCell>Assigned Personnel</TableHeaderCell>
                    <TableHeaderCell>Priority</TableHeaderCell>
                    <TableHeaderCell align="right">Status</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {recentJobs.length === 0 ? (
                    <EmptyTableRow colSpan={4} message="No recent jobs recorded in this tenant." />
                  ) : (
                    recentJobs.map((job) => (
                      <TableRow key={job.id}>
                        <TableCell>
                          <Link
                            href={`/admin/jobs/${job.id}`}
                            className="font-medium text-slate-950 hover:underline"
                          >
                            {job.title}
                          </Link>
                        </TableCell>
                        <TableCell className="text-slate-600 text-xs">
                          {job.assignedTo?.name || "Unassigned"}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs uppercase font-medium text-slate-500">
                            {job.priority || "Normal"}
                          </span>
                        </TableCell>
                        <TableCell align="right">
                          {getJobStatusBadge(job.status)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </div>

          <div className="space-y-6">
            {/* Quick Actions Panel */}
            <Card>
              <CardHeader
                title="Quick Operations"
                subtitle="High-frequency management workflows"
              />
              <div className="flex flex-col gap-2">
                <Link href="/admin/users" className="w-full">
                  <Button variant="secondary" className="w-full justify-start text-xs h-9">
                    <Users size={14} className="text-slate-500 mr-2" />
                    Manage Workforce Directory
                  </Button>
                </Link>
                <Link href="/admin/attendance" className="w-full">
                  <Button variant="secondary" className="w-full justify-start text-xs h-9">
                    <Calendar size={14} className="text-slate-500 mr-2" />
                    Workforce Time Logs
                  </Button>
                </Link>
                <Link href="/admin/location-status" className="w-full">
                  <Button variant="secondary" className="w-full justify-start text-xs h-9">
                    <MapPin size={14} className="text-slate-500 mr-2" />
                    Geofenced Real-Time Map
                  </Button>
                </Link>
                <Link href="/admin/jobs/new" className="w-full">
                  <Button variant="primary" className="w-full justify-start text-xs h-9">
                    <Plus size={14} className="text-white mr-2" />
                    Create Work Assignment
                  </Button>
                </Link>
              </div>
            </Card>

            {/* Platform Compliance Checklist */}
            <Card>
              <CardHeader
                title="Compliance & Checks"
                subtitle="Automated checks for this site"
              />
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between p-2 rounded-md bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-slate-900" />
                    <span className="font-medium text-slate-800">HVAC Checkpoints</span>
                  </div>
                  <Badge variant="success">Verified</Badge>
                </div>
                <div className="flex items-center justify-between p-2 rounded-md bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-slate-900" />
                    <span className="font-medium text-slate-800">Fire Safety Protocol</span>
                  </div>
                  <Badge variant="success">Active</Badge>
                </div>
                <div className="flex items-center justify-between p-2 rounded-md bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2">
                    <Clock size={15} className="text-slate-500" />
                    <span className="font-medium text-slate-800">Geofence Radius Sync</span>
                  </div>
                  <Badge variant="neutral">Auto-Sync</Badge>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </UserGuard>
  );
}
