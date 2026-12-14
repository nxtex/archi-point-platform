import { useEffect } from "react";

export function PwaBootstrap() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // PWA support is progressive; the application remains fully usable without a service worker.
      });
    };

    if (document.readyState === "loading") {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }

    register();
    return undefined;
  }, []);

  return null;
}
