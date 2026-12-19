import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRouteWithContext, useRouter, HeadContent, Scripts, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import appCss from "../styles.css?url";
import { AppShell } from "@/components/layout/AppShell";
import { SplashScreen } from "@/components/brand/SplashScreen";
import { OfflineSyncStatus } from "@/components/pwa/OfflineSyncStatus";
import { PwaBootstrap } from "@/components/pwa/PwaBootstrap";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import { ThemeProvider } from "@/lib/theme";
import { SettingsProvider } from "@/lib/settings";
import { AuthProvider, useAuth } from "@/lib/auth";
import { moduleForPath } from "@/lib/access";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() { return <div className="flex min-h-screen items-center justify-center bg-background px-4"><div className="max-w-md text-center"><h1 className="text-7xl font-bold text-foreground">404</h1><h2 className="mt-4 text-xl font-semibold text-foreground">Page introuvable</h2><p className="mt-2 text-sm text-muted-foreground">Cette page n’existe pas ou a été déplacée.</p><div className="mt-6"><Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Retour au tableau de bord</Link></div></div></div>; }
function ErrorComponent({ error: rawError, reset }: { error: unknown; reset: () => void }) { const error = rawError instanceof Error ? rawError : new Error(String(rawError)); console.error(error); const router = useRouter(); return <div className="flex min-h-screen items-center justify-center bg-background px-4"><div className="max-w-md text-center"><h1 className="text-xl font-semibold tracking-tight text-foreground">Cette page n’a pas pu être chargée</h1><p className="mt-2 text-sm text-muted-foreground">Une erreur est survenue. Réessayez ou revenez au tableau de bord.</p><div className="mt-6 flex flex-wrap justify-center gap-2"><button onClick={() => { router.invalidate(); reset(); }} className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Réessayer</button><a href="/" className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">Go home</a></div></div></div>; }

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({ meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" }, { title: "ArchiPoint by Archimed" }, { name: "description", content: "Plateforme centrale de pilotage des projets, chantiers, équipes et opérations." }, { name: "author", content: "Archimed" }, { property: "og:site_name", content: "ArchiPoint by Archimed" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, { name: "theme-color", content: "#111318" }, { name: "apple-mobile-web-app-capable", content: "yes" }, { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" }, { name: "apple-mobile-web-app-title", content: "ArchiPoint" }], links: [{ rel: "stylesheet", href: appCss }, { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }, { rel: "manifest", href: "/manifest.webmanifest" }, { rel: "apple-touch-icon", href: "/favicon.png" }, { rel: "preconnect", href: "https://fonts.googleapis.com" }, { rel: "preconnect", href: "https://fonts.gstatic.com" }, { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" }] }), shellComponent: RootShell, component: RootComponent, notFoundComponent: NotFoundComponent, errorComponent: ErrorComponent });
function RootShell({ children }: { children: ReactNode }) { return <html lang="fr"><head><HeadContent /></head><body>{children}<Scripts /></body></html>; }
function useArchiConsole() {
  useEffect(() => {
    const title = "color:#E04444;font-size:22px;font-weight:900;letter-spacing:3px;";
    const label = "color:#E04444;font-weight:700;";
    const value = "color:#e6edf3;font-family:monospace;";
    console.log("%c\n▄▄▄▄▄▄▄▄▄▄   ▄▄▄                      ▄▄▄▄  ▄▄▄▄ ▄▄▄▄▄▄  ▄▄▄▄                        ▄▄▄▄▄▄ ▄▄▄▄▄▄▄▄   ▄▄▄▄▄▄▄▄▄▄\n█░▒▄▄▄▄▒░█ █░▒▓▒▀▀▄       ▄▄▀▒▒▒▒▄▄   █░▒█  █▒░█ █▄░▒▄█ █░▒▓▒▀▀▄       ▄▄▀▒▒▒▒▄▄     █▄░▒▄█ █░▒▄▄░░█▀▄ █▄▄▄░▒▄▄▄█\n█░░█  █░░█ █░▄▀▀▀▄░▀▄   ▄▀░░░▄▄▄▒▒▓▓▄ █░░█  █░░█  █░░█  █░▄▀▀▀▄░▀▄   ▄▀░░░▄▄▄▒▒▓▓▄    █░░█  █░░█ ▀▄░██    █░░█\n█▒░█  █░▒█ █▒█   ▐▌▒▓▌ ▄▀▒░▄▀   ▀▀▓▀  █▒░█  █░▒█  █▒░█  █▒█   ▐▌▒▓▌ ▄▀▒░▄▀   ▀▀▓▓▓█   █▒░█  █▒░█  █░▒█    █▒░█\n█▓▒▀▀▀▀▒▓█ █▓█   ▐▌▒▓▌ █▓▒▐▌          █▓▒▀▀▀▀▒▓█  █▓▒█  █▓█   ▐▌▒▓▌ █▓▒▐▌      ▐▒▓▓█  █▓▒█  █▓▒█  █▒▓█    █▓▒█\n█▒░▄▄▄▄░▒█ █▒▀▄▄▄▀░▄▀  █▒░░█     ▄    █▒░▄▄▄▄░▒█  █▒░█  █▒▀▄▄▄▀░▄▀  █▒░░█      ▄░░░█  █▒░█  █▒░█  █░▒█    █▒░▓\n█░░█  █░░█ █░░▒▒░▄▀     █░░░▀▄▄▄█▓▓▄  █░░█  █░░█  █░░█  █░░▒▒░▄▀     █░░░▀▄▄▄▄▓▓░░█   █░░█  █░░█  █░░█    █░░█\n█▓▒█  █▒░█ █░▐▀▄▒▒▓▄     ▀▄░░░▒▒▒▒▓▓▀ █▓▒█  █▒░█ ▄█▓▒█▄ █░▐▀▀▀        ▀▄░░░▒▒▒▒▓▓▀   ▄█▓▒█▄ █▓▒█  █▒░█    █▓▒█\n█▄▄█  █▄▄█ █▄█  ▀▒▓▓▀      ▀▀▄▄▄▄▀▀   █▄▄█  █▄▄█ █▄▄▄▄█ █▄█             ▀▀▄▄▄▄▀▀     █▄▄▄▄█ █▄▄█  █▄▄█    █▄▄█\n                  ▀", "color:#E04444;font-weight:800;font-family:monospace;font-size:8px;line-height:1.05;");
    console.log("%cARCHIPOINT", title);
    console.log("%cFIELD OPERATIONS PLATFORM  //  ARCHIMED", "color:#8b949e;font-size:11px;letter-spacing:2px;");
    console.log("%c────────────────────────────────────────", "color:#30363d");
    console.log("%c[ SYSTEM ] %cONLINE", label, "color:#3fb950;font-weight:800;");
    console.log("%c[ CORE   ] %cReact · TypeScript · Firebase", label, value);
    console.log("%c[ MAP    ] %cGeospatial intelligence enabled", label, value);
    console.log("%c[ ORB    ] %cArchi AI interface loaded", label, value);
    console.log("%c[ MODE   ] %cBuild quietly. Ship precisely.", label, value);
    console.log("%c────────────────────────────────────────", "color:#30363d");
    console.log("%c easter egg //", "color:#E04444;font-weight:700;", "If you are reading this, you know where the real interface begins.");
    console.log("%c 01000001 01110010 01100011 01101000 01101001", "color:#6e7681;font-family:monospace;");
    console.log("%cNo secrets here. Just good engineering.", "color:#8b949e;font-style:italic;");
  }, []);
}
function RootComponent() { const { queryClient } = Route.useRouteContext(); useArchiConsole(); return <QueryClientProvider client={queryClient}><ThemeProvider><SettingsProvider><AuthProvider><PwaBootstrap /><SplashScreen /><AuthGate /><OfflineSyncStatus /><Toaster position="top-right" /></AuthProvider></SettingsProvider></ThemeProvider></QueryClientProvider>; }
function AuthGate() { const { user, ready, canSee } = useAuth(); const navigate = useNavigate(); const pathname = useRouterState({ select: (s) => s.location.pathname }); const isPublic = pathname === "/login" || pathname === "/mot-de-passe" || pathname === "/invitation" || pathname === "/mentions-legales" || pathname === "/confidentialite" || pathname === "/cgu" || pathname === "/cookies"; const isLogin = pathname === "/login"; const module = moduleForPath(pathname); const allowed = !user || !module || canSee(module); useEffect(() => { if (!ready) return; if (!user && !isPublic) navigate({ to: "/login", replace: true }); if (user && isLogin) navigate({ to: "/", replace: true }); if (user && !isPublic && !allowed) navigate({ to: "/", replace: true }); }, [ready, user, isLogin, isPublic, allowed, navigate]); if (!ready) return <div className="flex min-h-screen items-center justify-center bg-background"><div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" /></div>; if (isPublic) return <Outlet />; if (!user) return <div className="min-h-screen bg-background" />; return <AppShell>{allowed ? <><Outlet /><PwaInstallPrompt /></> : <div className="mx-auto max-w-md py-20 text-center"><h1 className="text-display text-2xl">Accès restreint</h1><p className="mt-3 text-sm text-muted-foreground">Votre rôle {user.role} ne donne pas accès à ce module. Contactez la Direction si vous pensez que c'est une erreur.</p></div>}</AppShell>; }
