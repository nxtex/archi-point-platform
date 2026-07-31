/**
 * Générateur de rapports PDF premium (identité ArchiPoint.).
 * Mise en page : page de garde optionnelle, bandeau bordeaux, cartouches KPI,
 * tableaux zébrés à colonnes proportionnelles, pied de page numéroté.
 */

export interface PdfKpi {
  label: string;
  value: string;
}

export interface PdfColumn {
  header: string;
  /** Poids relatif de la colonne (défaut 1). */
  width?: number;
  align?: "left" | "right";
}

export interface PdfSection {
  title: string;
  subtitle?: string;
  kpis?: PdfKpi[];
  columns?: PdfColumn[];
  rows?: string[][];
  notes?: string[];
  emptyLabel?: string;
}

export interface PdfReport {
  fileName: string;
  title: string;
  subtitle: string;
  meta: PdfKpi[];
  sections: PdfSection[];
  cover?: boolean;
  landscape?: boolean;
}

const WINE: [number, number, number] = [107, 30, 45];
const WINE_SOFT: [number, number, number] = [244, 236, 236];
const INK: [number, number, number] = [26, 24, 24];
const MUTED: [number, number, number] = [124, 116, 112];
const LINE: [number, number, number] = [223, 216, 208];
const CREAM: [number, number, number] = [250, 248, 244];

/** Construit puis télécharge le rapport. */
export async function buildReportPdf(report: PdfReport) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: report.landscape ? "landscape" : "portrait" });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 44;
  const contentW = pageW - M * 2;
  const generatedAt = new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
  let y = 0;

  const setFill = (c: [number, number, number]) => doc.setFillColor(c[0], c[1], c[2]);
  const setText = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const setStroke = (c: [number, number, number]) => doc.setDrawColor(c[0], c[1], c[2]);

  /** Normalise les espaces insécables (Intl) illisibles par les polices jsPDF. */
  const norm = (t: string) => String(t ?? "").replace(/[\u202f\u00a0\u2009\u2007]/g, " ")
      .replace(/[\u2192\u21d2\u27a4]/g, ">");

  function clip(raw: string, size: number, max: number) {
    const text = norm(raw);
    doc.setFontSize(size);
    if (doc.getTextWidth(text) <= max) return text;
    let out = text;
    while (out.length > 1 && doc.getTextWidth(`${out}…`) > max) out = out.slice(0, -1);
    return `${out}…`;
  }

  /* ---------------------------------------------------------------- garde */
  if (report.cover !== false) {
    setFill(CREAM);
    doc.rect(0, 0, pageW, pageH, "F");
    setFill(WINE);
    doc.rect(0, 0, pageW, 210, "F");

    setText([255, 255, 255]);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("BUREAU D'ÉTUDES · ARCHIMED", M, 70);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(34);
    doc.text("ArchiPoint.", M, 118);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("Plateforme de gestion des présences, projets et analyses RH", M, 140);

    // Monogramme géométrique
    doc.setLineWidth(1.2);
    setStroke([255, 255, 255]);
    doc.circle(pageW - M - 34, 96, 30);
    doc.line(pageW - M - 58, 118, pageW - M - 10, 118);
    doc.line(pageW - M - 34, 68, pageW - M - 34, 118);

    setText(INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(26);
    const titleLines = doc.splitTextToSize(norm(report.title), contentW);
    doc.text(titleLines, M, 288);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    setText(MUTED);
    doc.text(doc.splitTextToSize(norm(report.subtitle), contentW), M, 288 + titleLines.length * 30);

    let metaY = 380;
    report.meta.forEach((m) => {
      setFill(WINE_SOFT);
      doc.rect(M, metaY, contentW, 30, "F");
      setText(WINE);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(m.label.toUpperCase(), M + 12, metaY + 19);
      setText(INK);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(clip(m.value, 10, contentW - 220), M + 200, metaY + 19);
      metaY += 38;
    });

    setText(MUTED);
    doc.setFontSize(9);
    doc.text(`Document généré le ${generatedAt}`, M, pageH - 60);
    doc.text(`${report.sections.length} section(s) incluse(s)`, M, pageH - 44);
    doc.addPage();
  }

  /* --------------------------------------------------------------- entête */
  function header() {
    setFill(WINE);
    doc.rect(0, 0, pageW, 4, "F");
    setText(WINE);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("ArchiPoint.", M, 34);
    setText(MUTED);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(clip(report.title, 8.5, contentW - 140), M + 78, 34);
    setStroke(LINE);
    doc.setLineWidth(0.6);
    doc.line(M, 46, pageW - M, 46);
    y = 78;
  }

  function ensure(space: number) {
    if (y + space > pageH - 56) {
      doc.addPage();
      header();
    }
  }

  header();

  /* ------------------------------------------------------------- sections */
  report.sections.forEach((section, index) => {
    ensure(120);
    if (index > 0) y += 14;

    setFill(WINE);
    doc.rect(M, y - 12, 3, 26, "F");
    setText(INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(clip(section.title, 14, contentW - 20), M + 14, y + 4);
    if (section.subtitle) {
      setText(MUTED);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(clip(section.subtitle, 9, contentW - 20), M + 14, y + 20);
      y += 16;
    }
    y += 26;

    if (section.kpis?.length) {
      const perRow = Math.min(4, section.kpis.length);
      const gap = 10;
      const cardW = (contentW - gap * (perRow - 1)) / perRow;
      section.kpis.forEach((kpi, i) => {
        const col = i % perRow;
        if (col === 0) {
          ensure(64);
          if (i > 0) y += 62;
        }
        const x = M + col * (cardW + gap);
        setFill(CREAM);
        doc.rect(x, y, cardW, 52, "F");
        setStroke(LINE);
        doc.setLineWidth(0.5);
        doc.rect(x, y, cardW, 52, "S");
        setText(MUTED);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.text(clip(kpi.label.toUpperCase(), 7.5, cardW - 16), x + 10, y + 18);
        setText(WINE);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(14);
        doc.text(clip(kpi.value, 14, cardW - 16), x + 10, y + 40);
      });
      y += 52 + 18;
    }

    if (section.columns?.length) {
      const rows = section.rows ?? [];
      const weights = section.columns.map((c) => c.width ?? 1);
      const total = weights.reduce((a, b) => a + b, 0);
      const widths = weights.map((w) => (w / total) * contentW);
      const xs: number[] = [];
      let cursor = M;
      widths.forEach((w) => {
        xs.push(cursor);
        cursor += w;
      });

      const drawHead = () => {
        setFill(WINE);
        doc.rect(M, y, contentW, 22, "F");
        setText([255, 255, 255]);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        section.columns!.forEach((c, i) => {
          const w = widths[i]!;
          const label = clip(c.header.toUpperCase(), 8, w - 12);
          if (c.align === "right") doc.text(label, xs[i]! + w - 6, y + 15, { align: "right" });
          else doc.text(label, xs[i]! + 6, y + 15);
        });
        y += 22;
      };

      ensure(70);
      drawHead();

      if (!rows.length) {
        setText(MUTED);
        doc.setFont("helvetica", "italic");
        doc.setFontSize(9);
        doc.text(section.emptyLabel ?? "Aucune donnée pour cette sélection.", M + 6, y + 16);
        y += 28;
      }

      rows.forEach((row, ri) => {
        if (y + 20 > pageH - 56) {
          doc.addPage();
          header();
          drawHead();
        }
        if (ri % 2 === 1) {
          setFill(CREAM);
          doc.rect(M, y, contentW, 18, "F");
        }
        setText(INK);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        row.forEach((cell, ci) => {
          const col = section.columns![ci];
          if (!col) return;
          const w = widths[ci]!;
          const value = clip(String(cell ?? ""), 8.5, w - 12);
          if (col.align === "right") doc.text(value, xs[ci]! + w - 6, y + 12.5, { align: "right" });
          else doc.text(value, xs[ci]! + 6, y + 12.5);
        });
        setStroke(LINE);
        doc.setLineWidth(0.3);
        doc.line(M, y + 18, pageW - M, y + 18);
        y += 18;
      });
      y += 10;
    }

    if (section.notes?.length) {
      section.notes.forEach((note) => {
        const lines = doc.splitTextToSize(norm(`• ${note}`), contentW - 12);
        ensure(lines.length * 12 + 8);
        setText(MUTED);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(lines, M + 6, y + 8);
        y += lines.length * 12 + 6;
      });
      y += 6;
    }
  });

  /* ---------------------------------------------------------- pied de page */
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    if (report.cover !== false && p === 1) continue;
    setStroke(LINE);
    doc.setLineWidth(0.5);
    doc.line(M, pageH - 40, pageW - M, pageH - 40);
    setText(MUTED);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("ArchiPoint. by Archimed — document confidentiel", M, pageH - 26);
    doc.text(`${generatedAt}`, pageW / 2, pageH - 26, { align: "center" });
    doc.text(`Page ${p} / ${pages}`, pageW - M, pageH - 26, { align: "right" });
  }

  doc.save(report.fileName);
}