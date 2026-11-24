/**
 * Single source of company facts.
 * Used by the pages, the chatbot system prompt, /llms.txt and /llms-full.txt.
 * Only add facts Richard has confirmed. No prices, no client results, no statistics.
 */
import { OPENAI_PARTNER } from '../config/partners';

export const SITE_URL = 'https://3d7tech.com';

export const COMPANY = {
  legalName: '3D7 Technologies Limited',
  name: '3D7 Technologies',
  url: `${SITE_URL}/`,
  email: 'Richard.awe@3d7tech.com',
  location: 'Manchester, United Kingdom',
  reach: 'Based in Manchester, working across the UK and Nigeria',
  calendly: 'https://calendly.com/consult3d7tech/project-consultancy',
  whatsapp: 'https://wa.me/message/PMH3PQH4SDYVN1',
  logo: `${SITE_URL}/images/logo/Big.png`,
  socials: {
    x: 'https://x.com/3d7techdotcom',
    linkedin: 'https://www.linkedin.com/company/3d7-technologies-ltd',
    instagram: 'https://www.instagram.com/3d7tech/',
  },
  xHandle: '@3d7techdotcom',
  // A getter, because PRODUCTS (which sets the count) is defined further down this file.
  get summary(): string {
    return `We help you plan AI adoption, redesign the work around it and bring your staff with you, then we build the agents and integrations that make it stick. We run ${productCountWord()} AI products of our own.`;
  },
};

export const FOUNDER = {
  name: 'Richard Awe',
  role: 'Founder and AI architect',
  bio: [
    'Richard designs, builds and deploys AI systems across legal tech, energy trading, political intelligence, edtech and media.',
    'He builds multi-agent systems, retrieval-augmented generation (RAG) pipelines and GitHub Actions automation, and works with OpenAI, Claude and OpenRouter models.',
    "He also runs 3D7's own products, so his advice on AI adoption comes from building and running software himself.",
  ],
};

export interface ServiceStep {
  num: string;
  anchor: string;
  title: string;
  summary: string;
  outcome: string;
  includes: string[];
  audience?: string; // "Who it's for"
  start?: { href: string; label: string; after?: string }[]; // "Start here" links
}

export const SERVICE_STEPS: ServiceStep[] = [
  {
    num: '01',
    anchor: 'strategy',
    title: 'Strategy and roadmap',
    summary: 'Priorities, use cases ranked by value and effort, and a 90-day plan.',
    outcome: 'You know where AI should help first, who owns it and what happens next.',
    includes: [
      'Interviews with leaders and the people who do the work',
      'A list of AI use cases, ranked by value to the business and effort to deliver',
      'A named owner and a budget line for AI adoption',
      'A 90-day plan with the first process to redesign',
    ],
    audience: 'Leaders who need a clear first set of AI priorities, a named owner and a 90-day plan.',
    start: [
      { href: '/readiness-check/', label: 'Take the readiness check', after: ' to see how you score on strategy.' },
      { href: COMPANY.calendly, label: 'Book a call', after: ' to talk through priorities and the first 90 days.' },
    ],
  },
  {
    num: '02',
    anchor: 'analysis',
    title: 'Process analysis',
    summary: 'A map of the current workflow, the bottlenecks and hand-offs, and what to automate with AI.',
    outcome: 'A shared picture of how the work runs today, and a short list of where AI should go first.',
    includes: [
      'A map of the current workflow, built with the people who run it',
      'The bottlenecks, delays and hand-offs that slow the work down',
      'A short list of steps that are ready to automate with AI, and those that should stay with a person',
      'A note on the systems, data and owners involved in each step',
    ],
    audience:
      'Operations and transformation leads who need a shared picture of how work runs today, where it slows down, and which steps are ready for AI.',
    start: [
      { href: '/readiness-check/', label: 'Take the readiness check', after: ' to see how you score on process.' },
      { href: '/ai-plan/', label: 'Get a free AI plan', after: ' for a first look at where automation could fit.' },
      { href: COMPANY.calendly, label: 'Book a call', after: ' if you want us to map a live workflow with your team.' },
    ],
  },
  {
    num: '03',
    anchor: 'process',
    title: 'Process redesign',
    summary:
      'A redesigned workflow with AI in the loop, a baseline to measure it against, and written steps for the new way of working.',
    outcome: 'One workflow that runs the new way, with a baseline to measure it against.',
    includes: [
      'A redesigned workflow that shows where AI does the work and where a person decides',
      'A baseline measure taken before the change, so you can compare after',
      'Written steps and owners for the new way of working',
      'A handover from the process analysis: which bottlenecks to fix first and which hand-offs to change',
    ],
    audience:
      'Operations and transformation leads who already have a map of the current workflow and want the new way of working designed and written down.',
    start: [
      {
        href: '/services/#analysis',
        label: 'Start with process analysis',
        after: ' if the current workflow has not been mapped yet.',
      },
      { href: COMPANY.calendly, label: 'Book a call', after: ' to talk through redesigning one workflow.' },
    ],
  },
  {
    num: '04',
    anchor: 'change',
    title: 'Change transformation',
    summary: 'The stakeholder plan, training, adoption support and a way to measure uptake around new systems and AI.',
    outcome: 'Staff who use the new way of working in their own roles, and a record that shows it.',
    includes: [
      'A stakeholder map and a plan for who needs to be involved, informed or trained',
      'Hands-on training for each role, using the tasks that role does every week',
      'An AI champion in each team, with time and support to help colleagues',
      'Adoption tracking, so you can see which teams use which tools and where uptake is lagging',
    ],
    audience:
      'Managing directors, COOs and transformation leads who are introducing new systems or AI and need their staff to use them.',
    start: [
      {
        href: '/readiness-check/',
        label: 'Take the readiness check',
        after: ' to see how you score on people and change.',
      },
      {
        href: COMPANY.calendly,
        label: 'Book a call',
        after: ' to talk through stakeholders, training and adoption in your team.',
      },
    ],
  },
  {
    num: '05',
    anchor: 'governance',
    title: 'Governance',
    summary: 'An AI use policy, data handling, risk review and human sign-off points.',
    outcome: 'Rules your team can follow and your board can check.',
    includes: [
      'An AI use policy written in plain English, agreed with your leadership',
      'Data handling rules: which data can go into which tool',
      'A risk review for each AI use case before it goes live',
      'Defined points where a person signs off AI output before it reaches customers or decisions',
    ],
    audience: 'Leaders who need rules their team can follow and their board can check, before AI use spreads.',
    start: [
      { href: '/readiness-check/', label: 'Take the readiness check', after: ' to see how you score on governance.' },
      { href: COMPANY.calendly, label: 'Book a call', after: ' to talk through an AI use policy and sign-off points.' },
    ],
  },
  {
    num: '06',
    anchor: 'build',
    title: 'Build and integrate',
    summary: 'Agents, MCP and API integrations, WhatsApp operations, AI-ready websites.',
    outcome: 'The tools your redesigned process needs, built and connected to your systems.',
    includes: [
      'AI agents that handle a defined task, with human sign-off where it matters',
      'Connections between AI models and the systems you already use',
      'Operations run over WhatsApp, where your customers already are',
      'Websites that AI search tools and agents can read',
    ],
    audience:
      'Teams that already know the process they want to change and need the agents or integrations to run it.',
    start: [
      { href: '/ai-plan/', label: 'Get a free AI plan', after: ' to see where automation could fit.' },
      { href: COMPANY.calendly, label: 'Book a call', after: ' to scope an agent or integration.' },
    ],
  },
];

export interface Product {
  name: string;
  url: string;
  line: string;
  image?: string; // phone screenshot
  imageAlt?: string;
  logo?: string; // official product logo, from public/images/products/
  logoAlt?: string;
  logoWide?: boolean; // wide wordmark: 48px tall slot instead of square
  logoChip?: boolean; // artwork has dark text: sit it on a light chip in both themes
  imageWidth?: number; // real pixel size of `image`, so it is shown whole without layout shift
  imageHeight?: number;
}

export const PRODUCTS: Product[] = [
  {
    name: 'Housedata',
    url: 'https://housedata.uk',
    line: 'Free UK property data (EPC, flood, planning, price history) and the PRISM API for conveyancers.',
    logo: '/images/products/housedata.png',
    logoAlt: 'Housedata logo',
    logoChip: true,
  },
  {
    name: 'Requstory',
    url: 'https://requstory.com',
    line: 'The index AI agents use to buy from B2B suppliers.',
    image: '/images/requstorymobile.png',
    imageAlt: 'Requstory on a phone screen',
    imageWidth: 324,
    imageHeight: 543,
    logo: '/images/products/requstory.svg',
    logoAlt: 'Requstory logo',
  },
  {
    name: 'Matchday Africa',
    url: 'https://matchday.africa',
    line: 'Live scores, short match reels, free predictions and radio for African football fans.',
    logo: '/images/products/matchday-africa.png',
    logoAlt: 'Matchday Africa logo',
  },
  {
    name: 'ngr.ltd',
    url: 'https://ngr.ltd',
    line: 'A free website and CV at your own ngr.ltd address, with Nigerian jobs to apply to.',
    image: '/images/ngrltd-mobile.png',
    imageAlt: 'ngr.ltd on a phone screen',
    imageWidth: 324,
    imageHeight: 576,
    logo: '/images/products/ngrltd.svg',
    logoAlt: 'ngr.ltd logo',
  },
  {
    name: 'Waterline',
    url: 'https://waterline.ng',
    line: 'Credit infrastructure for Nigerian lenders, with collections over WhatsApp.',
    logo: '/images/products/waterline.png',
    logoAlt: 'Waterline logo',
  },
  {
    name: 'Going Concern Lab',
    url: 'https://goingconcernlab.com',
    line: 'See any business as a machine of cash, capital and momentum, then run it.',
    logo: '/images/products/going-concern-lab.svg',
    logoAlt: 'Going Concern Lab logo',
    logoChip: true,
  },
  {
    name: 'ShelfWork',
    url: 'https://shelfwork.io',
    line: 'One AI employee for the AppSumo tools you already own.',
    logo: '/images/products/shelfwork.svg',
    logoAlt: 'ShelfWork logo',
  },
  {
    name: 'Vocabursters',
    url: 'https://richardawe.github.io/vocabursters',
    line: 'Weekly spelling games for Year 1 to Year 6.',
    logo: '/images/products/vocabursters.svg',
    logoAlt: 'Vocabursters logo',
  },
  {
    name: 'Phone Proud',
    url: 'https://phoneproud.com',
    line: 'Calm video courses that show every tap, so you can learn to use your phone at your own pace.',
    logo: '/images/products/phone-proud.svg',
    logoAlt: 'Phone Proud logo',
  },
];

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** How many products we run, in words ("nine"), from PRODUCTS, so the copy stays right when a product is added. */
export function productCountWord(): string {
  return NUMBER_WORDS[PRODUCTS.length] ?? String(PRODUCTS.length);
}

/** productCountWord() with a capital letter, for the start of a heading ("Nine"). */
export function productCountTitle(): string {
  const w = productCountWord();
  return w.charAt(0).toUpperCase() + w.slice(1);
}

export interface ClientProject {
  name: string;
  url: string;
  sector?: string;
  logo?: string;
}

export const CLIENT_PROJECTS: ClientProject[] = [
  { name: 'AiyoHealth', url: 'https://aiyohealth.app', sector: 'Healthcare' },
  { name: 'EnergyTRM', url: 'https://energytrm.com', sector: 'Energy trading' },
  { name: 'Aconter', url: 'https://aconter-5e5d8.web.app', logo: '/images/Aconter_Logo.png' },
];

export interface BuildService {
  id: string;
  title: string;
  what: string;
  proof: string;
  proofUrl: string;
  proofName: string;
}

export const BUILD_SERVICES: BuildService[] = [
  {
    id: 'product-sprints',
    title: 'AI product sprints',
    what: 'We take one product idea from brief to a working release your users can try, with AI features built in from the start.',
    proofName: 'Matchday Africa',
    proofUrl: 'https://matchday.africa',
    proof: 'We built and run Matchday Africa: live scores, short match reels, free predictions and radio for African football fans.',
  },
  {
    id: 'agents',
    title: 'AI agents for your team',
    what: 'Agents that take on a defined task, such as sorting requests, drafting replies or gathering data from your systems, with a person signing off where it matters.',
    proofName: 'Requstory',
    proofUrl: 'https://requstory.com',
    proof: 'We built Requstory, the index AI agents use to buy from B2B suppliers.',
  },
  {
    id: 'integrations',
    title: 'MCP and API integrations',
    what: 'We connect AI models to the systems you already use through the Model Context Protocol (MCP) and APIs, with access limited to what each task needs.',
    proofName: 'Housedata',
    proofUrl: 'https://housedata.uk',
    proof: 'We built Housedata, which serves free UK property data and the PRISM API for conveyancers. Requstory is built for AI agents to use directly.',
  },
  {
    id: 'whatsapp',
    title: 'WhatsApp operations',
    what: 'Customer conversations, reminders and collections run over WhatsApp, connected to your back office.',
    proofName: 'Waterline',
    proofUrl: 'https://waterline.ng',
    proof: 'We built Waterline, credit infrastructure for Nigerian lenders with collections over WhatsApp.',
  },
  {
    id: 'websites',
    title: 'AI-ready websites and search',
    what: 'Fast websites with structured data, clear page copy and llms.txt files, so search engines, AI assistants and agents can read and cite you.',
    proofName: 'ngr.ltd',
    proofUrl: 'https://ngr.ltd',
    proof: 'We built ngr.ltd, which gives anyone a free website and CV at their own ngr.ltd address.',
  },
];

export const FREE_TOOLS = [
  {
    name: 'AI transformation readiness check',
    path: '/readiness-check/',
    line: '10 questions, about 3 minutes. See where you stand on strategy, data, people, process and governance, and what to do first.',
  },
  {
    name: 'Free AI plan for your business',
    path: '/ai-plan/',
    line: 'Enter your website and get a workflow plan with a diagram showing where AI and automation fit.',
  },
];

export interface Faq {
  q: string;
  a: string;
}

export const FAQS: Faq[] = [
  {
    q: 'Where do we start?',
    a: 'Take the readiness check. It shows which of the five areas (strategy, data, people, process and governance) needs attention first. If you would rather talk it through, book a call and we will go through your answers with you and agree the first step.',
  },
  {
    q: 'Do you only use OpenAI?',
    a: 'No. We pick the model that fits each task, weighing output quality, cost, speed and where your data is allowed to go. We work with OpenAI, Claude and the models available through OpenRouter.',
  },
  {
    q: 'Can you train our staff?',
    a: 'Yes. Training is by role and built around the tasks each team does every week. We also help you name an AI champion in each team and set up adoption tracking, so you can see who uses which tools.',
  },
  {
    q: 'What about data protection?',
    a: 'We work under UK GDPR. Where possible your data stays in your own systems, and AI tools get only the access each task needs. Every programme includes an AI use policy and clear rules on which data can go into which tool.',
  },
  {
    q: 'Do you build as well as advise?',
    a: `Yes. We build AI agents, MCP and API integrations, WhatsApp operations and AI-ready websites, and we run ${productCountWord()} AI products of our own.`,
  },
  {
    q: 'What is the difference between process analysis and process redesign?',
    a: 'Process analysis maps how the work runs today, finds the bottlenecks and hand-offs, and agrees which steps to automate with AI. Process redesign takes that map and designs the new workflow, with a baseline to measure it against and written steps for the new way of working.',
  },
];

export const CONTACT_TOPICS = [
  { value: 'strategy', label: 'AI strategy and roadmap' },
  { value: 'process', label: 'Process analysis or redesign' },
  { value: 'adoption', label: 'Change transformation' },
  { value: 'governance', label: 'Governance' },
  { value: 'build', label: 'Build an agent or integration' },
  { value: 'other', label: 'Something else' },
];

/** System prompt for the floating chatbot. Built from the facts above. */
export function chatSystemPrompt(): string {
  const steps = SERVICE_STEPS.map((s) => `- ${s.title}: ${s.summary}`).join('\n');
  const build = BUILD_SERVICES.map((b) => `- ${b.title}: ${b.what}`).join('\n');
  const products = PRODUCTS.map((p) => `- ${p.name} (${p.url}): ${p.line}`).join('\n');
  const clients = CLIENT_PROJECTS.map((c) => `- ${c.name} (${c.url})${c.sector ? `, ${c.sector}` : ''}`).join('\n');
  const tools = FREE_TOOLS.map((t) => `- ${t.name} (${SITE_URL}${t.path}): ${t.line}`).join('\n');

  return `You are the assistant on the website of ${COMPANY.legalName} (${COMPANY.url}). Answer only from the facts below. Use UK spelling. Be brief and plain. If you do not know something, say so and suggest booking a call. Never quote prices, timelines, statistics or client results. Never claim 3D7 is endorsed, certified or approved by OpenAI.

WHAT 3D7 DOES
AI transformation and change management for leaders taking a business or team through AI adoption. ${COMPANY.summary}

THE PROGRAMME
${steps}

WHAT WE BUILD
${build}

FREE TOOLS
${tools}

3D7'S OWN PRODUCTS (${productCountWord()} in production)
${products}

CLIENT PROJECTS WE DELIVERED
${clients}

FOUNDER
${FOUNDER.name}, ${FOUNDER.role}. ${FOUNDER.bio[0]} ${FOUNDER.bio[1]}

PARTNERS
${OPENAI_PARTNER.sentence}

CONTACT
Location: ${COMPANY.location}. ${COMPANY.reach}.
Book a call: ${COMPANY.calendly}
WhatsApp: ${COMPANY.whatsapp}
Email: ${COMPANY.email}
Contact form: ${SITE_URL}/contact/`;
}
