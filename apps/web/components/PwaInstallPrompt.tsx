"use client";

import { useEffect, useState } from "react";

export default function PwaInstallPrompt() {
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    // Listen for the beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: any) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Stash the event so it can be triggered later.
      setInstallPromptEvent(e);
      // Update UI notify the user they can install the PWA
      
      // Don't show immediately if they just dismissed it in this session
      const dismissed = sessionStorage.getItem("pwa-prompt-dismissed");
      if (!dismissed) {
        setShowPrompt(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPromptEvent) return;

    // Show the install prompt
    installPromptEvent.prompt();

    // Wait for the user to respond to the prompt
    const { outcome } = await installPromptEvent.userChoice;
    console.log(`User response to the install prompt: ${outcome}`);

    // We've used the prompt, and can't use it again, throw it away
    setInstallPromptEvent(null);
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    sessionStorage.setItem("pwa-prompt-dismissed", "true");
  };

  if (!showPrompt) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: "20px",
        left: "50%",
        transform: "translateX(-50%)",
        background: "#ffffff",
        padding: "16px 20px",
        borderRadius: "16px",
        boxShadow: "0 10px 25px rgba(0,0,0,0.1), 0 0 0 1px rgba(0,0,0,0.05)",
        zIndex: 999999,
        display: "flex",
        alignItems: "center",
        gap: "16px",
        maxWidth: "90%",
        width: "400px",
        animation: "slideUp 0.3s ease-out forwards",
      }}
    >
      <img src="/aDam.png" alt="Adam App" style={{ width: "48px", height: "48px", borderRadius: "12px", objectFit: "cover" }} />
      <div style={{ flex: 1 }}>
        <h4 style={{ margin: "0 0 4px 0", fontSize: "16px", color: "#0f172a" }}>Install Adam App</h4>
        <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>Install for a better experience and offline access.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <button
          onClick={handleInstallClick}
          style={{
            background: "#4f46e5",
            color: "#fff",
            border: "none",
            borderRadius: "6px",
            padding: "8px 12px",
            fontSize: "13px",
            fontWeight: "bold",
            cursor: "pointer",
          }}
        >
          Install
        </button>
        <button
          onClick={handleDismiss}
          style={{
            background: "transparent",
            color: "#94a3b8",
            border: "none",
            padding: "4px",
            fontSize: "12px",
            cursor: "pointer",
          }}
        >
          Maybe Later
        </button>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes slideUp {
          from { opacity: 0; transform: translate(-50%, 20px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
      `}} />
    </div>
  );
}
