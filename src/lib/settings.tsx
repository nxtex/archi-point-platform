import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { DEFAULT_SETTINGS, type AppSettings } from "@/data/types";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { listSettings, saveSettingsRemote } from "@/lib/firestoreData";

const KEY = "archipoint.settings.v1";

interface SettingsState {
  settings: AppSettings;
  update: (patch: Partial<AppSettings>) => void;
  reset: () => void;
}

const SettingsContext = createContext<SettingsState | null>(null);

export function readSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    let active = true;
    const session = readSession();
    if (firebaseConfigured && session?.organizationId) {
      void listSettings(requireFirebase().db, session.organizationId).then((remote) => {
        if (active) setSettings(remote ? { ...DEFAULT_SETTINGS, ...remote } : readSettings());
      });
    } else setSettings(readSettings());
    return () => { active = false; };
  }, []);

  const persist = useCallback((next: AppSettings) => {
    setSettings(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* stockage indisponible */
    }
  }, []);

  const value = useMemo<SettingsState>(
    () => ({
      settings,
      update: (patch) => { const next = { ...settings, ...patch }; persist(next); const session = readSession(); if (firebaseConfigured && session?.organizationId && session.uid) void saveSettingsRemote(requireFirebase().db, session.organizationId, next, session.uid); },
      reset: () => persist(DEFAULT_SETTINGS),
    }),
    [settings, persist],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings doit être utilisé dans <SettingsProvider>");
  return ctx;
}