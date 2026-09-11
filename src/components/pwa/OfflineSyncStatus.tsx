import { useEffect, useState } from "react";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { waitForPendingWrites } from "firebase/firestore";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";

type SyncState = "online" | "offline" | "syncing";

export function OfflineSyncStatus() {
  const [state, setState] = useState<SyncState>(() => (typeof navigator !== "undefined" && navigator.onLine ? "online" : "offline"));

  useEffect(() => {
    if (!firebaseConfigured) return;

    let cancelled = false;

    const synchronize = async () => {
      if (!navigator.onLine) {
        setState("offline");
        return;
      }

      setState("syncing");
      try {
        const { db } = requireFirebase();
        await waitForPendingWrites(db);
      } catch {
        // Network/auth errors are surfaced by the normal Firebase data hooks.
      } finally {
        if (!cancelled) setState(navigator.onLine ? "online" : "offline");
      }
    };

    const handleOffline = () => setState("offline");
    const handleOnline = () => void synchronize();

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    void synchronize();

    return () => {
      cancelled = true;
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!firebaseConfigured) return null;

  const content = {
    offline: {
      icon: CloudOff,
      label: "Hors ligne · modifications enregistrées",
      className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    },
    syncing: {
      icon: RefreshCw,
      label: "Synchronisation avec Firebase…",
      className: "border-primary/30 bg-primary/10 text-primary",
    },
    online: {
      icon: Cloud,
      label: "Synchronisé avec Firebase",
      className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    },
  }[state];

  const Icon = content.icon;

  return (
    <div
      aria-live="polite"
      className={`fixed bottom-3 left-3 z-50 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur-md ${content.className}`}
    >
      <Icon className={`h-3.5 w-3.5 ${state === "syncing" ? "animate-spin" : ""}`} aria-hidden="true" />
      <span>{content.label}</span>
    </div>
  );
}
