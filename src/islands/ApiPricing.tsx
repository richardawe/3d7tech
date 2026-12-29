import { useState } from 'react';
import KeyReveal from './KeyReveal';
import { requestFreeKey } from '../lib/gateway';
import { CLAIM_REQUESTS, LAUNCH_CALLS, LAUNCH_LINE, PAID_FROM, curlFor, type ApiSlug } from '../lib/gateway-config';
import { isValidEmail } from '../lib/lead';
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

  const freeKey = async (plan: Plan['id']) => {
    setError(null);
    if (!isValidEmail(email)) {
      setError('Please enter your email address first.');
      document.getElementById(`plan-email-${api}`)?.focus();
      return;
    }
    setBusy(plan);
    const r = await requestFreeKey(email.trim(), api);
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

      <div className="field plan-email">
        <label htmlFor={`plan-email-${api}`}>Your email address</label>
        <input
          id={`plan-email-${api}`}
          type="email"
          autoComplete="email"
          value={email}
          maxLength={200}
          onChange={(e) => setEmail(e.target.value)}
          aria-describedby={`plan-email-help-${api}`}
        />
        <span id={`plan-email-help-${api}`} className="small muted">
          Your free key is shown on this page once. We do not take payment during the launch month.
        </span>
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
