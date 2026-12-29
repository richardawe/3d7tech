// Data & APIs storefront: the four APIs offered direct through the gateway at api.3d7tech.com.
// Facts come from each upstream Worker's README and OpenAPI document. Routes are the gateway's
// stripped form (for example /v1/section106/ifs), never with the upstream prefix repeated.
// Every JSON response shown on the site is a real captured response in ./api-examples/.

import s106Ifs from './api-examples/s106-ifs-leeds.json';
import s106Unspent from './api-examples/s106-unspent.json';
import s106Agreements from './api-examples/s106-agreements-leeds.json';
import spendPayments from './api-examples/spend-payments-camden.json';
import spendSuppliers from './api-examples/spend-suppliers-camden.json';
import companiesLookup from './api-examples/companies-lookup-tesco.json';
import companiesNew from './api-examples/companies-new-no.json';
import jobsSponsorRemote from './api-examples/jobs-sponsor-remote.json';
import jobsManchester from './api-examples/jobs-manchester-sponsor.json';
import jobsLondonEngineer from './api-examples/jobs-london-engineer.json';

import type { ApiSlug } from '../lib/gateway-config';

export { GATEWAY_URL, KEY_HEADER, LAUNCH_CALLS, LAUNCH_LINE, PAID_FROM, curlFor, type ApiSlug } from '../lib/gateway-config';

export interface Endpoint {
  path: string;
  summary: string;
}

export interface Param {
  name: string;
  text: string;
}

export interface Example {
  title: string;
  text: string;
  /** Path and query on the gateway, for example /v1/section106/ifs?council=E08000035 */
  request: string;
  /** Extra curl flags shown before the URL, for example -o 2026-27.csv.gz */
  curlFlags?: string;
  /** Real captured response, or none for a download request. */
  response?: unknown;
  /** When and how the response was captured, shown under the example. */
  note?: string;
}

export interface Fact {
  title: string;
  paras: string[];
}

export interface ApiProduct {
  slug: ApiSlug;
  name: string;
  /** Short name for buttons and the enquiry select. */
  short: string;
  tag: string;
  path: string;
  /** Catalogue card text. */
  card: string;
  /** Routes listed on the catalogue card. */
  cardEndpoints: string[];
  featured?: boolean;
  /** Product page */
  title: string;
  description: string;
  h1: string;
  lede: string;
  coversHeading: string;
  facts: Fact[];
  endpointsHeading: string;
  endpoints: Endpoint[];
  params: { heading: string; items: Param[] }[];
  examplesLede: string;
  examples: Example[];
  extractPlaceholder: string;
}

export const PLANS = [
  {
    id: 'free',
    name: 'Free',
    monthly: 0,
    annual: 0,
    calls: '100',
    text: 'For trying the data and small tests.',
  },
  {
    id: 'starter',
    name: 'Starter',
    monthly: 19,
    annual: 190,
    calls: '10,000',
    text: 'For one app, a dashboard or regular reports.',
  },
  {
    id: 'pro',
    name: 'Pro',
    monthly: 59,
    annual: 590,
    calls: '100,000',
    text: 'For production use and larger pulls.',
  },
] as const;

export const PLAN_SCOPE = 'Each plan covers one API. To use two APIs, you need a key and a plan for each.';
export const EXTRACT_FROM = 149;
export const MARKETPLACES = ['RapidAPI', 'API.market', 'Zyla', 'Apify'];

const S106_CAPTURE =
  'Captured on 25 December 2026 from the API code running against its data snapshot of that day. Only the host and the key header are for the new gateway.';
const SPEND_CAPTURE =
  'Captured from the live API on 25 December 2026, then shortened to the first two of the five records returned (the count and total fields are as returned). Only the host and the key header are for the new gateway.';

export const APIS: ApiProduct[] = [
  {
    slug: 'visa-sponsor-jobs',
    name: 'UK Visa Sponsor Jobs',
    short: 'UK Visa Sponsor Jobs',
    tag: 'Jobs',
    path: '/apis/visa-sponsor-jobs/',
    card: 'Search a snapshot of recent UK job postings. Each employer is matched against the gov.uk Register of licensed sponsors, so you can filter to jobs that may come with visa sponsorship.',
    cardEndpoints: ['/v1/visa-sponsor-jobs/jobs'],
    title: 'UK Visa Sponsor Jobs API | Data & APIs | 3D7 Technologies',
    description:
      'Search recent UK job postings from public Greenhouse, Lever and Ashby boards, each employer matched to the gov.uk Register of licensed sponsors. Start free.',
    h1: 'UK Visa Sponsor Jobs API',
    lede: 'Search recent UK job postings and filter to employers on the gov.uk Register of licensed sponsors: workers.',
    coversHeading: 'Recent UK jobs, <em>with a sponsor flag</em>',
    facts: [
      {
        title: 'A daily jobs snapshot',
        paras: [
          'About 2,000 of the most recently posted UK jobs from public Greenhouse, Lever and Ashby job boards, refreshed about once a day.',
          'If the snapshot is missing or older than 36 hours, the API answers 503 with a Retry-After header.',
        ],
      },
      {
        title: 'Visa sponsor matching',
        paras: [
          'Each job carries a visa_sponsor flag: the employer name matched an organisation on the gov.uk Register of licensed sponsors: workers.',
          'A sponsor licence does not mean the specific role is eligible for sponsorship.',
        ],
      },
      {
        title: 'Licences and sources',
        paras: [
          'Job content belongs to the employers. The sponsor flag contains public sector information licensed under the Open Government Licence v3.0 (UK Home Office).',
          'Every response includes the data notice and its sources.',
        ],
      },
    ],
    endpointsHeading: 'One search <em>route</em>',
    endpoints: [
      { path: '/v1/visa-sponsor-jobs', summary: 'Search the cached UK jobs snapshot.' },
      { path: '/v1/visa-sponsor-jobs/jobs', summary: 'The same search, at its longer path.' },
    ],
    params: [
      {
        heading: 'Main query parameters',
        items: [
          { name: 'keywords', text: 'Comma-separated keywords (up to 10). A job matches if any keyword appears in its title.' },
          { name: 'search_in_description', text: 'Also match keywords against the job description. Default false.' },
          { name: 'visa_sponsor_only', text: 'Only jobs whose employer matched the Register of licensed sponsors. Default false.' },
          { name: 'location', text: 'Case-insensitive part of the job location, for example Manchester.' },
          { name: 'remote', text: 'any, remote or onsite. Default any.' },
          { name: 'country', text: 'ISO 3166 alpha-2 country code of the job. Default GB.' },
          { name: 'include_description', text: 'Add the plain-text description to each job. Default false.' },
          { name: 'limit, offset', text: 'Results per page (default 20, up to 50) and rows to skip.' },
        ],
      },
    ],
    examplesLede:
      'Captured on 28 December 2026 from the live API (jobs snapshot of 06:01 UTC that day). Only the host and the key header are for the new gateway.',
    examples: [
      {
        title: 'Remote jobs at licensed sponsors',
        text: 'Jobs whose employer is on the Register of licensed sponsors, remote only.',
        request: '/v1/visa-sponsor-jobs?visa_sponsor_only=true&remote=remote&limit=2',
        response: jobsSponsorRemote,
      },
      {
        title: 'Sponsor jobs in Manchester',
        text: 'Filtered by location, licensed sponsors only.',
        request: '/v1/visa-sponsor-jobs?location=Manchester&visa_sponsor_only=true&limit=2',
        response: jobsManchester,
      },
      {
        title: 'Engineering roles in London',
        text: 'Keyword search on the title, filtered by location and sponsor licence.',
        request: '/v1/visa-sponsor-jobs?keywords=engineer&location=london&visa_sponsor_only=true&limit=2',
        response: jobsLondonEngineer,
      },
    ],
    extractPlaceholder: 'For example: every sponsor-flagged job in the snapshot for one week, as one CSV.',
  },
  {
    slug: 'company-search',
    name: 'UK & Norway Company Search',
    short: 'UK & Norway Company Search',
    tag: 'Companies',
    path: '/apis/company-search/',
    card: 'Look up companies by number or name in UK Companies House and the Norwegian Brønnøysund register, or list new companies by date, SIC or NACE code and location.',
    cardEndpoints: ['/v1/company-search/lookup', '/v1/company-search/new'],
    title: 'UK and Norway Company Search API | Data & APIs | 3D7 Technologies',
    description:
      'Look up UK and Norwegian companies by number or name, or list newly incorporated companies by date, SIC or NACE code, from Companies House and Brønnøysund.',
    h1: 'UK and Norway Company Search API',
    lede: 'Company records from UK Companies House and the Norwegian Brønnøysund Register Centre, in one format.',
    coversHeading: 'Two official registers, <em>one format</em>',
    facts: [
      {
        title: 'Look up by number or name',
        paras: [
          'Give UK company numbers (for example 00445790 or SC123456), Norwegian 9-digit organisation numbers, or names. The country is detected from the number format.',
          'Up to 20 numbers and names together in one call.',
        ],
      },
      {
        title: 'Newly registered companies',
        paras: [
          'Companies incorporated in the UK or registered in Norway in a date window of up to 92 days, newest first.',
          'Filter by UK SIC 2007 codes, Norwegian NACE codes, location and company type.',
        ],
      },
      {
        title: 'Personal data kept to a minimum',
        paras: [
          'Officers are off by default. When you ask for them, each carries only name, role, appointment and resignation dates, whether active, and officer type.',
          'Dates of birth, nationality, residence, occupation and addresses are never returned. Norwegian sole proprietorships are left out by default.',
        ],
      },
    ],
    endpointsHeading: 'Two read-only <em>routes</em>',
    endpoints: [
      { path: '/v1/company-search/lookup', summary: 'Look up UK and Norwegian companies by number or name.' },
      { path: '/v1/company-search/new', summary: 'Newly incorporated UK and newly registered Norwegian companies.' },
    ],
    params: [
      {
        heading: 'Lookup parameters',
        items: [
          { name: 'number', text: 'Company or organisation number. Repeat the parameter or separate with commas.' },
          { name: 'name', text: 'Company name to search. Repeat for several names.' },
          { name: 'countries', text: 'GB, NO or both. Default both.' },
          { name: 'matches_per_name', text: 'Companies returned per name, best match first (default 1, up to 5).' },
          { name: 'include_officers, include_filings', text: 'Add officers, or recent filings (UK only). Default false.' },
        ],
      },
      {
        heading: 'New companies parameters',
        items: [
          { name: 'incorporated_from, incorporated_to', text: 'Date window (YYYY-MM-DD).' },
          { name: 'last_days', text: 'Window length in days when incorporated_from is empty (default 1, up to 92).' },
          { name: 'sic_codes, nace_codes', text: 'UK SIC 2007 codes or prefixes; Norwegian industry codes such as 62 or 62.100.' },
          { name: 'location, company_types', text: 'Location text or kommune; company types such as ltd, llp, AS or NUF.' },
          { name: 'countries, limit', text: 'GB, NO or both; up to 50 results per call.' },
        ],
      },
    ],
    examplesLede:
      'Real responses from this API. Only the host and the key header are for the new gateway; each response says when it was captured.',
    examples: [
      {
        title: 'Look up a UK company with its officers',
        text: 'One Companies House record by company number, with officers added.',
        request: '/v1/company-search/lookup?number=00445790&include_officers=true',
        response: companiesLookup,
        note: 'Captured on 7 December 2026. The officers list is shortened to two records. Only the host and the key header are for the new gateway.',
      },
      {
        title: 'Companies registered in Norway yesterday or today',
        text: 'The new-companies feed for Norway, with a one-day window.',
        request: '/v1/company-search/new?countries=NO&last_days=1&limit=2',
        response: companiesNew,
        note: 'Captured on 28 December 2026 from the API code calling the live Brønnøysund register. Only the host and the key header are for the new gateway.',
      },
    ],
    extractPlaceholder: 'For example: every UK company incorporated in 2026 with SIC code 62012, as one CSV.',
  },
  {
    slug: 'section106',
    name: 'Section 106 & CIL',
    short: 'Section 106 & CIL',
    tag: 'Planning',
    path: '/apis/section106/',
    card: 'Developer contributions for England. Infrastructure Funding Statement totals for all 327 English authorities in the registry, each with its source URL, plus the official agreement rows.',
    cardEndpoints: ['/v1/section106/councils', '/v1/section106/ifs', '/v1/section106/agreements', '/v1/section106/unspent'],
    featured: true,
    title: 'Section 106 and CIL API for England | Data & APIs | 3D7 Technologies',
    description:
      'Section 106 and CIL data for England: IFS headline totals for 327 authorities with source URLs, plus official agreement, contribution and transaction rows.',
    h1: 'Section 106 and CIL API for England',
    lede: 'Developer contributions from Section 106 planning obligations and the Community Infrastructure Levy. Every figure links back to the council document it came from.',
    coversHeading: 'Every English authority in the registry, <em>with sources</em>',
    facts: [
      {
        title: 'IFS headline totals',
        paras: [
          "Headline totals from each council's Infrastructure Funding Statement for all 327 English authorities in the registry.",
          'That is 296 local planning authority councils, 10 national park authorities and 21 two-tier county councils.',
        ],
      },
      {
        title: 'Traceable to the source',
        paras: [
          'Every figure carries its source URL, a locator, the extraction method and a confidence. A locator is a PDF page, a table row, or a sheet and cell.',
          'Low-confidence figures are left out unless you ask for them.',
        ],
      },
      {
        title: 'Official agreement data',
        paras: [
          'The official planning.data.gov.uk developer-agreement, contribution and transaction rows, joined to council names.',
          'Data is under the Open Government Licence v3.0. Each response includes the attribution notice.',
        ],
      },
    ],
    endpointsHeading: 'Eight read-only <em>routes</em>',
    endpoints: [
      { path: '/v1/section106/councils', summary: 'List registry councils with coverage status.' },
      { path: '/v1/section106/councils/{council_id}', summary: 'One council, its IFS totals by year, and its sources.' },
      { path: '/v1/section106/ifs', summary: 'Headline IFS totals with source URL, locator, method and confidence.' },
      { path: '/v1/section106/agreements', summary: 'Developer agreement rows.' },
      { path: '/v1/section106/contributions', summary: 'Developer agreement contribution rows.' },
      { path: '/v1/section106/transactions', summary: 'Developer agreement transaction rows.' },
      { path: '/v1/section106/unspent', summary: 'Retained or held balances, one per council.' },
      { path: '/v1/section106/coverage', summary: 'Counts by coverage status, official against added data, and the councils in each status.' },
    ],
    params: [
      {
        heading: 'Main query parameters',
        items: [
          { name: 'council', text: 'GSS code or codes, comma-separated (up to 50), for example E08000035 for Leeds.' },
          { name: 'year', text: 'Reporting year, for example 2024/25.' },
          { name: 'levy', text: 's106, cil, neighbourhood_cil or mayoral_cil (IFS totals and unspent balances).' },
          { name: 'metric', text: 'secured, received, allocated, spent, retained or returned (IFS totals).' },
          { name: 'role', text: 'lpa, national-park or county-two-tier.' },
          { name: 'purpose, min_amount', text: 'Contribution purpose (for example education) and a minimum amount in pounds.' },
          { name: 'include_low_confidence', text: 'Include low and needs-review figures. Default false.' },
          { name: 'limit, offset', text: 'Page size (default 50, up to 200) and rows to skip. Lists report has_more.' },
        ],
      },
    ],
    examplesLede: S106_CAPTURE,
    examples: [
      {
        title: 'Section 106 money allocated but not spent, Leeds',
        text: 'IFS headline totals for one council, filtered by levy and metric.',
        request: '/v1/section106/ifs?council=E08000035&levy=s106&metric=allocated&limit=2',
        response: s106Ifs,
      },
      {
        title: 'Unspent Section 106 balances across councils',
        text: 'One balance per council, plus a summary total by council role.',
        request: '/v1/section106/unspent?levy=s106&limit=1',
        response: s106Unspent,
      },
      {
        title: 'Official developer agreements for one council',
        text: 'Agreement rows, each with its planning application reference and source.',
        request: '/v1/section106/agreements?council=E08000035&limit=1',
        response: s106Agreements,
      },
    ],
    extractPlaceholder: 'For example: every IFS total for the North West since 2020/21, as one CSV.',
  },
  {
    slug: 'council-spend',
    name: 'UK Council Spend',
    short: 'UK Council Spend',
    tag: 'Public spending',
    path: '/apis/council-spend/',
    card: 'Payments over £500 published by English councils, normalised into one format, with suppliers matched to the Companies House register.',
    cardEndpoints: [
      '/v1/council-spend/payments',
      '/v1/council-spend/suppliers',
      '/v1/council-spend/councils',
      '/v1/council-spend/bulk/{financial_year}.csv.gz',
    ],
    title: 'UK Council Spend API: payments over £500 | Data & APIs | 3D7',
    description:
      'Payments over £500 published by English councils in one normalised format, with suppliers matched to Companies House, plus bulk CSV files per financial year.',
    h1: 'UK Council Spend API',
    lede: 'Payments over £500 published by English councils, in one format, with suppliers matched to the Companies House register.',
    coversHeading: 'Council spending files, <em>in one format</em>',
    facts: [
      {
        title: 'Payments over £500',
        paras: [
          'Payment lines from the spending files English councils publish, normalised into one format. 35 councils were covered on 25 December 2026.',
          'Every payment carries the source_url of the published file it came from.',
        ],
      },
      {
        title: 'Suppliers matched to companies',
        paras: [
          'Suppliers are matched offline to the Companies House bulk register: the published company number first, then exact, previous or trading name.',
          'Public bodies are tagged, and names that could match more than one company are marked as ambiguous.',
        ],
      },
      {
        title: 'Bulk files and licences',
        paras: [
          'Download a whole financial year as one gzipped CSV file.',
          'Council data is under the Open Government Licence v3.0. Company fields: Source: Companies House public register. Not endorsed by Companies House.',
        ],
      },
    ],
    endpointsHeading: 'Five read-only <em>routes</em>',
    endpoints: [
      { path: '/v1/council-spend/payments', summary: 'Payment lines, newest first.' },
      { path: '/v1/council-spend/suppliers', summary: 'Supplier totals across councils.' },
      { path: '/v1/council-spend/councils', summary: 'Councils covered, with row counts and latest period.' },
      { path: '/v1/council-spend/coverage', summary: 'Coverage and freshness per council, match rates, last ingest time.' },
      { path: '/v1/council-spend/bulk/{financial_year}.csv.gz', summary: 'Bulk download of one financial year (gzipped CSV, streamed).' },
    ],
    params: [
      {
        heading: 'Payments parameters',
        items: [
          { name: 'council, supplier, company_number', text: 'Give at least one: a council_id from /councils (for example camden), a supplier name or a Companies House number.' },
          { name: 'date_from, date_to, financial_year', text: 'Date range, or an April to March year such as 2026-27.' },
          { name: 'min_amount', text: 'Smallest payment to return.' },
          { name: 'include_redacted, include_below_threshold', text: 'Redacted rows are in by default; rows below £500 are out by default.' },
          { name: 'limit, offset', text: 'Page size (default 100, up to 500) and rows to skip.' },
        ],
      },
      {
        heading: 'Suppliers parameters',
        items: [
          { name: 'q', text: 'Name search; needs one word of 3 or more characters.' },
          { name: 'council, company_number, financial_year', text: 'Narrow the totals to one council, company or year.' },
          { name: 'matched_only, sort', text: 'Only suppliers matched to a company; sort by total or payments.' },
        ],
      },
    ],
    examplesLede: SPEND_CAPTURE,
    examples: [
      {
        title: 'Latest payments from one council',
        text: 'Payment lines for Camden, newest first, each with its matched company.',
        request: '/v1/council-spend/payments?council=camden&limit=5',
        response: spendPayments,
      },
      {
        title: 'Largest suppliers to one council',
        text: 'Supplier totals for Camden, sorted by total paid.',
        request: '/v1/council-spend/suppliers?council=camden&limit=5',
        response: spendSuppliers,
      },
      {
        title: 'Download a whole financial year',
        text: 'One gzipped CSV file per financial year, streamed. Save it to a file with -o.',
        request: '/v1/council-spend/bulk/2026-27.csv.gz',
        curlFlags: '-o 2026-27.csv.gz',
      },
    ],
    extractPlaceholder: 'For example: every payment over £10,000 by the London councils in 2025-26, as one CSV.',
  },
];

export function apiBySlug(slug: ApiSlug): ApiProduct {
  const api = APIS.find((a) => a.slug === slug);
  if (!api) throw new Error(`Unknown API ${slug}`);
  return api;
}
