import { useEffect, useRef, useState, type FormEvent } from 'react';
import Turnstile, { type TurnstileHandle } from './Turnstile';
import { TURNSTILE_SITE_KEY } from '../lib/turnstile';
import { isValidEmail, submitLead } from '../lib/lead';
import { track } from '../lib/analytics';
import { calendlyUrl } from '../lib/pdf';
import './tools.css';

interface Props {
  topics: { value: string; label: string }[];
}

export default function ContactForm({ topics }: Props) {
  const startedAt = useRef(Date.now());
  const thanksRef = useRef<HTMLHeadingElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [topic, setTopic] = useState(topics[0]?.value || '');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstile = useRef<TurnstileHandle>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('topic');
    if (!t) return;
    if (topics.some((o) => o.value === t)) setTopic(t);
    else if (t === 'play') {
      setTopic('other');
      setMessage((m) => m || 'I would like early access to Play.');
    }
  }, [topics]);

  useEffect(() => {
    if (sent) thanksRef.current?.focus();
  }, [sent]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Please enter your name.');
    if (!isValidEmail(email)) return setError('Please enter a valid email address.');
    if (!message.trim()) return setError('Please add a short message.');
    if (!consent) return setError('Please tick the box so we can reply to you.');
    if (TURNSTILE_SITE_KEY && !turnstileToken) return setError('Please wait for the security check to finish.');
    setSending(true);
    const topicLabel = topics.find((o) => o.value === topic)?.label || topic;
    const res = await submitLead({
      type: 'contact',
      name: name.trim(),
      email: email.trim(),
      company: company.trim(),
      topic: topicLabel,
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
    track('contact_submit', { topic });
    setSent(true);
  };

  if (sent) {
    return (
      <div className="card thanks" role="status">
        <h2 className="gate-h" tabIndex={-1} ref={thanksRef}>
          Thank you, {name.split(' ')[0]}
        </h2>
        <p>We have your message and will reply by email. If you would rather talk now, book a call at a time that suits you.</p>
        <a className="btn btn--primary" href={calendlyUrl(name, email)} target="_blank" rel="noopener" data-loc="contact-thanks">
          Book a call
        </a>
      </div>
    );
  }

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="contact-form-h">
      <h2 id="contact-form-h" className="gate-h">
        Send us a message
      </h2>
      <div className="gate-grid">
        <div className="field">
          <label htmlFor="c-name">Name</label>
          <input id="c-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="c-email">Email</label>
          <input id="c-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
        </div>
        <div className="field">
          <label htmlFor="c-company">
            Company <span className="opt">(optional)</span>
          </label>
          <input id="c-company" type="text" autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={160} />
        </div>
        <div className="field">
          <label htmlFor="c-topic">Topic</label>
          <select id="c-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {topics.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="c-message">Message</label>
        <textarea id="c-message" value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={4000} rows={5} />
      </div>

      <div className="hp" aria-hidden="true">
        <label htmlFor="c-website">Leave this field empty</label>
        <input id="c-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <label className="check" htmlFor="c-consent">
        <input id="c-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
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
          {sending ? 'Sending' : 'Send message'}
        </button>
        <a className="small" href="/privacy/">
          Privacy policy
        </a>
      </div>
    </form>
  );
}
