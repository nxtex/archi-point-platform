import { useState } from "react";
import type { FormBlock } from "@/lib/archi/contract";
import { WidgetFrame, type WidgetHandlers } from "./shared";

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** Formulaire de workflow : il transmet ses valeurs à Archi, il n'écrit jamais en base lui-même. */
export function FormWidget({ block, handlers }: { block: FormBlock; handlers: WidgetHandlers }) {
  const [values, setValues] = useState<Record<string, unknown>>(() => Object.fromEntries(block.fields.map((field) => [field.name, field.value ?? (field.type === "checkbox" ? false : field.type === "checklist" ? [] : "")])));
  const [status, setStatus] = useState("");
  const update = (name: string, value: unknown) => { setValues((old) => ({ ...old, [name]: value })); setStatus(""); };

  const submit = () => {
    const missing = block.fields.filter((field) => {
      if (!field.required) return false;
      const value = values[field.name];
      return value === "" || value === null || value === undefined || value === false || (Array.isArray(value) && value.length === 0);
    });
    if (missing.length) { setStatus("Merci de compléter : " + missing.map((field) => field.label).join(", ")); return; }
    if (block.source === "static") { setStatus("Test réussi : les champs fonctionnent. Aucune donnée n’a été envoyée."); return; }
    setStatus("Transmission à Archi…");
    handlers.onSubmitForm?.("FORMULAIRE ARCHI IA — " + (block.title ?? "Demande") + "\nValeurs renseignées : " + JSON.stringify(values) +
      "\nConsigne : poursuis le workflow, conserve les valeurs et prépare la prochaine étape ou l'action si toutes les informations sont disponibles.");
  };

  return (
    <WidgetFrame block={block} eyebrow="FORMULAIRE" className="ax-form-card">
      <div className="ax-form">
        {block.fields.map((field) => {
          const value = values[field.name];
          const wide = field.type === "textarea" || field.type === "checklist";
          return (
            <label key={field.name} className={wide ? "is-wide" : undefined}>
              <span>{field.label}{field.required && <b> *</b>}{field.suggested && <small>Suggéré par Archi</small>}</span>
              {field.type === "textarea" ? <textarea value={text(value)} placeholder={field.placeholder} onChange={(e) => update(field.name, e.target.value)} />
                : field.type === "select" || field.type === "segmented" ? (
                  <select value={text(value)} onChange={(e) => update(field.name, e.target.value)}>
                    <option value="">{field.placeholder ?? "Sélectionner…"}</option>
                    {(field.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>)
                  : field.type === "checklist" ? (
                    <div className="ax-checklist">{(field.options ?? []).map((option) => {
                      const list = Array.isArray(value) ? (value as string[]) : [];
                      return <label key={option.value}><input type="checkbox" checked={list.includes(option.value)} onChange={(e) => update(field.name, e.target.checked ? [...list, option.value] : list.filter((item) => item !== option.value))} />{option.label}</label>;
                    })}</div>)
                    : field.type === "checkbox" ? <input type="checkbox" checked={!!value} onChange={(e) => update(field.name, e.target.checked)} />
                      : <input type={field.type === "number" || field.type === "date" || field.type === "time" ? field.type : "text"} value={text(value)} placeholder={field.placeholder} onChange={(e) => update(field.name, field.type === "number" ? Number(e.target.value) : e.target.value)} />}
              {field.hint && <small>{field.hint}</small>}
            </label>
          );
        })}
      </div>
      {block.preview && (
        <div className="ax-form-preview"><small>{block.preview.label ?? "APERÇU"}</small><strong>{text(values[block.preview.title ?? ""]) || "Informations à compléter"}</strong><p>{(block.preview.meta ?? []).map((key) => text(values[key])).filter(Boolean).join(" · ")}</p></div>
      )}
      <button type="button" className="ax-primary" onClick={submit} disabled={!handlers.onSubmitForm}>{block.source === "static" ? "Tester le formulaire" : block.submitLabel ?? "Préparer la demande"}</button>
      {block.note && <small className="ax-note">{block.note}</small>}
      {status && <p className="ax-status" role="status">{status}</p>}
    </WidgetFrame>
  );
}
