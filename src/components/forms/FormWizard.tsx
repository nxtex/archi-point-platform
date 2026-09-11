import { Check, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogTitle, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface WizardStep {
  /** Identifiant court utilisé comme clé. */
  key: string;
  label: string;
  hint?: string;
  content: ReactNode;
}

/**
 * Plein écran guidé (mobile et desktop) utilisé pour la création et
 * l'édition des projets, chantiers et collaborateurs : étapes latérales,
 * en-tête collant, barre d'action toujours visible.
 */
export function FormWizard({
  open,
  onOpenChange,
  eyebrow,
  title,
  description,
  steps,
  submitLabel,
  pending,
  onSubmit,
  aside,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow: string;
  title: string;
  description: string;
  steps: WizardStep[];
  submitLabel: string;
  pending?: boolean;
  onSubmit: () => void;
  aside?: ReactNode;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="mobile-safe-dialog flex h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:h-[92vh] sm:max-w-5xl sm:rounded-2xl sm:border"
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-border px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] pr-12 sm:px-6 sm:pb-4 sm:pt-4 sm:pr-14">
          <div className="min-w-0 flex-1">
            <p className="text-[0.62rem] uppercase tracking-[0.22em] text-muted-foreground">{eyebrow}</p>
            <DialogTitle className="text-display mt-1 truncate text-xl sm:text-2xl">{title}</DialogTitle>
            <DialogDescription className="mt-1 line-clamp-2 text-xs sm:text-sm">{description}</DialogDescription>
          </div>
        </header>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!last) {
              setIndex((i) => Math.min(steps.length - 1, i + 1));
              return;
            }
            onSubmit();
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <nav
              aria-label="Étapes du formulaire"
              className="shrink-0 overflow-x-auto border-b border-border bg-surface p-3 md:w-64 md:overflow-y-auto md:border-b-0 md:border-r"
            >
              <ol className="flex gap-2 md:flex-col">
                {steps.map((s, i) => {
                  const active = i === index;
                  const done = i < index;
                  return (
                    <li key={s.key} className="shrink-0 md:shrink">
                      <button
                        type="button"
                        onClick={() => setIndex(i)}
                        aria-current={active ? "step" : undefined}
                        className={cn(
                          "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                          active
                            ? "bg-primary-soft text-primary ring-1 ring-primary/20"
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-full border text-[0.7rem] tabular-nums",
                            active
                              ? "border-primary text-primary"
                              : done
                                ? "border-success text-success"
                                : "border-border",
                          )}
                        >
                          {done ? <Check className="size-3.5" /> : i + 1}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{s.label}</span>
                          {s.hint && (
                            <span className="hidden truncate text-xs text-muted-foreground md:block">{s.hint}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              {aside && <div className="mt-4 hidden md:block">{aside}</div>}
            </nav>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-5">
              <div className="mx-auto max-w-2xl">
                <h3 className="text-display text-lg">{step?.label}</h3>
                {step?.hint && <p className="mt-1 text-sm text-muted-foreground">{step.hint}</p>}
                <div className="mt-5 grid gap-4 sm:grid-cols-2">{step?.content}</div>
              </div>
            </div>
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-3">
            <p className="text-xs text-muted-foreground">
              Étape {index + 1} / {steps.length}
            </p>
            <div className="flex flex-1 justify-end gap-2">
              {index > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="size-4" /> Précédent
                </Button>
              )}
              {!last ? (
                <Button type="submit" className="min-h-11">
                  Continuer <ChevronRight className="size-4" />
                </Button>
              ) : (
                <Button type="submit" className="min-h-11" disabled={pending}>
                  {pending ? <Loader2 className="size-4 animate-spin" /> : submitLabel}
                </Button>
              )}
            </div>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Champ de formulaire homogène (label + aide), pleine largeur au besoin. */
export function Field({
  label,
  hint,
  htmlFor,
  full,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-2", full && "sm:col-span-2")}>
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium leading-none peer-disabled:cursor-not-allowed"
      >
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
