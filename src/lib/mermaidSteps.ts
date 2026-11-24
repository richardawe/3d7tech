/**
 * Turn the AI plan's Mermaid flowchart into a plain numbered step list for the PDF, where raw
 * Mermaid source means nothing to the reader. The page still renders the diagram itself.
 *
 * Handles the flowchart shapes the plan prompt asks for: `A[Label] --> B[Label]`, other node
 * brackets ((), {}, ([ ]), [( )], (( ))), chained edges, `-->|label|` and `-- label -->` edge
 * text, and `A & B` fan-outs. Steps are numbered in the order nodes first appear. A step that
 * points back to an earlier step, or branches, says where it goes next.
 */

export interface PlanStep {
  text: string;
  next?: string;
}

const NODE = /([A-Za-z0-9_]+)\s*(\(\(|\(\[|\[\(|\[\[|\[\/|\[\\|\[|\(|\{\{|\{|>)?/y;
const CLOSERS: Record<string, string> = {
  '((': '))',
  '([': '])',
  '[(': ')]',
  '[[': ']]',
  '[/': '/]',
  '[\\': '\\]',
  '[': ']',
  '(': ')',
  '{{': '}}',
  '{': '}',
  '>': ']',
};

function cleanLabel(raw: string): string {
  return raw
    .replace(/^["'`]|["'`]$/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/[()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function mermaidToSteps(code: string): PlanStep[] {
  if (!code) return [];
  const labels = new Map<string, string>();
  const order: string[] = [];
  const edges = new Map<string, string[]>();

  const see = (id: string) => {
    if (!labels.has(id)) {
      labels.set(id, id);
      order.push(id);
    }
  };

  for (const rawLine of code.split(/\n|;/)) {
    const line = rawLine.trim();
    if (!line || /^(flowchart|graph|subgraph|end$|style|classDef|class|linkStyle|click|%%|direction)\b/i.test(line)) continue;

    // Walk the line: groups of nodes (joined by &) separated by arrows.
    let pos = 0;
    let prev: string[] = [];
    let ok = true;
    while (pos < line.length && ok) {
      const group: string[] = [];
      for (;;) {
        while (line[pos] === ' ') pos++;
        NODE.lastIndex = pos;
        const m = NODE.exec(line);
        if (!m) {
          ok = false;
          break;
        }
        const id = m[1];
        pos = NODE.lastIndex;
        see(id);
        const open = m[2];
        if (open) {
          const close = CLOSERS[open];
          const end = line.indexOf(close, pos);
          if (end === -1) {
            ok = false;
            break;
          }
          const label = cleanLabel(line.slice(pos, end));
          if (label) labels.set(id, label);
          pos = end + close.length;
        }
        group.push(id);
        while (line[pos] === ' ') pos++;
        if (line[pos] === '&') {
          pos++;
          continue;
        }
        break;
      }
      if (!ok) break;
      for (const from of prev) {
        const list = edges.get(from) || [];
        for (const to of group) if (!list.includes(to)) list.push(to);
        edges.set(from, list);
      }
      prev = group;
      // Arrow, with optional text: -->|text|, -- text -->, ==>, -.->, ---
      const arrow = /\s*(?:--\s+[^->]+?\s+-->|-\.+->|==+>|--+>|---+|-\.-)\s*(?:\|[^|]*\|)?\s*/y;
      arrow.lastIndex = pos;
      if (!arrow.exec(line)) break;
      pos = arrow.lastIndex;
    }
  }

  const index = new Map(order.map((id, i) => [id, i]));
  return order.map((id, i) => {
    const targets = edges.get(id) || [];
    const straightOn = targets.length === 1 && index.get(targets[0]) === i + 1;
    if (!targets.length || straightOn) return { text: labels.get(id)! };
    const names = targets.map((t) => `step ${(index.get(t) ?? 0) + 1}`);
    const joined = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0];
    return { text: labels.get(id)!, next: `Then ${joined}.` };
  });
}
