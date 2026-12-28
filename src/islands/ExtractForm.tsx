import { useRef, useState, type FormEvent } from 'react';
import Turnstile, { type TurnstileHandle } from './Turnstile';
import { TURNSTILE_SITE_KEY } from '../lib/turnstile';
import { isValidEmail, submitLead } from '../lib/lead';
import { track } from '../lib/analytics';
import '../styles/apis.css';

interface Props {
  /** Dataset preselected in the select (the page's own API). */
  selected: string;
  options: { value: string; label: string }[];
  placeholder: string;
}

// The same list as guard_disposable_domains() in api/lib/guard.php. Subdomains match too.
const DISPOSABLE = [
  '10minutemail.com', '10minutemail.net', '20minutemail.com', '33mail.com', 'anonaddy.me',
  'burnermail.io', 'byom.de', 'discard.email', 'dispostable.com', 'dropmail.me',
  'emailondeck.com', 'fakeinbox.com', 'getairmail.com', 'getnada.com', 'guerrillamail.biz',
  'guerrillamail.com', 'guerrillamail.de', 'guerrillamail.info', 'guerrillamail.net',
  'guerrillamail.org', 'guerrillamailblock.com', 'grr.la', 'harakirimail.com', 'inboxkitten.com',
  'mail.tm', 'mailcatch.com', 'maildrop.cc', 'mailinator.com', 'mailinator.net', 'mailnesia.com',
  'mailpoof.com', 'mintemail.com', 'moakt.com', 'mohmal.com', 'mytemp.email', 'nada.email',
  'sharklasers.com', 'spam4.me', 'spamgourmet.com', 'temp-mail.io', 'temp-mail.org',
  'tempail.com', 'tempmail.dev', 'tempmail.net', 'tempmailo.com', 'tempr.email', 'throwawaymail.com',
  'tmail.ws', 'tmpmail.net', 'tmpmail.org', 'trashmail.com', 'trashmail.de', 'trashmail.net',
  'yopmail.com', 'yopmail.fr', 'yopmail.net',
];

export function isDisposable(email: string): boolean {
  const domain = email.trim().toLowerCase().split('@').pop() || '';
  return DISPOSABLE.some((d) => domain === d || domain.endsWith('.' + d));
}

/** Bulk CSV / custom data extract enquiry. Posts to /api/v1/lead.php as a contact lead. */
export default function ExtractForm({ selected, options, placeholder }: Props) {
  const startedAt = useRef(Date.now());
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [dataset, setDataset] = useState(selected);
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstile = useRef<TurnstileHandle>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Please enter your name.');
    if (!isValidEmail(email)) return setError('Please enter a valid email address.');
    if (isDisposable(email)) return setError('Please use a permanent email address. Disposable email addresses are blocked.');
    if (!message.trim()) return setError('Please tell us what extract you need.');
    if (!consent) return setError('Please tick the box so we can reply to you.');
    if (TURNSTILE_SITE_KEY && !turnstileToken) return setError('Please wait for the security check to finish.');
    setSending(true);
    const label = options.find((o) => o.value === dataset)?.label || dataset;
    const res = await submitLead({
      type: 'contact',
      name: name.trim(),
      email: email.trim(),
      company: company.trim(),
      topic: `Bulk CSV or data extract enquiry: ${label}`,
      message: message.trim(),
      consent,
      website,
      startedAt: startedAt.current,
      turnstileToken,
    });
    setSending(false);
    if (!res.ok) {
      turnstile.current?.reset(); // each token works once
      return setError(res.error || 'Something went wrong. Please try again.');
    }
    track('contact_submit', { topic: 'bulk-extract' });
    setSent(true);
  };

  if (sent) {
    return (
      <div className="card" role="status">
        <h3>Thank you, {name.trim().split(' ')[0]}</h3>
        <p>We have your enquiry and will reply by email with a quote.</p>
      </div>
    );
  }

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="extract-h">
      <div className="form-grid">
        <div className="field">
          <label htmlFor="x-name">Name</label>
          <input id="x-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="x-email">Work email</label>
          <input id="x-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
        </div>
        <div className="field field--full">
          <label htmlFor="x-org">
            Organisation <span className="opt">(optional)</span>
          </label>
          <input id="x-org" type="text" autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={160} />
        </div>
        <div className="field field--full">
          <label htmlFor="x-api">Which API or dataset</label>
          <select id="x-api" value={dataset} onChange={(e) => setDataset(e.target.value)}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field field--full">
          <label htmlFor="x-need">What extract do you need?</label>
          <textarea id="x-need" rows={5} placeholder={placeholder} value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={4000} />
        </div>
      </div>

      <div className="hp" aria-hidden="true">
        <label htmlFor="x-website">Leave this field empty</label>
        <input id="x-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <p className="form-note">Please use a permanent email address. Disposable email addresses are blocked.</p>

      <label className="check" htmlFor="x-consent">
        <input id="x-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>3D7 can keep these details and email me about this enquiry.</span>
      </label>

      <Turnstile ref={turnstile} onToken={setTurnstileToken} />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="btn-row">
        <button type="submit" className="btn btn--primary" disabled={sending}>
          {sending ? 'Sending' : 'Send enquiry'}
        </button>
        <a className="small" href="/privacy/">
          Privacy policy
        </a>
      </div>
    </form>
  );
}
