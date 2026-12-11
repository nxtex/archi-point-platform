import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label="Symbole ArchiPoint" className={cn("shrink-0", className)} fill="none">
      <path d="M6 88 L42 4 H58 L94 88 H72 L50 47 L28 88 Z" fill="currentColor" />
      <circle cx="50" cy="71" r="12" fill="#E04444" />
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
  invert = false,
}: {
  className?: string;
  compact?: boolean;
  invert?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3 text-sidebar-foreground", className)}>
      <LogoMark className={cn("size-9", invert && "text-white")} />
      {!compact && (
        <span className="min-w-0 leading-none">
          <span className="block truncate text-display text-[1.05rem] font-extrabold tracking-[0.055em]">ARCHIPOINT</span>
          <span className="mt-1 block truncate font-mono text-[11px] uppercase tracking-[0.12em] text-sidebar-foreground/65">
            Architectural Intelligence
          </span>
        </span>
      )}
    </div>
  );
}
