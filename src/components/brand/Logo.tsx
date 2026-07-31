import mark from "@/assets/archipoint-mark.png";
import { cn } from "@/lib/utils";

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
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <img
        src={mark}
        alt="ArchiPoint"
        width={36}
        height={36}
        className={cn("size-9 shrink-0 object-contain", invert && "brightness-0 invert")}
      />
      {!compact && (
        <span className="min-w-0 leading-none">
          <span className="block truncate text-display text-[1.15rem] font-medium">ArchiPoint.</span>
          <span className="block truncate text-[0.68rem] uppercase tracking-[0.22em] text-muted-foreground">
            by Archimed
          </span>
        </span>
      )}
    </div>
  );
}