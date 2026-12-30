"use client";

import Link from "next/link";
import React, { useState, useEffect } from "react";
import api from "../../../../lib/api";
import UserGuard from "../../../../components/UserGuard";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { Card, CardHeader } from "../../../../components/ui/Card";
import { Button } from "../../../../components/ui/Button";
import { Input, Select } from "../../../../components/ui/Input";
import { Badge } from "../../../../components/ui/Badge";
import { Save, Building2, Bell, Shield, Clock } from "lucide-react";

type SystemConfig = {
  companyName: string;
  supportEmail: string;
  timezone: string;
  workingHours: string;
  emailAlerts: boolean;
  weeklyReports: boolean;
  smsAlerts: boolean;
  appUpdates: boolean;
  workerSelfPunch: boolean;
};

export default function SettingsPage() {
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get("/settings");
        setConfig(res.data);
      } catch (err) {
        console.error("Failed to fetch settings", err);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const res = await api.put("/settings", config);
      setConfig(res.data);
      alert("Settings saved successfully!");
    } catch (err) {
      console.error("Failed to save settings", err);
      alert("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-sm text-slate-400">
        Loading system configurations...
      </div>
    );
  }

  if (!config) {
    return (
      <div className="py-24 text-center text-sm text-red-500">
        Failed to load system settings.
      </div>
    );
  }

  return (
    <UserGuard allowedRoles={["ADMIN"]}>
      <form onSubmit={handleSave} className="space-y-8">
        <PageHeader
          title="System Settings"
          subtitle="Configure tenant profile, operational schedules, notifications, and security defaults."
          actions={
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={saving}
              icon={<Save size={14} />}
            >
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main 2 columns: General Profile & Working Hours */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader
                title="Company Profile"
                subtitle="Organization metadata visible across exported reports and punch slips"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Organization / Tenant Name"
                  value={config.companyName}
                  onChange={(e) => setConfig({ ...config, companyName: e.target.value })}
                  required
                />
                <Input
                  label="Administrative Support Email"
                  type="email"
                  value={config.supportEmail}
                  onChange={(e) => setConfig({ ...config, supportEmail: e.target.value })}
                  required
                />
                <Select
                  label="System Timezone"
                  value={config.timezone}
                  onChange={(e) => setConfig({ ...config, timezone: e.target.value })}
                >
                  <option value="Asia/Riyadh">Asia/Riyadh (GMT+3)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GMT+4)</option>
                  <option value="Europe/London">Europe/London (GMT+0/1)</option>
                  <option value="UTC">Coordinated Universal Time (UTC)</option>
                </Select>
                <Input
                  label="Standard Working Shift Hours"
                  value={config.workingHours}
                  onChange={(e) => setConfig({ ...config, workingHours: e.target.value })}
                  required
                />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Employee Attendance"
                subtitle="How employees are punched in and out"
              />
              <label className="flex items-start justify-between gap-4 p-3 rounded-lg border border-slate-200 hover:bg-slate-50/50 cursor-pointer transition-colors">
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-slate-950">Let employees punch themselves</div>
                  <div className="text-xs text-slate-500">
                    Off: a driver or supervisor scans the employee&apos;s QR code, only inside the radius of the assigned job.
                    On: employees also get the punch button, which allows punches from outside the site.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.workerSelfPunch}
                  onChange={(e) => setConfig({ ...config, workerSelfPunch: e.target.checked })}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-black focus:ring-black accent-black cursor-pointer"
                />
              </label>
            </Card>

            <Card>
              <CardHeader
                title="Notification Channels & Alerts"
                subtitle="Automatic alerts dispatched for late arrivals and geofence deviations"
              />
              <div className="space-y-4">
                {[
                  {
                    key: "emailAlerts",
                    label: "Email Incident Alerts",
                    desc: "Send instant notification to admins when an unauthorized punch occurs",
                    checked: config.emailAlerts,
                  },
                  {
                    key: "weeklyReports",
                    label: "Weekly Executive Digest",
                    desc: "Email aggregated workforce timesheets every Monday morning",
                    checked: config.weeklyReports,
                  },
                  {
                    key: "smsAlerts",
                    label: "SMS Urgent Broadcasts",
                    desc: "Transmit emergency dispatches to field drivers and supervisors",
                    checked: config.smsAlerts,
                  },
                  {
                    key: "appUpdates",
                    label: "PWA System Updates",
                    desc: "Notify workers when offline app service-worker upgrades are deployed",
                    checked: config.appUpdates,
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-4 p-3 rounded-lg border border-slate-200 hover:bg-slate-50/50 cursor-pointer transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium text-slate-950">{item.label}</div>
                      <div className="text-xs text-slate-500">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) =>
                        setConfig({ ...config, [item.key]: e.target.checked } as any)
                      }
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-black focus:ring-black accent-black cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </Card>
          </div>

          {/* Right column: Security & Environment Info */}
          <div className="space-y-6">
            <Card>
              <CardHeader
                title="Environment & Version"
                subtitle="Deployment runtime information"
              />
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-slate-500">Instance Tier</span>
                  <Badge variant="neutral">Enterprise Dedicated</Badge>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-slate-500">API Version</span>
                  <span className="font-mono text-slate-900 font-medium">v2.4.0-stable</span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-slate-500">Database Engine</span>
                  <span className="font-mono text-slate-900 font-medium">PostgreSQL 16</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">GPS Sync Accuracy</span>
                  <Badge variant="success">High (&lt;10m)</Badge>
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Data Retention"
                subtitle="Regulatory compliance policies"
              />
              <p className="text-xs text-slate-600 leading-relaxed">
                Attendance logs, punches, and geocoded checkpoints are immutable and preserved for 7 years under corporate compliance auditing regulations.
              </p>
            </Card>
          </div>
        </div>
      </form>
    </UserGuard>
  );
}
