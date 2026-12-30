"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import PunchAction from "../../../components/PunchAction";
import MyQrCode from "../../../components/MyQrCode";
import { loadQrSetup, savedQrSetup } from "../../../lib/attendanceQr";
import UserGuard from "../../../components/UserGuard";
import api from "../../../lib/api";
import { useAuth } from "../../../providers/AuthProvider";
import { PageHeader } from "../../../components/ui/PageHeader";
import { StatCard } from "../../../components/ui/StatCard";
import { Card, CardHeader } from "../../../components/ui/Card";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import {
  Clock,
  Briefcase,
  CheckCircle2,
  Calendar,
  ArrowRight,
  MapPin,
  AlertCircle,
} from "lucide-react";

export default function EmployeeWorkdayPage() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const { user } = useAuth();
  const [selfPunch, setSelfPunch] = useState<boolean | null>(null);

  // Employees show a QR code instead of the punch button, unless the admin turned the button on.
  useEffect(() => {
    if (!user) return;
    if (user.role !== "EMPLOYEE") return setSelfPunch(true);
    const saved = savedQrSetup(user.id);
    if (saved) setSelfPunch(saved.selfPunch);
    loadQrSetup(user.id)
      .then((setup) => setSelfPunch(setup.selfPunch))
      .catch(() => setSelfPunch((now) => now ?? false));
  }, [user]);

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const res = await api.get("/jobs/me");
        setJobs(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error("Failed to load assigned jobs", err);
      }
    };

    const fetchAttendance = async () => {
      try {
        const res = await api.get("/attendance/me");
        setAttendance(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error("Failed to load attendance", err);
      }
    };

    fetchJobs();
    fetchAttendance();
  }, []);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const sortedAttendance = [...attendance].sort((a, b) => {
    const timeA = new Date(a.punchedAt || a.timestamp || 0).getTime();
    const timeB = new Date(b.punchedAt || b.timestamp || 0).getTime();
    return timeA - timeB;
  });

  const lastPunch =
    sortedAttendance.length > 0 ? sortedAttendance[sortedAttendance.length - 1] : null;
  const isWorking = lastPunch?.type === "PUNCH_IN";
  const statusText = isWorking ? "On Duty" : "Off Duty";
  const lastPunchDate = lastPunch
    ? new Date(lastPunch.punchedAt || lastPunch.timestamp)
    : null;
  const statusMeta =
    lastPunchDate && !isNaN(lastPunchDate.getTime())
      ? `${
          lastPunch.type === "PUNCH_IN" ? "Clocked in" : "Clocked out"
        } at ${lastPunchDate.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}`
      : "No shift activity recorded today";

  let totalMillis = 0;
  let currentIn: Date | null = null;

  sortedAttendance.forEach((p) => {
    const pDate = new Date(p.punchedAt || p.timestamp);
    if (isNaN(pDate.getTime())) return;

    if (p.type === "PUNCH_IN") {
      currentIn = pDate;
    } else if (p.type === "PUNCH_OUT" && currentIn) {
      const punchOutTime = pDate;
      if (punchOutTime >= todayStart) {
        totalMillis += punchOutTime.getTime() - currentIn.getTime();
      }
      currentIn = null;
    }
  });

  if (currentIn) {
    totalMillis += new Date().getTime() - (currentIn as Date).getTime();
  }

  const hours = Math.floor(totalMillis / (1000 * 60 * 60));
  const minutes = Math.floor((totalMillis % (1000 * 60 * 60)) / (1000 * 60));
  const todayHoursFormatted = `${hours.toString().padStart(2, "0")}h ${minutes
    .toString()
    .padStart(2, "0")}m`;

  const todayJobs = jobs.filter((j) => {
    if (!j.startDate) return false;
    const d = new Date(j.startDate);
    return (
      d.getTime() >= todayStart.getTime() &&
      d.getTime() < todayStart.getTime() + 86400000
    );
  });
  const highPriority = todayJobs.filter(
    (j) => j.priority === "HIGH" || j.priority === "URGENT"
  ).length;

  const getPriorityBadge = (priority: string) => {
    const p = (priority || "").toUpperCase();
    if (p === "URGENT" || p === "HIGH") {
      return <Badge variant="error">High</Badge>;
    }
    if (p === "MEDIUM") {
      return <Badge variant="warning">Medium</Badge>;
    }
    return <Badge variant="neutral">Normal</Badge>;
  };

  return (
    <UserGuard allowedRoles={["EMPLOYEE", "DRIVER", "SUPERVISOR", "ADMIN"]}>
      <div className="space-y-8">
        <PageHeader
          title="My Workday"
          subtitle="Track your daily schedule, geofenced time clock logs, and assigned tasks."
          badge={
            <Badge variant={isWorking ? "success" : "neutral"}>
              {isWorking ? "● Clocked In" : "○ Clocked Out"}
            </Badge>
          }
          actions={
            <Link href="/employee/attendance">
              <Button variant="secondary" size="sm" icon={<Calendar size={14} />}>
                View Punch History
              </Button>
            </Link>
          }
        />

        {/* 4-Stat Metric Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="Shift Status"
            value={statusText}
            hint={statusMeta}
            icon={<Clock size={18} />}
            badge={
              <Badge variant={isWorking ? "success" : "neutral"}>
                {isWorking ? "Active Session" : "Standby"}
              </Badge>
            }
          />
          <StatCard
            label="Hours Logged Today"
            value={todayHoursFormatted}
            hint={isWorking ? "Currently tracking elapsed shift" : "Shift concluded"}
            icon={<CheckCircle2 size={18} />}
          />
          <StatCard
            label="Today's Jobs"
            value={todayJobs.length}
            hint={
              highPriority > 0
                ? `${highPriority} high priority tasks`
                : "Standard priority schedule"
            }
            icon={<Briefcase size={18} />}
          />
          <StatCard
            label="Total Assigned Tasks"
            value={jobs.length}
            hint="Active and queued work orders"
            icon={<AlertCircle size={18} />}
          />
        </div>

        {/* Punch In / Out Action Panel */}
        <Card className="space-y-4">
          <CardHeader
            title={selfPunch === false ? "My Attendance QR Code" : "Time Clock & Geofence Verification"}
            subtitle={
              selfPunch === false
                ? "Your driver or supervisor scans this code when you arrive and when you leave."
                : "Record your shift arrival or departure with biometric & GPS verification."
            }
            action={
              <Link
                href="/employee/attendance"
                className="text-xs font-semibold text-slate-900 hover:text-slate-600 transition-colors inline-flex items-center gap-1"
              >
                Detailed Logs <ArrowRight size={13} />
              </Link>
            }
          />
          {user && selfPunch !== null && (
            <div className="pt-2">
              {selfPunch ? <PunchAction userId={user.id} /> : <MyQrCode user={user} />}
            </div>
          )}
        </Card>

        {/* Assigned Jobs Schedule */}
        <Card className="space-y-4">
          <CardHeader
            title="Today's Scheduled Tasks"
            subtitle="Work orders assigned to your shift today"
            action={
              <Link
                href="/assigned-jobs"
                className="text-xs font-semibold text-slate-900 hover:text-slate-600 transition-colors inline-flex items-center gap-1"
              >
                View Full Queue <ArrowRight size={13} />
              </Link>
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {todayJobs.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-lg border border-dashed border-slate-200 p-6 space-y-1">
                <div className="text-sm font-medium text-slate-900">
                  No work orders scheduled for today
                </div>
                <div className="text-xs text-slate-500">
                  Enjoy your shift or check the general assigned jobs queue.
                </div>
              </div>
            ) : (
              todayJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 hover:border-slate-300 transition-colors flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-400 uppercase">
                        {job.jobNumber ? `#${job.jobNumber}` : "TASK"}
                      </span>
                      {getPriorityBadge(job.priority)}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-950 tracking-tight leading-snug">
                      {job.title}
                    </h4>
                    {job.locationName && (
                      <div className="flex items-center gap-1 text-xs text-slate-600">
                        <MapPin size={12} className="text-slate-400 shrink-0" />
                        <span className="truncate">{job.locationName}</span>
                      </div>
                    )}

                    {(job.startDate || job.dueDate) && (
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-100 rounded px-2 py-1">
                        <Clock size={11} className="text-blue-600 shrink-0" />
                        <span>
                          {job.startDate
                            ? new Date(job.startDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                            : new Date(job.dueDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {job.dueDate && (
                          <span className="text-slate-400">
                            • Due {new Date(job.dueDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <Badge
                      variant={
                        job.status === "COMPLETED"
                          ? "success"
                          : job.status === "IN_PROGRESS"
                          ? "info"
                          : "warning"
                      }
                    >
                      {job.status.replace("_", " ")}
                    </Badge>
                    <Link href={`/jobs/${job.id}`}>
                      <Button variant="secondary" size="sm">
                        Open Job
                      </Button>
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </UserGuard>
  );
}
