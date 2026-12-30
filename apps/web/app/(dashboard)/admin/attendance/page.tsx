"use client";

import React, { useState, useEffect } from "react";
import api from "../../../../lib/api";
import { PunchedBy, punchedByText } from "../../../../lib/attendanceQr";
import UserGuard from "../../../../components/UserGuard";
import { useRouter } from "next/navigation";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { StatCard } from "../../../../components/ui/StatCard";
import { Card } from "../../../../components/ui/Card";
import { Badge } from "../../../../components/ui/Badge";
import { Button } from "../../../../components/ui/Button";
import { Input, Select } from "../../../../components/ui/Input";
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
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Download,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  MapPin,
  FileText,
  UserCheck,
} from "lucide-react";

type AttendanceSummary = {
  tableData: {
    user: { id: string; name: string; role: string };
    clockInTime: string;
    clockOutTime: string;
    durationStr: string;
    overtimeStr: string;
    clockInBy?: PunchedBy;
    clockOutBy?: PunchedBy;
    location: string;
    note: string;
  }[];
  stats: {
    present: { onTime: number; late: number; early: number };
    notPresent: { absent: number; noClockIn: number; noClockOut: number; invalid: number };
    away: { dayOff: number; timeOff: number };
  };
};

/** Who punched the person in and out. Two different drivers may do one shift. */
function PunchedByLines({ row }: { row: { clockInBy?: PunchedBy; clockOutBy?: PunchedBy } }) {
  const lines = [
    ["In by", punchedByText(row.clockInBy)],
    ["Out by", punchedByText(row.clockOutBy)],
  ].filter(([, by]) => by);
  if (lines.length === 0) return null;
  return (
    <div className="mt-1 space-y-0.5 text-[11px] text-slate-500">
      {lines.map(([label, by]) => (
        <div key={label}>
          {label} <span className="font-medium text-slate-700">{by}</span>
        </div>
      ))}
    </div>
  );
}

export default function AdminAttendancePage() {
  const router = useRouter();
  const [data, setData] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  useEffect(() => {
    const fetchSummary = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/attendance/summary?date=${selectedDate.toISOString()}`);
        setData(res.data);
      } catch (err) {
        console.error("Failed to fetch attendance summary", err);
      } finally {
        setLoading(false);
      }
    };
    fetchSummary();
  }, [selectedDate]);

  const dateString = selectedDate.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const handlePrevDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    setSelectedDate(d);
  };

  const handleNextDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    setSelectedDate(d);
  };

  const filteredData =
    data?.tableData.filter(
      (row) =>
        row.user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.user.id.toLowerCase().includes(searchQuery.toLowerCase())
    ) || [];

  const exportToPDF = () => {
    if (!data || filteredData.length === 0) {
      alert("No data available to export.");
      return;
    }

    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("Workforce Attendance Report", 14, 20);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(`Generated for: ${dateString}`, 14, 28);

    const tableColumn = ["Employee", "Role", "Clock In", "Clock Out", "Duration", "Location"];
    const tableRows = filteredData.map((row) => [
      row.user.name,
      row.user.role || "Employee",
      row.clockInTime,
      row.clockOutTime,
      row.durationStr,
      row.location || "N/A",
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 36,
      theme: "plain",
      headStyles: { fillColor: [245, 245, 245], textColor: [10, 10, 10], fontStyle: "bold" },
    });

    doc.save(`Attendance_Report_${selectedDate.toISOString().split("T")[0]}.pdf`);
  };

  const exportToExcel = () => {
    if (!data || filteredData.length === 0) {
      alert("No data available to export.");
      return;
    }

    const dateLabel = selectedDate.toISOString().split("T")[0];

    // Build CSV rows
    const headers = ["Employee Name", "Employee ID", "Role", "Status", "Clock In", "Clock Out", "Duration", "Overtime", "Punched In By", "Punched Out By", "Location", "Notes"];
    const rows = filteredData.map((row) => {
      const isAbsent = row.clockInTime === "--:--" || row.clockInTime === "-";
      const isLate = !isAbsent && row.clockInTime > "09:00 AM";
      const status = isAbsent ? "Absent" : isLate ? "Late Arrival" : "On Time";
      return [
        row.user.name,
        row.user.id,
        row.user.role || "Employee",
        status,
        row.clockInTime,
        row.clockOutTime,
        row.durationStr,
        row.overtimeStr || "-",
        punchedByText(row.clockInBy) || "Self",
        row.clockOutTime === "-" ? "-" : punchedByText(row.clockOutBy) || "Self",
        row.location || "-",
        row.note || "-",
      ];
    });

    // Summary rows at top
    const summaryRows = [
      [`Workforce Attendance Report — ${dateString}`],
      [`Generated on: ${new Date().toLocaleString()}`],
      [],
      [`Present:`, totalPresent, `Absent:`, data?.stats.notPresent.absent || 0, `On Time:`, data?.stats.present.onTime || 0, `Late:`, data?.stats.present.late || 0],
      [],
    ];

    const escape = (val: any) => {
      const str = String(val ?? "");
      return str.includes(",") || str.includes('"') || str.includes("\n")
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    };

    const csvContent =
      "\uFEFF" + // BOM for Excel UTF-8
      [...summaryRows, headers, ...rows]
        .map((r) => r.map(escape).join(","))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Attendance_${dateLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPresent = data
    ? data.stats.present.onTime + data.stats.present.late + data.stats.present.early
    : 0;

  return (
    <UserGuard allowedRoles={["ADMIN", "SUPERVISOR"]}>
      <div className="space-y-6 sm:space-y-8">
        <PageHeader
          title="Workforce Attendance"
          subtitle="Daily presence logs, punctuality monitoring, and GPS geofence verifications."
          actions={
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
              {/* Date Stepper Pills */}
              <div className="inline-flex items-center justify-between sm:justify-center rounded-lg border border-slate-300 bg-white p-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <button
                  onClick={handlePrevDay}
                  className="p-1 rounded text-slate-600 hover:bg-slate-100 transition-colors"
                  title="Previous Day"
                  aria-label="Previous Day"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="px-3 text-xs font-semibold text-slate-900 tabular-nums select-none">
                  {dateString}
                </span>
                <button
                  onClick={handleNextDay}
                  className="p-1 rounded text-slate-600 hover:bg-slate-100 transition-colors"
                  title="Next Day"
                  aria-label="Next Day"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1 sm:flex-initial justify-center"
                  onClick={exportToExcel}
                  icon={<Download size={14} />}
                >
                  Export Excel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 sm:flex-initial justify-center"
                  onClick={exportToPDF}
                  icon={<Download size={14} />}
                >
                  Export PDF
                </Button>
              </div>
            </div>
          }
        />

        {/* 3 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          <StatCard
            label="Present Workforce"
            value={loading ? "..." : totalPresent}
            hint={`${data?.stats.present.onTime || 0} on time, ${data?.stats.present.late || 0} late arrivals`}
            icon={<UserCheck size={18} />}
            badge={<Badge variant="success">Active Shifts</Badge>}
          />
          <StatCard
            label="Absent & Unregistered"
            value={
              loading
                ? "..."
                : (data?.stats.notPresent.absent || 0) + (data?.stats.notPresent.noClockIn || 0)
            }
            hint={`${data?.stats.notPresent.absent || 0} absent, ${data?.stats.notPresent.noClockIn || 0} missing punch`}
            icon={<AlertCircle size={18} />}
            badge={
              (data?.stats.notPresent.absent || 0) > 0 ? (
                <Badge variant="error">Attention</Badge>
              ) : (
                <Badge variant="neutral">None</Badge>
              )
            }
          />
          <StatCard
            className="sm:col-span-2 md:col-span-1"
            label="Scheduled Away / PTO"
            value={
              loading
                ? "..."
                : (data?.stats.away.dayOff || 0) + (data?.stats.away.timeOff || 0)
            }
            hint={`${data?.stats.away.dayOff || 0} day off, ${data?.stats.away.timeOff || 0} paid leave`}
            icon={<Clock size={18} />}
            badge={<Badge variant="neutral">Excused</Badge>}
          />
        </div>

        {/* Search & Filters */}
        <Card className="p-3.5 sm:p-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 w-full sm:max-w-sm">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search employee name or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              />
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-500 font-medium">
              <span>Showing {filteredData.length} records</span>
            </div>
          </div>
        </Card>

        {/* Mobile View: Dedicated Touch-Friendly Cards (Visible on screens < md) */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <Card className="py-12 text-center text-sm text-slate-400">
              Loading attendance records...
            </Card>
          ) : filteredData.length === 0 ? (
            <Card className="py-12 text-center text-sm text-slate-500">
              No attendance records recorded for this date.
            </Card>
          ) : (
            filteredData.map((row, idx) => {
              const isExpanded = expandedRow === idx;
              const isLate = row.clockInTime > "09:00 AM" && row.clockInTime !== "--:--";
              const isAbsent = row.clockInTime === "--:--";

              return (
                <Card key={idx} className="p-4 space-y-3.5 transition-shadow hover:shadow-md">
                  {/* Top row: Avatar + Name/Role + Status Badge */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-xs flex items-center justify-center shrink-0">
                        {row.user.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-950 text-sm truncate">
                          {row.user.name}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {row.user.role || "Employee"} • ID: {row.user.id.substring(0, 8)}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0">
                      {isAbsent ? (
                        <Badge variant="error">Absent</Badge>
                      ) : isLate ? (
                        <Badge variant="warning">Late Arrival</Badge>
                      ) : (
                        <Badge variant="success">On Time</Badge>
                      )}
                    </div>
                  </div>

                  {/* Punch info banner */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Clock size={14} className="text-slate-400 shrink-0" />
                      <div className="flex items-center gap-1.5 font-medium tabular-nums text-slate-900">
                        <span className={row.clockInTime === "--:--" ? "text-slate-400" : "font-semibold text-slate-950"}>
                          {row.clockInTime}
                        </span>
                        <span className="text-slate-400">→</span>
                        <span className={row.clockOutTime === "--:--" ? "text-slate-400" : "font-semibold text-slate-950"}>
                          {row.clockOutTime}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-700 font-semibold tabular-nums">
                      <span>{row.durationStr}</span>
                    </div>
                  </div>
                  <PunchedByLines row={row} />

                  {/* Expandable toggle for GPS & notes */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedRow(isExpanded ? null : idx)}
                      className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-950 py-1 transition-colors"
                    >
                      <span className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-slate-400" />
                        {isExpanded ? "Hide GPS & Notes" : "View GPS & Notes"}
                      </span>
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 pt-2 border-t border-slate-100 space-y-2 text-xs">
                        <div className="rounded-md bg-slate-50 p-2.5 border border-slate-200/60 space-y-1">
                          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                            <MapPin size={11} /> GPS Geofence Location
                          </div>
                          <div className="text-slate-800 break-words">
                            {row.location || "No GPS capture data stored"}
                          </div>
                        </div>
                        <div className="rounded-md bg-slate-50 p-2.5 border border-slate-200/60 space-y-1">
                          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                            <FileText size={11} /> Shift Notes & Exceptions
                          </div>
                          <div className="text-slate-800 break-words">
                            {row.note || "No exceptions or notes reported for this shift."}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action button */}
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full justify-center"
                      onClick={() => router.push(`/admin/attendance/${row.user.id}`)}
                    >
                      View Employee History
                    </Button>
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Desktop View: Full-featured Data Table (Hidden on mobile, visible md+) */}
        <div className="hidden md:block">
          <Card className="p-0 overflow-hidden">
            <Table className="min-w-[700px]">
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Employee</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell>Clock-In → Clock-Out</TableHeaderCell>
                  <TableHeaderCell>Total Duration</TableHeaderCell>
                  <TableHeaderCell align="right">Actions</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-sm text-slate-400">
                      Loading attendance records...
                    </td>
                  </tr>
                ) : filteredData.length === 0 ? (
                  <EmptyTableRow colSpan={5} message="No attendance records recorded for this date." />
                ) : (
                  filteredData.map((row, idx) => {
                    const isExpanded = expandedRow === idx;
                    const isLate = row.clockInTime > "09:00 AM" && row.clockInTime !== "--:--";
                    const isAbsent = row.clockInTime === "--:--";

                    return (
                      <React.Fragment key={idx}>
                        <TableRow
                          onClick={() => setExpandedRow(isExpanded ? null : idx)}
                          className="cursor-pointer"
                        >
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-xs flex items-center justify-center shrink-0">
                                {row.user.name.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-medium text-slate-950 text-sm">
                                  {row.user.name}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {row.user.role || "Employee"} • ID: {row.user.id.substring(0, 8)}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            {isAbsent ? (
                              <Badge variant="error">Absent</Badge>
                            ) : isLate ? (
                              <Badge variant="warning">Late Arrival</Badge>
                            ) : (
                              <Badge variant="success">On Time</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-xs font-medium tabular-nums text-slate-900">
                              <span>{row.clockInTime}</span>
                              <span className="text-slate-400">→</span>
                              <span>{row.clockOutTime}</span>
                            </div>
                            <PunchedByLines row={row} />
                          </TableCell>
                          <TableCell>
                            <span className="text-xs font-semibold tabular-nums text-slate-900">
                              {row.durationStr}
                            </span>
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                router.push(`/admin/attendance/${row.user.id}`);
                              }}
                            >
                              Details
                            </Button>
                          </TableCell>
                        </TableRow>

                        {/* Expandable Geofence and Notes Details */}
                        {isExpanded && (
                          <tr className="bg-slate-50/50">
                            <td colSpan={5} className="p-4 border-b border-slate-200">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    <MapPin size={13} className="text-slate-950" />
                                    GPS Geofence Location
                                  </div>
                                  <div className="text-xs text-slate-800">
                                    {row.location || "No GPS capture data stored"}
                                  </div>
                                </div>
                                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    <FileText size={13} className="text-slate-950" />
                                    Shift Notes & Exceptions
                                  </div>
                                  <div className="text-xs text-slate-800">
                                    {row.note || "No exceptions or notes reported for this shift."}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Card>
        </div>
      </div>
    </UserGuard>
  );
}
