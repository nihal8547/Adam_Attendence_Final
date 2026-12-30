"use client";

import React, { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Clock, WifiOff } from "lucide-react";
import api from "../lib/api";
import { loadQrSetup, makeQrCode, QrSetup, savedQrSetup } from "../lib/attendanceQr";

type LastPunch = {
  id: string;
  type: "PUNCH_IN" | "PUNCH_OUT";
  punchedAt: string;
  site: string | null;
  markedBy: { name: string } | null;
};

const CHECK_MS = 15_000;

const timeOf = (iso: string) =>
  new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The signed-in person's own attendance QR code. It keeps working without internet. */
export default function MyQrCode({ user }: { user: { id: string; name: string } }) {
  const [setup, setSetup] = useState<QrSetup | null>(null);
  const [failed, setFailed] = useState(false);
  const [online, setOnline] = useState(true);
  const [code, setCode] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [last, setLast] = useState<LastPunch | null>(null);
  const lastId = useRef<string | null>(null);

  // The saved key shows a code at once. A fresh one replaces it when there is internet.
  useEffect(() => {
    let stopped = false;
    setSetup(savedQrSetup(user.id));
    const refresh = async () => {
      setOnline(navigator.onLine);
      try {
        const fresh = await loadQrSetup(user.id);
        if (stopped) return;
        setSetup(fresh);
        setOnline(true);
      } catch {
        if (!stopped) setFailed(true);
      }
    };
    refresh();
    const goOffline = () => setOnline(false);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", goOffline);
    return () => {
      stopped = true;
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", goOffline);
    };
  }, [user.id]);

  useEffect(() => {
    if (!setup) return;
    let stopped = false;
    const show = async () => {
      try {
        const next = await makeQrCode(user.id, setup);
        if (stopped) return;
        setCode(next.code);
        setSeconds(Math.ceil(next.changesInMs / 1000));
      } catch {
        if (!stopped) setFailed(true);
      }
    };
    show();
    const timer = setInterval(show, 1000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [setup, user.id]);

  // Someone else makes the punch, so this phone asks whether it is there yet.
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const { data } = await api.get(`/attendance/me?limit=1&_t=${Date.now()}`);
        const latest: LastPunch | undefined = data[0];
        if (stopped || !latest) return;
        setLast(latest);
        if (lastId.current !== latest.id) {
          if (lastId.current) {
            if (latest.type === "PUNCH_OUT") localStorage.removeItem(`adam_active_punch_${user.id}`);
            window.dispatchEvent(new Event("adam_punch_changed"));
          }
          lastId.current = latest.id;
        }
      } catch {
        // The next check tries again.
      }
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [user.id]);

  return (
    <div className="flex flex-col items-center gap-4 w-full text-center">
      <div className="w-full max-w-[300px] aspect-square rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-center">
        {code ? (
          <QRCodeSVG
            value={code}
            level="M"
            className="h-full w-full"
            role="img"
            aria-label={`Attendance QR code for ${user.name}`}
          />
        ) : (
          <p className="text-sm text-slate-500 px-4">
            {failed
              ? "Connect to the internet once to get your QR code. After that it also works offline."
              : "Getting your QR code..."}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <div className="text-base font-semibold text-slate-950">{user.name}</div>
        <div className="text-xs text-slate-500">
          Show this code to your driver or supervisor to punch in or out.
        </div>
        {code && (
          <div className="text-xs text-slate-500 tabular-nums">
            New code in {seconds} {seconds === 1 ? "second" : "seconds"}
          </div>
        )}
      </div>

      {!online && (
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
          <WifiOff size={14} className="text-amber-600 shrink-0" />
          No internet. {code ? "Your code still works." : ""}
        </div>
      )}

      {last && (
        <div
          aria-live="polite"
          className={`w-full max-w-lg p-3.5 rounded-xl border flex items-center gap-3 text-left ${
            last.type === "PUNCH_IN" ? "bg-emerald-50 border-emerald-200" : "bg-slate-50 border-slate-200"
          }`}
        >
          {last.type === "PUNCH_IN" ? (
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
          ) : (
            <Clock size={18} className="text-slate-500 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900">
              {last.type === "PUNCH_IN" ? "Punched in" : "Punched out"} {timeOf(last.punchedAt)}
            </div>
            <div className="text-xs text-slate-600">
              {last.site || "Site not recorded"}
              {last.markedBy ? ` • by ${last.markedBy.name}` : ""}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
