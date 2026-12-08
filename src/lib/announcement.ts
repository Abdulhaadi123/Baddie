import { fillTemplate, settingsVars } from "./template";
import type { PublicSettings } from "./store-settings";

/** Closing the bar remembers a fingerprint of the message in this cookie, for the browser session. */
export const ANNOUNCEMENT_COOKIE = "bd_announce";

/** Height of the strip above the floating header. Pages that offset themselves by the header read it through `--bar-h`. */
export const ANNOUNCEMENT_HEIGHT = "2.25rem";

/** What the bar says right now: the Settings message with `{{placeholders}}` filled in, or "" when the bar is switched off. */
export function announcementText(settings: PublicSettings): string {
  const { enabled, text } = settings.announcement;
  return enabled ? fillTemplate(text, settingsVars(settings)).replace(/\s+/g, " ").trim() : "";
}

/** A short fingerprint of a message, so that closing one announcement does not hide the next one. */
export function announcementKey(message: string): string {
  let h = 5381;
  for (let i = 0; i < message.length; i++) h = (Math.imul(h, 33) + message.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
