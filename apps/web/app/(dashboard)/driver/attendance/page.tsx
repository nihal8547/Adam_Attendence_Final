"use client";

import Link from "next/link";
import React, { useState, useEffect } from "react";
import api from "../../../../lib/api";
import { punchedByText } from "../../../../lib/attendanceQr";
import UserGuard from "../../../../components/UserGuard";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { StatCard } from "../../../../components/ui/StatCard";
import { Card } from "../../../../components/ui/Card";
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
import { Truck, LogIn, LogOut, MapPin, ArrowLeft } from "lucide-react";

type Record = {
  id: string;
  type: string;
  punchedAt: string;
  site: string | null;
  locationText: string | null;
  method: "SELF" | "QR" | "MANUAL" | null;
  markedBy: { name: string; role: string } | null;
};

export default function DriverAttendancePage() {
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
          title="Driver Attendance Logs"
          subtitle="Detailed chronological log of fleet departure punches and arrival timestamps."
          actions={
            <Link href="/driver">
              <Button variant="secondary" size="sm" icon={<ArrowLeft size={14} />}>
                Back to Driver Portal
              </Button>
            </Link>
          }
        />

        {/* 3-Stat Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="Total Shift Events"
            value={loading ? "..." : records.length}
            hint="Recorded departure & return events"
            icon={<Truck size={18} />}
          />
          <StatCard
            label="Departures / Clock In"
            value={loading ? "..." : totalIn}
            hint="Fleet vehicle route starts"
            icon={<LogIn size={18} />}
            badge={<Badge variant="success">Dispatched</Badge>}
          />
          <StatCard
            label="Arrivals / Clock Out"
            value={loading ? "..." : totalOut}
            hint="Fleet vehicle parked conclusions"
            icon={<LogOut size={18} />}
            badge={<Badge variant="neutral">Parked</Badge>}
          />
        </div>

        {/* History Table Card */}
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Date</TableHeaderCell>
                <TableHeaderCell>Time</TableHeaderCell>
                <TableHeaderCell>Status Event</TableHeaderCell>
                <TableHeaderCell>Punched By</TableHeaderCell>
                <TableHeaderCell>Assigned Route Site</TableHeaderCell>
                <TableHeaderCell>GPS Verified Location</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                    Loading driver punch records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <EmptyTableRow colSpan={6} message="No driver punch records found." />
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
                        {r.type === "PUNCH_IN" ? "Route Departure" : "Return / Clock Out"}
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
