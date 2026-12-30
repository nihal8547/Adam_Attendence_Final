"use client";

import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { CameraOff } from "lucide-react";

const LOOK_EVERY_MS = 150;
/** Enough detail for a QR code held in front of the phone, and quick to read on an old one. */
const FRAME_PX = 640;

/** Shows the back camera and calls `onCode` for every QR code it sees, many times a second. */
export default function QrScanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const newest = useRef(onCode);
  const [problem, setProblem] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    newest.current = onCode;
  });

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const canvas = document.createElement("canvas");
    const paper = canvas.getContext("2d", { willReadFrequently: true });

    const look = () => {
      const view = video.current;
      if (stopped || !view || !paper) return;
      if (view.readyState >= view.HAVE_CURRENT_DATA && view.videoWidth) {
        const scale = Math.min(1, FRAME_PX / Math.max(view.videoWidth, view.videoHeight));
        canvas.width = Math.round(view.videoWidth * scale);
        canvas.height = Math.round(view.videoHeight * scale);
        paper.drawImage(view, 0, 0, canvas.width, canvas.height);
        const frame = paper.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
        if (found?.data) newest.current(found.data);
      }
      timer = setTimeout(look, LOOK_EVERY_MS);
    };

    const start = async () => {
      setProblem("");
      if (!navigator.mediaDevices?.getUserMedia) {
        return setProblem("This browser cannot open the camera. Use the https address of the app, or mark by name.");
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop());
        video.current.srcObject = stream;
        await video.current.play();
        look();
      } catch (error: any) {
        if (stopped) return;
        setProblem(
          error?.name === "NotAllowedError"
            ? "The camera is blocked. Allow the camera for this app in your browser settings, or mark by name."
            : "The camera did not open. Close other apps that use it and try again, or mark by name."
        );
      }
    };
    start();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [round]);

  return (
    <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-slate-950">
      <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      {problem ? (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center text-white">
          <CameraOff size={28} />
          <p className="text-sm">{problem}</p>
          <button onClick={() => setRound((n) => n + 1)} className="h-10 px-4 rounded-lg bg-white text-slate-950 text-sm font-medium">
            Try again
          </button>
        </div>
      ) : (
        <div className="absolute inset-[14%] rounded-2xl border-4 border-white/90 pointer-events-none" />
      )}
    </div>
  );
}
