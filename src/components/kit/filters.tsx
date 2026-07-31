import { Search, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Barre de recherche + filtres alignée, avec compteur de résultats. */
export function FilterBar({
  query,
  onQuery,
  placeholder,
  children,
  chips,
  onReset,
  className,
}: {
  query: string;
  onQuery: (value: string) => void;
  placeholder: string;
  children?: ReactNode;
  chips?: Array<{ label: string; onClear: () => void }>;
  onReset?: () => void;
  className?: string;
}) {
  const active = chips?.filter(Boolean) ?? [];
  return (
    <div className={cn("space-y-3 border-b border-border p-4", className)}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={placeholder} className="pl-9 pr-9" />
          {query && (
            <button
              type="button"
              aria-label="Effacer la recherche"
              onClick={() => onQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        {children}
      </div>

      {(active.length > 0 || query) && (
        <div className="flex flex-wrap items-center gap-2">
          {active.map((c) => (
            <span
              key={c.label}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary-soft px-2.5 py-0.5 text-xs text-primary"
            >
              {c.label}
              <button type="button" aria-label={`Retirer ${c.label}`} onClick={c.onClear}>
                <X className="size-3" />
              </button>
            </span>
          ))}
          {onReset && (
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={onReset}>
              Tout réinitialiser
            </Button>
          )}
        </div>
      )}
    </div>
  );
}