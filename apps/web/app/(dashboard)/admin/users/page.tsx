"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import api from "../../../../lib/api";
import UserGuard from "../../../../components/UserGuard";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { StatCard } from "../../../../components/ui/StatCard";
import { Card, CardHeader } from "../../../../components/ui/Card";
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
  Users,
  UserPlus,
  Search,
  Shield,
  Truck,
  UserCheck,
  X,
} from "lucide-react";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string | null;
  status: string;
  createdAt: string;
};

export default function UsersPage() {
  const [isCreating, setIsCreating] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const fetchUsers = async () => {
    try {
      const res = await api.get("/users");
      setUsers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to fetch users", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    const data = {
      name: formData.get("name"),
      email: formData.get("email"),
      role: formData.get("role"),
      department: formData.get("department"),
    };

    try {
      const res = await api.post("/users", data);
      setUsers([res.data, ...users]);
      setIsCreating(false);
    } catch (err) {
      console.error("Failed to create user", err);
      alert("Failed to create user");
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (searchQuery.trim()) {
        const sq = searchQuery.toLowerCase();
        return (
          (u.name && u.name.toLowerCase().includes(sq)) ||
          (u.email && u.email.toLowerCase().includes(sq)) ||
          (u.department && u.department.toLowerCase().includes(sq))
        );
      }
      return true;
    });
  }, [users, roleFilter, searchQuery]);

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "ADMIN":
        return <Badge variant="neutral">Admin</Badge>;
      case "SUPERVISOR":
        return <Badge variant="info">Supervisor</Badge>;
      case "DRIVER":
        return <Badge variant="warning">Driver</Badge>;
      default:
        return <Badge variant="neutral">Employee</Badge>;
    }
  };

  return (
    <UserGuard allowedRoles={["ADMIN"]}>
      <div className="space-y-8">
        <PageHeader
          title="Users Directory"
          subtitle="Manage workforce accounts, access tiers, and departmental assignments."
          actions={
            <Button
              variant="primary"
              size="sm"
              icon={<UserPlus size={14} />}
              onClick={() => setIsCreating(true)}
            >
              Add New User
            </Button>
          }
        />

        {/* 4-Stat Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Total Personnel"
            value={loading ? "..." : users.length}
            hint="Registered workspace accounts"
            icon={<Users size={18} />}
          />
          <StatCard
            label="Active Employees"
            value={loading ? "..." : users.filter((u) => u.role === "EMPLOYEE").length}
            hint="Field staff & technicians"
            icon={<UserCheck size={18} />}
          />
          <StatCard
            label="Fleet Drivers"
            value={loading ? "..." : users.filter((u) => u.role === "DRIVER").length}
            hint="Logistics & vehicle operations"
            icon={<Truck size={18} />}
          />
          <StatCard
            label="Supervisors & Admins"
            value={
              loading
                ? "..."
                : users.filter((u) => u.role === "SUPERVISOR" || u.role === "ADMIN").length
            }
            hint="Management & approvals"
            icon={<Shield size={18} />}
          />
        </div>

        {/* User Creation Drawer / Modal Form */}
        {isCreating && (
          <Card className="border-slate-900 shadow-sm animate-in fade-in-50 duration-200">
            <CardHeader
              title="Add New Personnel"
              subtitle="Provision an account with site access and role authorization"
              action={
                <button
                  onClick={() => setIsCreating(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-900 hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              }
            />
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full Name"
                  name="name"
                  required
                  placeholder="e.g. Tariq Al-Mansoor"
                />
                <Input
                  label="Work Email"
                  type="email"
                  name="email"
                  required
                  placeholder="tariq@adamops.com"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select label="Role / Permission Tier" name="role" required>
                  <option value="EMPLOYEE">Employee (Field Staff)</option>
                  <option value="SUPERVISOR">Supervisor (Site Lead)</option>
                  <option value="DRIVER">Driver (Logistics)</option>
                  <option value="ADMIN">Administrator (Full Access)</option>
                </Select>

                <Select label="Department" name="department" required>
                  <option value="Operations">Operations</option>
                  <option value="HVAC">HVAC</option>
                  <option value="Transport">Transport & Logistics</option>
                  <option value="Administration">Administration</option>
                  <option value="Maintenance">Maintenance</option>
                </Select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsCreating(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Create Account
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* Filters and Search Strip */}
        <Card className="p-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name, email, department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-black focus:ring-1 focus:ring-black outline-none transition-colors"
              >
                <option value="ALL">All Roles</option>
                <option value="ADMIN">Admins</option>
                <option value="SUPERVISOR">Supervisors</option>
                <option value="DRIVER">Drivers</option>
                <option value="EMPLOYEE">Employees</option>
              </select>
              <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                {filteredUsers.length} users
              </span>
            </div>
          </div>
        </Card>

        {/* Users Data Table */}
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>User</TableHeaderCell>
                <TableHeaderCell>Department</TableHeaderCell>
                <TableHeaderCell>Role</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Member Since</TableHeaderCell>
                <TableHeaderCell align="right">Action</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                    Loading users directory...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <EmptyTableRow colSpan={6} message="No users match the search criteria." />
              ) : (
                filteredUsers.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-xs flex items-center justify-center shrink-0">
                          {u.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-medium text-slate-950 text-sm">{u.name}</div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">
                      {u.department || "General"}
                    </TableCell>
                    <TableCell>{getRoleBadge(u.role)}</TableCell>
                    <TableCell>
                      <Badge variant={u.status === "ACTIVE" ? "success" : "neutral"}>
                        {u.status || "Active"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500 tabular-nums">
                      {new Date(u.createdAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell align="right">
                      <Link href={`/admin/attendance/${u.id}`}>
                        <Button variant="secondary" size="sm">
                          Logs
                        </Button>
                      </Link>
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
