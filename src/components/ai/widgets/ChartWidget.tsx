import { useId, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ChartBlock } from "@/lib/archi/contract";
import { useReducedMotion } from "./hooks";
import { WidgetFrame } from "./shared";

const COLORS = ["#6e93ff", "#E04444", "#d5a84c", "#4fb286", "#8a75c5", "#7d8594"];
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

interface TipProps { active?: boolean; payload?: Array<{ name?: string; dataKey?: string; value?: unknown; color?: string; fill?: string }>; label?: string }
function Tip({ active, payload, label }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="ax-tip">
      {label !== undefined && <span>{label}</span>}
      {payload.map((entry, i) => <div key={i}><i style={{ background: entry.color ?? entry.fill ?? "#999" }} /><b>{entry.name ?? entry.dataKey}</b><strong>{typeof entry.value === "number" ? nf.format(entry.value) : String(entry.value ?? "")}</strong></div>)}
    </div>
  );
}

export function ChartWidget({ block }: { block: ChartBlock }) {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const circular = block.kind === "pie" || block.kind === "donut";
  const [mode, setMode] = useState<"bar" | "line" | "area">(block.kind === "line" ? "line" : block.kind === "area" ? "area" : "bar");
  const [hidden, setHidden] = useState<string[]>([]);
  const series = block.series;
  const active = series.filter((item) => !hidden.includes(item.key));
  const first = series[0];
  const pieKey = first?.key ?? "value";
  const pieData = block.data.filter((row) => Number(row[pieKey]) > 0);
  const total = pieData.reduce((sum, row) => sum + Number(row[pieKey]), 0);
  const axis = { axisLine: false, tickLine: false, tick: { fill: "#9aa1ad", fontSize: 11 } } as const;
  const margin = { top: 10, right: 8, left: 0, bottom: 4 };

  return (
    <WidgetFrame block={block} eyebrow="GRAPHIQUE">
      {!circular && (
        <div className="ax-switch" role="group" aria-label="Type de graphique">
          {(["bar", "line", "area"] as const).map((item) => (
            <button key={item} type="button" aria-pressed={mode === item} onClick={() => setMode(item)}>{item === "bar" ? "Barres" : item === "line" ? "Courbe" : "Aire"}</button>
          ))}
        </div>
      )}
      <div className="ax-chart" role="img" aria-label={(block.title ?? "Graphique") + " : " + block.data.length + " éléments"}>
        <ResponsiveContainer width="100%" height="100%">
          {circular ? (
            <PieChart>
              <Pie data={pieData} dataKey={pieKey} nameKey={block.xKey} innerRadius={block.kind === "donut" ? "58%" : 0} outerRadius="80%" paddingAngle={2} stroke="none" isAnimationActive={!reduced} animationDuration={800}>
                {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length] ?? "#6e93ff"} />)}
              </Pie>
              <Tooltip content={<Tip />} />
            </PieChart>
          ) : mode === "bar" ? (
            <BarChart data={block.data} margin={margin}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,.07)" strokeDasharray="3 6" />
              <XAxis dataKey={block.xKey} {...axis} interval="preserveStartEnd" /><YAxis {...axis} width={52} tickFormatter={(v: number) => compact.format(v)} />
              <Tooltip content={<Tip />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
              {active.map((item) => <Bar key={item.key} dataKey={item.key} name={item.label} fill={COLORS[series.indexOf(item) % COLORS.length] ?? "#6e93ff"} radius={[6, 6, 2, 2]} maxBarSize={40} isAnimationActive={!reduced} animationDuration={800} />)}
            </BarChart>
          ) : mode === "line" ? (
            <LineChart data={block.data} margin={margin}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,.07)" strokeDasharray="3 6" />
              <XAxis dataKey={block.xKey} {...axis} /><YAxis {...axis} width={52} tickFormatter={(v: number) => compact.format(v)} />
              <Tooltip content={<Tip />} />
              {active.map((item) => <Line key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={COLORS[series.indexOf(item) % COLORS.length] ?? "#6e93ff"} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} isAnimationActive={!reduced} animationDuration={800} />)}
            </LineChart>
          ) : (
            <AreaChart data={block.data} margin={margin}>
              <defs>{series.map((item, i) => <linearGradient key={item.key} id={uid + i} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={COLORS[i % COLORS.length]} stopOpacity={0.35} /><stop offset="100%" stopColor={COLORS[i % COLORS.length]} stopOpacity={0} /></linearGradient>)}</defs>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,.07)" strokeDasharray="3 6" />
              <XAxis dataKey={block.xKey} {...axis} /><YAxis {...axis} width={52} tickFormatter={(v: number) => compact.format(v)} />
              <Tooltip content={<Tip />} />
              {active.map((item) => { const i = series.indexOf(item); return <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={COLORS[i % COLORS.length] ?? "#6e93ff"} strokeWidth={2.2} fill={"url(#" + uid + i + ")"} isAnimationActive={!reduced} animationDuration={800} />; })}
            </AreaChart>
          )}
        </ResponsiveContainer>
        {block.kind === "donut" && <div className="ax-donut-total"><small>TOTAL</small><strong>{nf.format(total)}</strong></div>}
      </div>
      <div className="ax-legend">
        {circular
          ? pieData.map((row, i) => <span key={i}><i style={{ background: COLORS[i % COLORS.length] }} />{String(row[block.xKey] ?? "")}<b>{nf.format(Number(row[pieKey]))}</b></span>)
          : series.map((item, i) => (
            <button key={item.key} type="button" aria-pressed={!hidden.includes(item.key)} className={hidden.includes(item.key) ? "is-muted" : undefined}
              onClick={() => setHidden((old) => (old.includes(item.key) ? old.filter((key) => key !== item.key) : [...old, item.key]))}>
              <i style={{ background: COLORS[i % COLORS.length] }} />{item.label}
            </button>))}
      </div>
    </WidgetFrame>
  );
}
