"use client";

import React, { ReactNode, useEffect } from "react";
import { useAuth } from "../providers/AuthProvider";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface UserGuardProps {
  children: ReactNode;
  allowedRoles: string[];
}

export default function UserGuard({ children, allowedRoles }: UserGuardProps) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}>
        {/* Animated Loading Spinner */}
        <div style={{
          position: 'relative',
          width: '80px',
          height: '80px',
          marginBottom: '30px'
        }}>
          <div style={{
            position: 'absolute',
            inset: 0,
            border: '4px solid #f1f5f9',
            borderRadius: '50%',
          }}></div>
          <div style={{
            position: 'absolute',
            inset: 0,
            border: '4px solid transparent',
            borderTopColor: '#3b82f6',
            borderRightColor: '#7c3aed',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }}></div>
        </div>
        
        {/* App Branding */}
        <h1 style={{
          fontSize: '24px',
          fontWeight: 700,
          color: '#1e293b',
          letterSpacing: '-0.5px',
          margin: 0
        }}>
          Adam Attendance
        </h1>
        <p style={{
          fontSize: '14px',
          color: '#94a3b8',
          marginTop: '8px',
          fontWeight: 500
        }}>
          Syncing secure connection...
        </p>

        {/* Global Keyframes for the spinner since it's inline styled */}
        <style dangerouslySetInnerHTML={{__html: `
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}} />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div style={{
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center', 
        height: '60vh',
        textAlign: 'center'
      }}>
        <div style={{
          width: 80, 
          height: 80, 
          background: '#fee2e2', 
          color: '#ef4444', 
          borderRadius: '50%', 
          display: 'grid', 
          placeItems: 'center',
          marginBottom: 20
        }}>
          <svg width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h1 style={{ fontSize: 28, color: '#0f172a', marginBottom: 10 }}>Access Denied</h1>
        <p style={{ color: '#64748b', marginBottom: 24, maxWidth: 400 }}>
          Your current role (<strong>{user.role}</strong>) does not have permission to view this page.
        </p>
        <Link
          href={
            user.role === "ADMIN"
              ? "/admin"
              : user.role === "DRIVER"
              ? "/driver"
              : "/employee"
          }
          className="primary-btn"
        >
          Go to Dashboard
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
