import { useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { waitForPendingWrites } from "firebase/firestore";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";

type SyncState = "online" | "offline" | "syncing";

export function OfflineSyncStatus() {
  const [state, setState] = useState<SyncState>(() =>
    typeof navigator !== "undefined" && navigator.onLine ? "online" : "offline",
  );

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

  if (!firebaseConfigured || state === "online") return null;

  if (state === "offline") {
    return (
      <div
        aria-live="polite"
        className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 z-50 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 shadow-sm backdrop-blur-md dark:text-amber-300"
      >
        <CloudOff className="size-3.5" aria-hidden="true" />
        <span>Hors ligne · les données seront synchronisées</span>
      </div>
    );
  }

  return (
    <div
      aria-live="polite"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 z-50 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary shadow-sm backdrop-blur-md"
    >
      <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
      <span>Synchronisation en cours…</span>
    </div>
  );
}
