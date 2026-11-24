/**
 * Consent-aware event tracking. Nothing fires until the visitor has clicked Accept
 * on the consent banner (localStorage key `3d7_consent` = '1').
 */
export const CONSENT_KEY = '3d7_consent';

export type EventName =
  | 'book_call_click'
  | 'whatsapp_click'
  | 'contact_submit'
  | 'readiness_started'
  | 'readiness_completed'
  | 'readiness_email_captured'
  | 'ai_plan_generated'
  | 'ai_plan_email_captured'
  | 'outbound_product_click';

export function hasConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1';
  } catch {
    return false;
  }
}

export function track(name: EventName, props: Record<string, string | number> = {}): void {
  if (typeof window === 'undefined' || !hasConsent()) return;
  try {
    window.gtag?.('event', name, props);
    window.clarity?.('event', name);
    window.lintrk?.('track', { conversion_id: name });
  } catch {
    // Analytics must never break the page.
  }
}
