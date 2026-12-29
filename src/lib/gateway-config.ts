// Shared by the static pages and the browser islands. Keep this file small: islands import it.

export const GATEWAY_URL = 'https://api.3d7tech.com';
export const KEY_HEADER = 'X-API-Key';

// Launch month: billing is off at the gateway and every free key gets the Starter allowance
// until paid plans start (the gateway's launch_offer_until, 2027-01-29T00:00:00Z).
export const PAID_FROM = '29 January 2027';
export const LAUNCH_CALLS = '10,000';
export const LAUNCH_LINE = `Free during launch month, paid plans from ${PAID_FROM}`;

export type ApiSlug = 'visa-sponsor-jobs' | 'company-search' | 'section106' | 'council-spend';

export const API_NAMES: Record<ApiSlug, string> = {
  'visa-sponsor-jobs': 'UK Visa Sponsor Jobs',
  'company-search': 'UK & Norway Company Search',
  section106: 'Section 106 & CIL',
  'council-spend': 'UK Council Spend',
};

/** Request used in the curl snippet shown with a new key, per API. */
export const CLAIM_REQUESTS: Record<ApiSlug, string> = {
  'visa-sponsor-jobs': '/v1/visa-sponsor-jobs?visa_sponsor_only=true&limit=5',
  'company-search': '/v1/company-search/lookup?number=00445790',
  section106: '/v1/section106/ifs?council=E08000035&limit=2',
  'council-spend': '/v1/council-spend/payments?council=camden&limit=5',
};

export function isApiSlug(v: unknown): v is ApiSlug {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(API_NAMES, v);
}

/** curl command for a gateway request, with the key header. */
export function curlFor(request: string, key = 'YOUR_API_KEY', flags = ''): string {
  return `curl ${flags ? flags + ' ' : ''}"${GATEWAY_URL}${request}" \\\n  -H "${KEY_HEADER}: ${key}"`;
}
