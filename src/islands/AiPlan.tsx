import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import MermaidDiagram from './MermaidDiagram';
import LeadGate from './LeadGate';
import { track } from '../lib/analytics';
import { calendlyUrl, createPdf } from '../lib/pdf';
import { mermaidToSteps } from '../lib/mermaidSteps';
import './tools.css';

// Unchanged endpoint and request shape from the old Revenue Workflow Generator.
const API_URL = 'https://3d7tech.com/api/v1/generate-workflow';
const HISTORY_KEY = 'rwg_history';
const MAX_HISTORY = 10;

const GOAL_OPTIONS = [
  { value: 'more_leads', label: 'More leads: increase the number of enquiries' },
  { value: 'more_bookings', label: 'More bookings: turn more enquiries into booked work' },
  { value: 'more_quotes', label: 'More quotes: send more quotes and win more of them' },
  { value: 'more_repeat_revenue', label: 'Repeat revenue: keep clients and grow what they spend' },
];

export interface WorkflowPlan {
  business_name?: string;
  current_workflow_summary?: string;
  recommended_workflow_summary?: string;
  mermaid_code?: string;
  revenue_levers?: string[];
  implementation_notes?: string;
  /** Which route the plan came from: a fetched website, or the visitor's own description. */
  source?: 'website' | 'description';
}

/** "From public information" only when we read their website; otherwise "from the details you gave". */
function planSource(r: WorkflowPlan, i: FormState | null): 'website' | 'description' {
  if (r.source === 'website' || r.source === 'description') return r.source;
  // Plans saved in browser history before the API returned `source`.
  return i?.url?.trim() ? 'website' : 'description';
}

function provenance(r: WorkflowPlan, i: FormState | null): string {
  return planSource(r, i) === 'website' ? 'public information about your business' : 'the details you gave';
}

interface FormState {
  url: string;
  description: string;
  businessName: string;
  businessType: string;
  revenueGoal: string;
  notes: string;
}

interface HistoryItem {
  id: string;
  timestamp: string;
  input: FormState;
  result: WorkflowPlan;
}

const EMPTY: FormState = {
  url: '',
  description: '',
  businessName: '',
  businessType: '',
  revenueGoal: 'more_leads',
  notes: '',
};

interface Props {
  calendly: string;
}

export default function AiPlan({ calendly }: Props) {
  const [mode, setMode] = useState<'url' | 'description'>('url');
  const [form, setForm] = useState<FormState>(EMPTY);
  const [input, setInput] = useState<FormState | null>(null);
  const [result, setResult] = useState<WorkflowPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [lead, setLead] = useState<{ name: string; email: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const resultRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    try {
      setHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'));
    } catch {
      // storage unavailable
    }
  }, []);

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const onChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const valid = mode === 'url' ? form.url.trim() !== '' : form.description.trim() !== '';

  const saveHistory = (inp: FormState, res: WorkflowPlan) => {
    const next = [{ id: String(Date.now()), timestamp: new Date().toISOString(), input: inp, result: res }, ...history].slice(
      0,
      MAX_HISTORY,
    );
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // storage full or unavailable
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || loading) return;
    setLoading(true);
    setError(null);
    // Send only the route the visitor chose, so a half-typed URL or description from the other
    // tab never changes the plan or its wording.
    const body: FormState = mode === 'url' ? { ...form, description: '' } : { ...form, url: '' };
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.error) {
        throw new Error((data && typeof data.error === 'string' && data.error) || 'Something went wrong. Please try again.');
      }
      setInput(body);
      setResult(data);
      setLead(null);
      saveHistory(body, data);
      track('ai_plan_generated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setResult(null);
    setInput(null);
    setError(null);
    setLead(null);
  };

  const loadHistory = (item: HistoryItem) => {
    setInput(item.input);
    setResult(item.result);
    setLead(null);
  };

  // What the visitor typed wins over the model's guess, for the page, the PDF and the email.
  const planTitle = (r: WorkflowPlan, i: FormState | null) =>
    i?.businessName?.trim() || r.business_name || i?.url || 'Your business';

  const downloadPdf = async () => {
    if (!result) return;
    setPdfBusy(true);
    try {
      const name = planTitle(result, input);
      const pdf = await createPdf(`AI plan: ${name}`, `Generated ${new Date().toLocaleDateString('en-GB')} with the 3D7 AI plan tool`);
      pdf.heading('How the work runs today');
      pdf.para(result.current_workflow_summary || '');
      pdf.heading('The workflow we recommend');
      pdf.para(result.recommended_workflow_summary || '');
      if (result.revenue_levers?.length) {
        pdf.heading('Where AI and automation help');
        result.revenue_levers.forEach((l) => pdf.bullet(l));
      }
      pdf.heading('First steps');
      pdf.para(result.implementation_notes || '');
      const steps = mermaidToSteps(result.mermaid_code || '');
      if (steps.length) {
        pdf.heading('The workflow, step by step');
        steps.forEach((s, i) => {
          const text = s.next ? `${s.text}${/[.?!]$/.test(s.text) ? '' : '.'} ${s.next}` : s.text;
          pdf.numbered(i + 1, text, s.loops);
        });
      }
      pdf.heading('Want help putting this in place?');
      pdf.para('Book a 30-minute call with 3D7 to go through this plan and agree the first step.');
      pdf.link('Book a call', calendlyUrl(lead?.name, lead?.email));
      pdf.para(`This plan was written by AI from ${provenance(result, input)}. Read it through before you act on it.`, 8.5);
      const safe = name.replace(/[^a-z0-9]/gi, '-').toLowerCase().slice(0, 60);
      pdf.save(`${safe}-ai-plan.pdf`);
    } finally {
      setPdfBusy(false);
    }
  };

  if (result) {
    const title = planTitle(result, input);
    return (
      <div className="result">
        <div className="card tool-card">
          <p className="q-meta">Your AI plan</p>
          <h2 className="tool-h" tabIndex={-1} ref={resultRef}>
            {title}
          </h2>
          <p className="muted small">This plan was written by AI from {provenance(result, input)}. Read it through before you act on it.</p>

          <h3 className="result-sub">Workflow diagram</h3>
          <MermaidDiagram code={result.mermaid_code || ''} />

          <div className="grid grid--2" style={{ marginTop: 24 }}>
            <div className="weak">
              <p className="weak-name">How the work runs today</p>
              <p>{result.current_workflow_summary}</p>
            </div>
            <div className="weak" style={{ borderLeftColor: 'var(--brand-lime)' }}>
              <p className="weak-name">The workflow we recommend</p>
              <p>{result.recommended_workflow_summary}</p>
            </div>
          </div>

          {!!result.revenue_levers?.length && (
            <>
              <h3 className="result-sub">Where AI and automation help</h3>
              <ol className="levers">
                {result.revenue_levers.map((l, i) => (
                  <li key={i}>
                    <span className="num">{String(i + 1).padStart(2, '0')}</span>
                    <span>{l}</span>
                  </li>
                ))}
              </ol>
            </>
          )}

          <h3 className="result-sub">First steps</h3>
          <p>{result.implementation_notes}</p>

          <div className="btn-row" style={{ marginTop: 24 }}>
            <a className="btn btn--primary" href={calendly} target="_blank" rel="noopener" data-loc="ai-plan-result">
              Book a call
            </a>
            <button type="button" className="btn btn--ghost" onClick={reset}>
              Plan another business
            </button>
          </div>
        </div>

        {!lead ? (
          <LeadGate
            type="ai-plan"
            heading="Download this plan as a PDF"
            intro="Leave your name, work email and company, then download the PDF."
            submitLabel="Get the PDF"
            initialCompany={input?.businessName || result.business_name || ''}
            getPayload={() => ({
              businessName: title,
              url: input?.url || '',
              plan: result,
            })}
            onSuccess={(l) => {
              setLead({ name: l.name, email: l.email });
              track('ai_plan_email_captured');
            }}
          />
        ) : (
          <div className="card tool-card unlocked" role="status">
            <h2 className="gate-h">Your PDF is ready</h2>
            <div className="btn-row">
              <button type="button" className="btn btn--primary" onClick={downloadPdf} disabled={pdfBusy}>
                {pdfBusy ? 'Preparing your PDF' : 'Download PDF'}
              </button>
              <a className="btn btn--ghost" href={calendlyUrl(lead.name, lead.email)} target="_blank" rel="noopener" data-loc="ai-plan-unlocked">
                Book a call
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <form className="card tool-card" onSubmit={submit}>
        <h2 className="tool-h">Tell us about the business</h2>
        <div className="mode-row" role="group" aria-label="How to describe the business">
          <button type="button" className="mode-btn" aria-pressed={mode === 'url'} onClick={() => setMode('url')}>
            Website address
          </button>
          <button
            type="button"
            className="mode-btn"
            aria-pressed={mode === 'description'}
            onClick={() => setMode('description')}
          >
            Describe it instead
          </button>
        </div>

        {mode === 'url' ? (
          <div className="field">
            <label htmlFor="url">Business website</label>
            <input id="url" name="url" type="url" inputMode="url" value={form.url} onChange={onChange} placeholder="https://yourbusiness.co.uk" required />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="description">Describe the business</label>
            <textarea
              id="description"
              name="description"
              value={form.description}
              onChange={onChange}
              rows={4}
              placeholder="For example: a local plumbing firm. Customers find us on Google, we quote by phone and lose many before they book."
              required
            />
          </div>
        )}

        <div className="plan-grid">
          <div className="field">
            <label htmlFor="businessName">
              Business name <span className="opt">(optional)</span>
            </label>
            <input id="businessName" name="businessName" type="text" value={form.businessName} onChange={onChange} />
          </div>
          <div className="field">
            <label htmlFor="businessType">
              Industry <span className="opt">(optional)</span>
            </label>
            <input id="businessType" name="businessType" type="text" value={form.businessType} onChange={onChange} placeholder="For example: clinic, agency, trades" />
          </div>
        </div>

        <div className="field">
          <label htmlFor="revenueGoal">Main goal</label>
          <select id="revenueGoal" name="revenueGoal" value={form.revenueGoal} onChange={onChange}>
            {GOAL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="notes">
            Anything else we should know <span className="opt">(optional)</span>
          </label>
          <textarea id="notes" name="notes" value={form.notes} onChange={onChange} rows={2} />
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn--primary" disabled={!valid || loading}>
          {loading ? (
            <>
              <span className="spinner" aria-hidden="true" /> Writing your plan, this can take a minute
            </>
          ) : (
            'Generate my AI plan'
          )}
        </button>
      </form>

      {history.length > 0 && (
        <div className="card tool-card">
          <h2 className="gate-h">Your recent plans</h2>
          <p className="muted small">Stored in this browser only.</p>
          <ul className="history">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => loadHistory(h)}>
                  {planTitle(h.result, h.input)}{' '}
                  <span className="muted small">{new Date(h.timestamp).toLocaleDateString('en-GB')}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
