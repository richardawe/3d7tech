import { getUtm } from './utm';

export const LEAD_ENDPOINT = '/api/v1/lead.php';

export interface LeadInput {
  type: 'contact' | 'readiness' | 'ai-plan';
  name: string;
  email: string;
  company?: string;
  role?: string;
  teamSize?: string;
  message?: string;
  topic?: string;
  consent: boolean;
  payload?: Record<string, unknown>;
  website?: string; // honeypot
  startedAt: number;
  turnstileToken?: string; // Cloudflare Turnstile, when a site key is set
}

export async function submitLead(input: LeadInput): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(LEAD_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, utm: getUtm() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error:
          res.status === 429
            ? 'Too many submissions from your connection. Please wait a few minutes and try again.'
            : data.error || 'Something went wrong. Please try again, or email us instead.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'We could not reach the server. Please check your connection and try again.' };
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}
