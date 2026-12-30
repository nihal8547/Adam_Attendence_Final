"use client";

import Link from "next/link";
import React, { useState, useEffect } from "react";
import api from "../../../../lib/api";
import { punchedByText } from "../../../../lib/attendanceQr";
import UserGuard from "../../../../components/UserGuard";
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
import { Clock, LogIn, LogOut, MapPin, ArrowLeft } from "lucide-react";

type Record = {
  id: string;
  type: string;
  punchedAt: string;
  site: string | null;
  locationText: string | null;
  method: "SELF" | "QR" | "MANUAL" | null;
  markedBy: { name: string; role: string } | null;
};

export default function EmployeeAttendancePage() {
  const [records, setRecords] = useState<Record[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRecords = async () => {
      try {
        const res = await api.get("/attendance/me");
        setRecords(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error("Failed to fetch records", err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecords();
  }, []);

  const totalIn = records.filter((r) => r.type === "PUNCH_IN").length;
  const totalOut = records.filter((r) => r.type === "PUNCH_OUT").length;

  return (
    <UserGuard allowedRoles={["EMPLOYEE", "DRIVER", "SUPERVISOR", "ADMIN"]}>
      <div className="space-y-8">
        <PageHeader
          title="My Attendance Logs"
          subtitle="Detailed chronological record of shift punch timestamps and verified GPS coordinates."
          actions={
            <Link href="/employee">
              <Button variant="secondary" size="sm" icon={<ArrowLeft size={14} />}>
                Back to Workday
              </Button>
            </Link>
          }
        />

        {/* 3-Stat Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="Total Punches Logged"
            value={loading ? "..." : records.length}
            hint="Lifetime recorded biometric & GPS punches"
            icon={<Clock size={18} />}
          />
          <StatCard
            label="Clock-In Events"
            value={loading ? "..." : totalIn}
            hint="Shift start timestamps recorded"
            icon={<LogIn size={18} />}
            badge={<Badge variant="success">Starts</Badge>}
          />
          <StatCard
            label="Clock-Out Events"
            value={loading ? "..." : totalOut}
            hint="Shift conclusion timestamps recorded"
            icon={<LogOut size={18} />}
            badge={<Badge variant="neutral">Departures</Badge>}
          />
        </div>

        {/* History Table Card */}
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Date</TableHeaderCell>
                <TableHeaderCell>Time</TableHeaderCell>
                <TableHeaderCell>Action Type</TableHeaderCell>
                <TableHeaderCell>Punched By</TableHeaderCell>
                <TableHeaderCell>Designated Site</TableHeaderCell>
                <TableHeaderCell>GPS Verified Location</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                    Loading punch records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <EmptyTableRow colSpan={6} message="No attendance punch records found." />
              ) : (
                records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-slate-950 tabular-nums">
                      {new Date(r.punchedAt).toLocaleDateString("en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-slate-600 tabular-nums text-xs">
                      {new Date(r.punchedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.type === "PUNCH_IN" ? "success" : "neutral"}>
                        {r.type === "PUNCH_IN" ? "Clock In" : "Clock Out"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">
                      {punchedByText(r.markedBy && { ...r.markedBy, method: r.method }) || "Self"}
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">{r.site || "—"}</TableCell>
                    <TableCell className="text-xs text-slate-500 max-w-xs truncate">
                      <div className="flex items-center gap-1">
                        <MapPin size={12} className="text-slate-400 shrink-0" />
                        <span className="truncate">{r.locationText || "GPS verified"}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </div>
    </UserGuard>
  );
}
