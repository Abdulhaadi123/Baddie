"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useHydrated } from "@/hooks/useHydrated";
import type { Address } from "@/lib/commerce/orders";

export interface SavedAddress extends Address {
  id: string;
  label: string;
  isDefault: boolean;
}

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: string;
  addresses: SavedAddress[];
  newsletter: boolean;
  /** DEMO ONLY, see the note on useAccountStore. */
  passwordHash: string;
}

export type AuthResult = { ok: true } | { ok: false; error: string };

export const MIN_PASSWORD = 8;

interface AccountState {
  /** every profile created in this browser, by lower-case email */
  profiles: Record<string, Profile>;
  sessionEmail: string | null;
  register: (input: { name: string; email: string; phone: string; password: string; newsletter?: boolean }) => Promise<AuthResult>;
  login: (email: string, password: string) => Promise<AuthResult>;
  logout: () => void;
  /** demo reset: there is no email server, so the forgot-password page lets you choose a new password directly */
  resetPassword: (email: string, password: string) => Promise<AuthResult>;
  changePassword: (current: string, next: string) => Promise<AuthResult>;
  updateProfile: (patch: Partial<Pick<Profile, "name" | "phone" | "newsletter">>) => void;
  saveAddress: (a: Omit<SavedAddress, "id" | "isDefault"> & { id?: string; isDefault?: boolean }) => void;
  removeAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  deleteAccount: () => void;
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const accountKey = (email: string) => email.trim().toLowerCase();

/**
 * One-way hash so the demo never keeps a readable password. This is NOT security: anything in localStorage can be read
 * and replaced by whoever uses the browser. It exists so the sign-up, login and reset flows behave like the real thing.
 * Real authentication belongs on a server (Supabase Auth, NextAuth, etc.); see docs/ARCHITECTURE.md.
 */
async function hashPassword(email: string, password: string): Promise<string> {
  const text = `baddie-demo|${accountKey(email)}|${password}`;
  const data = new TextEncoder().encode(text);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  // insecure-context fallback (plain http on a LAN address): FNV-1a, still not a readable password
  let h = 0x811c9dc5;
  for (const b of data) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return `fnv-${h.toString(16)}`;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const useAccountStore = create<AccountState>()(
  persist(
    (set, get) => {
      const mutate = (fn: (p: Profile) => Profile) => {
        const { sessionEmail, profiles } = get();
        if (!sessionEmail || !profiles[sessionEmail]) return;
        set({ profiles: { ...profiles, [sessionEmail]: fn(profiles[sessionEmail]) } });
      };
      return {
        profiles: {},
        sessionEmail: null,

        register: async ({ name, email, phone, password, newsletter }) => {
          const k = accountKey(email);
          if (password.length < MIN_PASSWORD) return { ok: false, error: `Use at least ${MIN_PASSWORD} characters for your password.` };
          await wait(500);
          if (get().profiles[k]) return { ok: false, error: "An account with this email already exists in this browser. Try logging in." };
          const passwordHash = await hashPassword(k, password);
          const profile: Profile = {
            id: uid(),
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            createdAt: new Date().toISOString(),
            addresses: [],
            newsletter: !!newsletter,
            passwordHash,
          };
          set((s) => ({ profiles: { ...s.profiles, [k]: profile }, sessionEmail: k }));
          return { ok: true };
        },

        login: async (email, password) => {
          const k = accountKey(email);
          await wait(500);
          const profile = get().profiles[k];
          // one message for both cases so the form does not reveal which emails exist
          const bad: AuthResult = { ok: false, error: "That email and password do not match an account in this browser." };
          if (!profile) return bad;
          if ((await hashPassword(k, password)) !== profile.passwordHash) return bad;
          set({ sessionEmail: k });
          return { ok: true };
        },

        logout: () => set({ sessionEmail: null }),

        resetPassword: async (email, password) => {
          const k = accountKey(email);
          if (password.length < MIN_PASSWORD) return { ok: false, error: `Use at least ${MIN_PASSWORD} characters for your password.` };
          await wait(400);
          const profile = get().profiles[k];
          if (!profile) return { ok: false, error: "We could not find an account for that email in this browser." };
          const passwordHash = await hashPassword(k, password);
          set((s) => ({ profiles: { ...s.profiles, [k]: { ...profile, passwordHash } } }));
          return { ok: true };
        },

        changePassword: async (current, next) => {
          const { sessionEmail, profiles } = get();
          const profile = sessionEmail ? profiles[sessionEmail] : undefined;
          if (!sessionEmail || !profile) return { ok: false, error: "Please log in again." };
          if (next.length < MIN_PASSWORD) return { ok: false, error: `Use at least ${MIN_PASSWORD} characters for your new password.` };
          await wait(400);
          if ((await hashPassword(sessionEmail, current)) !== profile.passwordHash) return { ok: false, error: "Your current password is not correct." };
          const passwordHash = await hashPassword(sessionEmail, next);
          mutate((p) => ({ ...p, passwordHash }));
          return { ok: true };
        },

        updateProfile: (patch) => mutate((p) => ({ ...p, ...patch })),

        saveAddress: (a) =>
          mutate((p) => {
            const id = a.id ?? uid();
            const isDefault = a.isDefault ?? p.addresses.length === 0;
            const next: SavedAddress = { ...a, id, isDefault };
            const exists = p.addresses.some((x) => x.id === id);
            const list = exists
              ? p.addresses.map((x) => (x.id === id ? next : isDefault ? { ...x, isDefault: false } : x))
              : [...p.addresses.map((x) => (isDefault ? { ...x, isDefault: false } : x)), next];
            return { ...p, addresses: list };
          }),

        removeAddress: (id) =>
          mutate((p) => {
            const list = p.addresses.filter((a) => a.id !== id);
            if (list.length && !list.some((a) => a.isDefault)) list[0] = { ...list[0], isDefault: true };
            return { ...p, addresses: list };
          }),

        setDefaultAddress: (id) => mutate((p) => ({ ...p, addresses: p.addresses.map((a) => ({ ...a, isDefault: a.id === id })) })),

        deleteAccount: () =>
          set((s) => {
            if (!s.sessionEmail) return s;
            const rest = { ...s.profiles };
            delete rest[s.sessionEmail];
            return { profiles: rest, sessionEmail: null };
          }),
      };
    },
    { name: "baddie-account-v1", version: 1 }
  )
);

/** The signed-in profile, or null (always null before the browser has loaded the saved session). */
export function useProfile(): Profile | null {
  const hydrated = useHydrated();
  const sessionEmail = useAccountStore((s) => s.sessionEmail);
  const profiles = useAccountStore((s) => s.profiles);
  return hydrated && sessionEmail ? profiles[sessionEmail] ?? null : null;
}
