/**
 * Shared jsPDF helpers. jsPDF is imported on demand so it never loads until someone downloads a plan.
 *
 * Pages are light (white) so the PDF prints well and reads on any screen: body text in ink, headings
 * and the "3D7 Technologies" label in olive. Lime is only a decorative band at the top of page 1; it
 * is too light to use for text on a white page.
 */
import type { jsPDF as JsPDF } from 'jspdf';

export const CALENDLY = 'https://calendly.com/consult3d7tech/project-consultancy';

/**
 * jsPDF's built-in Helvetica has no glyph for some Unicode spaces and hyphens that models often
 * write, and drops them ("time-intensive" printed as "time intensive"). Swap them for plain ASCII
 * before anything is written: U+2010 hyphen and U+2011 non-breaking hyphen to "-", U+00A0
 * no-break space and U+202F narrow no-break space to " ".
 */
export function pdfText(text: string): string {
  return (text || '').replace(/[\u2010\u2011]/g, '-').replace(/[\u00A0\u202F]/g, ' ');
}

const INK: [number, number, number] = [11, 14, 19]; // #0B0E13
const OLIVE: [number, number, number] = [74, 92, 12]; // #4A5C0C
const PAGE: [number, number, number] = [255, 255, 255];
const LIME: [number, number, number] = [200, 240, 74]; // #C8F04A, decorative band only
const MUTE: [number, number, number] = [84, 91, 104]; // grey that stays readable on white

export interface PdfWriter {
  doc: JsPDF;
  heading: (text: string) => void;
  sub: (text: string) => void;
  para: (text: string, size?: number) => void;
  bullet: (text: string) => void;
  numbered: (n: number, text: string, after?: string[]) => void;
  gap: (mm: number) => void;
  link: (label: string, url: string) => void;
  save: (filename: string) => void;
}

export async function createPdf(rawTitle: string, rawSubtitle: string): Promise<PdfWriter> {
  const title = pdfText(rawTitle);
  const subtitle = pdfText(rawSubtitle);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentW = pageW - margin * 2;
  let y = 0;

  const paint = () => {
    doc.setFillColor(...PAGE);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTE);
    doc.text('3D7 Technologies Limited  |  3d7tech.com', margin, pageH - 10);
  };
  const ensure = (needed: number) => {
    if (y + needed > pageH - 20) {
      // paint() switches to the small grey footer style; restore the caller's text style after.
      const font = doc.getFont();
      const size = doc.getFontSize();
      const colour = doc.getTextColor();
      doc.addPage();
      paint();
      doc.setFont(font.fontName, font.fontStyle);
      doc.setFontSize(size);
      doc.setTextColor(colour);
      y = 22;
    }
  };

  paint();
  doc.setFillColor(...LIME);
  doc.rect(0, 0, pageW, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...OLIVE);
  doc.text('3D7 Technologies', margin, 16);
  doc.setFontSize(22);
  doc.setTextColor(...INK);
  const titleLines = doc.splitTextToSize(title, contentW);
  doc.text(titleLines, margin, 30);
  y = 30 + titleLines.length * 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTE);
  doc.text(subtitle, margin, y);
  y += 10;

  const writeLines = (lines: string[], lineH: number, x = margin) => {
    for (const line of lines) {
      ensure(lineH);
      doc.text(line, x, y);
      y += lineH;
    }
  };

  /** A list item: marker in olive, text indented. Each `after` line is printed on its own line under it. */
  const listItem = (marker: string, text: string, after: string[] = []) => {
    const lineH = 5.3;
    const indent = 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    // Measure first, then make room for the marker and the first line together, so the marker
    // is never left on its own line or on the previous page.
    const lines: string[] = doc.splitTextToSize(pdfText(text), contentW - indent);
    ensure(lineH);
    doc.setTextColor(...OLIVE);
    doc.text(marker, margin, y);
    doc.setTextColor(...INK);
    doc.text(lines[0] ?? '', margin + indent, y);
    y += lineH;
    // Further lines wrap indented under the text, not under the marker.
    writeLines(lines.slice(1), lineH, margin + indent);
    if (after.length) {
      doc.setFontSize(9.5);
      doc.setTextColor(...MUTE);
      for (const line of after) writeLines(doc.splitTextToSize(pdfText(line), contentW - indent), 4.8, margin + indent);
    }
    y += 1;
  };

  return {
    doc,
    heading(text) {
      ensure(16);
      y += 3;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(...OLIVE);
      writeLines(doc.splitTextToSize(pdfText(text), contentW), 6.5);
      y += 1;
    },
    sub(text) {
      ensure(10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...INK);
      writeLines(doc.splitTextToSize(pdfText(text), contentW), 5.5);
    },
    para(text, size = 10.5) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(size);
      doc.setTextColor(...INK);
      writeLines(doc.splitTextToSize(pdfText(text), contentW), size * 0.5);
      y += 2;
    },
    bullet(text) {
      listItem('-', text);
    },
    numbered(n, text, after) {
      listItem(`${n}.`, text, after);
    },
    gap(mm) {
      y += mm;
    },
    link(label, url) {
      ensure(10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...OLIVE);
      doc.textWithLink(pdfText(label), margin, y, { url });
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...MUTE);
      doc.text(url, margin, y);
      y += 6;
    },
    save(filename) {
      doc.save(filename);
    },
  };
}

export function calendlyUrl(name?: string, email?: string): string {
  const u = new URL(CALENDLY);
  if (name) u.searchParams.set('name', name);
  if (email) u.searchParams.set('email', email);
  return u.toString();
}
