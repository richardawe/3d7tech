// Browser calls to the API gateway at api.3d7tech.com. During the launch month only free keys are issued;
// billing (checkout and key claim) is off at the gateway and the site does not call it.
// No secrets here: these endpoints are public and the gateway allows CORS from https://3d7tech.com.
// Raw keys are never logged, stored, put in a URL or sent to analytics.

import { GATEWAY_URL, type ApiSlug } from './gateway-config';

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

export interface FreeKeyRequest {
  email: string;
  api: ApiSlug;
  name?: string;
  org?: string;
  source_page: string;
  marketing_opt_in: boolean;
}

export async function requestFreeKey(req: FreeKeyRequest): Promise<{ key?: string; error?: string }> {
  const body: Record<string, unknown> = {
    email: req.email,
    api: req.api,
    source_page: req.source_page,
    marketing_opt_in: req.marketing_opt_in,
  };
  if (req.name) body.name = req.name;
  if (req.org) body.org = req.org;
  const r = await post<{ api_key?: unknown }>('/v1/keys/free', body);
  if (r.ok && typeof r.data?.api_key === 'string' && r.data.api_key) return { key: r.data.api_key };
  if (r.status === 0) return { error: NETWORK };
  if (r.status === 409 || r.code === 'already_issued')
    return { error: 'A free key for this API has already been issued to this email address. We cannot show it again. If you have lost it, email us.' };
  if (r.code === 'disposable_email') return { error: 'Please use a permanent email address. Disposable email addresses are blocked.' };
  if (r.code === 'invalid_email') return { error: 'Please enter a valid email address.' };
  if (r.code === 'invalid_api') return { error: 'We could not tell which API this key is for. Please reload the page and try again.' };
  if (r.status === 429) return { error: RATE };
  return { error: GENERIC };
}
