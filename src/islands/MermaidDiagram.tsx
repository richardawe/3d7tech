import { useEffect, useRef, useState } from 'react';

let renderCounter = 0;
let mermaidPromise: Promise<typeof import('mermaid').default> | null = null;

function getMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then(({ default: m }) => {
      m.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        themeVariables: {
          primaryColor: '#1E2530',
          primaryTextColor: '#F3EFE6',
          primaryBorderColor: '#C8F04A',
          lineColor: '#7FB8FF',
          background: '#0B0E13',
          mainBkg: '#1E2530',
          nodeBorder: '#C8F04A',
          clusterBkg: '#141922',
          edgeLabelBackground: '#0B0E13',
          fontFamily: 'Geist Sans, system-ui, sans-serif',
        },
      });
      return m;
    });
  }
  return mermaidPromise;
}

/** Drop lines with unbalanced brackets (truncated output) and strip parentheses from labels. */
export function sanitizeMermaid(code: string): string {
  if (!code) return code;
  const complete = code.split('\n').filter((line) => {
    const open = (line.match(/\[/g) || []).length;
    const close = (line.match(/\]/g) || []).length;
    return open === close;
  });
  return complete.join('\n').replace(/\[([^\]]*)\]/g, (_, label: string) => '[' + label.replace(/[()]/g, '') + ']');
}

export default function MermaidDiagram({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading');

  useEffect(() => {
    if (!code) {
      setStatus('error');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    getMermaid()
      .then(async (mermaid) => {
        const { svg } = await mermaid.render(`mermaid${++renderCounter}`, sanitizeMermaid(code));
        if (cancelled) return;
        if (ref.current) ref.current.innerHTML = svg;
        setStatus('done');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <div className="diagram">
      {status === 'loading' && <p className="muted small">Drawing the diagram</p>}
      {status === 'error' && (
        <>
          <p className="muted small">We could not draw this diagram. Here is the source instead.</p>
          <pre>{code}</pre>
        </>
      )}
      <div ref={ref} hidden={status !== 'done'} role="img" aria-label="Workflow diagram" />
    </div>
  );
}
