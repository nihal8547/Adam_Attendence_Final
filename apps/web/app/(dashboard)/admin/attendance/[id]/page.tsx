"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import api from "../../../../../lib/api";
import { PunchedBy, punchedByText } from "../../../../../lib/attendanceQr";
import UserGuard from "../../../../../components/UserGuard";
import { PageHeader } from "../../../../../components/ui/PageHeader";
import { StatCard } from "../../../../../components/ui/StatCard";
import { Card } from "../../../../../components/ui/Card";
import { Badge } from "../../../../../components/ui/Badge";
import { Button } from "../../../../../components/ui/Button";
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
  EmptyTableRow,
} from "../../../../../components/ui/Table";
import {
  ChevronLeft,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  FileText,
  Check,
  X,
  AlertCircle,
  Coffee,
} from "lucide-react";

type TimecardRow = {
  id: string;
  dayName: string;
  date: string;
  checkin: string;
  checkout: string;
  checkinBy?: PunchedBy;
  checkoutBy?: PunchedBy;
  workHours: string;
  overtime: string;
  note: string;
};

type DetailsData = {
  user: { id: string; name: string; role: string; department: string | null };
  stats: {
    totalHours: string;
    regularHours: string;
    overtimeHours: string;
    ptoHours: string;
    holidayHours: string;
  };
  timecard: TimecardRow[];
};

/** Who made the punch, when it was not the person themselves. */
function By({ by }: { by?: PunchedBy }) {
  const text = punchedByText(by);
  return text ? <span className="block text-[11px] text-slate-500">by {text}</span> : null;
}

export default function AttendanceDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [data, setData] = useState<DetailsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterUnapproved, setFilterUnapproved] = useState(false);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const res = await api.get(`/attendance/user/${id}/details`);
        setData(res.data);
      } catch (err) {
        console.error("Failed to fetch details", err);
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchDetails();
  }, [id]);

  if (loading) {
    return (
      <div className="flex h-64 w-full items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
          <span className="text-xs text-slate-500 font-medium">Loading employee timecard...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <Card className="p-8 text-center space-y-3 max-w-md mx-auto">
        <AlertCircle size={32} className="mx-auto text-amber-500" />
        <h3 className="font-semibold text-slate-900">Attendance Data Not Found</h3>
        <p className="text-xs text-slate-500">
          Could not load attendance logs for this employee.
        </p>
        <Link href="/admin/attendance">
          <Button variant="secondary" size="sm">
            Back to Attendance
          </Button>
        </Link>
      </Card>
    );
  }

  return (
    <UserGuard allowedRoles={["ADMIN", "SUPERVISOR"]}>
      <div className="space-y-6 sm:space-y-8">
        <PageHeader
          title="Employee Timecard"
          subtitle={`Attendance logs and shift details for ${data.user.name}`}
          badge={<Badge variant="neutral">ID: {data.user.id.substring(0, 8)}</Badge>}
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon={<ChevronLeft size={15} />}
              onClick={() => router.push("/admin/attendance")}
            >
              Back to Attendance
            </Button>
          }
        />

        {/* Responsive Layout Grid: 1 Col on Mobile/Tablet, 4 Cols on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Employee Summary Card / Sidebar */}
          <div className="lg:col-span-1 space-y-4">
            <Card className="p-5 text-center space-y-4">
              <div className="relative inline-block mx-auto">
                <div className="w-20 h-20 rounded-full bg-slate-900 text-white font-semibold text-xl flex items-center justify-center mx-auto shadow-sm">
                  {data.user.name.substring(0, 2).toUpperCase()}
                </div>
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full border-2 border-white shadow-xs">
                  Active
                </span>
              </div>

              <div>
                <h3 className="font-semibold text-slate-950 text-base">{data.user.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {data.user.department || data.user.role || "Employee"}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 text-left space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-slate-500">Logged Hours</span>
                  <span className="text-xl font-bold tabular-nums text-slate-950">
                    {data.stats.totalHours} hrs
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div className="font-semibold text-slate-900 tabular-nums">
                      {data.stats.regularHours} hrs
                    </div>
                    <div className="text-[11px] text-slate-500">Regular</div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div className="font-semibold text-slate-900 tabular-nums">
                      {data.stats.overtimeHours} hrs
                    </div>
                    <div className="text-[11px] text-slate-500">Overtime</div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div className="font-semibold text-slate-900 tabular-nums">
                      {data.stats.ptoHours} hrs
                    </div>
                    <div className="text-[11px] text-slate-500">PTO</div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div className="font-semibold text-slate-900 tabular-nums">
                      {data.stats.holidayHours} hrs
                    </div>
                    <div className="text-[11px] text-slate-500">Holiday</div>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Main Timecard Content */}
          <div className="lg:col-span-3 space-y-4">
            {/* Hour Breakdown Card */}
            <Card className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Hour Breakdown
                </span>
                <span className="text-sm font-bold text-slate-950 tabular-nums">
                  {data.stats.totalHours} Total Hours
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full flex h-2 rounded-full overflow-hidden bg-slate-100">
                <div style={{ width: "70%" }} className="bg-emerald-500 h-full" />
                <div style={{ width: "20%" }} className="bg-amber-400 h-full" />
                <div style={{ width: "10%" }} className="bg-slate-300 h-full" />
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Approved
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" /> Pending Review
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-300" /> Unsubmitted
                </span>
              </div>
            </Card>

            {/* Mobile Timecard Stack (< md) */}
            <div className="md:hidden space-y-3">
              {data.timecard.length === 0 ? (
                <Card className="py-10 text-center text-xs text-slate-400">
                  No attendance records logged for this employee.
                </Card>
              ) : (
                data.timecard.map((row) => (
                  <Card key={row.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-700">
                          {row.dayName}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{row.date}</span>
                      </div>
                      <Badge variant="success">Approved</Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <div>
                        <span className="text-slate-400 text-[11px] block">Check-in</span>
                        <span className="font-semibold text-slate-900 tabular-nums">{row.checkin}</span>
                        <By by={row.checkinBy} />
                      </div>
                      <div>
                        <span className="text-slate-400 text-[11px] block">Check-out</span>
                        <span className="font-semibold text-slate-900 tabular-nums">{row.checkout}</span>
                        <By by={row.checkoutBy} />
                      </div>
                      <div>
                        <span className="text-slate-400 text-[11px] block">Work Hours</span>
                        <span className="font-semibold text-slate-900 tabular-nums">{row.workHours}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[11px] block">Overtime</span>
                        <span className="font-semibold text-slate-900 tabular-nums">{row.overtime}</span>
                      </div>
                    </div>

                    {row.note && (
                      <div className="text-xs text-slate-600 bg-white p-2 rounded border border-slate-100 flex items-start gap-1.5">
                        <FileText size={13} className="text-slate-400 shrink-0 mt-0.5" />
                        <span>{row.note}</span>
                      </div>
                    )}
                  </Card>
                ))
              )}
            </div>

            {/* Desktop Timecard Table (>= md) */}
            <div className="hidden md:block">
              <Card className="p-0 overflow-hidden">
                <Table className="min-w-[650px]">
                  <TableHead>
                    <TableRow>
                      <TableHeaderCell>Date</TableHeaderCell>
                      <TableHeaderCell>Check In</TableHeaderCell>
                      <TableHeaderCell>Check Out</TableHeaderCell>
                      <TableHeaderCell>Work Hours</TableHeaderCell>
                      <TableHeaderCell>Overtime</TableHeaderCell>
                      <TableHeaderCell>Status</TableHeaderCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.timecard.length === 0 ? (
                      <EmptyTableRow colSpan={6} message="No attendance logs found." />
                    ) : (
                      data.timecard.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-700">
                                {row.dayName}
                              </span>
                              <span className="font-medium text-slate-900 text-xs">{row.date}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="text-xs font-semibold tabular-nums text-slate-900">
                              {row.checkin}
                            </span>
                            <By by={row.checkinBy} />
                          </TableCell>
                          <TableCell>
                            <span className="text-xs font-semibold tabular-nums text-slate-900">
                              {row.checkout}
                            </span>
                            <By by={row.checkoutBy} />
                          </TableCell>
                          <TableCell>
                            <span className="text-xs font-semibold tabular-nums text-slate-900">
                              {row.workHours}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="text-xs font-medium tabular-nums text-slate-600">
                              {row.overtime}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="success">Approved</Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </UserGuard>
  );
}
