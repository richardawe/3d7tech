// Browser calls to the API gateway at api.3d7tech.com (free keys, Stripe Checkout, one-time key claim).
// No secrets here: these endpoints are public and the gateway allows CORS from https://3d7tech.com.
// Raw keys are never logged, stored, put in a URL or sent to analytics.

import { GATEWAY_URL, type ApiSlug } from './gateway-config';

export type Interval = 'monthly' | 'annual';
export type PaidPlan = 'starter' | 'pro';

export interface GatewayResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  code?: string;
  message?: string;
}

/** Read an error code from `{ error: { code, message } }`, `{ error: "code" }` or `{ code }`. */
function errorCode(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  const e = b.error;
  if (e && typeof e === 'object' && typeof (e as Record<string, unknown>).code === 'string') return (e as Record<string, string>).code;
  if (typeof e === 'string') return e;
  if (typeof b.code === 'string') return b.code;
  return undefined;
}

async function post<T>(path: string, body: Record<string, unknown>): Promise<GatewayResult<T>> {
  let res: Response;
  try {
    res = await fetch(`${GATEWAY_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    return { ok: false, status: 0, code: 'network' };
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) return { ok: false, status: res.status, code: errorCode(data) };
  return { ok: true, status: res.status, data: data as T };
}

const NETWORK = 'We could not reach the API service. Please check your connection and try again.';
const RATE = 'Too many requests from your connection. Please wait a few minutes and try again.';
const GENERIC = 'Something went wrong on our side. Please try again, or email us if it keeps happening.';

export async function requestFreeKey(email: string, api: ApiSlug): Promise<{ key?: string; error?: string }> {
  const r = await post<{ api_key?: unknown }>('/v1/keys/free', { email, api });
  if (r.ok && typeof r.data?.api_key === 'string' && r.data.api_key) return { key: r.data.api_key };
  if (r.status === 0) return { error: NETWORK };
  if (r.status === 409 || r.code === 'already_issued')
    return { error: 'A free key for this API has already been issued to this email address. We cannot show it again. If you have lost it, email us.' };
  if (r.code === 'invalid_email') return { error: 'Please enter a valid email address.' };
  if (r.status === 429) return { error: RATE };
  return { error: GENERIC };
}

export async function startCheckout(
  email: string,
  api: ApiSlug,
  plan: PaidPlan,
  interval: Interval,
): Promise<{ url?: string; error?: string }> {
  const r = await post<{ checkout_url?: unknown }>('/v1/billing/checkout', { email, api, plan, interval });
  const url = r.data?.checkout_url;
  if (r.ok && typeof url === 'string') {
    // Only follow an https link to Stripe Checkout.
    try {
      const u = new URL(url);
      if (u.protocol === 'https:' && (u.hostname === 'checkout.stripe.com' || u.hostname.endsWith('.stripe.com'))) return { url: u.href };
    } catch {
      /* fall through */
    }
    return { error: GENERIC };
  }
  if (r.status === 0) return { error: NETWORK };
  if (r.code === 'invalid_email') return { error: 'Please enter a valid email address.' };
  if (r.status === 429) return { error: RATE };
  if (r.status === 503 || r.code === 'not_configured')
    return { error: 'Online payment is not switched on yet. Please email us and we will set up your plan.' };
  if (r.status === 502) return { error: 'The payment provider did not respond. Please try again in a minute.' };
  return { error: GENERIC };
}

export type ClaimError = 'missing' | 'gone' | 'network' | 'other';

export async function claimKey(sessionId: string): Promise<{ key?: string; api?: string; error?: ClaimError }> {
  const r = await post<{ api_key?: unknown; api?: unknown }>('/v1/billing/claim', { session_id: sessionId });
  if (r.ok && typeof r.data?.api_key === 'string' && r.data.api_key) {
    return { key: r.data.api_key, api: typeof r.data.api === 'string' ? r.data.api : undefined };
  }
  if (r.status === 0) return { error: 'network' };
  if (r.status === 404 || r.status === 410) return { error: 'gone' };
  if (r.status === 400 && r.code === 'invalid_session_id') return { error: 'missing' };
  return { error: 'other' };
}
