import { useEffect, useState } from "react";
import { ArrowDown, Download, MoreVertical, Share2, Smartphone, X } from "lucide-react";

const REMINDER_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;
const STORAGE_KEY = "archipoint:pwa-install-reminder";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isMobile() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
}

export function PwaInstallPrompt() {
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone() || !isMobile()) return;

    const platformIOS = isIOS();
    setIos(platformIOS);

    const lastShown = Number(localStorage.getItem(STORAGE_KEY) ?? 0);
    if (Date.now() - lastShown < REMINDER_INTERVAL_MS) return;

    const show = () => {
      localStorage.setItem(STORAGE_KEY, String(Date.now()));
      setVisible(true);
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setVisible(false);
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    const timer = window.setTimeout(show, 1200);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (!visible) return null;

  const installAndroid = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setVisible(false);
      setInstallEvent(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Installer ArchiPoint."
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[60] mx-auto max-w-lg rounded-2xl border border-border bg-background/95 p-4 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-5 sm:w-[min(28rem,calc(100vw-2rem))]"
    >
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Fermer"
        className="absolute right-3 top-3 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>

      <div className="pr-7">
        <div className="flex items-center gap-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Smartphone className="size-4" />
          </span>
          <div>
            <p className="text-sm font-semibold">Installez ArchiPoint.</p>
            <p className="text-xs text-muted-foreground">Accès rapide, comme une vraie application.</p>
          </div>
        </div>
      </div>

      {ios ? (
        <div className="mt-4 space-y-3 text-sm">
          <div className="rounded-xl bg-muted/60 p-3">
            <p className="font-medium">Sur iPhone / iPad</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="relative grid size-10 shrink-0 place-items-center rounded-lg border bg-background">
                <Share2 className="size-5 text-primary" />
                <ArrowDown className="absolute -bottom-3 size-4 animate-bounce text-primary" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Appuyez sur <strong className="text-foreground">Partager</strong>, puis choisissez
                <strong className="text-foreground"> « Ajouter à l’écran d’accueil »</strong> et validez.
              </p>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Astuce : activez « Ouvrir comme app » si l’option est proposée.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3 text-sm">
          {installEvent ? (
            <button
              type="button"
              onClick={() => void installAndroid()}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              <Download className="size-4" />
              Installer ArchiPoint.
            </button>
          ) : null}
          <div className="rounded-xl bg-muted/60 p-3">
            <p className="font-medium">Sur Android / Samsung</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-lg border bg-background">
                <MoreVertical className="size-5 text-primary" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Ouvrez le menu <strong className="text-foreground">⋮</strong>, puis choisissez
                <strong className="text-foreground"> « Installer l’application »</strong> ou
                <strong className="text-foreground"> « Ajouter à l’écran d’accueil »</strong>.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
