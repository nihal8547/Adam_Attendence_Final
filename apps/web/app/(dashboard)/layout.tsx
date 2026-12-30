"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "../../providers/AuthProvider";
import {
  LayoutDashboard,
  User,
  Calendar,
  Clock,
  Truck,
  MapPin,
  ClipboardList,
  CheckSquare,
  Users,
  Shield,
  Settings,
  ChevronsUpDown,
  LogOut,
  Search,
  Bell,
  Menu,
  X,
  Check,
  Building2,
  ExternalLink,
  Webhook,
  QrCode,
  ScanLine,
} from "lucide-react";
import { loadQrSetup } from "../../lib/attendanceQr";
import Badge from "../../components/ui/Badge";
import { TrackingProvider, useTracking } from "../../providers/TrackingProvider";

type NavItem = [string, string, React.ReactNode, string[]?];
type NavSection = { title: string; items: NavItem[]; allowedRoles?: string[] };

const sections: NavSection[] = [
  {
    title: "OVERVIEW",
    items: [
      ["Admin Dashboard", "/admin", <LayoutDashboard size={16} key="1" />, ["ADMIN"]],
      ["Employee Portal", "/employee", <User size={16} key="2" />, ["EMPLOYEE", "SUPERVISOR", "ADMIN"]],
      ["Driver Portal", "/driver", <Truck size={16} key="3" />, ["DRIVER", "ADMIN"]],
    ],
  },
  {
    title: "OPERATIONS",
    items: [
      ["My QR Code", "/my-qr", <QrCode size={16} key="14" />, ["EMPLOYEE", "DRIVER", "SUPERVISOR", "ADMIN"]],
      ["Scan Attendance", "/scan", <ScanLine size={16} key="15" />, ["DRIVER", "SUPERVISOR", "ADMIN"]],
      ["Workforce Attendance", "/admin/attendance", <Calendar size={16} key="4" />, ["ADMIN", "SUPERVISOR"]],
      ["My Attendance", "/employee/attendance", <Clock size={16} key="5" />, ["EMPLOYEE", "SUPERVISOR", "ADMIN"]],
      ["Driver Attendance", "/driver/attendance", <Truck size={16} key="6" />, ["DRIVER", "ADMIN"]],
      ["Location Status", "/admin/location-status", <MapPin size={16} key="7" />, ["ADMIN", "SUPERVISOR"]],
      ["Jobs Management", "/admin/jobs", <ClipboardList size={16} key="8" />, ["ADMIN", "SUPERVISOR"]],
      ["My Assigned Jobs", "/assigned-jobs", <CheckSquare size={16} key="9" />, ["EMPLOYEE", "DRIVER", "SUPERVISOR", "ADMIN"]],
    ],
  },
  {
    title: "SETTINGS",
    allowedRoles: ["ADMIN"],
    items: [
      ["Users Directory", "/admin/users", <Users size={16} key="10" />, ["ADMIN"]],
      ["Roles & Permissions", "/admin/roles", <Shield size={16} key="11" />, ["ADMIN"]],
      ["API & Webhooks", "/admin/integrations", <Webhook size={16} key="13" />, ["ADMIN"]],
      ["System Settings", "/admin/settings", <Settings size={16} key="12" />, ["ADMIN"]],
    ],
  },
];

function GpsStatusBadge() {
  const { user } = useAuth();
  const { trackingStatus, isLiveBroadcasting, toggleLiveBroadcasting } = useTracking();

  if (!user) return null;

  if (trackingStatus === "active" || trackingStatus === "broadcasting") {
    return (
      <button
        onClick={toggleLiveBroadcasting}
        title={isLiveBroadcasting ? "Click to stop live GPS broadcast" : "Live GPS active (Punched in)"}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs hover:bg-emerald-100 transition-colors"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span className="hidden sm:inline">Live GPS:</span> {isLiveBroadcasting ? "Broadcasting" : "Active"}
      </button>
    );
  }

  if (trackingStatus === "buffered_offline") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <span className="w-2 h-2 rounded-full bg-amber-500" />
        GPS Buffered
      </span>
    );
  }

  return (
    <button
      onClick={toggleLiveBroadcasting}
      title="Click to start broadcasting your live GPS location"
      className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 hover:text-slate-900 transition-colors"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
      <span>Broadcast GPS</span>
    </button>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <TrackingProvider>
      <DashboardContent>{children}</DashboardContent>
    </TrackingProvider>
  );
}

function DashboardContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isTenantOpen, setIsTenantOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState("Adam HQ - Riyadh");
  const { user, loading, logout } = useAuth();

  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  // Keep the QR key on the phone, so "My QR Code" opens without internet even if it was never opened before.
  const userId = user?.id;
  useEffect(() => {
    if (userId) loadQrSetup(userId).catch(() => {});
  }, [userId]);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
          <span className="text-xs font-medium text-slate-500">Loading workspace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    router.push("/login");
    return null;
  }

  const visibleSections = sections
    .filter((s) => !s.allowedRoles || s.allowedRoles.includes(user.role))
    .map((s) => ({
      ...s,
      items: s.items.filter((item) => !item[3] || item[3].includes(user.role)),
    }))
    .filter((s) => s.items.length > 0);

  const workspaces = [
    { id: "1", name: "Adam HQ - Riyadh", role: "Main Site" },
    { id: "2", name: "Metro Extension Line", role: "Field Ops" },
    { id: "3", name: "Logistics Hub North", role: "Warehouse" },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-950 flex antialiased">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Fixed Left Sidebar (w-[272px], border-r border-slate-200, bg-white) */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-[272px] bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          isMobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"
        }`}
      >
        {/* Workspace / Tenant Switcher */}
        <div className="relative p-3 border-b border-slate-200">
          <div className="flex items-center justify-between gap-1">
            <button
              onClick={() => setIsTenantOpen(!isTenantOpen)}
              className="flex-1 flex items-center justify-between p-2 rounded-lg hover:bg-slate-100 transition-colors text-left group min-w-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-md bg-[#0A0A0A] text-white flex items-center justify-center font-semibold text-sm shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0">
                  A
                </div>
                <div className="truncate">
                  <div className="text-sm font-semibold tracking-tight text-slate-950 truncate leading-snug">
                    {selectedTenant}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                    Enterprise ERP
                  </div>
                </div>
              </div>
              <ChevronsUpDown size={15} className="text-slate-400 group-hover:text-slate-700 shrink-0 ml-1" />
            </button>

            {/* Mobile close button */}
            <button
              onClick={() => setIsMobileOpen(false)}
              className="lg:hidden p-2 text-slate-400 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          </div>

          {/* Tenant Dropdown */}
          {isTenantOpen && (
            <div className="absolute top-[calc(100%+4px)] left-3 right-3 z-50 rounded-lg border border-slate-200 bg-white p-1.5 shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
              <div className="px-2 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Workspaces
              </div>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  onClick={() => {
                    setSelectedTenant(ws.name);
                    setIsTenantOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs font-medium hover:bg-slate-100 text-left transition-colors"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Building2 size={13} className="text-slate-400" />
                    <span className="truncate text-slate-900">{ws.name}</span>
                  </div>
                  {selectedTenant === ws.name && <Check size={13} className="text-slate-900 shrink-0" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {visibleSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 select-none">
                {section.title}
              </div>
              <div className="space-y-0.5">
                {section.items.map(([label, href, icon]) => {
                  const isActive =
                    pathname === href ||
                    (pathname?.startsWith(href + "/") && href !== "/admin" && href !== "/employee" && href !== "/driver");
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`h-9 rounded-md px-3 text-sm font-medium flex items-center gap-3 transition-colors ${
                        isActive
                          ? "bg-[#0A0A0A] text-white hover:bg-[#262626]"
                          : "text-slate-600 hover:text-slate-950 hover:bg-slate-100"
                      }`}
                    >
                      <span className={`shrink-0 ${isActive ? "text-white" : "text-slate-500"}`}>
                        {icon}
                      </span>
                      <span className="truncate">{label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Mini Profile / Footer */}
        <div className="p-3 border-t border-slate-200 bg-white">
          <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50/80 border border-slate-200/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-900 font-semibold text-xs flex items-center justify-center shrink-0 tabular-nums">
                {user.name.substring(0, 2).toUpperCase()}
              </div>
              <div className="truncate">
                <div className="text-xs font-semibold text-slate-950 truncate leading-tight">
                  {user.name}
                </div>
                <div className="text-[11px] text-slate-500 font-normal truncate mt-0.5">
                  {user.role}
                </div>
              </div>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="p-1.5 text-slate-400 hover:text-slate-950 hover:bg-slate-200/60 rounded-md transition-colors shrink-0"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[272px] flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open sidebar"
            >
              <Menu size={20} />
            </button>

            {/* Quick search input */}
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 w-64 hover:border-slate-300 transition-colors">
              <Search size={14} className="text-slate-400" />
              <span>Search resources, jobs...</span>
              <kbd className="ml-auto text-[10px] font-mono bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-500 shadow-[0_1px_1px_rgba(0,0,0,0.05)]">
                ⌘K
              </kbd>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <GpsStatusBadge />

            <Badge variant="success" className="hidden sm:inline-flex">
              ● All Systems Live
            </Badge>

            <button
              title="Notifications"
              className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors relative"
            >
              <Bell size={16} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#0A0A0A]" />
            </button>

            <div className="hidden sm:block h-4 w-px bg-slate-200 mx-0.5 sm:mx-1" />

            <div className="hidden sm:block text-xs text-slate-500 font-medium truncate max-w-[140px] md:max-w-none">
              <span className="hidden md:inline">Logged in as </span>
              <span className="font-semibold text-slate-950 truncate">{user.email || user.name}</span>
            </div>
          </div>
        </header>

        {/* Page canvas: Pure white #FFFFFF for page canvas */}
        <main className="flex-1 bg-white p-3.5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
