"use client";

import { useEffect, useRef, useState } from "react";
import { labelReader } from "@/services/client";
import type { LabelReading } from "@/services/types";
import { PrimaryButton, Spinner, TextButton } from "./ui";

type Media = "image/jpeg" | "image/png" | "image/webp";

// Live camera with a frame and a shutter. Falls back to choosing a photo when there's no camera
// (most desktop browsers) or permission is denied. Sends the photo to LabelReaderService.
export function Camera({ kind, onRead, onTypeInstead, frameLabel }: {
  kind: LabelReading["kind"];
  onRead: (r: LabelReading) => void;
  onTypeInstead?: () => void;
  frameLabel: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!alive) return stream.getTracks().forEach((t) => t.stop());
        if (video.current) { video.current.srcObject = stream; await video.current.play().catch(() => {}); }
        setLive(true);
      } catch {
        if (alive) setLive(false);
      }
    })();
    return () => { alive = false; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  async function send(data: string, mediaType: Media) {
    setReading(true);
    setError(null);
    try {
      onRead(await labelReader.read({ data, mediaType }, kind));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that photo.");
    } finally {
      setReading(false);
    }
  }

  function shutter() {
    const v = video.current;
    if (!v || !v.videoWidth) return file.current?.click();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / v.videoWidth);
    canvas.width = v.videoWidth * scale;
    canvas.height = v.videoHeight * scale;
    canvas.getContext("2d")!.drawImage(v, 0, 0, canvas.width, canvas.height);
    send(canvas.toDataURL("image/jpeg", 0.85).split(",")[1], "image/jpeg");
  }

  function pick(f: File | undefined) {
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      send(canvas.toDataURL("image/jpeg", 0.85).split(",")[1], "image/jpeg");
    };
    img.src = URL.createObjectURL(f);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative aspect-[3/4] overflow-hidden rounded-[20px] bg-[#1b1b1b]">
        <video ref={video} playsInline muted aria-label="Camera view" className={`size-full object-cover ${live ? "" : "hidden"}`} />
        {live === false && <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center text-sm text-white/80">No camera here. Choose a photo instead.</p>}
        <div aria-hidden className="pointer-events-none absolute inset-[14%_10%] rounded-2xl border-2 border-white/90" />
        <p className="absolute inset-x-0 bottom-3 text-center text-[13px] font-semibold text-white">{frameLabel}</p>
      </div>
      <div role="status" aria-live="polite" className="flex min-h-6 items-center justify-center gap-2 text-sm">
        {reading && <><Spinner /> <span className="font-semibold">Reading the label</span></>}
        {error && <span className="font-semibold text-coral">{error}</span>}
      </div>
      <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Choose a photo" onChange={(e) => pick(e.target.files?.[0])} />
      <div className="flex justify-center">
        {live ? (
          <button type="button" onClick={shutter} disabled={reading} aria-label="Take photo"
            className="flex size-[72px] items-center justify-center rounded-full border-4 border-ink disabled:opacity-50">
            <span className="size-14 rounded-full bg-ink" />
          </button>
        ) : (
          <PrimaryButton className="w-full" disabled={reading} onClick={() => file.current?.click()}>Choose a photo</PrimaryButton>
        )}
      </div>
      {onTypeInstead && <TextButton onClick={onTypeInstead}>Type it in instead</TextButton>}
    </div>
  );
}
