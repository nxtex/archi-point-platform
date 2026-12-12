import React from "react";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from "recharts";

type Point = Record<string, unknown>;
type Visualization = {
  type?: "bar" | "line" | "pie" | "metrics" | "flow" | "timeline" | "table" | "org" | "form" | "kpi" | "projects" | "interactiveTable" | "donut" | "gauge";
  title?: string;
  description?: string;
  data?: Point[];
  xKey?: string;
  valueKey?: string;
  series?: Array<{ key: string; label?: string }>;
  metrics?: Array<{ label: string; value: string | number; detail?: string }>;
  steps?: Array<{ title: string; detail?: string; status?: string }>;
  columns?: string[];
};


type FieldSpec = { name: string; type?: "text"|"textarea"|"number"|"date"|"time"|"select"|"segmented"|"checkbox"|"checklist"; label: string; required?: boolean; placeholder?: string; hint?: string; value?: unknown; options?: Array<{value:string;label:string;tone?:string}>; suggested?: boolean; full?: boolean };
type RichSpec = Omit<Visualization, "columns"> & {
  fields?: FieldSpec[];
  submitLabel?: string;
  note?: string;
  preview?: { title?: string; meta?: string[]; label?: string };
  cards?: Array<{label:string;value:string|number;detail?:string;tone?:string;icon?:string}>;
  projects?: Array<{name:string;code?:string;status?:string;progress?:number;manager?:string;location?:string;dueAt?:string;budget?:number;spent?:number;description?:string}>;
  rows?: Array<Record<string,unknown>>;
  columns?: Array<{key:string;label:string;type?:string;sortable?:boolean;options?:Array<{value:string;label:string;tone?:string}>}>;
  pageSize?: number;
  totalLabel?: string;
};
const safeText = (v: unknown) => v == null ? "" : String(v);
function SmartForm({spec}:{spec:RichSpec}) {
  const [values,setValues]=React.useState<Record<string,unknown>>(()=>Object.fromEntries((spec.fields??[]).map(f=>[f.name,f.value??(f.type==="checkbox"?false:f.type==="checklist"?[]:"")])));
  const [status,setStatus]=React.useState("");
  const fields=spec.fields??[];
  const update=(name:string,value:unknown)=>{setValues(old=>({...old,[name]:value}));setStatus("");};
  const titleField=spec.preview?.title;
  return <section className="archi-rich-card archi-form-card">
    <header><span className="archi-rich-eyebrow">FORMULAIRE INTELLIGENT</span><h3>{spec.title??"Compléter les informations"}</h3>{spec.description&&<p>{spec.description}</p>}</header>
    <div className="archi-form-grid">{fields.map((f,i)=>{
      const value=values[f.name]; const options=f.options??[];
      return <label className={(f.full||f.type==="textarea"||f.type==="checklist"?"archi-field-full ":"")+"archi-field"} key={f.name||i}>
        <span>{f.label}{f.required&&<b className="archi-required"> *</b>}{f.suggested&&<small className="archi-suggested">✦ Suggéré par Archi IA</small>}</span>
        {f.type==="textarea"?<textarea value={safeText(value)} placeholder={f.placeholder} onChange={e=>update(f.name,e.target.value)}/>
        :f.type==="select"||f.type==="segmented"? <select value={safeText(value)} onChange={e=>update(f.name,e.target.value)}><option value="">{f.placeholder??"Sélectionner…"}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
        :f.type==="checklist"?<div className="archi-checklist">{options.map(o=><label key={o.value}><input type="checkbox" checked={Array.isArray(value)&&value.includes(o.value)} onChange={e=>update(f.name,e.target.checked?[...(Array.isArray(value)?value:[]),o.value]:(Array.isArray(value)?value:[]).filter(x=>x!==o.value))}/>{o.label}</label>)}</div>
        :f.type==="checkbox"?<input type="checkbox" checked={!!value} onChange={e=>update(f.name,e.target.checked)}/>
        :<input type={f.type==="number"||f.type==="date"||f.type==="time"?f.type:"text"} value={safeText(value)} placeholder={f.placeholder} onChange={e=>update(f.name,f.type==="number"?Number(e.target.value):e.target.value)}/>}
        {f.hint&&<small>{f.hint}</small>}
      </label>;
    })}</div>
    {spec.preview&&<div className="archi-form-preview"><small>{spec.preview.label??"APERÇU"}</small><strong>{safeText(values[titleField??""])||"Informations à compléter"}</strong><p>{(spec.preview.meta??[]).map(k=>safeText(values[k])).filter(Boolean).join(" · ")}</p></div>}
    <button type="button" className="archi-form-submit" onClick={()=>{const missing=fields.filter(f=>f.required&&(values[f.name]==null||values[f.name]===""||(Array.isArray(values[f.name])&&!values[f.name].length)||(f.type==="checkbox"&&!values[f.name])));setStatus(missing.length?"Merci de compléter : "+missing.map(f=>f.label).join(", "):"Formulaire prêt. Vérifie les informations puis demande à Archi IA de préparer l’action. Aucune donnée n’a été enregistrée.");}}>{spec.submitLabel??"Préparer la demande"}</button>
    {spec.note&&<small className="archi-form-note">{spec.note}</small>}{status&&<p className="archi-form-status" role="status">{status}</p>}
  </section>;
}
function KpiCards({spec}:{spec:RichSpec}) {
  return <section className="archi-rich-card"><header><span className="archi-rich-eyebrow">INDICATEURS</span><h3>{spec.title??"Vue d’ensemble"}</h3>{spec.description&&<p>{spec.description}</p>}</header><div className="archi-kpi-grid">{(spec.cards??spec.metrics??[]).map((c:any,i:number)=><article key={i} data-tone={c.tone??"neutral"}><small>{c.label}</small><strong>{c.value}</strong>{c.detail&&<span>{c.detail}</span>}</article>)}</div></section>;
}
function ProjectCards({spec}:{spec:RichSpec}) {
  return <section className="archi-rich-card"><header><span className="archi-rich-eyebrow">PROJETS & CHANTIERS</span><h3>{spec.title??"Projets"}</h3>{spec.description&&<p>{spec.description}</p>}</header><div className="archi-project-grid">{(spec.projects??[]).map((p,i)=><article key={p.code??p.name??i}><div className="archi-project-top"><span>{p.code??"PROJET"}</span><b>{p.status??"—"}</b></div><h4>{p.name}</h4>{p.description&&<p>{p.description}</p>}<div className="archi-project-progress"><span style={{width:Math.max(0,Math.min(100,Number(p.progress)||0))+"%"}}/></div><small>{Number.isFinite(p.progress)?p.progress+" %":"Avancement non renseigné"} · {p.manager??"Responsable non renseigné"}</small><footer>{p.location??"Localisation non renseignée"}{p.dueAt&&" · Échéance "+p.dueAt}</footer></article>)}</div></section>;
}
function InteractiveTable({spec}:{spec:RichSpec}) {
  const rows=spec.rows??spec.data??[]; const columns=(spec.columns??Object.keys(rows[0]??{}).map(key=>({key,label:key}))).map((c:any)=>typeof c==="string"?{key:c,label:c}:c);
  const [query,setQuery]=React.useState(""); const [sort,setSort]=React.useState<{key:string;dir:1|-1}|null>(null);
  const filtered=rows.filter(r=>columns.some(c=>safeText(r[c.key]).toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr"))));
  const ordered=sort?[...filtered].sort((a,b)=>safeText(a[sort.key]).localeCompare(safeText(b[sort.key]),"fr",{numeric:true})*sort.dir):filtered;
  const [page,setPage]=React.useState(0); const size=Math.max(1,Math.min(20,spec.pageSize??6)); const visible=ordered.slice(page*size,(page+1)*size);
  return <section className="archi-rich-card"><header><span className="archi-rich-eyebrow">TABLEAU INTERACTIF</span><h3>{spec.title??"Données"}</h3>{spec.description&&<p>{spec.description}</p>}</header><input className="archi-table-search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder="Rechercher dans le tableau…"/><div className="archi-table-wrap"><table><thead><tr>{columns.map(c=><th key={c.key}><button type="button" onClick={()=>setSort(s=>s?.key===c.key?{key:c.key,dir:s.dir===1?-1:1}:{key:c.key,dir:1})}>{c.label}{sort?.key===c.key?(sort.dir===1?" ↑":" ↓"):" ↕"}</button></th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={safeText(r.id)||i}>{columns.map(c=><td key={c.key}>{safeText(r[c.key])||"—"}</td>)}</tr>)}</tbody></table>{!visible.length&&<p className="archi-empty">Aucune donnée correspondante.</p>}</div><footer className="archi-table-footer"><span>{ordered.length} ligne(s)</span><div><button type="button" disabled={page===0} onClick={()=>setPage(p=>Math.max(0,p-1))}>Précédent</button><button type="button" disabled={(page+1)*size>=ordered.length} onClick={()=>setPage(p=>p+1)}>Suivant</button></div></footer></section>;
}
\nconst COLORS = ["#E04444", "#3158CE", "#D5A84C", "#4C9B78", "#8A75C5", "#6B7280"];

function InlineText({ value }: { value: string }) {
  const chunks = value.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\`[^\`]+\`)/g);
  return <>{chunks.map((part, i) => part.startsWith("**") ? <strong key={i}>{part.slice(2,-2)}</strong> : part.startsWith("*") ? <em key={i}>{part.slice(1,-1)}</em> : part.startsWith("`") ? <code key={i}>{part.slice(1,-1)}</code> : part)}</>;
}
function MarkdownContent({ text }: { text: string }) {
  const blocks = text.replace(/\r/g,"").split(/\n\s*\n/);
  return <div className="archi-markdown">{blocks.map((block,i) => {
    const lines=block.split("\n");
    if (/^#{1,3} /.test(lines[0])) { const level=lines[0].match(/^#+/)?.[0].length ?? 2; const Tag= level===1?"h2":level===2?"h3":"h4"; return <Tag key={i}><InlineText value={lines[0].replace(/^#{1,3} /,"")}/></Tag>; }
    if (lines.every(line=>/^\s*[-*•] /.test(line))) return <ul key={i}>{lines.map((line,j)=><li key={j}><InlineText value={line.replace(/^\s*[-*•] /,"")}/></li>)}</ul>;
    if (lines.every(line=>/^\s*\d+[.)] /.test(line))) return <ol key={i}>{lines.map((line,j)=><li key={j}><InlineText value={line.replace(/^\s*\d+[.)] /,"")}/></li>)}</ol>;
    return <p key={i}>{lines.map((line,j)=><React.Fragment key={j}>{j>0&&<br/>}<InlineText value={line}/></React.Fragment>)}</p>;
  })}</div>;
}
function VisualizationView({ spec }: { spec: RichSpec }) {
  const data=Array.isArray(spec.data)?spec.data:[];
  const series=spec.series?.length?spec.series:[{key:spec.valueKey??"value",label:spec.valueKey??"Valeur"}];
  if (spec.type === "form") return <SmartForm spec={spec}/>;\n  if (spec.type === "kpi" || spec.type === "metrics") return <KpiCards spec={spec}/>;\n  if (spec.type === "projects") return <ProjectCards spec={spec}/>;\n  if (spec.type === "interactiveTable") return <InteractiveTable spec={spec}/>;\n  return <section className="archi-viz">
    {spec.title&&<h3>{spec.title}</h3>}{spec.description&&<p className="archi-viz-description">{spec.description}</p>}
    {spec.type==="metrics"&&<div className="archi-metrics">{(spec.metrics??[]).map((m,i)=><article key={i}><span>{m.label}</span><strong>{m.value}</strong>{m.detail&&<small>{m.detail}</small>}</article>)}</div>}
    {(spec.type==="bar"||spec.type==="line"||spec.type==="pie"||spec.type==="donut")&&data.length>0&&<div className="archi-chart">
      <ResponsiveContainer width="100%" height="100%">
        {spec.type==="bar"?<BarChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#34363c"/><XAxis dataKey={spec.xKey??"name"} stroke="#999"/><YAxis stroke="#999"/><Tooltip/><Legend/>{series.map((s,i)=><Bar key={s.key} dataKey={s.key} name={s.label??s.key} fill={COLORS[i%COLORS.length]} radius={[5,5,0,0]}/>)}</BarChart>
        :spec.type==="line"?<LineChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#34363c"/><XAxis dataKey={spec.xKey??"name"} stroke="#999"/><YAxis stroke="#999"/><Tooltip/><Legend/>{series.map((s,i)=><Line key={s.key} type="monotone" dataKey={s.key} name={s.label??s.key} stroke={COLORS[i%COLORS.length]} strokeWidth={2.5} dot={false}/>)}</LineChart>
        :<PieChart><Pie data={data} dataKey={spec.valueKey??"value"} nameKey={spec.xKey??"name"} innerRadius={spec.type==="donut"?"52%":0} outerRadius="78%" label>{data.map((_,i)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}</Pie><Tooltip/><Legend/></PieChart>}
      </ResponsiveContainer></div>}
    {(spec.type==="flow"||spec.type==="timeline"||spec.type==="org")&&<div className={"archi-flow archi-flow-"+spec.type}>{(spec.steps??[]).map((step,i)=><article key={i}><span className="archi-flow-index">{i+1}</span><div><strong>{step.title}</strong>{step.detail&&<p>{step.detail}</p>}{step.status&&<small>{step.status}</small>}</div></article>)}</div>}
    {spec.type==="gauge"&&<div className="archi-gauge"><div className="archi-gauge-track"><div className="archi-gauge-value" style={{width:Math.max(0,Math.min(100,(Number((spec as any).value)||0)/Math.max(1,Number((spec as any).max)||100)*100))+"%"}}/></div><strong>{String((spec as any).value??"—")} / {String((spec as any).max??100)}{String((spec as any).unit??"")}</strong><p>{String((spec as any).label??"Avancement")}</p></div>}
    {spec.type==="table"&&data.length>0&&<div className="archi-table-wrap"><table><thead><tr>{(spec.columns??Object.keys(data[0])).map((c:any)=>typeof c==="string"?c:c.label).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{data.map((row,i)=><tr key={i}>{(spec.columns??Object.keys(data[0])).map((c:any)=>typeof c==="string"?c:c.key).map(k=><td key={k}>{String(row[k]??"—")}</td>)}</tr>)}</tbody></table></div>}
  </section>;
}
export default function ArchiAIResults({ text }: { text: string }) {
  const marker="\n\n<!--ARCHI_VIZ:";
  const at=text.indexOf(marker);
  const answer=at>=0?text.slice(0,at).trim():text;
  let visualization: RichSpec|undefined;
  if(at>=0){try{visualization=JSON.parse(text.slice(at+marker.length).replace(/-->\s*$/,"")) as RichSpec;}catch{visualization=undefined;}}
  return <div className="archi-ai-results"><MarkdownContent text={answer}/>{visualization&&<VisualizationView spec={visualization}/>}</div>;
}
