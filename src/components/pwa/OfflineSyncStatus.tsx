import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { firebaseConfigured } from "@/lib/firebase";

type ConnectivityState = "online" | "offline";

const CHECK_INTERVAL_MS = 10_000;

async function checkConnectivity() {
  try {
    const response = await fetch(`/manifest.webmanifest?__connectivity=${Date.now()}`, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
    });

    return response.ok;
  } catch {
    return false;
  }
}

export function OfflineSyncStatus() {
  const [state, setState] = useState<ConnectivityState>("online");

  useEffect(() => {
    if (!firebaseConfigured) return;

    let cancelled = false;
    let checking = false;

    const check = async () => {
      if (checking || cancelled) return;
      checking = true;

      const online = await checkConnectivity();

      if (!cancelled) {
        setState(online ? "online" : "offline");
      }

      checking = false;
    };

    const handleOffline = () => setState("offline");
    const handleOnline = () => void check();

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    void check();
    const interval = window.setInterval(() => void check(), CHECK_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!firebaseConfigured || state === "online") return null;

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
