/**
 * Turn the AI plan's Mermaid flowchart into a plain numbered step list for the PDF, where raw
 * Mermaid source means nothing to the reader. The page still renders the diagram itself.
 *
 * Handles the flowchart shapes the plan prompt asks for: `A[Label] --> B[Label]`, other node
 * brackets ((), {}, ([ ]), [( )], (( ))), chained edges, `-->|label|` and `-- label -->` edge
 * text, and `A & B` fan-outs. Steps are numbered in the order nodes first appear. A step that
 * branches or jumps forward says where it goes next (`next`). A step that points back to an earlier
 * step (a loop) gets its own line per loop, `Then back to step N: <name>` (`loops`), so the PDF never
 * prints "8. Referral Programme. Then step 2.". If the loop edge has text (`-->|No|`), it is kept:
 * `If not, back to step N: <name>`.
 */

export interface PlanStep {
  text: string;
  /** Forward branch or jump, appended to the step text: "Then step 5." */
  next?: string;
  /** Loop-back lines, each printed on its own line: "Then back to step 2: Lead Capture". */
  loops?: string[];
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

/** Turn an edge label into the start of a loop-back line: "No" -> "If not", "Rejected" -> "If rejected". */
function condition(text?: string): string {
  const t = (text || '').replace(/[.?!:,]+$/, '').trim();
  if (!t) return '';
  if (/^no$/i.test(t)) return 'If not';
  if (/^yes$/i.test(t)) return 'If so';
  if (/^(if|when|otherwise|else)\b/i.test(t)) return t.charAt(0).toUpperCase() + t.slice(1);
  return `If ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

export function mermaidToSteps(code: string): PlanStep[] {
  if (!code) return [];
  const labels = new Map<string, string>();
  const order: string[] = [];
  const edges = new Map<string, string[]>();
  const edgeText = new Map<string, string>(); // "from>to" -> edge label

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
    let pendingText = '';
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
        for (const to of group) {
          if (!list.includes(to)) list.push(to);
          if (pendingText && !edgeText.has(`${from}>${to}`)) edgeText.set(`${from}>${to}`, pendingText);
        }
        edges.set(from, list);
      }
      prev = group;
      // Arrow, with optional text: -->|text|, -- text -->, ==>, -.->, ---
      const arrow = /\s*(?:--\s+([^->]+?)\s+-->|-\.+->|==+>|--+>|---+|-\.-)\s*(?:\|([^|]*)\|)?\s*/y;
      arrow.lastIndex = pos;
      const a = arrow.exec(line);
      if (!a) break;
      pendingText = cleanLabel(a[1] || a[2] || '');
      pos = arrow.lastIndex;
    }
  }

  const index = new Map(order.map((id, i) => [id, i]));
  return order.map((id, i) => {
    const targets = edges.get(id) || [];
    const at = (t: string) => index.get(t) ?? 0;
    const forward = targets.filter((t) => at(t) > i);
    const back = targets.filter((t) => at(t) <= i);
    const step: PlanStep = { text: labels.get(id)! };

    const straightOn = forward.length === 1 && at(forward[0]) === i + 1;
    if (forward.length && !straightOn) {
      const names = forward.map((t) => `step ${at(t) + 1}`);
      const joined = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0];
      step.next = `Then ${joined}.`;
    }
    if (back.length) {
      // With a forward route as well, the loop is the other option ("Or back to ..."), not the only one.
      const lead = forward.length ? 'Or back' : 'Then back';
      step.loops = back.map((t) => {
        const cond = condition(edgeText.get(`${id}>${t}`));
        return cond ? `${cond}, back to step ${at(t) + 1}: ${labels.get(t)}` : `${lead} to step ${at(t) + 1}: ${labels.get(t)}`;
      });
    }
    return step;
  });
}
