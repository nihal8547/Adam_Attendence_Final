"use client";

import React, { useState, useEffect } from "react";
import api from "../../../../lib/api";
import UserGuard from "../../../../components/UserGuard";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { Card } from "../../../../components/ui/Card";
import { Badge } from "../../../../components/ui/Badge";
import { Button } from "../../../../components/ui/Button";
import { Input } from "../../../../components/ui/Input";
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
  Key,
  Webhook,
  Code2,
  Plus,
  Trash2,
  Ban,
  Check,
  Copy,
  Send,
  Activity,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Clock,
  Radio,
  FileCode,
  X,
} from "lucide-react";

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  status: string;
  permissions: string[];
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

interface WebhookItem {
  id: string;
  name: string;
  url: string;
  secret: string;
  events: string[];
  status: string;
  createdAt: string;
  deliveries?: {
    id: string;
    event: string;
    statusCode: number | null;
    success: boolean;
    durationMs: number | null;
    deliveredAt: string;
  }[];
}

interface WebhookDeliveryItem {
  id: string;
  event: string;
  payload: string;
  statusCode: number | null;
  response: string | null;
  success: boolean;
  durationMs: number | null;
  deliveredAt: string;
}

export default function IntegrationsPage() {
  const [activeTab, setActiveTab] = useState<"KEYS" | "WEBHOOKS" | "DOCS">("KEYS");
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [loading, setLoading] = useState(true);

  // New Key Modal & Form
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keyExpiry, setKeyExpiry] = useState("0");
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    "attendance:read",
    "jobs:read",
    "users:read",
    "tracking:read",
  ]);
  const [rawCreatedKey, setRawCreatedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);

  // New Webhook Modal & Form
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [webhookName, setWebhookName] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "attendance.punch_in",
    "attendance.punch_out",
    "job.created",
    "job.status_updated",
  ]);
  const [creatingWebhook, setCreatingWebhook] = useState(false);

  // Webhook Test & Logs State
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; status: number | null; success: boolean; message: string } | null>(null);
  const [activeLogsWebhook, setActiveLogsWebhook] = useState<WebhookItem | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryItem[]>([]);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);

  // Code Samples Language State
  const [codeLang, setCodeLang] = useState<"curl" | "node" | "python">("node");

  const fetchData = async () => {
    setLoading(true);
    try {
      const [keysRes, webhooksRes] = await Promise.all([
        api.get("/integrations/keys"),
        api.get("/integrations/webhooks"),
      ]);
      setKeys(Array.isArray(keysRes.data) ? keysRes.data : []);
      setWebhooks(Array.isArray(webhooksRes.data) ? webhooksRes.data : []);
    } catch (err) {
      console.error("Failed to load integrations", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    setCreatingKey(true);
    try {
      const res = await api.post("/integrations/keys", {
        name: keyName.trim(),
        permissions: selectedPermissions,
        expiresInDays: Number(keyExpiry),
      });
      setRawCreatedKey(res.data.rawKey);
      setKeys([res.data, ...keys]);
      setKeyName("");
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to create API key");
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (id: string) => {
    if (!confirm("Are you sure you want to revoke this API key? External systems using it will immediately be denied.")) return;
    try {
      await api.patch(`/integrations/keys/${id}/revoke`);
      setKeys(keys.map((k) => (k.id === id ? { ...k, status: "REVOKED" } : k)));
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to revoke key");
    }
  };

  const handleDeleteKey = async (id: string) => {
    if (!confirm("Permanently delete this API key?")) return;
    try {
      await api.delete(`/integrations/keys/${id}`);
      setKeys(keys.filter((k) => k.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to delete key");
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webhookName.trim() || !webhookUrl.trim()) return;
    setCreatingWebhook(true);
    try {
      const res = await api.post("/integrations/webhooks", {
        name: webhookName.trim(),
        url: webhookUrl.trim(),
        events: selectedEvents,
      });
      setWebhooks([res.data, ...webhooks]);
      setShowWebhookModal(false);
      setWebhookName("");
      setWebhookUrl("");
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to create webhook");
    } finally {
      setCreatingWebhook(false);
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    if (!confirm("Permanently delete this webhook endpoint?")) return;
    try {
      await api.delete(`/integrations/webhooks/${id}`);
      setWebhooks(webhooks.filter((w) => w.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to delete webhook");
    }
  };

  const handleToggleWebhook = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === "ACTIVE" ? "DISABLED" : "ACTIVE";
    try {
      await api.patch(`/integrations/webhooks/${id}`, { status: nextStatus });
      setWebhooks(webhooks.map((w) => (w.id === id ? { ...w, status: nextStatus } : w)));
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to update webhook");
    }
  };

  const handleTestWebhook = async (id: string) => {
    setTestingId(id);
    setTestResult(null);
    try {
      const res = await api.post(`/integrations/webhooks/${id}/test`);
      setTestResult({
        id,
        status: res.data.statusCode,
        success: res.data.success,
        message: res.data.success
          ? `Delivered 200 OK in ${res.data.durationMs}ms`
          : `Failed: ${res.data.response || "No response"} (${res.data.statusCode || "Error"})`,
      });
      fetchData();
    } catch (err: any) {
      setTestResult({
        id,
        status: 500,
        success: false,
        message: err.response?.data?.error || "Network error",
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleOpenLogs = async (webhook: WebhookItem) => {
    setActiveLogsWebhook(webhook);
    setLoadingDeliveries(true);
    try {
      const res = await api.get(`/integrations/webhooks/${webhook.id}/deliveries`);
      setDeliveries(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load deliveries", err);
    } finally {
      setLoadingDeliveries(false);
    }
  };

  return (
    <UserGuard allowedRoles={["ADMIN"]}>
      <div className="space-y-6">
        <PageHeader
          title="API & Webhook Integrations"
          subtitle="Connect other projects, websites, CRM, payroll, and mobile apps with Adam Attendance ERP data in real-time."
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={14} className={loading ? "animate-spin" : ""} />}
              onClick={fetchData}
            >
              Refresh
            </Button>
          }
        />

        {/* 4 Metrics Highlight Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Active API Keys</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {keys.filter((k) => k.status === "ACTIVE").length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">External project access</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Key size={20} />
            </div>
          </Card>

          <Card className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Registered Webhooks</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{webhooks.length}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Real-time push listeners</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Webhook size={20} />
            </div>
          </Card>

          <Card className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Public REST API</div>
              <div className="text-sm font-semibold text-emerald-700 mt-1 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live / Online
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">/api/v1/external</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-slate-50 text-slate-700 flex items-center justify-center">
              <Radio size={20} />
            </div>
          </Card>

          <Card className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Signature Security</div>
              <div className="text-sm font-semibold text-slate-900 mt-1">HMAC-SHA256</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Tamper-proof event packets</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShieldCheck size={20} />
            </div>
          </Card>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200">
          <button
            onClick={() => setActiveTab("KEYS")}
            className={`pb-3 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === "KEYS"
                ? "border-black text-black"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Key size={14} />
            API Keys ({keys.length})
          </button>
          <button
            onClick={() => setActiveTab("WEBHOOKS")}
            className={`pb-3 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === "WEBHOOKS"
                ? "border-black text-black"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Webhook size={14} />
            Outbound Webhooks ({webhooks.length})
          </button>
          <button
            onClick={() => setActiveTab("DOCS")}
            className={`pb-3 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors ${
              activeTab === "DOCS"
                ? "border-black text-black"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Code2 size={14} />
            Integration Code &amp; Documentation
          </button>
        </div>

        {/* ===================== TAB 1: API KEYS ===================== */}
        {activeTab === "KEYS" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">API Access Tokens</h3>
                <p className="text-xs text-slate-500">
                  Generate secure keys to allow other websites or backend applications to query attendance, create jobs, and stream coordinates.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => {
                  setRawCreatedKey(null);
                  setShowKeyModal(true);
                }}
              >
                Create API Key
              </Button>
            </div>

            <Card className="p-0 overflow-hidden">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Key Name</TableHeaderCell>
                    <TableHeaderCell>Token Identifier</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Scopes / Permissions</TableHeaderCell>
                    <TableHeaderCell>Last Used</TableHeaderCell>
                    <TableHeaderCell align="right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                        Loading API keys...
                      </td>
                    </tr>
                  ) : keys.length === 0 ? (
                    <EmptyTableRow
                      colSpan={6}
                      message="No API keys generated yet. Click 'Create API Key' to grant access to an external project."
                    />
                  ) : (
                    keys.map((k) => (
                      <TableRow key={k.id}>
                        <TableCell>
                          <div className="font-semibold text-slate-900 text-xs">{k.name}</div>
                          <div className="text-[11px] text-slate-400">
                            Created {new Date(k.createdAt).toLocaleDateString()}
                          </div>
                        </TableCell>
                        <TableCell>
                          <code className="text-xs font-mono bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                            {k.prefix}
                          </code>
                        </TableCell>
                        <TableCell>
                          <Badge variant={k.status === "ACTIVE" ? "success" : "neutral"}>
                            {k.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {k.permissions.map((p) => (
                              <span
                                key={p}
                                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs text-slate-500">
                            {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "Never used"}
                          </span>
                        </TableCell>
                        <TableCell align="right">
                          <div className="flex items-center justify-end gap-1.5">
                            {k.status === "ACTIVE" && (
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={<Ban size={12} className="text-amber-600" />}
                                onClick={() => handleRevokeKey(k.id)}
                              >
                                Revoke
                              </Button>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={<Trash2 size={12} className="text-red-600" />}
                              onClick={() => handleDeleteKey(k.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </div>
        )}

        {/* ===================== TAB 2: WEBHOOKS ===================== */}
        {activeTab === "WEBHOOKS" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Configured Webhook Endpoints</h3>
                <p className="text-xs text-slate-500">
                  When employees punch in or jobs update, Adam ERP sends real-time HTTP POST notifications to your URLs.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => setShowWebhookModal(true)}
              >
                Add Webhook
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {loading ? (
                <Card className="p-8 text-center text-xs text-slate-400">Loading webhooks...</Card>
              ) : webhooks.length === 0 ? (
                <Card className="p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                    <Webhook size={24} />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">No Webhooks Registered</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Add a destination URL to receive automatic updates whenever shifts start, punches occur, or tasks are completed.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Plus size={14} />}
                    onClick={() => setShowWebhookModal(true)}
                  >
                    Add Your First Webhook
                  </Button>
                </Card>
              ) : (
                webhooks.map((w) => (
                  <Card key={w.id} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 text-sm">{w.name}</span>
                          <Badge variant={w.status === "ACTIVE" ? "success" : "neutral"}>
                            {w.status}
                          </Badge>
                        </div>
                        <div className="text-xs font-mono text-slate-600 mt-1 break-all bg-slate-50 px-2 py-1 rounded border border-slate-200 inline-block">
                          {w.url}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Send size={12} className={testingId === w.id ? "animate-spin" : ""} />}
                          disabled={testingId === w.id}
                          onClick={() => handleTestWebhook(w.id)}
                        >
                          {testingId === w.id ? "Testing..." : "Send Test Ping"}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Clock size={12} />}
                          onClick={() => handleOpenLogs(w)}
                        >
                          View Logs
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleToggleWebhook(w.id, w.status)}
                        >
                          {w.status === "ACTIVE" ? "Pause" : "Enable"}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Trash2 size={12} className="text-red-600" />}
                          onClick={() => handleDeleteWebhook(w.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>

                    {/* Test result alert */}
                    {testResult && testResult.id === w.id && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg border ${
                          testResult.success
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-red-50 text-red-800 border-red-200"
                        }`}
                      >
                        <b>Test Ping Result:</b> {testResult.message}
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-slate-400 font-medium text-[11px]">Triggers:</span>
                        {w.events.map((evt) => (
                          <span
                            key={evt}
                            className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-[11px] font-mono border border-blue-200"
                          >
                            {evt}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span>Signing Secret:</span>
                        <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-800 font-mono">
                          {w.secret.substring(0, 10)}...
                        </code>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 3: DOCUMENTATION & CODE GENERATOR ===================== */}
        {activeTab === "DOCS" && (
          <div className="space-y-6">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    How to Connect Other Projects with Adam ERP
                  </h3>
                  <p className="text-xs text-slate-500">
                    Use these production-tested code snippets to pull attendance or handle real-time webhook events in your external application.
                  </p>
                </div>

                {/* Language Selector */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                  <button
                    onClick={() => setCodeLang("node")}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      codeLang === "node" ? "bg-white text-black shadow-xs" : "text-slate-600 hover:text-black"
                    }`}
                  >
                    Node.js / Next.js
                  </button>
                  <button
                    onClick={() => setCodeLang("curl")}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      codeLang === "curl" ? "bg-white text-black shadow-xs" : "text-slate-600 hover:text-black"
                    }`}
                  >
                    cURL (CLI)
                  </button>
                  <button
                    onClick={() => setCodeLang("python")}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      codeLang === "python" ? "bg-white text-black shadow-xs" : "text-slate-600 hover:text-black"
                    }`}
                  >
                    Python
                  </button>
                </div>
              </div>

              {/* Code Blocks */}
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
                    <FileCode size={13} className="text-blue-600" />
                    1. Fetching Workforce Attendance from Other Project
                  </div>
                  <pre className="p-4 bg-slate-950 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
                    {codeLang === "curl" &&
`curl -X GET "http://localhost:4000/api/v1/external/attendance?limit=50" \\
  -H "X-API-Key: adam_live_YOUR_API_KEY_HERE"`}
                    {codeLang === "node" &&
`// In your external Next.js, Express, or Node.js project:
const response = await fetch("http://localhost:4000/api/v1/external/attendance", {
  headers: {
    "X-API-Key": "adam_live_YOUR_API_KEY_HERE",
  },
});
const data = await response.json();
console.log("Workforce Attendance Records:", data.data);`}
                    {codeLang === "python" &&
`import requests

url = "http://localhost:4000/api/v1/external/attendance"
headers = {"X-API-Key": "adam_live_YOUR_API_KEY_HERE"}

res = requests.get(url, headers=headers)
print("Records:", res.json()["data"])`}
                  </pre>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-emerald-600" />
                    2. Verifying Incoming Webhook Signature in Other Project
                  </div>
                  <pre className="p-4 bg-slate-950 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
                    {codeLang === "node" &&
`// In your other project's webhook receiver route (e.g. /api/webhooks/adam):
import crypto from "crypto";

export async function POST(req) {
  const signatureHeader = req.headers.get("x-adam-signature"); // e.g. "t=1730000000,v1=abc..."
  const rawBody = await req.text();
  const secret = process.env.ADAM_WEBHOOK_SECRET; // e.g. "whsec_..."

  const [tPart, v1Part] = signatureHeader.split(",");
  const timestamp = tPart.split("=")[1];
  const expectedSig = v1Part.split("=")[1];

  const computedSig = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest("hex");

  if (computedSig !== expectedSig) {
    return new Response("Invalid Signature", { status: 401 });
  }

  const event = JSON.parse(rawBody);
  console.log("Verified Adam ERP event received:", event.event, event.data);
  return new Response("OK", { status: 200 });
}`}
                    {codeLang === "curl" &&
`# Adam ERP dispatches to your endpoint with these headers:
# X-Adam-Event: attendance.punch_in
# X-Adam-Signature: t=1730000000,v1=4f3a2c...
# Body: { "event": "attendance.punch_in", "timestamp": "...", "data": { ... } }`}
                    {codeLang === "python" &&
`import hmac
import hashlib

def verify_adam_webhook(raw_body, signature_header, secret):
    parts = dict(p.split("=") for p in signature_header.split(","))
    timestamp = parts["t"]
    expected_sig = parts["v1"]

    computed_sig = hmac.new(
        secret.encode(),
        f"{timestamp}.{raw_body}".encode(),
        hashlib.sha256
    ).hexdigest()

    return hmac.compare_digest(computed_sig, expected_sig)`}
                  </pre>
                </div>
              </div>
            </Card>

            {/* REST API Endpoints Specification Reference */}
            <Card className="p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">Available External REST Endpoints</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded text-[10px]">GET</span>
                    <span className="font-mono text-slate-900 font-semibold">/api/v1/external/attendance</span>
                  </div>
                  <p className="text-slate-500 text-[11px]">Query attendance records by date range, role, or user.</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded text-[10px]">POST</span>
                    <span className="font-mono text-slate-900 font-semibold">/api/v1/external/attendance/punch</span>
                  </div>
                  <p className="text-slate-500 text-[11px]">Log punches from external hardware kiosks or remote portals.</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded text-[10px]">GET</span>
                    <span className="font-mono text-slate-900 font-semibold">/api/v1/external/users</span>
                  </div>
                  <p className="text-slate-500 text-[11px]">Sync roster of operatives, drivers, and supervisors.</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded text-[10px]">POST</span>
                    <span className="font-mono text-slate-900 font-semibold">/api/v1/external/jobs</span>
                  </div>
                  <p className="text-slate-500 text-[11px]">Dispatch new field tasks from external CRM or clinic apps.</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded text-[10px]">GET</span>
                    <span className="font-mono text-slate-900 font-semibold">/api/v1/external/tracking/live</span>
                  </div>
                  <p className="text-slate-500 text-[11px]">Fetch real-time GPS locations and duty status of all staff.</p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Modal: Create API Key */}
        {showKeyModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-base font-semibold text-slate-950">
                  {rawCreatedKey ? "API Key Generated" : "Generate New API Key"}
                </h3>
                <button
                  onClick={() => setShowKeyModal(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              {rawCreatedKey ? (
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                    <b>Important:</b> Copy this API key now. It will not be shown again.
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      readOnly
                      value={rawCreatedKey}
                      className="w-full bg-slate-100 border border-slate-300 font-mono text-xs p-2.5 rounded-lg pr-10 text-slate-900 select-all"
                    />
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(rawCreatedKey);
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 2000);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-black p-1"
                    >
                      {copiedKey ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                    </button>
                  </div>

                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() => setShowKeyModal(false)}
                  >
                    Done
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleCreateKey} className="space-y-4">
                  <Input
                    label="Application / Key Name"
                    placeholder="e.g. Focus Website Clinic Portal"
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    required
                  />

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Expiration</label>
                    <select
                      value={keyExpiry}
                      onChange={(e) => setKeyExpiry(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900 outline-none"
                    >
                      <option value="0">Never expires</option>
                      <option value="30">30 days</option>
                      <option value="90">90 days</option>
                      <option value="365">1 year</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-2">Permissions / Scopes</label>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {[
                        { id: "attendance:read", label: "Read Attendance Records" },
                        { id: "attendance:write", label: "Create External Punches" },
                        { id: "jobs:read", label: "Read Jobs & Field Tasks" },
                        { id: "jobs:write", label: "Create External Jobs" },
                        { id: "users:read", label: "Read Operatives Directory" },
                        { id: "tracking:read", label: "Stream Live GPS Locations" },
                      ].map((perm) => (
                        <label key={perm.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedPermissions.includes(perm.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedPermissions([...selectedPermissions, perm.id]);
                              } else {
                                setSelectedPermissions(selectedPermissions.filter((p) => p !== perm.id));
                              }
                            }}
                            className="rounded border-slate-300 text-black focus:ring-black"
                          />
                          <span>{perm.label}</span>
                          <code className="text-[10px] text-slate-400 font-mono ml-auto">({perm.id})</code>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Button variant="secondary" size="sm" type="button" onClick={() => setShowKeyModal(false)}>
                      Cancel
                    </Button>
                    <Button variant="primary" size="sm" type="submit" disabled={creatingKey}>
                      {creatingKey ? "Generating..." : "Generate Key"}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Modal: Add Webhook */}
        {showWebhookModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-base font-semibold text-slate-950">Add Webhook Endpoint</h3>
                <button
                  onClick={() => setShowWebhookModal(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateWebhook} className="space-y-4">
                <Input
                  label="Endpoint Name"
                  placeholder="e.g. Focus Project Webhook"
                  value={webhookName}
                  onChange={(e) => setWebhookName(e.target.value)}
                  required
                />

                <Input
                  label="Payload URL"
                  type="url"
                  placeholder="https://my-other-project.com/api/webhooks/adam"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  required
                />

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-2">Event Triggers</label>
                  <div className="space-y-2">
                    {[
                      { id: "attendance.punch_in", label: "Employee / Driver Punched In" },
                      { id: "attendance.punch_out", label: "Employee / Driver Punched Out" },
                      { id: "job.created", label: "New Job Created" },
                      { id: "job.status_updated", label: "Job Status Updated / Completed" },
                      { id: "*", label: "Subscribe to All Events (*)" },
                    ].map((evt) => (
                      <label key={evt.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedEvents.includes(evt.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedEvents([...selectedEvents, evt.id]);
                            } else {
                              setSelectedEvents(selectedEvents.filter((ev) => ev !== evt.id));
                            }
                          }}
                          className="rounded border-slate-300 text-black focus:ring-black"
                        />
                        <span>{evt.label}</span>
                        <code className="text-[10px] text-slate-400 font-mono ml-auto">({evt.id})</code>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button variant="secondary" size="sm" type="button" onClick={() => setShowWebhookModal(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" type="submit" disabled={creatingWebhook}>
                    {creatingWebhook ? "Registering..." : "Register Webhook"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Drawer / Modal: Delivery Logs */}
        {activeLogsWebhook && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-semibold text-slate-950">
                    Webhook Delivery Logs: {activeLogsWebhook.name}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">{activeLogsWebhook.url}</p>
                </div>
                <button
                  onClick={() => setActiveLogsWebhook(null)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {loadingDeliveries ? (
                  <div className="py-12 text-center text-xs text-slate-400">Loading delivery attempts...</div>
                ) : deliveries.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    No delivery events logged yet. Use &quot;Send Test Ping&quot; to send a test event.
                  </div>
                ) : (
                  deliveries.map((d) => (
                    <div
                      key={d.id}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge variant={d.success ? "success" : "error"}>
                            {d.statusCode ? `${d.statusCode} ${d.success ? "OK" : "ERR"}` : "FAILED"}
                          </Badge>
                          <code className="font-semibold text-slate-800">{d.event}</code>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(d.deliveredAt).toLocaleTimeString()} ({d.durationMs}ms)
                        </span>
                      </div>

                      {d.response && (
                        <div className="text-[11px] text-slate-600 font-mono bg-white p-2 rounded border border-slate-200 break-all">
                          Response: {d.response}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <Button variant="secondary" size="sm" onClick={() => setActiveLogsWebhook(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </UserGuard>
  );
}
