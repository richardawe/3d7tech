import { useCallback, useEffect, useRef, useState } from 'react';
import KeyReveal from './KeyReveal';
import { claimKey } from '../lib/gateway';
import { API_NAMES, CLAIM_REQUESTS, curlFor, isApiSlug } from '../lib/gateway-config';
import '../styles/apis.css';

declare global {
  interface Window {
    __3d7ClaimSession?: string;
  }
}

type State =
  | { kind: 'loading' }
  | { kind: 'checking' }
  | { kind: 'ok'; key: string; api?: string }
  | { kind: 'missing' }
  | { kind: 'gone' }
  | { kind: 'network' }
  | { kind: 'other' };

/** 410 is normal while Stripe's webhook is still on its way: retry 3 times, about 1.7 seconds apart. */
const RETRIES = 3;
const RETRY_MS = 1700;
const SESSION_PATTERN = /^cs_[A-Za-z0-9_]{1,250}$/;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One-time key collection after Stripe Checkout. The session id was read from the URL and removed
 * from it by an inline script on the page, so analytics never see it. The key is never logged.
 */
export default function ClaimKey({ contactEmail }: { contactEmail: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const started = useRef(false);

  const run = useCallback(async () => {
    const sessionId = window.__3d7ClaimSession || '';
    if (!SESSION_PATTERN.test(sessionId)) {
      setState({ kind: 'missing' });
      return;
    }
    setState({ kind: 'checking' });
    for (let attempt = 0; attempt <= RETRIES; attempt++) {
      const r = await claimKey(sessionId);
      if (r.key) {
        window.__3d7ClaimSession = undefined; // a key can be collected once
        try {
          sessionStorage.removeItem('3d7_claim_session');
        } catch {
          /* ignore */
        }
        setState({ kind: 'ok', key: r.key, api: r.api });
        return;
      }
      if (r.error === 'gone' && attempt < RETRIES) {
        await wait(RETRY_MS);
        continue;
      }
      setState({ kind: r.error || 'other' });
      return;
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
  }, [run]);

  const mail = (
    <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
  );

  switch (state.kind) {
    case 'loading':
    case 'checking':
      return (
        <div className="card" role="status" aria-live="polite">
          <h2>Checking your payment</h2>
          <p className="status-line">This takes a few seconds while Stripe confirms your payment. Please keep this page open.</p>
        </div>
      );
    case 'ok': {
      const slug = isApiSlug(state.api) ? state.api : null;
      return (
        <div>
          <KeyReveal
            apiKey={state.key}
            heading={slug ? `Your ${API_NAMES[slug]} key` : 'Your API key'}
            curl={slug ? curlFor(CLAIM_REQUESTS[slug], state.key) : undefined}
          />
          <p className="plan-note">
            Send the key in the <code>X-API-Key</code> header on every request. If you lose it, email {mail} and we will
            issue a new one.
          </p>
        </div>
      );
    }
    case 'missing':
      return (
        <div className="card" role="alert">
          <h2>No checkout session found</h2>
          <p>
            This page collects your API key after you pay on Stripe Checkout, and it needs the link Stripe sends you back
            with. Open this page from the end of your checkout, or choose a plan on one of the API pages.
          </p>
          <div className="btn-row">
            <a className="btn btn--primary" href="/apis/">
              See the APIs
            </a>
            <a className="text-link" href={`mailto:${contactEmail}`}>
              Email us
            </a>
          </div>
        </div>
      );
    case 'gone':
      return (
        <div className="card" role="alert">
          <h2>There is no new key to show</h2>
          <p>This can happen for one of two reasons:</p>
          <ul>
            <li>
              The key has already been collected, or this link has expired. A key can be shown only once, because we keep only
              a hash of it.
            </li>
            <li>
              You already had a key for this API, and your payment upgraded that key to the new plan. Keep using the key you
              already have: its new limit applies straight away.
            </li>
          </ul>
          <p>If neither sounds right, email {mail} and we will sort it out.</p>
        </div>
      );
    case 'network':
      return (
        <div className="card" role="alert">
          <h2>We could not reach the API service</h2>
          <p>Your payment is safe. Please check your connection and try again.</p>
          <button type="button" className="btn btn--primary" onClick={run}>
            Try again
          </button>
        </div>
      );
    default:
      return (
        <div className="card" role="alert">
          <h2>Something went wrong</h2>
          <p>We could not collect your key just now. Your payment is safe. Please try again, or email {mail}.</p>
          <button type="button" className="btn btn--primary" onClick={run}>
            Try again
          </button>
        </div>
      );
  }
}
