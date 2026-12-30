"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, LogIn, LogOut, MapPin, QrCode, Search, Users, XCircle } from "lucide-react";
import QrScanner from "../../../components/QrScanner";
import UserGuard from "../../../components/UserGuard";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card, CardHeader } from "../../../components/ui/Card";
import { Input } from "../../../components/ui/Input";
import { PageHeader } from "../../../components/ui/PageHeader";
import api from "../../../lib/api";
import { qrOwner } from "../../../lib/attendanceQr";
import { getCurrentCoordinates, PositionResult, reverseGeocode, watchCoordinates } from "../../../lib/geolocation";

type PunchType = "PUNCH_IN" | "PUNCH_OUT";
type Person = {
  id: string;
  name: string;
  role: string;
  department: string | null;
  openPunch: { punchedAt: string; site: string | null; markedBy: string | null } | null;
};
type Saved = {
  id: string;
  person: string;
  type: PunchType;
  punchedAt: string;
  site: string;
  locationText: string;
  distanceMeters: number;
  punchIn: { punchedAt: string; markedBy: string | null } | null;
};
type Result = { saved: Saved } | { error: string; person?: string };
type Fix = PositionResult & { at: number };

/** A saved punch leaves the screen by itself, so a line of people goes quickly. A problem stays until it is read. */
const SAVED_SHOWN_MS = 3000;
/** The same code is still in front of the camera after a scan. */
const SAME_PERSON_MS = 10_000;
/** An older GPS reading may be from the road, not from the site. */
const FIX_GOOD_MS = 30_000;
const ADDRESS_WAIT_MS = 2500;

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dateAndTime = (iso: string) =>
  new Date(iso).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function ScanPage() {
  return (
    <UserGuard allowedRoles={["DRIVER", "SUPERVISOR", "ADMIN"]}>
      <Scan />
    </UserGuard>
  );
}

function Scan() {
  const [type, setType] = useState<PunchType>("PUNCH_IN");
  const [tab, setTab] = useState<"scan" | "name">("scan");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [done, setDone] = useState<Saved[]>([]);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [peopleError, setPeopleError] = useState(false);
  const [search, setSearch] = useState("");
  const [fix, setFix] = useState<Fix | null>(null);
  const [gpsProblem, setGpsProblem] = useState("");

  const fixRef = useRef<Fix | null>(null);
  const working = useRef(false);
  const lastScan = useRef<{ owner: string; type: PunchType; at: number } | null>(null);

  const keepFix = useCallback((position: PositionResult) => {
    const next = { ...position, at: Date.now() };
    fixRef.current = next;
    setFix(next);
    setGpsProblem("");
    return next;
  }, []);

  useEffect(() => watchCoordinates(keepFix, () => {
    if (!fixRef.current) setGpsProblem("Location is off or blocked. Turn on GPS and allow location for this app.");
  }), [keepFix]);

  const loadPeople = useCallback(async () => {
    try {
      const { data } = await api.get(`/attendance/people?_t=${Date.now()}`);
      setPeople(data);
      setPeopleError(false);
    } catch {
      setPeopleError(true);
    }
  }, []);

  useEffect(() => {
    if (tab === "name") loadPeople();
  }, [tab, loadPeople]);

  useEffect(() => {
    if (!result || !("saved" in result)) return;
    const timer = setTimeout(() => setResult(null), SAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const send = async (path: "scan" | "mark", who: { code: string } | { userId: string }) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setResult(null);
    try {
      const saved = fixRef.current;
      const here = saved && Date.now() - saved.at < FIX_GOOD_MS ? saved : keepFix(await getCurrentCoordinates());
      const locationText = await Promise.race([
        reverseGeocode(here.latitude, here.longitude),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ADDRESS_WAIT_MS)),
      ]);
      const { data } = await api.post<Saved>(`/attendance/${path}`, {
        ...who,
        type,
        latitude: here.latitude,
        longitude: here.longitude,
        accuracy: here.accuracy,
        locationText,
      });
      setResult({ saved: data });
      setDone((before) => [data, ...before]);
      navigator.vibrate?.(120);
      if (path === "mark") loadPeople();
    } catch (error: any) {
      const answer = error.response?.data;
      setResult({
        person: answer?.person,
        error:
          answer?.error ||
          (error.response || error.isAxiosError
            ? "The server did not answer. Check the internet and look at the list before you try again."
            : error.message),
      });
      navigator.vibrate?.([80, 60, 80]);
    } finally {
      // Counted from the answer, not from the scan, because a slow network may take longer than the wait.
      if (lastScan.current) lastScan.current.at = Date.now();
      working.current = false;
      setBusy(false);
    }
  };

  const onCode = (code: string) => {
    if (working.current || result) return;
    const owner = qrOwner(code) ?? code;
    const last = lastScan.current;
    if (last && last.owner === owner && last.type === type && Date.now() - last.at < SAME_PERSON_MS) return;
    lastScan.current = { owner, type, at: Date.now() };
    send("scan", { code });
  };

  const markByName = (person: Person) => {
    const action = type === "PUNCH_IN" ? "Punch in" : "Punch out";
    if (window.confirm(`${action} ${person.name} without a QR code?`)) send("mark", { userId: person.id });
  };

  const wanted = search.trim().toLowerCase();
  // Only people this action fits: not punched in yet, or still open.
  const shown = people?.filter(
    (person) =>
      Boolean(person.openPunch) === (type === "PUNCH_OUT") &&
      `${person.name} ${person.department ?? ""} ${person.role}`.toLowerCase().includes(wanted)
  );

  const pick = (active: boolean) =>
    `h-11 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
      active ? "bg-[#0A0A0A] text-white" : "bg-white text-slate-600 hover:bg-slate-100"
    }`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scan Attendance"
        subtitle="Scan a person's QR code to punch them in or out. Works only at the site assigned to them."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <Card className="space-y-4 p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1">
            <button aria-pressed={type === "PUNCH_IN"} onClick={() => setType("PUNCH_IN")} className={pick(type === "PUNCH_IN")}>
              <LogIn size={16} /> Punch In
            </button>
            <button aria-pressed={type === "PUNCH_OUT"} onClick={() => setType("PUNCH_OUT")} className={pick(type === "PUNCH_OUT")}>
              <LogOut size={16} /> Punch Out
            </button>
          </div>

          {tab === "scan" ? (
            <div className="relative w-full max-w-md mx-auto">
              <QrScanner onCode={onCode} />
              {busy && <Overlay>Saving...</Overlay>}
              {result && <ResultCard result={result} next={() => setResult(null)} over />}
            </div>
          ) : (
            <div className="space-y-3">
              {busy && <p className="text-sm text-slate-500">Saving...</p>}
              {result && <ResultCard result={result} next={() => setResult(null)} />}
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  aria-label="Search by name"
                  placeholder="Search by name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              {peopleError ? (
                <div className="py-6 text-center text-sm text-slate-500 space-y-3">
                  <p>The list did not load. Check the internet.</p>
                  <Button variant="secondary" size="sm" onClick={loadPeople}>Try again</Button>
                </div>
              ) : !shown ? (
                <p className="py-6 text-center text-sm text-slate-400">Loading...</p>
              ) : shown.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  {wanted ? "No one matches." : type === "PUNCH_IN" ? "Everyone is punched in." : "No one is punched in."}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto rounded-lg border border-slate-200">
                  {shown.map((person) => (
                    <li key={person.id} className="flex items-center justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-950 truncate">{person.name}</div>
                        <div className="text-xs text-slate-500">
                          {person.openPunch
                            ? `In since ${clock(person.openPunch.punchedAt)}${person.openPunch.markedBy ? ` • by ${person.openPunch.markedBy}` : ""}`
                            : person.department || person.role}
                        </div>
                      </div>
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => markByName(person)}>
                        {type === "PUNCH_IN" ? "Punch In" : "Punch Out"}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <button
            onClick={() => {
              setTab(tab === "scan" ? "name" : "scan");
              setResult(null);
            }}
            className="w-full h-10 rounded-lg border border-slate-300 text-sm font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-2"
          >
            {tab === "scan" ? <><Users size={15} /> No QR code? Mark by name</> : <><QrCode size={15} /> Back to scanning</>}
          </button>

          <div className={`flex items-center gap-2 text-xs ${gpsProblem ? "text-red-700" : "text-slate-500"}`}>
            <MapPin size={14} className="shrink-0" />
            {gpsProblem || (fix ? `GPS found, exact to about ${Math.round(fix.accuracy)} m` : "Finding your GPS location...")}
          </div>
        </Card>

        <Card className="p-4 sm:p-6">
          <CardHeader title="Done just now" subtitle="People you marked since you opened this page" />
          {done.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No one yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {done.map((item) => (
                <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-950 truncate">{item.person}</div>
                    <div className="text-xs text-slate-500 truncate">{item.site}</div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <Badge variant={item.type === "PUNCH_IN" ? "success" : "neutral"}>
                      {item.type === "PUNCH_IN" ? "In" : "Out"}
                    </Badge>
                    <div className="text-xs text-slate-500 tabular-nums">{clock(item.punchedAt)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="absolute inset-0 rounded-xl bg-slate-950/70 text-white text-sm font-medium flex items-center justify-center">
      {children}
    </div>
  );
}

function ResultCard({ result, next, over = false }: { result: Result; next: () => void; over?: boolean }) {
  const saved = "saved" in result ? result.saved : null;
  const person = "saved" in result ? result.saved.person : result.person;
  return (
    <div
      role={saved ? "status" : "alert"}
      className={`rounded-xl border p-5 text-center flex flex-col items-center justify-center gap-2 ${
        saved ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"
      } ${over ? "absolute inset-0" : ""}`}
    >
      {saved ? <CheckCircle2 size={36} className="text-emerald-600" /> : <XCircle size={36} className="text-red-600" />}
      {person && <div className="text-lg font-semibold text-slate-950">{person}</div>}
      {saved ? (
        <div className="text-sm text-slate-700 space-y-1">
          <div className="font-semibold">
            {saved.type === "PUNCH_IN" ? "Punched in" : "Punched out"} {dateAndTime(saved.punchedAt)}
          </div>
          <div>{saved.site}</div>
          <div className="text-xs text-slate-500 line-clamp-2">{saved.locationText}</div>
          {saved.punchIn && (
            <div className="text-xs text-slate-600">
              Punched in {clock(saved.punchIn.punchedAt)}
              {saved.punchIn.markedBy ? ` by ${saved.punchIn.markedBy}` : ""}
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-red-800">{"error" in result ? result.error : ""}</p>
      )}
      <Button size="sm" variant="secondary" onClick={next}>{saved ? "Next" : "OK"}</Button>
    </div>
  );
}
