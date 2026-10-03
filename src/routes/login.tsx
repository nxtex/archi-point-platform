import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Loader2, Lock, Mail } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ARCHI_IMAGES } from "@/data/demo";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const navigate = useNavigate();
  const { signIn, requestReset } = useAuth();
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "reset") {
        await requestReset(email);
        toast.success("Lien de réinitialisation envoyé", { description: "Si cette adresse est connue, un e-mail a été envoyé." });
        setMode("login");
      } else {
        await signIn({ email, password });
        toast.success("Connexion réussie");
        navigate({ to: "/", replace: true });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden lg:block">
        <img src={ARCHI_IMAGES.hero} alt="Façade contemporaine d'un bâtiment conçu par le bureau d'études Archimed" className="absolute inset-0 size-full object-cover" width={1600} height={1200} />
        <div className="absolute inset-0 bg-[oklch(0.2046_0_0)]/62" />
        <div className="absolute inset-0 flex flex-col justify-between p-12"><Logo invert className="[&_span]:text-[oklch(0.9711_0.0074_80.72)]" /><div className="max-w-lg text-[oklch(0.9711_0.0074_80.72)]"><p className="text-[0.68rem] uppercase tracking-[0.28em] opacity-70">Archimed · bureau d'études</p><h2 className="mt-5 text-display text-5xl leading-[1.05]">La rigueur du trait, appliquée à la gestion de vos équipes.</h2><p className="mt-5 text-sm opacity-75">Présences, pointages, chantiers, projets et rapports réunis dans une seule plateforme.</p></div></div>
      </div>
      <div className="flex items-center justify-center bg-background px-6 py-[max(3rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))]"><div className="w-full max-w-sm"><div className="lg:hidden"><Logo /></div><h1 className="mt-8 text-display text-3xl lg:mt-0">{mode === "login" ? "Connexion" : "Mot de passe oublié"}</h1><p className="mt-2 text-sm text-muted-foreground">{mode === "login" ? "Accédez à votre espace de pilotage ArchiPoint." : "Nous vous envoyons un lien de réinitialisation sécurisé."}</p>
        <form onSubmit={submit} className="mt-8 space-y-5"><div className="space-y-2"><Label htmlFor="email">Adresse e-mail</Label><div className="relative"><Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" /></div></div>
          {mode === "login" && <div className="space-y-2"><Label htmlFor="password">Mot de passe</Label><div className="relative"><Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" /></div></div>}
          <Button type="submit" className="w-full" disabled={loading}>{loading ? <Loader2 className="size-4 animate-spin" /> : <>{mode === "login" ? "Se connecter" : "Envoyer le lien"}<ArrowRight className="size-4" /></>}</Button>
          {mode === "login" ? <Link to="/mot-de-passe" className="block w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline">Mot de passe oublié ?</Link> : <button type="button" onClick={() => setMode("login")} className="block w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline">Revenir à la connexion</button>}
        </form><nav className="mt-8 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[0.68rem] text-muted-foreground" aria-label="Informations légales"><Link to="/mentions-legales" className="underline-offset-4 hover:text-foreground hover:underline">Mentions légales</Link><Link to="/confidentialite" className="underline-offset-4 hover:text-foreground hover:underline">Données personnelles</Link><Link to="/cgu" className="underline-offset-4 hover:text-foreground hover:underline">CGU</Link><Link to="/cookies" className="underline-offset-4 hover:text-foreground hover:underline">Cookies</Link></nav></div></div>
    </div>
  );
}
