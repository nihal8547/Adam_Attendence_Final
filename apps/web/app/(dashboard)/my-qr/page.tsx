"use client";

import React from "react";
import MyQrCode from "../../../components/MyQrCode";
import UserGuard from "../../../components/UserGuard";
import { Card } from "../../../components/ui/Card";
import { PageHeader } from "../../../components/ui/PageHeader";
import { useAuth } from "../../../providers/AuthProvider";

export default function MyQrPage() {
  const { user } = useAuth();
  return (
    <UserGuard allowedRoles={["EMPLOYEE", "DRIVER", "SUPERVISOR", "ADMIN"]}>
      <div className="space-y-8">
        <PageHeader title="My QR Code" subtitle="Your attendance code. It also works without internet." />
        <Card>{user && <MyQrCode user={user} />}</Card>
      </div>
    </UserGuard>
  );
}
