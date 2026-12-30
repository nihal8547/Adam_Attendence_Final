"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Role } from "../../../../providers/UserProvider";
import { ROLE_PERMISSIONS, AVAILABLE_PERMISSIONS } from "../../../../config/permissions";
import UserGuard from "../../../../components/UserGuard";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { Card, CardHeader } from "../../../../components/ui/Card";
import { Button } from "../../../../components/ui/Button";
import { Input } from "../../../../components/ui/Input";
import { Badge } from "../../../../components/ui/Badge";
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
} from "../../../../components/ui/Table";
import { Plus, Shield, X, Check } from "lucide-react";

export default function RolesManagementPage() {
  const [roles, setRoles] = useState<Record<Role, string[]>>(ROLE_PERMISSIONS);
  const [isCreating, setIsCreating] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");

  const togglePermission = (role: Role, permissionId: string) => {
    setRoles((prev) => {
      const rolePerms = prev[role] || [];
      if (rolePerms.includes(permissionId)) {
        return { ...prev, [role]: rolePerms.filter((p) => p !== permissionId) };
      } else {
        return { ...prev, [role]: [...rolePerms, permissionId] };
      }
    });
  };

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;

    const customRole = newRoleName.toUpperCase().replace(/\s+/g, "_") as Role;
    setRoles((prev) => ({ ...prev, [customRole]: [] }));
    setNewRoleName("");
    setIsCreating(false);
  };

  return (
    <UserGuard allowedRoles={["ADMIN"]}>
      <div className="space-y-8">
        <PageHeader
          title="Roles & Permissions"
          subtitle="Manage access control lists and granular authorization boundaries across tenant resources."
          actions={
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => setIsCreating(true)}
            >
              Add Custom Role
            </Button>
          }
        />

        {/* Custom Role Creation Drawer */}
        {isCreating && (
          <Card className="border-slate-900 shadow-sm animate-in fade-in-50 duration-200">
            <CardHeader
              title="Define New Security Role"
              subtitle="Create a new access role to bind custom permission subsets"
              action={
                <button
                  onClick={() => setIsCreating(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-900 hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              }
            />
            <form onSubmit={handleCreateRole} className="flex items-center gap-3">
              <div className="flex-1">
                <Input
                  placeholder="e.g. REGIONAL_DIRECTOR or SITE_INSPECTOR"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  autoFocus
                />
              </div>
              <Button type="submit" variant="primary" size="default">
                Save Role
              </Button>
            </form>
          </Card>
        )}

        {/* Permissions Matrix */}
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell className="w-72">Permission Capability</TableHeaderCell>
                {Object.keys(roles).map((role) => (
                  <TableHeaderCell key={role} align="center">
                    <span className="font-semibold text-slate-900">{role.replace("_", " ")}</span>
                  </TableHeaderCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {AVAILABLE_PERMISSIONS.map((perm) => (
                <TableRow key={perm.id}>
                  <TableCell>
                    <div className="font-medium text-slate-950 text-sm">{perm.label}</div>
                    <div className="font-mono text-[10px] text-slate-400 tracking-tight">
                      {perm.id}
                    </div>
                  </TableCell>
                  {Object.keys(roles).map((role) => {
                    const hasAccess = (roles[role as Role] || []).includes(perm.id);
                    return (
                      <TableCell key={`${role}-${perm.id}`} align="center">
                        <label className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={hasAccess}
                            onChange={() => togglePermission(role as Role, perm.id)}
                            className="h-4 w-4 rounded border-slate-300 text-black focus:ring-black accent-black cursor-pointer"
                          />
                        </label>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </UserGuard>
  );
}
