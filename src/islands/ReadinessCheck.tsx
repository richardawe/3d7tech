import { useEffect, useRef, useState } from 'react';
import {
  DIMENSIONS,
  NINETY_DAY_PLAN,
  QUESTIONS,
  scoreAnswers,
  type Answers,
  type ReadinessResult,
} from '../data/readiness';
import { track } from '../lib/analytics';
import { calendlyUrl, createPdf } from '../lib/pdf';
import LeadGate from './LeadGate';
import './tools.css';

type Stage = 'intro' | 'questions' | 'result';

export default function ReadinessCheck() {
  const [stage, setStage] = useState<Stage>('intro');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<ReadinessResult | null>(null);
  const [lead, setLead] = useState<{ name: string; email: string; company: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  const q = QUESTIONS[index];
  const dimName = DIMENSIONS.find((d) => d.id === q?.dimension)?.name;

  useEffect(() => {
    if (stage === 'questions') headingRef.current?.focus();
    if (stage === 'result') resultRef.current?.focus();
  }, [stage, index]);

  const start = () => {
    setStage('questions');
    track('readiness_started');
  };

  const choose = (value: number) => setAnswers((a) => ({ ...a, [q.id]: value }));

  const next = () => {
    if (answers[q.id] === undefined) return;
    if (index < QUESTIONS.length - 1) {
      setIndex(index + 1);
    } else {
      const r = scoreAnswers(answers);
      setResult(r);
      setStage('result');
      track('readiness_completed', { overall: r.overall, total: r.total });
    }
  };

  const back = () => {
    if (index > 0) setIndex(index - 1);
    else setStage('intro');
  };

  const restart = () => {
    setAnswers({});
    setIndex(0);
    setResult(null);
    setStage('questions');
  };

  const downloadPdf = async () => {
    if (!result) return;
    setPdfBusy(true);
    try {
      const pdf = await createPdf(
        'Your AI transformation readiness plan',
        `${lead?.company ? `${lead.company}  |  ` : ''}Generated ${new Date().toLocaleDateString('en-GB')}`,
      );
      pdf.heading(`Overall: ${result.overall} (${result.total} out of 30)`);
      pdf.para(result.summary);
      pdf.heading('Your five areas');
      for (const d of result.dimensions) {
        pdf.sub(`${d.name}: ${d.band} (${d.score} out of 6)`);
        pdf.para(d.action);
      }
      pdf.heading('Start here');
      for (const d of result.weakest) pdf.bullet(`${d.name}: ${d.action}`);
      pdf.heading('A suggested 90-day sequence');
      for (const step of NINETY_DAY_PLAN) {
        pdf.sub(step.weeks);
        pdf.para(step.focus);
      }
      pdf.heading('Talk it through');
      pdf.para('Book a 30-minute call with 3D7 to go through your results and agree the first step.');
      pdf.link('Book a call', calendlyUrl(lead?.name, lead?.email));
      pdf.save('3d7-ai-readiness-plan.pdf');
    } finally {
      setPdfBusy(false);
    }
  };

  if (stage === 'intro') {
    return (
      <div className="card tool-card">
        <h2 className="tool-h">Ten questions across five areas</h2>
        <ul className="dims-list">
          {DIMENSIONS.map((d) => (
            <li key={d.id}>{d.name}</li>
          ))}
        </ul>
        <p className="muted">
          Answer honestly: there are no wrong answers. Your result appears on this page straight away, and you do not need
          to give an email address to see it.
        </p>
        <button type="button" className="btn btn--primary" onClick={start}>
          Start the check
        </button>
      </div>
    );
  }

  if (stage === 'questions') {
    const chosen = answers[q.id];
    return (
      <div className="card tool-card">
        <div className="progress" aria-hidden="true">
          <div className="progress-bar" style={{ width: `${(index / QUESTIONS.length) * 100}%` }} />
        </div>
        <p className="q-meta">
          Question {index + 1} of {QUESTIONS.length} <span aria-hidden="true">|</span> {dimName}
        </p>
        <fieldset className="q">
          <legend>
            <h2 className="q-text" tabIndex={-1} ref={headingRef}>
              {q.text}
            </h2>
          </legend>
          <div className="options">
            {q.options.map((opt, i) => (
              <label key={opt} className={`option${chosen === i ? ' is-chosen' : ''}`}>
                <input type="radio" name={q.id} value={i} checked={chosen === i} onChange={() => choose(i)} />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="btn-row q-nav">
          <button type="button" className="btn btn--ghost" onClick={back}>
            Back
          </button>
          <button type="button" className="btn btn--primary" onClick={next} disabled={chosen === undefined}>
            {index === QUESTIONS.length - 1 ? 'See my result' : 'Next question'}
          </button>
        </div>
      </div>
    );
  }

  if (!result) return null;

  return (
    <div className="result">
      <div className="card tool-card">
        <p className="q-meta">Your result</p>
        <h2 className="result-band" tabIndex={-1} ref={resultRef}>
          {result.overall}
        </h2>
        <p className="result-total">Overall score: {result.total} out of 30</p>
        <p>{result.summary}</p>

        <h3 className="result-sub">By area</h3>
        <ul className="bars">
          {result.dimensions.map((d) => (
            <li key={d.id} className="bar">
              <div className="bar-head">
                <span>{d.name}</span>
                <span className={`band band--${d.band.toLowerCase()}`}>
                  {d.band} <span className="muted">({d.score}/6)</span>
                </span>
              </div>
              <div
                className="bar-track"
                role="img"
                aria-label={`${d.name}: ${d.score} out of 6, ${d.band}`}
              >
                <div className={`bar-fill bar-fill--${d.band.toLowerCase()}`} style={{ width: `${(d.score / 6) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>

        <h3 className="result-sub">Where to start</h3>
        <div className="grid grid--2">
          {result.weakest.map((d) => (
            <div key={d.id} className="weak">
              <p className="weak-name">
                {d.name}: {d.band}
              </p>
              <p>{d.action}</p>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn--ghost btn--sm restart" onClick={restart}>
          Retake the check
        </button>
      </div>

      {!lead ? (
        <LeadGate
          type="readiness"
          heading="Get your full readiness plan"
          intro="We'll unlock a PDF with your band and actions for all five areas, plus a suggested 90-day sequence."
          submitLabel="Unlock my plan"
          showRoleAndTeam
          getPayload={() => ({
            answers,
            scores: {
              total: result.total,
              overall: result.overall,
              dimensions: Object.fromEntries(result.dimensions.map((d) => [d.id, { score: d.score, band: d.band }])),
            },
          })}
          onSuccess={(l) => {
            setLead(l);
            track('readiness_email_captured', { overall: result.overall });
          }}
        />
      ) : (
        <div className="card tool-card unlocked" role="status">
          <h2 className="gate-h">Your plan is ready, {lead.name.split(' ')[0]}</h2>
          <p>Download it now. We will also email a short summary to {lead.email}.</p>
          <div className="btn-row">
            <button type="button" className="btn btn--primary" onClick={downloadPdf} disabled={pdfBusy}>
              {pdfBusy ? 'Preparing your PDF' : 'Download your plan (PDF)'}
            </button>
            <a
              className="btn btn--ghost"
              href={calendlyUrl(lead.name, lead.email)}
              target="_blank"
              rel="noopener"
              data-loc="readiness-result"
            >
              Book a 30-minute call to go through it
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
