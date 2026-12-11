import React from "react";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from "recharts";

type Point = Record<string, unknown>;
type Visualization = {
  type?: "bar" | "line" | "pie" | "metrics" | "flow" | "timeline" | "table" | "org";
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
const COLORS = ["#E04444", "#3158CE", "#D5A84C", "#4C9B78", "#8A75C5", "#6B7280"];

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
function VisualizationView({ spec }: { spec: Visualization }) {
  const data=Array.isArray(spec.data)?spec.data:[];
  const series=spec.series?.length?spec.series:[{key:spec.valueKey??"value",label:spec.valueKey??"Valeur"}];
  return <section className="archi-viz">
    {spec.title&&<h3>{spec.title}</h3>}{spec.description&&<p className="archi-viz-description">{spec.description}</p>}
    {spec.type==="metrics"&&<div className="archi-metrics">{(spec.metrics??[]).map((m,i)=><article key={i}><span>{m.label}</span><strong>{m.value}</strong>{m.detail&&<small>{m.detail}</small>}</article>)}</div>}
    {(spec.type==="bar"||spec.type==="line"||spec.type==="pie")&&data.length>0&&<div className="archi-chart">
      <ResponsiveContainer width="100%" height="100%">
        {spec.type==="bar"?<BarChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#34363c"/><XAxis dataKey={spec.xKey??"name"} stroke="#999"/><YAxis stroke="#999"/><Tooltip/><Legend/>{series.map((s,i)=><Bar key={s.key} dataKey={s.key} name={s.label??s.key} fill={COLORS[i%COLORS.length]} radius={[5,5,0,0]}/>)}</BarChart>
        :spec.type==="line"?<LineChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#34363c"/><XAxis dataKey={spec.xKey??"name"} stroke="#999"/><YAxis stroke="#999"/><Tooltip/><Legend/>{series.map((s,i)=><Line key={s.key} type="monotone" dataKey={s.key} name={s.label??s.key} stroke={COLORS[i%COLORS.length]} strokeWidth={2.5} dot={false}/>)}</LineChart>
        :<PieChart><Pie data={data} dataKey={spec.valueKey??"value"} nameKey={spec.xKey??"name"} outerRadius="78%" label>{data.map((_,i)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}</Pie><Tooltip/><Legend/></PieChart>}
      </ResponsiveContainer></div>}
    {(spec.type==="flow"||spec.type==="timeline"||spec.type==="org")&&<div className={"archi-flow archi-flow-"+spec.type}>{(spec.steps??[]).map((step,i)=><article key={i}><span className="archi-flow-index">{i+1}</span><div><strong>{step.title}</strong>{step.detail&&<p>{step.detail}</p>}{step.status&&<small>{step.status}</small>}</div></article>)}</div>}
    {spec.type==="table"&&data.length>0&&<div className="archi-table-wrap"><table><thead><tr>{(spec.columns??Object.keys(data[0])).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{data.map((row,i)=><tr key={i}>{(spec.columns??Object.keys(data[0])).map(k=><td key={k}>{String(row[k]??"—")}</td>)}</tr>)}</tbody></table></div>}
  </section>;
}
export default function ArchiAIResults({ text }: { text: string }) {
  const marker="\n\n<!--ARCHI_VIZ:";
  const at=text.indexOf(marker);
  const answer=at>=0?text.slice(0,at).trim():text;
  let visualization: Visualization|undefined;
  if(at>=0){try{visualization=JSON.parse(text.slice(at+marker.length).replace(/-->\s*$/,"")) as Visualization;}catch{visualization=undefined;}}
  return <div className="archi-ai-results"><MarkdownContent text={answer}/>{visualization&&<VisualizationView spec={visualization}/>}</div>;
}
