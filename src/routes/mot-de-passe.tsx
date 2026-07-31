import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, KeyRound, MailCheck, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/mot-de-passe")({
  head: () => ({
    meta: [
      { title: "Réinitialiser le mot de passe — ArchiPoint." },
      {
        name: "description",
        content: "Recevez un lien sécurisé et définissez un nouveau mot de passe pour votre accès ArchiPoint.",
      },
      { property: "og:title", content: "Réinitialiser le mot de passe — ArchiPoint." },
      { property: "og:description", content: "Procédure sécurisée de réinitialisation d'accès ArchiPoint." },
      { property: "og:url", content: "/mot-de-passe" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "/mot-de-passe" }],
  }),
  component: Page,
});

function Page() {
  const { requestReset, resetPassword } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<"request" | "define">("request");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await requestReset(email);
      toast.success("Lien envoyé", { description: `Vérifiez la boîte ${email}.` });
      setStep("define");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitDefine(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await resetPassword({ password, confirm });
      toast.success("Mot de passe mis à jour", { description: "Connectez-vous avec votre nouveau mot de passe." });
      navigate({ to: "/login", replace: true });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="surface-panel rule-grid p-7">
          <p className="text-[0.66rem] uppercase tracking-[0.24em] text-muted-foreground">Accès sécurisé</p>
          <h1 className="mt-2 text-display text-2xl">
            {step === "request" ? "Mot de passe oublié" : "Nouveau mot de passe"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {step === "request"
              ? "Saisissez l'adresse professionnelle liée à votre compte : un lien de réinitialisation vous est envoyé."
              : "Choisissez un mot de passe d'au moins 8 caractères, différent des précédents."}
          </p>

          {step === "request" ? (
            <form onSubmit={submitRequest} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Adresse e-mail</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="prenom.nom@archimed.dz"
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                <MailCheck className="size-4" /> {busy ? "Envoi…" : "Envoyer le lien"}
              </Button>
            </form>
          ) : (
            <form onSubmit={submitDefine} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">Nouveau mot de passe</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">Confirmation</Label>
                <Input
                  id="confirm"
                  type="password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                <KeyRound className="size-4" /> {busy ? "Enregistrement…" : "Définir le mot de passe"}
              </Button>
            </form>
          )}

          <p className="mt-6 flex items-center gap-2 border-t border-border pt-5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" />
            Chaque réinitialisation est tracée dans le journal d'audit.
          </p>
        </div>

        <div className="mt-6 text-center">
          <Button asChild variant="ghost" size="sm">
            <Link to="/login">
              <ArrowLeft className="size-4" /> Retour à la connexion
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}