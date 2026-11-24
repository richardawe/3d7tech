import { useEffect, useRef, useState } from 'react';

let renderCounter = 0;
let mermaidPromise: Promise<typeof import('mermaid').default> | null = null;

type Theme = 'light' | 'dark';

const THEME_VARIABLES: Record<Theme, Record<string, string>> = {
  dark: {
    primaryColor: '#1E2530',
    primaryTextColor: '#F3EFE6',
    primaryBorderColor: '#C8F04A',
    lineColor: '#7FB8FF',
    textColor: '#F3EFE6',
    background: '#0B0E13',
    mainBkg: '#1E2530',
    nodeBorder: '#C8F04A',
    clusterBkg: '#141922',
    edgeLabelBackground: '#0B0E13',
  },
  // All AA for diagram text on cream; brand lime is not used for borders (1.14:1 on cream).
  light: {
    primaryColor: '#FFFCF6',
    primaryTextColor: '#0B0E13',
    primaryBorderColor: '#4A5C0C',
    lineColor: '#1A5AA8',
    textColor: '#0B0E13',
    background: '#F3EFE6',
    mainBkg: '#FFFCF6',
    nodeBorder: '#4A5C0C',
    clusterBkg: '#E8E3D6',
    edgeLabelBackground: '#F3EFE6',
  },
};

function activeTheme(): Theme {
  return typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light'
    ? 'light'
    : 'dark';
}

function loadMermaid() {
  if (!mermaidPromise) mermaidPromise = import('mermaid').then(({ default: m }) => m);
  return mermaidPromise;
}

/** Load Mermaid and configure it for the active theme. Called before every render, so a theme change re-themes. */
async function getMermaid(theme: Theme) {
  const m = await loadMermaid();
  m.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: {
      ...THEME_VARIABLES[theme],
      fontFamily: 'Geist Sans, system-ui, sans-serif',
    },
  });
  return m;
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
  const [theme, setTheme] = useState<Theme>(activeTheme);

  useEffect(() => {
    const sync = () => setTheme(activeTheme());
    sync();
    window.addEventListener('3d7:theme-change', sync);
    return () => {
      window.removeEventListener('3d7:theme-change', sync);
    };
  }, []);

  useEffect(() => {
    if (!code) {
      setStatus('error');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    getMermaid(theme)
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
  }, [code, theme]);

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
