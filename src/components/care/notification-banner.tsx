"use client";

import { HeartPulse, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { dismissBanner } from "@/store/actions";
import { useCare } from "@/store/care-store";

// In-app notification (NotificationService). Tapping it opens what it's about.
export function NotificationBanner() {
  const banner = useCare((s) => s.banner);
  const router = useRouter();
  if (!banner) return null;
  return (
    <div role="status" aria-live="polite" className="font-care fixed inset-x-0 top-3 z-[70] mx-auto flex max-w-[406px] gap-1 rounded-[20px] bg-white p-1 shadow-[0_12px_32px_rgba(0,0,0,0.18)]">
      <button type="button" onClick={() => { dismissBanner(); router.push(banner.href); }} className="flex min-w-0 flex-1 gap-3 rounded-[16px] p-3 text-left">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-teal text-white"><HeartPulse className="size-[18px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex justify-between text-[13px]"><span className="font-semibold">CareAgent</span><span className="text-ink-2">now</span></span>
          <span className="mt-1 block text-[15px] font-bold">{banner.title}</span>
          <span className="mt-1 block text-sm text-ink-2">{banner.body}</span>
        </span>
      </button>
      <button type="button" onClick={dismissBanner} aria-label="Dismiss notification" className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2"><X className="size-4" /></button>
    </div>
  );
}
