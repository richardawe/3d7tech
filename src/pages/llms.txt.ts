import { BUILD_SERVICES, COMPANY, FREE_TOOLS, PRODUCTS, SERVICE_STEPS, SITE_URL } from '../data/company';
import { OPENAI_PARTNER } from '../config/partners';
import { llmsApisSection } from '../data/apis-seo';

export function GET() {
  const body = `# ${COMPANY.name}

> AI transformation and change management. ${COMPANY.summary}

${COMPANY.legalName} helps leaders (managing directors, COOs, operations and transformation leads) take a business or a team through AI adoption. ${COMPANY.reach}.

${OPENAI_PARTNER.sentence}

## Services

${SERVICE_STEPS.map((s) => `- [${s.title}](${SITE_URL}/services/#${s.anchor}): ${s.summary}`).join('\n')}

## What we build

${BUILD_SERVICES.map((b) => `- [${b.title}](${SITE_URL}/services/#${b.id}): ${b.what}`).join('\n')}

## Free tools

${FREE_TOOLS.map((t) => `- [${t.name}](${SITE_URL}${t.path}): ${t.line}`).join('\n')}

## Our products

${PRODUCTS.map((p) => `- [${p.name}](${p.url}): ${p.line}`).join('\n')}

${llmsApisSection(false)}

## Key pages

- [Home](${SITE_URL}/): Overview of the programme, free tools and products.
- [Services](${SITE_URL}/services/): The six workstreams and what each includes.
- [Work](${SITE_URL}/work/): Our products and client projects.
- [About](${SITE_URL}/about/): The company and founder Richard Awe.
- [AI Concierge](${SITE_URL}/ai-concierge/): A personal AI assistant set-up for leaders.
- [Data & APIs](${SITE_URL}/apis/): Four APIs built on UK public records, with free keys during the launch month.
- [Data leads](${SITE_URL}/data-leads/): We use public data to help businesses find the right customers at the right time, starting with weekly lists of newly licensed UK visa sponsors.
- [Contact](${SITE_URL}/contact/): Contact form, call booking, WhatsApp and email.
- [Privacy policy](${SITE_URL}/privacy/): How we handle your data under UK GDPR.

## Contact

- Book a call: ${COMPANY.calendly}
- WhatsApp: ${COMPANY.whatsapp}
- Email: ${COMPANY.email}
- Location: ${COMPANY.location}

## Optional

- [Full site content](${SITE_URL}/llms-full.txt)
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
