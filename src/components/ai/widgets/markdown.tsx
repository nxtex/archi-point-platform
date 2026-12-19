import React from "react";

function InlineText({ value }: { value: string }) {
  const chunks = value.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return (
    <>
      {chunks.map((part, i) =>
        part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong>
          : part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <em key={i}>{part.slice(1, -1)}</em>
            : part.startsWith("`") && part.endsWith("`") && part.length > 2 ? <code key={i}>{part.slice(1, -1)}</code>
              : <React.Fragment key={i}>{part}</React.Fragment>)}
    </>
  );
}

/** Rendu Markdown minimal (titres, listes, gras, italique, code) : le texte d'Archi n'est jamais interprété comme du HTML. */
export function MarkdownContent({ text }: { text: string }) {
  const clean = text.replace(/\r/g, "").replace(/^\s*```[a-z]*\s*$/gim, "");
  const blocks = clean.split(/\n\s*\n/).filter((block) => block.trim());
  // Masque les titres isolés qui annoncent une section vide.
  const visibleBlocks = blocks.filter((block, index) => {
    const headingOnly = /^#{1,4}\\s+\\S[^\\n]*$/.test(block.trim());
    const next = blocks[index + 1]?.trim() ?? "";
    return !(headingOnly && /^#{1,4}\\s+/.test(next));
  });
  return (
    <div className="archi-markdown">
      {visibleBlocks.map((block, i) => {
        const lines = block.split("\n");
        const first = lines[0] ?? "";
        if (/^#{1,4} /.test(first)) {
          const level = first.match(/^#+/)?.[0].length ?? 2;
          const Tag = level === 1 ? "h2" : level === 2 ? "h3" : "h4";
          return <Tag key={i} data-level={level}><InlineText value={first.replace(/^#{1,4} /, "")} /></Tag>;
        }
        if (lines.every((line) => /^\s*[-*•] /.test(line))) {
          return <ul key={i}>{lines.map((line, j) => <li key={j}><InlineText value={line.replace(/^\s*[-*•] /, "")} /></li>)}</ul>;
        }
        if (lines.every((line) => /^\s*\d+[.)] /.test(line))) {
          return <ol key={i}>{lines.map((line, j) => <li key={j}><InlineText value={line.replace(/^\s*\d+[.)] /, "")} /></li>)}</ol>;
        }
        return <p key={i}>{lines.map((line, j) => <React.Fragment key={j}>{j > 0 && <br />}<InlineText value={line} /></React.Fragment>)}</p>;
      })}
    </div>
  );
}
