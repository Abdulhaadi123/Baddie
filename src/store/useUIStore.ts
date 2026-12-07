"use client";

import { create } from "zustand";

export interface Toast {
  id: number;
  message: string;
  tone: "success" | "info" | "error";
  /** an optional action, e.g. "View bag" */
  action?: { label: string; href: string };
}

interface UIState {
  /** the intro loader has finished (or was skipped) */
  introDone: boolean;
  menuOpen: boolean;
  searchOpen: boolean;
  /** product id shown in the quick-view dialog */
  quickViewId: string | null;
  toasts: Toast[];
  setIntroDone: (done: boolean) => void;
  setMenuOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setQuickView: (id: string | null) => void;
  pushToast: (message: string, opts?: { tone?: Toast["tone"]; action?: Toast["action"] }) => void;
  dismissToast: (id: number) => void;
}

let toastId = 0;

export const useUIStore = create<UIState>((set, get) => ({
  introDone: false,
  menuOpen: false,
  searchOpen: false,
  quickViewId: null,
  toasts: [],
  setIntroDone: (introDone) => set({ introDone }),
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setQuickView: (quickViewId) => set({ quickViewId }),
  pushToast: (message, opts = {}) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone: opts.tone ?? "success", action: opts.action }] }));
    window.setTimeout(() => get().dismissToast(id), 4600);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
