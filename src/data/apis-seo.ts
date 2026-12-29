// Search, social and AI-assistant data for the Data & APIs pages: og images, FAQs (shown on the
// page and in FAQPage JSON-LD from the same strings), Offer JSON-LD and the OpenAPI file paths.
// Facts come from ./apis.ts and ../lib/gateway-config.ts only; nothing here restates a price or a
// plan in its own words.

import {
  APIS,
  EXTRACT_FROM,
  GATEWAY_URL,
  KEY_HEADER,
  LAUNCH_CALLS,
  LAUNCH_LINE,
  PAID_FROM,
  PLANS,
  PLAN_SCOPE,
  curlFor,
  type ApiProduct,
  type ApiSlug,
} from './apis';
import { CLAIM_REQUESTS } from '../lib/gateway-config';
import { SITE_URL, type Faq } from './company';

export interface ApiSeo {
  /** Site path of the 1200x630 og image. */
  ogImage: string;
  ogImageAlt: string;
  /** Site path of the public OpenAPI document for this API on the gateway. */
  openapi: string;
  /** Where the data comes from, in sentences already on the product page. */
  sources: string;
}

const facts = (api: ApiProduct, title: string) => {
  const f = api.facts.find((x) => x.title === title);
  if (!f) throw new Error(`No fact "${title}" for ${api.slug}`);
  return f.paras;
};

export const API_SEO: Record<ApiSlug, ApiSeo> = {
  'visa-sponsor-jobs': {
    ogImage: '/og/apis-visa-sponsor-jobs.png',
    ogImageAlt: 'UK Visa Sponsor Jobs API: UK job postings matched to the gov.uk Register of licensed sponsors.',
    openapi: '/apis/openapi/visa-sponsor-jobs.json',
    sources: [
      facts(api('visa-sponsor-jobs'), 'A daily jobs snapshot')[0],
      ...facts(api('visa-sponsor-jobs'), 'Licences and sources'),
    ].join(' '),
  },
  'company-search': {
    ogImage: '/og/apis-company-search.png',
    ogImageAlt:
      'UK and Norway Company Search API: company lookups and newly registered firms from Companies House and Brønnøysund.',
    openapi: '/apis/openapi/company-search.json',
    sources: api('company-search').lede,
  },
  section106: {
    ogImage: '/og/apis-section106.png',
    ogImageAlt:
      'Section 106 and CIL API: developer contributions and Infrastructure Funding Statement totals for 327 English authorities.',
    openapi: '/apis/openapi/section106.json',
    sources: [
      facts(api('section106'), 'IFS headline totals')[0],
      ...facts(api('section106'), 'Official agreement data'),
    ].join(' '),
  },
  'council-spend': {
    ogImage: '/og/apis-council-spend.png',
    ogImageAlt: 'UK Council Spend API: council payments over £500, with suppliers matched to Companies House.',
    openapi: '/apis/openapi/council-spend.json',
    sources: [
      ...facts(api('council-spend'), 'Payments over £500'),
      facts(api('council-spend'), 'Bulk files and licences')[1],
    ].join(' '),
  },
};

function api(slug: ApiSlug): ApiProduct {
  const a = APIS.find((x) => x.slug === slug);
  if (!a) throw new Error(`Unknown API ${slug}`);
  return a;
}

export const CATALOGUE_OG = {
  ogImage: '/og/apis.png',
  ogImageAlt:
    'Data & APIs from 3D7: four APIs built on UK public records, for visa sponsor jobs, company search, Section 106 and CIL, and council spend.',
};

const plan = (id: (typeof PLANS)[number]['id']) => PLANS.find((p) => p.id === id)!;

const LAUNCH_ANSWER = `${LAUNCH_LINE}. Until then every free key gets ${LAUNCH_CALLS} calls a month per API.`;
const PAID_ANSWER = `Paid plans start on ${PAID_FROM}. From then the Free plan has ${plan('free').calls} calls a month, Starter has ${plan('starter').calls} and Pro has ${plan('pro').calls}, each for one API. You can pay monthly, or pay for a year up front.`;

/** FAQ for one product page. Shown on the page and used for its FAQPage JSON-LD. */
export function apiFaqs(a: ApiProduct): Faq[] {
  return [
    { q: `What does the ${a.name} API return?`, a: a.card },
    { q: 'Where does the data come from?', a: API_SEO[a.slug].sources },
    {
      q: 'How do I get an API key?',
      a: `Enter your email address in the pricing section of this page to get a free key. Send it in the ${KEY_HEADER} header to ${GATEWAY_URL}. ${PLAN_SCOPE}`,
    },
    { q: 'How many calls do I get during the launch month?', a: LAUNCH_ANSWER },
    { q: `What happens on ${PAID_FROM}?`, a: PAID_ANSWER },
    {
      q: 'Can I get the data as a bulk CSV file?',
      a: `Yes. Bulk CSV files and custom data extracts are by enquiry, from £${EXTRACT_FROM}. Tell us what you need in the form on this page and we will reply with a quote.`,
    },
  ];
}

/** FAQ for /apis/. */
export const CATALOGUE_FAQS: Faq[] = [
  {
    q: 'Which APIs are available?',
    a: `Four APIs built on UK public records: ${APIS.map((a) => a.name).join(', ').replace(/, ([^,]*)$/, ', and $1')}. Every API sits under ${GATEWAY_URL}.`,
  },
  {
    q: 'How do I get a free API key?',
    a: `Open the page of the API you need and enter your email address in its pricing section. ${PLAN_SCOPE}`,
  },
  { q: 'How do I send my key?', a: `Send it in the ${KEY_HEADER} header. Every endpoint is a GET request.` },
  { q: 'How many calls does a free key get during the launch month?', a: LAUNCH_ANSWER },
  { q: 'When do paid plans start?', a: `${PAID_ANSWER} Prices are in pounds sterling.` },
  {
    q: 'Can I get a bulk CSV or a custom data extract?',
    a: `Yes, by enquiry, from £${EXTRACT_FROM}. Tell us what you need through the form on any API page and we will reply with a quote.`,
  },
];

export function faqLd(items: Faq[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

/** Launch-month Offer: free until paid plans start. Paid prices are not listed as current offers. */
export function launchOffer(pricingUrl: string) {
  return {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'GBP',
    url: pricingUrl,
    description: LAUNCH_LINE,
    availability: 'https://schema.org/InStock',
    // Paid plans start at 2027-01-29T00:00:00Z, so the free launch offer runs to the day before.
    priceValidUntil: '2027-01-28',
  };
}

const abs = (p: string) => new URL(p, SITE_URL).href;
// The plain-text files carry no £ sign (copy rule); the only £ in the API text is the £500 threshold.
const plain = (s: string) => s.replace(/<[^>]+>/g, '').replace(/£(\d)/g, 'GBP $1');

/** "## Data & APIs" section for /llms.txt (short) and /llms-full.txt (full). */
export function llmsApisSection(full: boolean): string {
  const intro = `[Data & APIs](${abs('/apis/')}): Four APIs built on UK public records, served at ${GATEWAY_URL}. Send your key in the ${KEY_HEADER} header; every endpoint is a GET request. ${LAUNCH_ANSWER} ${PLAN_SCOPE}`;

  const blocks = APIS.map((a) => {
    const seo = API_SEO[a.slug];
    const lines = [
      `### ${a.name} API`,
      '',
      plain(a.card),
      '',
      `- Product page: ${abs(a.path)}`,
      `- OpenAPI: ${abs(seo.openapi)}`,
      `- Pricing: ${LAUNCH_ANSWER}`,
      `- Get a free key: ${abs(a.path)}#pricing`,
      '',
      'Sample request:',
      '',
      '```sh',
      curlFor(CLAIM_REQUESTS[a.slug]),
      '```',
    ];
    if (full) {
      lines.push(
        '',
        plain(a.lede),
        '',
        ...a.facts.map((f) => `- ${plain(f.title)}: ${f.paras.map(plain).join(' ')}`),
        '',
        'Endpoints:',
        '',
        ...a.endpoints.map((e) => `- GET ${GATEWAY_URL}${e.path}: ${plain(e.summary)}`),
        ...a.params.flatMap((g) => ['', `${g.heading}:`, '', ...g.items.map((p) => `- ${p.name}: ${plain(p.text)}`)]),
        '',
        'Questions:',
        '',
        // The bulk CSV answer states a price, which the plain-text files leave out.
        ...apiFaqs(a)
          .filter((f) => !f.a.includes('£'))
          .map((f) => `- ${f.q} ${plain(f.a).replace('this page', abs(a.path))}`),
        '- Bulk CSV files and custom data extracts are by enquiry: ' + abs(`${a.path}#extract`),
      );
    }
    return lines.join('\n');
  });

  return [`## Data & APIs`, '', intro, '', ...blocks.flatMap((b) => [b, ''])].join('\n').trimEnd();
}
