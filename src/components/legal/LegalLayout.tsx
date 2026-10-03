import { Link } from "@tanstack/react-router";
import { ArrowLeft, Building2, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

const LINKS = [
  ["/mentions-legales", "Mentions légales"],
  ["/confidentialite", "Protection des données"],
  ["/cgu", "CGU"],
  ["/cookies", "Cookies"],
  ["/remboursement", "Remboursement"],
] as const;

export function LegalLayout({ title, eyebrow = "Informations légales", children }: { title: string; eyebrow?: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="Retour à ArchiPoint">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Building2 className="size-4" /></span>
            <span><span className="block text-sm font-semibold">ArchiPoint.</span><span className="block text-[0.62rem] uppercase tracking-[0.2em] text-muted-foreground">by Archimed</span></span>
          </Link>
          <Link to="/login" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ArrowLeft className="size-4" /> Connexion
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="mb-8 rounded-2xl border border-border bg-card p-6">
          <p className="text-[0.65rem] font-medium uppercase tracking-[0.22em] text-primary">{eyebrow}</p>
          <h1 className="mt-2 text-display text-3xl tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="size-4 shrink-0" /> Version applicable au site ArchiPoint. exploité par Archimed en Algérie.</p>
        </div>
        <article className="space-y-8 text-sm leading-7 text-muted-foreground [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_h3]:font-medium [&_h3]:text-foreground [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </article>
      </div>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap gap-x-5 gap-y-2 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          {LINKS.map(([to, label]) => <Link key={to} to={to} className="underline-offset-4 hover:text-foreground hover:underline">{label}</Link>)}
          <span className="basis-full">Archimed · 14 Rue des Tourelles, Hydra, Alger, Algérie</span>
        </div>
      </footer>
    </main>
  );
}
