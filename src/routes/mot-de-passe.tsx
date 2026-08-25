import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MailCheck, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/mot-de-passe")({ component: Page });

function Page() {
  const { requestReset } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await requestReset(email);
      setSent(true);
      toast.success("Lien envoyé", { description: "Si cette adresse est associée à un compte, vous recevrez un e-mail sécurisé." });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d'envoyer le lien.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12"><div className="w-full max-w-md"><div className="mb-8 flex justify-center"><Logo /></div><div className="surface-panel rule-grid p-7"><p className="text-[0.66rem] uppercase tracking-[0.24em] text-muted-foreground">Accès sécurisé</p><h1 className="mt-2 text-display text-2xl">Mot de passe oublié</h1>{sent ? <><p className="mt-3 text-sm text-muted-foreground">Consultez votre boîte e-mail et suivez le lien Firebase pour choisir votre nouveau mot de passe.</p><Button asChild className="mt-6 w-full"><Link to="/login">Retour à la connexion</Link></Button></> : <><p className="mt-2 text-sm text-muted-foreground">Saisissez l'adresse liée à votre compte. Firebase vous enverra le lien de réinitialisation.</p><form onSubmit={submit} className="mt-6 space-y-4"><div className="space-y-2"><Label htmlFor="email">Adresse e-mail</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom.nom@archimed.dz" /></div><Button type="submit" className="w-full" disabled={busy}><MailCheck className="size-4" />{busy ? "Envoi…" : "Envoyer le lien"}</Button></form></>}<p className="mt-6 flex items-center gap-2 border-t border-border pt-5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5 text-primary" />La gestion du mot de passe est assurée par Firebase Authentication.</p></div><div className="mt-6 text-center"><Button asChild variant="ghost" size="sm"><Link to="/login"><ArrowLeft className="size-4" /> Retour à la connexion</Link></Button></div></div></main>;
}
