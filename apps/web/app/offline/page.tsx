"use client";

import React, { useEffect, useState } from "react";

/** The service worker shows this in place of a page it cannot load without internet. */
export default function OfflinePage() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setSignedIn(Boolean(localStorage.getItem("token") && localStorage.getItem("user")));
  }, []);

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-6">
      <div className="max-w-sm text-center space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">No internet</h1>
        <p className="text-sm text-slate-500">
          This page needs internet. {signedIn ? "Your QR code still works." : "Connect and sign in to continue."}
        </p>
        <div className="flex items-center justify-center gap-3">
          {/* A full page load, because the app itself is not running here. */}
          {signedIn && <a href="/my-qr" className="primary-btn">Show my QR code</a>}
          <button onClick={() => window.location.reload()} className="secondary-btn">Try again</button>
        </div>
      </div>
    </div>
  );
}
