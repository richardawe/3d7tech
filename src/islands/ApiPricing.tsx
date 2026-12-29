import { useState } from 'react';
import KeyReveal from './KeyReveal';
import { requestFreeKey } from '../lib/gateway';
import { CLAIM_REQUESTS, LAUNCH_CALLS, LAUNCH_LINE, PAID_FROM, curlFor, type ApiSlug } from '../lib/gateway-config';
import { isValidEmail } from '../lib/lead';
import { DISPOSABLE_MESSAGE, isDisposable } from '../lib/disposable';
import '../styles/apis.css';

interface Plan {
  id: 'free' | 'starter' | 'pro';
  name: string;
  monthly: number;
  annual: number;
  calls: string;
  text: string;
}

interface Props {
  api: ApiSlug;
  apiName: string;
  plans: Plan[];
  scope: string;
}

type Interval = 'monthly' | 'annual';

const gbp = (n: number) => `£${n.toLocaleString('en-GB')}`;

/**
 * Free / Starter / Pro cards for one API, with the Monthly / Annual switch.
 * During the launch month every card gives a free key: the prices shown start on PAID_FROM.
 */
export default function ApiPricing({ api, apiName, plans, scope }: Props) {
  const [interval, setBilling] = useState<Interval>('monthly');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [updates, setUpdates] = useState(false);
  const [website, setWebsite] = useState('');

  const freeKey = async (plan: Plan['id']) => {
    setError(null);
    const focusEmail = () => document.getElementById(`plan-email-${api}`)?.focus();
    if (!isValidEmail(email)) {
      setError('Please enter your email address first.');
      focusEmail();
      return;
    }
    if (isDisposable(email)) {
      setError(DISPOSABLE_MESSAGE);
      focusEmail();
      return;
    }
    if (website) {
      // Honeypot filled: do not call the gateway and do not issue a key.
      setError('We could not issue a key just now. Please email us if you need one.');
      return;
    }
    setBusy(plan);
    const r = await requestFreeKey({
      email: email.trim(),
      api,
      name: name.trim() || undefined,
      org: org.trim() || undefined,
      source_page: window.location.pathname,
      marketing_opt_in: updates,
    });
    setBusy(null);
    if (r.key) setKey(r.key);
    else setError(r.error || 'Something went wrong. Please try again.');
  };

  return (
    <div>
      <div className="billing" role="group" aria-label="Billing period">
        <button type="button" aria-pressed={interval === 'monthly'} onClick={() => setBilling('monthly')}>
          Monthly
        </button>
        <button type="button" aria-pressed={interval === 'annual'} onClick={() => setBilling('annual')}>
          Annual
        </button>
      </div>

      <div className="plan-email">
        <div className="field">
          <label htmlFor={`plan-email-${api}`}>Your email address (required)</label>
          <input
            id={`plan-email-${api}`}
            type="email"
            autoComplete="email"
            value={email}
            maxLength={200}
            required
            aria-required="true"
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={`plan-email-help-${api}`}
          />
          <span id={`plan-email-help-${api}`} className="small muted">
            Your free key is shown on this page once. We do not take payment during the launch month. Please use a
            permanent email address. Disposable email addresses are blocked.
          </span>
        </div>
        <div className="field">
          <label htmlFor={`plan-name-${api}`}>Your name (optional)</label>
          <input
            id={`plan-name-${api}`}
            type="text"
            autoComplete="name"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`plan-org-${api}`}>Organisation (optional)</label>
          <input
            id={`plan-org-${api}`}
            type="text"
            autoComplete="organization"
            value={org}
            maxLength={160}
            onChange={(e) => setOrg(e.target.value)}
          />
        </div>

        <div className="hp" aria-hidden="true">
          <label htmlFor={`plan-website-${api}`}>Leave this field empty</label>
          <input
            id={`plan-website-${api}`}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <label className="check" htmlFor={`plan-updates-${api}`}>
          <input
            id={`plan-updates-${api}`}
            type="checkbox"
            checked={updates}
            onChange={(e) => setUpdates(e.target.checked)}
          />
          <span>Send me occasional product updates by email.</span>
        </label>

        <p className="small muted plan-privacy">
          We use your email to send and support your API key. We only send product updates if you tick the box. See
          our <a href="/privacy/">privacy policy</a>.
        </p>
      </div>

      <ul className="plans" role="list">
        {plans.map((p) => {
          const price = interval === 'annual' ? p.annual : p.monthly;
          return (
            <li key={p.id} className={`card plan${p.id === 'starter' ? ' plan--pick' : ''}`}>
              <h3>{p.name}</h3>
              <p className="plan-launch">{LAUNCH_LINE}</p>
              <p className="plan-price">
                {gbp(price)}
                {p.id !== 'free' && <span>{interval === 'annual' ? '/year' : '/month'}</span>}
              </p>
              <p className="plan-alt">
                {p.id === 'free'
                  ? 'Free every month'
                  : interval === 'annual'
                    ? `from ${PAID_FROM}, or ${gbp(p.monthly)}/month on monthly billing`
                    : `from ${PAID_FROM}, or ${gbp(p.annual)}/year on annual billing`}
              </p>
              <p className="plan-calls">
                <b>{p.calls}</b> calls a month from {PAID_FROM}
              </p>
              <p className="plan-text">{p.text}</p>
              <button
                className={`btn ${p.id === 'starter' ? 'btn--primary' : 'btn--ghost'} btn--block`}
                type="button"
                onClick={() => freeKey(p.id)}
                disabled={busy !== null}
              >
                {busy === p.id ? 'Getting your key' : p.id === 'free' ? 'Get a free API key' : 'Get free key'}
              </button>
            </li>
          );
        })}
      </ul>

      {error && (
        <p className="form-error plan-note" role="alert">
          {error}
        </p>
      )}
      <p className="plan-note">
        During the launch month every free key gets {LAUNCH_CALLS} calls a month per API, the Starter allowance, and
        nobody pays. The prices above start on {PAID_FROM} and do not apply until then. Prices are in pounds sterling.{' '}
        {scope} These plans are for the {apiName} API.
      </p>

      {key && <KeyReveal apiKey={key} heading={`Your free ${apiName} key`} curl={curlFor(CLAIM_REQUESTS[api], key)} />}
    </div>
  );
}
