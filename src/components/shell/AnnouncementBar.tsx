"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { ANNOUNCEMENT_COOKIE, ANNOUNCEMENT_HEIGHT, announcementKey, announcementText } from "@/lib/announcement";
import { cn } from "@/lib/cn";
import { TLink } from "./Transition";

export interface Announcement {
  message: string;
  href: string;
  visible: boolean;
  dismiss: () => void;
}

/**
 * What the strip above the header says (Admin, Settings, Announcement bar) and whether this visitor still has it open.
 * Closing it is remembered for the browser session in a cookie that the server also reads, so a closed bar never
 * flashes back while the page loads.
 */
export function useAnnouncement(closedKey: string): Announcement {
  const { settings } = useCatalog();
  const message = announcementText(settings);
  const key = announcementKey(message);
  const [closed, setClosed] = useState(closedKey);
  return {
    message,
    href: settings.announcement.href.trim(),
    visible: message !== "" && closed !== key,
    dismiss: () => {
      setClosed(key);
      document.cookie = `${ANNOUNCEMENT_COOKIE}=${key}; path=/; SameSite=Lax`;
    },
  };
}

/**
 * A slim strip fixed above the floating header. It slides away with the header while you read down and comes back on
 * any scroll up. While it is showing it adds its height to `--bar-h`, which `--header-h` includes, so the spacer under the
 * header, sticky side panels and hero padding all move down with it.
 */
export function AnnouncementBar({ announcement, away }: { announcement: Announcement; away: boolean }) {
  const { message, href, dismiss } = announcement;
  const external = /^https?:\/\//i.test(href);
  const text = <span className="block truncate">{message}</span>;
  return (
    <>
      <style>{`:root{--bar-h:${ANNOUNCEMENT_HEIGHT}}`}</style>
      <div
        role="region"
        aria-label="Announcement"
        className={cn("fixed inset-x-0 top-0 z-[66] flex items-center justify-center bg-fg px-11 text-center font-display text-[0.78rem] font-bold tracking-[0.01em] text-white transition-transform duration-500 ease-out-expo sm:text-[0.82rem]", away ? "-translate-y-full" : "translate-y-0")}
        style={{ height: ANNOUNCEMENT_HEIGHT }}
      >
        <div className="min-w-0 max-w-full">
          {!href ? (
            text
          ) : external ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="block underline-offset-4 hover:underline">
              {text}
            </a>
          ) : (
            <TLink href={href} className="block underline-offset-4 hover:underline">
              {text}
            </TLink>
          )}
        </div>
        <button type="button" onClick={dismiss} aria-label="Close the announcement" className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full transition-colors hover:bg-white/15">
          <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
