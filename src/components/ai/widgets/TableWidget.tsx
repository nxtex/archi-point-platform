import React, { useMemo, useState } from "react";
import type { TableBlock } from "@/lib/archi/contract";
import { formatDate, parseDate } from "@/lib/archi/snapshot";
import { useMounted } from "./hooks";
import { toneOfLabel } from "./labels";
import { Badge, ProgressBar, WidgetFrame } from "./shared";

type Row = TableBlock["rows"][number];
const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

function Cell({ row, column, animate }: { row: Row; column: TableBlock["columns"][number]; animate: boolean }) {
  const value = row[column.key];
  if (value === null || value === undefined || value === "") return <span className="ax-dim">—</span>;
  switch (column.kind) {
    case "status": case "priority": return <Badge tone={toneOfLabel(text(value))}>{text(value)}</Badge>;
    case "progress": return typeof value === "number" || /^\d+(\.\d+)?\s*%?$/.test(text(value))
      ? <div className="ax-cell-progress"><ProgressBar value={Number.parseFloat(text(value))} animate={animate} /><b>{Math.round(Number.parseFloat(text(value)))} %</b></div>
      : <>{text(value)}</>;
    case "date": {
      const date = parseDate(text(value));
      const late = Number(row["overdueDays"]) > 0;
      return <span className={late ? "ax-late" : undefined}>{date ? formatDate(date) : text(value)}{late && <small> · {Number(row["overdueDays"])} j de retard</small>}</span>;
    }
    case "number": return <>{typeof value === "number" ? new Intl.NumberFormat("fr-FR").format(value) : text(value)}</>;
    default: return <>{text(value)}</>;
  }
}

export function TableWidget({ block }: { block: TableBlock }) {
  const mounted = useMounted();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const size = block.pageSize;

  const options = useMemo(() => Object.fromEntries(block.filters.map((key) => [key, [...new Set(block.rows.map((row) => text(row[key])).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"))])), [block]);
  const processed = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("fr");
    let rows = block.rows.filter((row) =>
      (!q || block.columns.some((column) => text(row[column.key]).toLocaleLowerCase("fr").includes(q))) &&
      Object.entries(filters).every(([key, value]) => !value || text(row[key]) === value));
    const key = sort?.key ?? block.groupBy;
    if (key) {
      const dir = sort?.dir ?? 1;
      rows = [...rows].sort((a, b) => {
        const x = a[key]; const y = b[key];
        if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
        return text(x).localeCompare(text(y), "fr", { numeric: true }) * dir;
      });
    }
    return rows;
  }, [block, query, sort, filters]);

  const pages = Math.max(1, Math.ceil(processed.length / size));
  const current = Math.min(page, pages - 1);
  const visible = processed.slice(current * size, (current + 1) * size);
  const grouped = !!block.groupBy && (!sort || sort.key === block.groupBy);
  const toggleSort = (key: string) => { setSort((old) => (old?.key === key ? (old.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 })); setPage(0); };

  return (
    <WidgetFrame block={block} eyebrow="TABLEAU INTERACTIF">
      <div className="ax-toolbar">
        <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder="Rechercher…" aria-label="Rechercher dans le tableau" />
        {block.filters.map((key) => {
          const column = block.columns.find((item) => item.key === key);
          return (
            <select key={key} value={filters[key] ?? ""} onChange={(e) => { setFilters((old) => ({ ...old, [key]: e.target.value })); setPage(0); }} aria-label={"Filtrer : " + (column?.label ?? key)}>
              <option value="">{column?.label ?? key} : tous</option>
              {(options[key] ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          );
        })}
      </div>
      <div className="ax-table-wrap">
        <table>
          <thead>
            <tr>{block.columns.map((column) => (
              <th key={column.key} aria-sort={sort?.key === column.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                <button type="button" onClick={() => toggleSort(column.key)}>{column.label}<span aria-hidden="true">{sort?.key === column.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</span></button>
              </th>))}</tr>
          </thead>
          <tbody>
            {visible.map((row, index) => {
              const previous = visible[index - 1];
              const showGroup = grouped && block.groupBy && (!previous || text(previous[block.groupBy]) !== text(row[block.groupBy]));
              return (
                <React.Fragment key={text(row["id"]) || index}>
                  {showGroup && block.groupBy && <tr className="ax-group"><td colSpan={block.columns.length}>{text(row[block.groupBy]) || "Non renseigné"}</td></tr>}
                  <tr>{block.columns.map((column) => <td key={column.key} data-label={column.label}><Cell row={row} column={column} animate={mounted} /></td>)}</tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
        {!visible.length && <p className="ax-empty">Aucune ligne ne correspond à la recherche.</p>}
      </div>
      <footer className="ax-pager">
        <span>{processed.length} ligne{processed.length > 1 ? "s" : ""}{processed.length !== block.rows.length ? " sur " + block.rows.length : ""}</span>
        {pages > 1 && (
          <div>
            <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>Précédent</button>
            <span>{current + 1} / {pages}</span>
            <button type="button" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Suivant</button>
          </div>
        )}
      </footer>
    </WidgetFrame>
  );
}
