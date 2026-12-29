import {
  BUILD_SERVICES,
  CLIENT_PROJECTS,
  COMPANY,
  FAQS,
  FOUNDER,
  FREE_TOOLS,
  PRODUCTS,
  productCountWord,
  SERVICE_STEPS,
  SITE_URL,
} from '../data/company';
import { DIMENSIONS } from '../data/readiness';
import { OPENAI_PARTNER } from '../config/partners';
import { llmsApisSection } from '../data/apis-seo';

export function GET() {
  const body = `# ${COMPANY.name}: full site content

> AI transformation and change management. ${COMPANY.summary}

Website: ${SITE_URL}/
Legal name: ${COMPANY.legalName}
Location: ${COMPANY.location}. ${COMPANY.reach}.

## Who we work with

Leaders taking a business or a team through AI adoption: managing directors, COOs, and operations or transformation leads.

## Where AI adoption stalls

- No clear plan or owner.
- Processes still built for the old way of working.
- Staff who don't trust or use the tools.
- No rules on data and risk.

## The programme

${SERVICE_STEPS.map(
  (s) => `### ${s.num} ${s.title}

${s.summary}

Outcome: ${s.outcome}

What you get:
${s.includes.map((i) => `- ${i}`).join('\n')}

More: ${SITE_URL}/services/#${s.anchor}`,
).join('\n\n')}

## What we build

${BUILD_SERVICES.map((b) => `### ${b.title}

${b.what}

Proof: ${b.proof} (${b.proofUrl})`).join('\n\n')}

## Free tools

${FREE_TOOLS.map((t) => `### ${t.name}

${t.line}

${SITE_URL}${t.path}`).join('\n\n')}

The readiness check covers five areas: ${DIMENSIONS.map((d) => d.name).join(', ')}. Each area has two questions. The result is shown on the page with no email needed. Leaving your details unlocks a PDF plan with actions for every area and a suggested 90-day sequence.

## Our products (${productCountWord()} in production)

${PRODUCTS.map((p) => `- ${p.name} (${p.url}): ${p.line}`).join('\n')}

${llmsApisSection(true)}

## Client projects we delivered

${CLIENT_PROJECTS.map((c) => `- ${c.name} (${c.url})${c.sector ? `: ${c.sector}` : ''}`).join('\n')}

## Founder

${FOUNDER.name}, ${FOUNDER.role}.

${FOUNDER.bio.join(' ')}

## Partners

${OPENAI_PARTNER.sentence}

## Frequently asked questions

${FAQS.map((f) => `### ${f.q}

${f.a}`).join('\n\n')}

## Contact

- Book a call: ${COMPANY.calendly}
- WhatsApp: ${COMPANY.whatsapp}
- Email: ${COMPANY.email}
- Contact form: ${SITE_URL}/contact/
- X: ${COMPANY.socials.x}
- LinkedIn: ${COMPANY.socials.linkedin}
- Instagram: ${COMPANY.socials.instagram}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
