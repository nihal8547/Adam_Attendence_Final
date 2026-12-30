"use client";

import Link from "next/link";
import React, { useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import api from "../../../../lib/api";
import UserGuard from "../../../../components/UserGuard";
import type { MapUser, RouteTrajectoryPoint, RoutePunchPoint } from "../../../../components/GlobalMapViewer";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { StatCard } from "../../../../components/ui/StatCard";
import { Card, CardHeader } from "../../../../components/ui/Card";
import { Badge } from "../../../../components/ui/Badge";
import { Button } from "../../../../components/ui/Button";
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
  EmptyTableRow,
} from "../../../../components/ui/Table";
import {
  MapPin,
  RefreshCw,
  Truck,
  Users,
  CheckCircle2,
  Navigation,
  Search,
  Crosshair,
  Route,
  Calendar,
  X,
  Clock,
  Activity,
  Radio,
  LocateFixed,
  UserCheck,
  User as UserIcon,
  ShieldCheck,
} from "lucide-react";
import { useTracking } from "../../../../providers/TrackingProvider";

const GlobalMapViewer = dynamic(
  () => import("../../../../components/GlobalMapViewer"),
  {
    ssr: false,
    loading: () => (
      <div className="h-[460px] bg-slate-50 border border-slate-200 flex items-center justify-center rounded-xl text-slate-400 text-xs font-medium">
        Initializing Geofenced Map Engine...
      </div>
    ),
  }
);

export default function LocationStatusPage() {
  const { isLiveBroadcasting, toggleLiveBroadcasting, sendManualPing, lastPing } = useTracking();
  const [activeUsers, setActiveUsers] = useState<MapUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLiveStreamMode, setIsLiveStreamMode] = useState(true);
  const [lastFetchedTime, setLastFetchedTime] = useState<Date>(new Date());
  const [selectedRole, setSelectedRole] = useState<"ALL" | "EMPLOYEE" | "DRIVER" | "PUNCHED_IN">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [focusedUserId, setFocusedUserId] = useState<string | null>(null);

  // Route playback state
  const [selectedHistoryUser, setSelectedHistoryUser] = useState<MapUser | null>(null);
  const [historyDate, setHistoryDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [trajectory, setTrajectory] = useState<RouteTrajectoryPoint[] | null>(null);
  const [trajectoryPunches, setTrajectoryPunches] = useState<RoutePunchPoint[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchLocations = async () => {
    setIsRefreshing(true);
    try {
      const res = await api.get(`/tracking/active?_t=${Date.now()}`);
      setActiveUsers(Array.isArray(res.data) ? res.data : []);
      setLastFetchedTime(new Date());
    } catch (err) {
      console.error("Failed to fetch active tracking", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const handlePingNow = async () => {
    setIsRefreshing(true);
    try {
      await sendManualPing();
      await fetchLocations();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLoadRouteHistory = async (user: MapUser, dateStr: string) => {
    setSelectedHistoryUser(user);
    setHistoryLoading(true);
    try {
      const res = await api.get(`/tracking/history/${user.id}?date=${dateStr}`);
      const pings: RouteTrajectoryPoint[] = res.data?.pings || [];
      const punches: RoutePunchPoint[] = res.data?.punches || [];
      setTrajectory(pings);
      setTrajectoryPunches(punches);
      window.scrollTo({ top: 120, behavior: "smooth" });
    } catch (err) {
      console.error("Failed to load route history", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleClearRouteHistory = () => {
    setSelectedHistoryUser(null);
    setTrajectory(null);
    setTrajectoryPunches(null);
  };

  useEffect(() => {
    fetchLocations();
    const intervalMs = isLiveStreamMode ? 5000 : 15000;
    const interval = setInterval(fetchLocations, intervalMs);
    return () => clearInterval(interval);
  }, [isLiveStreamMode]);

  const getConnectionState = (rawTime?: string) => {
    if (!rawTime) {
      return <Badge variant="neutral">No GPS Data</Badge>;
    }
    const pingDate = new Date(rawTime);
    if (isNaN(pingDate.getTime())) {
      return <Badge variant="neutral">Unknown</Badge>;
    }
    const diffSecs = Math.max(0, (new Date().getTime() - pingDate.getTime()) / 1000);
    const diffMins = diffSecs / 60;

    if (diffSecs < 75) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live Now
        </span>
      );
    }
    if (diffMins < 5) return <Badge variant="success">Active ({Math.round(diffMins)}m ago)</Badge>;
    if (diffMins < 30) return <Badge variant="warning">Recent ({Math.round(diffMins)}m ago)</Badge>;
    return <Badge variant="neutral">Idle / Offline</Badge>;
  };

  const filteredUsers = useMemo(() => {
    return activeUsers.filter((u) => {
      if (selectedRole === "EMPLOYEE" && u.role !== "EMPLOYEE") return false;
      if (selectedRole === "DRIVER" && u.role !== "DRIVER") return false;
      if (selectedRole === "PUNCHED_IN" && !u.isPunchedIn) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = (u.name || "").toLowerCase().includes(q);
        const matchRole = (u.role || "").toLowerCase().includes(q);
        const matchDept = (u.department || "").toLowerCase().includes(q);
        const matchLoc = (u.lastLocation?.locationText || "").toLowerCase().includes(q);
        const matchJob = (u.currentJob?.title || "").toLowerCase().includes(q);

        if (!matchName && !matchRole && !matchDept && !matchLoc && !matchJob) {
          return false;
        }
      }

      return true;
    });
  }, [activeUsers, selectedRole, searchQuery]);

  const counts = useMemo(
    () => ({
      all: activeUsers.length,
      employees: activeUsers.filter((u) => u.role === "EMPLOYEE").length,
      drivers: activeUsers.filter((u) => u.role === "DRIVER").length,
      punchedIn: activeUsers.filter((u) => u.isPunchedIn).length,
      withCoordinates: activeUsers.filter(
        (u) => u.lastLocation?.latitude && u.lastLocation?.longitude
      ).length,
    }),
    [activeUsers]
  );

  const handleFocusUser = (userId: string) => {
    setFocusedUserId(userId);
    window.scrollTo({ top: 120, behavior: "smooth" });
  };

  return (
    <UserGuard allowedRoles={["ADMIN", "SUPERVISOR"]}>
      <div className="space-y-8">
        <PageHeader
          title="Live Location Tracking"
          subtitle="Real-time GPS tracking and attendance locations for field staff and fleet drivers."
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setIsLiveStreamMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  isLiveStreamMode
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300 shadow-2xs"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
                title="Toggle fast 5-second live GPS polling"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isLiveStreamMode ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                  }`}
                />
                {isLiveStreamMode ? "Live Radar (5s)" : "Standard (15s)"}
              </button>

              <Button
                variant={isLiveBroadcasting ? "primary" : "secondary"}
                size="sm"
                icon={<Radio size={14} className={isLiveBroadcasting ? "animate-pulse text-emerald-400" : ""} />}
                onClick={() => {
                  toggleLiveBroadcasting();
                  setTimeout(fetchLocations, 1000);
                }}
                title="Stream this device's live GPS to the radar"
              >
                {isLiveBroadcasting ? "Broadcasting My GPS" : "Broadcast My GPS"}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                icon={<LocateFixed size={14} />}
                onClick={handlePingNow}
                title="Send one instant GPS ping from this browser"
              >
                Ping Device
              </Button>

              <Button
                variant="secondary"
                size="sm"
                icon={
                  <RefreshCw
                    size={14}
                    className={isRefreshing ? "animate-spin" : ""}
                  />
                }
                onClick={fetchLocations}
              >
                Refresh
              </Button>
            </div>
          }
        />

        {/* 4-Stat Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Total Operatives"
            value={loading ? "..." : counts.all}
            hint="Personnel registered on roster"
            icon={<Users size={18} />}
          />
          <StatCard
            label="Punched In"
            value={loading ? "..." : counts.punchedIn}
            hint="Active duty right now"
            icon={<CheckCircle2 size={18} />}
            badge={<Badge variant="success">Active</Badge>}
          />
          <StatCard
            label="Fleet Drivers Live"
            value={loading ? "..." : counts.drivers}
            hint="Logistics vehicles in transit"
            icon={<Truck size={18} />}
          />
          <StatCard
            label="GPS Pinned"
            value={loading ? "..." : counts.withCoordinates}
            hint="Live coordinates streaming"
            icon={<Navigation size={18} />}
          />
        </div>

        {/* Live Map Card */}
        <Card className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-950 tracking-tight flex items-center gap-2">
                <span>Operatives Geofence Radar</span>
                {isLiveStreamMode && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    LIVE
                  </span>
                )}
              </h3>
              <Badge variant="neutral">{counts.withCoordinates} Mapped</Badge>
              {selectedHistoryUser && (
                <Badge variant="info">Route Mode Active</Badge>
              )}
            </div>
            {/* Map Legend */}
            <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                  <Truck size={11} />
                </span>
                <span>Drivers</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                  <UserCheck size={11} />
                </span>
                <span>Supervisors</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                  <UserIcon size={11} />
                </span>
                <span>Field Staff</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                  <ShieldCheck size={11} />
                </span>
                <span>Admin / HQ</span>
              </span>
            </div>
          </div>

          {/* Active Route History Inspection Header */}
          {selectedHistoryUser && (
            <div className="bg-blue-50/80 border border-blue-200 rounded-lg p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Route size={16} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 text-sm">
                      Route Trajectory: {selectedHistoryUser.name}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      {selectedHistoryUser.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                    <span className="flex items-center gap-1">
                      <Activity size={12} className="text-blue-600" />
                      <b>{trajectory?.length || 0}</b> Waypoints
                    </span>
                    {trajectory && trajectory.length > 0 && (
                      <span className="flex items-center gap-1">
                        <Clock size={12} className="text-slate-400" />
                        {new Date(trajectory[0].recordedAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {" → "}
                        {new Date(trajectory[trajectory.length - 1].recordedAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                    {trajectoryPunches && trajectoryPunches.length > 0 && (
                      <span className="text-emerald-700 font-medium">
                        {trajectoryPunches.length} Punch Events
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-md px-2.5 py-1 shadow-2xs">
                  <Calendar size={13} className="text-slate-400" />
                  <input
                    type="date"
                    value={historyDate}
                    onChange={(e) => {
                      const newDate = e.target.value;
                      setHistoryDate(newDate);
                      if (selectedHistoryUser) {
                        handleLoadRouteHistory(selectedHistoryUser, newDate);
                      }
                    }}
                    className="text-xs bg-transparent border-none text-slate-800 outline-none cursor-pointer"
                  />
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  icon={<X size={12} />}
                  onClick={handleClearRouteHistory}
                >
                  Close Route
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-lg overflow-hidden border border-slate-200">
            <GlobalMapViewer
              users={activeUsers}
              focusedUserId={focusedUserId}
              trajectory={trajectory}
              trajectoryPunches={trajectoryPunches}
              selectedUserName={selectedHistoryUser?.name}
            />
          </div>
        </Card>

        {/* Filter Controls & Search */}
        <Card className="p-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: "ALL", label: `All (${counts.all})` },
                { id: "PUNCHED_IN", label: `Punched In (${counts.punchedIn})` },
                { id: "EMPLOYEE", label: `Employees (${counts.employees})` },
                { id: "DRIVER", label: `Drivers (${counts.drivers})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedRole(tab.id as any)}
                  className={`h-8 px-3 rounded-md text-xs font-medium transition-colors ${
                    selectedRole === tab.id
                      ? "bg-[#0A0A0A] text-white"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Keyword Search */}
            <div className="relative max-w-xs w-full">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search staff, location, job..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-950 placeholder:text-slate-400 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              />
            </div>
          </div>
        </Card>

        {/* Operatives Data Table */}
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Operative</TableHeaderCell>
                <TableHeaderCell>Duty Status</TableHeaderCell>
                <TableHeaderCell>Last Location / Geofence</TableHeaderCell>
                <TableHeaderCell>GPS Ping Freshness</TableHeaderCell>
                <TableHeaderCell align="right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-slate-400">
                    Locating field units...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <EmptyTableRow colSpan={5} message="No operatives match the current filter." />
              ) : (
                filteredUsers.map((u) => {
                  const hasCoords = !!(u.lastLocation?.latitude && u.lastLocation?.longitude);
                  const isViewingThisRoute = selectedHistoryUser?.id === u.id;

                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-xs flex items-center justify-center shrink-0">
                            {u.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-medium text-slate-950 text-sm">{u.name}</div>
                            <div className="text-xs text-slate-500">
                              {u.role} • {u.department || "Field Ops"}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.isPunchedIn ? "success" : "neutral"}>
                          {u.isPunchedIn ? "Punched In" : "Off Duty"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium text-slate-800 max-w-xs truncate">
                          {u.lastLocation?.locationText || "No address resolved"}
                        </div>
                        {hasCoords && (
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {u.lastLocation?.latitude?.toFixed(4)}, {u.lastLocation?.longitude?.toFixed(4)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{getConnectionState(u.lastLocation?.timestamp)}</TableCell>
                      <TableCell align="right">
                        <div className="flex items-center justify-end gap-1.5">
                          {hasCoords && (
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={<Crosshair size={12} />}
                              onClick={() => handleFocusUser(u.id)}
                            >
                              Locate
                            </Button>
                          )}
                          <Button
                            variant={isViewingThisRoute ? "primary" : "secondary"}
                            size="sm"
                            icon={<Route size={12} />}
                            onClick={() => handleLoadRouteHistory(u, historyDate)}
                          >
                            {isViewingThisRoute && historyLoading ? "Loading..." : "Route"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </Card>
      </div>
    </UserGuard>
  );
}
