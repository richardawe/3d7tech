/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_CLARITY_ID?: string;
  readonly PUBLIC_GA4_ID?: string;
  readonly PUBLIC_LINKEDIN_PARTNER_ID?: string;
  readonly PUBLIC_X_PIXEL_ID?: string;
  readonly PUBLIC_CHAT_ENABLED?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  clarity?: (...args: unknown[]) => void;
  gtag?: (...args: unknown[]) => void;
  dataLayer?: unknown[];
  lintrk?: (...args: unknown[]) => void;
  twq?: (...args: unknown[]) => void;
  _linkedin_partner_id?: string;
  _linkedin_data_partner_ids?: string[];
}
