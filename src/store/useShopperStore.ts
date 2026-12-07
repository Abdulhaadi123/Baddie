"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

const RECENT_MAX = 8;

interface WishlistState {
  ids: string[];
  /** returns true when the product is now saved */
  toggle: (id: string) => boolean;
  remove: (id: string) => void;
  clear: () => void;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      ids: [],
      toggle: (id) => {
        const saved = get().ids.includes(id);
        set({ ids: saved ? get().ids.filter((x) => x !== id) : [id, ...get().ids] });
        return !saved;
      },
      remove: (id) => set((s) => ({ ids: s.ids.filter((x) => x !== id) })),
      clear: () => set({ ids: [] }),
    }),
    { name: "baddie-wishlist-v1", version: 1 }
  )
);

interface RecentState {
  ids: string[];
  push: (id: string) => void;
  clear: () => void;
}

export const useRecentStore = create<RecentState>()(
  persist(
    (set) => ({
      ids: [],
      push: (id) => set((s) => ({ ids: [id, ...s.ids.filter((x) => x !== id)].slice(0, RECENT_MAX) })),
      clear: () => set({ ids: [] }),
    }),
    { name: "baddie-recent-v1", version: 1 }
  )
);

interface NewsletterState {
  emails: string[];
  subscribe: (email: string) => void;
}

/** Newsletter sign-ups are only remembered in this browser. There is no mailing list behind it yet. */
export const useNewsletterStore = create<NewsletterState>()(
  persist(
    (set) => ({
      emails: [],
      subscribe: (email) => set((s) => (s.emails.includes(email) ? s : { emails: [...s.emails, email] })),
    }),
    { name: "baddie-newsletter-v1", version: 1 }
  )
);

interface QuizState {
  /** the scent profile from the discovery quiz, so the shop can offer it back */
  result: { family: string; mood: string; productId: string } | null;
  save: (r: NonNullable<QuizState["result"]>) => void;
  clear: () => void;
}

export const useQuizStore = create<QuizState>()(
  persist(
    (set) => ({ result: null, save: (result) => set({ result }), clear: () => set({ result: null }) }),
    { name: "baddie-quiz-v1", version: 1 }
  )
);
