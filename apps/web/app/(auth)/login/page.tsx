"use client";

import React, { useEffect, useState } from "react";
import api from "../../../lib/api";
import { useAuth } from "../../../providers/AuthProvider";
import { useRouter } from "next/navigation";
import { homeFor } from "../../../lib/home";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Badge } from "../../../components/ui/Badge";
import { ArrowRight, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { login, user } = useAuth();
  const router = useRouter();

  // The installed app always opens here, also when someone is already signed in.
  useEffect(() => {
    if (!user) return;
    if (navigator.onLine) router.replace(homeFor(user.role));
    else window.location.replace("/my-qr");
  }, [user, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const response = await api.post("/auth/login", { email, password });
      const { token, user } = response.data;
      login(token, user);
    } catch (err: any) {
      setError(err.response?.data?.error || "Invalid email or password");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-6">
        {/* Brand Header */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#0A0A0A] text-white flex items-center justify-center font-semibold text-sm shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            A
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-slate-950">
              Adam Operations
            </div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
              Enterprise Attendance ERP
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Sign in to your account
          </h1>
          <p className="text-xs text-slate-500">
            Enter your workplace credentials to access the operations hub.
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-xs font-medium text-red-800 ring-1 ring-inset ring-red-600/20">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <Input
            label="Work Email"
            type="email"
            id="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />

          <Input
            label="Password"
            type="password"
            id="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />

          <div className="flex items-center justify-between text-xs pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-slate-600 select-none">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 rounded border-slate-300 text-black focus:ring-black accent-black"
              />
              Remember session
            </label>
            <a href="#" className="font-medium text-slate-950 hover:underline">
              Forgot password?
            </a>
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={isLoading}
            icon={<ArrowRight size={14} />}
          >
            {isLoading ? "Authenticating..." : "Sign in to Workspace"}
          </Button>
        </form>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-1.5 text-slate-400 text-[11px]">
          <ShieldCheck size={13} className="text-slate-500" />
          <span>Encrypted Session • SOC2 Type II Certified</span>
        </div>
      </div>
    </div>
  );
}
