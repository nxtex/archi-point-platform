import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Loader2, Lock, Mail } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ARCHI_IMAGES } from "@/data/demo";
import { ROLES, useAuth, type Role } from "@/lib/auth";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Connexion — ArchiPoint. by Archimed" },
      {
        name: "description",
        content: "Accédez à ArchiPoint., la plateforme de gestion des présences et des projets d'Archimed.",
      },
      { property: "og:title", content: "Connexion — ArchiPoint." },
      { property: "og:description", content: "Plateforme premium de gestion pour bureaux d'études en architecture." },
      { property: "og:url", content: "/login" },
    ],
    links: [{ rel: "canonical", href: "/login" }],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("nadia.rekai@archimed.dz");
  const [password, setPassword] = useState("archipoint");
  const [role, setRole] = useState<Role>("Direction");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "reset") {
      setLoading(true);
      setTimeout(() => {
        setLoading(false);
        toast.success("Lien de réinitialisation envoyé", { description: email });
        setMode("login");
      }, 700);
      return;
    }
    setLoading(true);
    try {
      await signIn({ email, password, role });
      toast.success(`Bienvenue — session ${role}`);
      navigate({ to: "/", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Connexion impossible");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden lg:block">
        <img
          src={ARCHI_IMAGES.hero}
          alt="Façade contemporaine d'un bâtiment conçu par le bureau d'études Archimed"
          className="absolute inset-0 size-full object-cover"
          width={1600}
          height={1200}
        />
        <div className="absolute inset-0 bg-[oklch(0.2046_0_0)]/62" />
        <div className="absolute inset-0 flex flex-col justify-between p-12">
          <Logo invert className="[&_span]:text-[oklch(0.9711_0.0074_80.72)]" />
          <div className="max-w-lg text-[oklch(0.9711_0.0074_80.72)]">
            <p className="text-[0.68rem] uppercase tracking-[0.28em] opacity-70">Archimed · bureau d'études</p>
            <h2 className="mt-5 text-display text-5xl leading-[1.05]">
              La rigueur du trait, appliquée à la gestion de vos équipes.
            </h2>
            <p className="mt-5 text-sm opacity-75">
              Présences, pointages, chantiers, projets et rapports réunis dans une seule plateforme, pensée pour
              les cabinets d'architecture exigeants.
            </p>
            <dl className="mt-10 grid grid-cols-3 gap-6 border-t border-[oklch(1_0_0)]/20 pt-6">
              {[
              ["22", "collaborateurs suivis"],
              ["12", "projets suivis"],
                ["97,4 %", "taux de présence"],
              ].map(([v, l]) => (
                <div key={l}>
                  <dt className="text-display text-2xl">{v}</dt>
                  <dd className="mt-1 text-[0.7rem] uppercase tracking-[0.14em] opacity-60">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="mt-8 text-display text-3xl lg:mt-0">
            {mode === "login" ? "Connexion" : "Mot de passe oublié"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "login"
              ? "Accédez à votre espace de pilotage ArchiPoint."
              : "Nous vous envoyons un lien de réinitialisation sécurisé."}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Adresse e-mail</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            {mode === "login" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="password">Mot de passe</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role">Rôle</Label>
                  <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                    <SelectTrigger id="role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  {mode === "login" ? "Se connecter" : "Envoyer le lien"}
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>

            {mode === "login" ? (
              <Link
                to="/mot-de-passe"
                className="block w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                Mot de passe oublié ?
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setMode("login")}
                className="block w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                Revenir à la connexion
              </button>
            )}
          </form>

          <p className="mt-10 border-t border-border pt-6 text-center text-xs text-muted-foreground">
            Environnement de démonstration — données fictives.
          </p>
        </div>
      </div>
    </div>
  );
}