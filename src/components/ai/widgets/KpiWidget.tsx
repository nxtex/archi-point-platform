import type { KpiBlock } from "@/lib/archi/contract";
import { useCountUp, useMounted } from "./hooks";
import { ProgressBar, WidgetFrame } from "./shared";

function KpiValue({ value }: { value: string | number }) {
  const animated = useCountUp(typeof value === "number" ? value : 0);
  if (typeof value !== "number") return <strong>{value}</strong>;
  const decimals = Number.isInteger(value) ? 0 : 1;
  return <strong>{new Intl.NumberFormat("fr-FR", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(animated)}</strong>;
}

export function KpiWidget({ block }: { block: KpiBlock }) {
  const mounted = useMounted();
  return (
    <WidgetFrame block={block} eyebrow="INDICATEURS">
      <div className="ax-kpis">
        {block.items.map((item, index) => (
          <article key={index} data-tone={item.tone} style={{ ["--ax-i" as string]: index }}>
            <small>{item.label}</small>
            <KpiValue value={item.value} />
            {item.progress !== undefined && <ProgressBar value={item.progress} tone={item.tone} animate={mounted} />}
            {item.detail && <span>{item.detail}</span>}
          </article>
        ))}
      </div>
    </WidgetFrame>
  );
}
