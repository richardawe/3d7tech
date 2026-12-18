import { useRef, useState, type FormEvent } from 'react';
import Turnstile, { type TurnstileHandle } from './Turnstile';
import { TURNSTILE_SITE_KEY } from '../lib/turnstile';
import { isValidEmail, submitLead, type LeadInput } from '../lib/lead';

export const TEAM_SIZES = ['1-10', '11-50', '51-250', '250+'];

interface Props {
  type: 'readiness' | 'ai-plan';
  heading: string;
  intro: string;
  submitLabel: string;
  showRoleAndTeam?: boolean;
  initialCompany?: string;
  getPayload: () => Record<string, unknown>;
  onSuccess: (lead: { name: string; email: string; company: string }) => void;
}

export default function LeadGate({
  type,
  heading,
  intro,
  submitLabel,
  showRoleAndTeam = false,
  initialCompany = '',
  getPayload,
  onSuccess,
}: Props) {
  const startedAt = useRef(Date.now());
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState(initialCompany);
  const [role, setRole] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstile = useRef<TurnstileHandle>(null);
  const id = (f: string) => `${type}-${f}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Please enter your name.');
    if (!isValidEmail(email)) return setError('Please enter a valid work email address.');
    if (!company.trim()) return setError('Please enter your company name.');
    if (showRoleAndTeam && !teamSize) return setError('Please choose your team size.');
    if (!consent) return setError('Please tick the box so we can send you your plan.');

    if (TURNSTILE_SITE_KEY && !turnstileToken) return setError('Please wait for the security check to finish.');
    setSending(true);
    const lead: LeadInput = {
      type,
      name: name.trim(),
      email: email.trim(),
      company: company.trim(),
      role: role.trim(),
      teamSize,
      consent,
      payload: getPayload(),
      website,
      startedAt: startedAt.current,
      turnstileToken,
    };
    const res = await submitLead(lead);
    setSending(false);
    if (!res.ok) {
      turnstile.current?.reset(); // each token works once
      setError(res.error || 'Something went wrong. Please try again.');
      return;
    }
    onSuccess({ name: lead.name, email: lead.email, company: lead.company || '' });
  };

  return (
    <form className="card gate" onSubmit={submit} noValidate aria-labelledby={id('h')}>
      <h2 id={id('h')} className="gate-h">
        {heading}
      </h2>
      <p className="muted">{intro}</p>

      <div className="gate-grid">
        <div className="field">
          <label htmlFor={id('name')}>Name</label>
          <input id={id('name')} type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor={id('email')}>Work email</label>
          <input id={id('email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
        </div>
        <div className="field">
          <label htmlFor={id('company')}>Company</label>
          <input id={id('company')} type="text" autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} required maxLength={160} />
        </div>
        {showRoleAndTeam && (
          <>
            <div className="field">
              <label htmlFor={id('role')}>
                Role <span className="opt">(optional)</span>
              </label>
              <input id={id('role')} type="text" autoComplete="organization-title" value={role} onChange={(e) => setRole(e.target.value)} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor={id('team')}>Team size</label>
              <select id={id('team')} value={teamSize} onChange={(e) => setTeamSize(e.target.value)} required>
                <option value="">Choose one</option>
                {TEAM_SIZES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace('-', ' to ')} people
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      <div className="hp" aria-hidden="true">
        <label htmlFor={id('website')}>Leave this field empty</label>
        <input id={id('website')} type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <label className="check" htmlFor={id('consent')}>
        <input id={id('consent')} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Send me my plan and occasional updates from 3D7. You can unsubscribe at any time.</span>
      </label>

      <Turnstile ref={turnstile} onToken={setTurnstileToken} />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="btn-row">
        <button type="submit" className="btn btn--primary" disabled={sending}>
          {sending ? 'Sending' : submitLabel}
        </button>
        <a className="small" href="/privacy/">
          Privacy policy
        </a>
      </div>
    </form>
  );
}
