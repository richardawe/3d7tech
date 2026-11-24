/**
 * AI transformation readiness check: questions, scoring and recommended actions.
 * Fully deterministic. No AI call, so the result can always be shown.
 */

export type DimensionId = 'strategy' | 'data' | 'people' | 'process' | 'governance';
export type Band = 'Starting' | 'Building' | 'Ready';
export type OverallBand = 'Early stage' | 'Getting there' | 'Ready to scale';

export interface Question {
  id: string;
  dimension: DimensionId;
  text: string;
  options: [string, string, string, string]; // scored 0, 1, 2, 3
}

export const DIMENSIONS: { id: DimensionId; name: string }[] = [
  { id: 'strategy', name: 'Strategy' },
  { id: 'data', name: 'Data' },
  { id: 'people', name: 'People and change' },
  { id: 'process', name: 'Process' },
  { id: 'governance', name: 'Governance' },
];

export const QUESTIONS: Question[] = [
  {
    id: 'strategy-1',
    dimension: 'strategy',
    text: 'Do you have a written list of where AI should help your business, ranked by value?',
    options: ['No', 'Ideas, nothing written', 'A list, not ranked', 'A ranked, agreed list'],
  },
  {
    id: 'strategy-2',
    dimension: 'strategy',
    text: 'Who owns AI adoption?',
    options: ['Nobody', 'Whoever is interested', 'A named person, part time', 'A named owner with a budget'],
  },
  {
    id: 'data-1',
    dimension: 'data',
    text: 'Where does the information your team works from live?',
    options: ['Paper and inboxes', 'Spreadsheets in many places', 'A few core systems', 'Core systems with clean, shared data'],
  },
  {
    id: 'data-2',
    dimension: 'data',
    text: 'Could you give an AI tool safe access to the data it needs?',
    options: ['No idea', 'Not without a lot of work', 'For some systems', 'Yes, with access controls in place'],
  },
  {
    id: 'people-1',
    dimension: 'people',
    text: 'How does your team feel about AI tools today?',
    options: ['Worried or against', 'Curious but not using', 'Some regular users', 'Most use them weekly'],
  },
  {
    id: 'people-2',
    dimension: 'people',
    text: 'Have staff had training on using AI in their own role?',
    options: ['None', 'Self-taught only', 'Some sessions', 'Role-based training and named champions'],
  },
  {
    id: 'process-1',
    dimension: 'process',
    text: 'Are your main workflows written down?',
    options: ['No', "In people's heads", 'Some documented', 'Documented with owners and measures'],
  },
  {
    id: 'process-2',
    dimension: 'process',
    text: 'Have you picked a first process to redesign with AI?',
    options: ['No', 'Several ideas', 'One picked', 'One picked with a baseline to measure against'],
  },
  {
    id: 'governance-1',
    dimension: 'governance',
    text: 'Do you have an AI use policy?',
    options: ['No', 'Informal guidance', 'Draft policy', 'Approved policy that staff know'],
  },
  {
    id: 'governance-2',
    dimension: 'governance',
    text: 'How do you check AI output before it reaches customers or decisions?',
    options: ["We don't", 'Ad hoc', 'Some checks', 'Defined human sign-off points'],
  },
];

export const ACTIONS: Record<DimensionId, Record<Band, string>> = {
  strategy: {
    Starting:
      'Hold a one-hour session with your leadership team to list the tasks where staff lose the most time, and name one person to own AI adoption, even if only part time.',
    Building:
      'Score each idea on your list for value and effort, agree the top three with your leadership team, and give the owner a budget line.',
    Ready:
      'Turn your ranked list into a 90-day plan with one process to redesign first, a measure for it and a date to review progress.',
  },
  data: {
    Starting:
      'Pick the process you most want AI to help with and write down where its information lives today: inboxes, paper, spreadsheets or systems.',
    Building:
      "Choose one core system as the single home for that process's data, and agree who can grant AI tools read access to it.",
    Ready:
      'Set up a test connection between an AI tool and one core system, with read-only access and logging, and check what it can and cannot see.',
  },
  people: {
    Starting:
      'Run a one-hour session per team on one tool they can use this week, and name one champion per team.',
    Building:
      'Give your regular users time to show colleagues what works for them, and set up role-based training for the teams not using the tools yet.',
    Ready:
      'Track which teams use which tools each month, and ask your champions to share one new use with their team each month.',
  },
  process: {
    Starting:
      'Write down your three most time-consuming workflows step by step, with the name of the person who runs each one.',
    Building:
      'Pick one of your main workflows to redesign first and record how long it takes today, so you have a baseline to compare against.',
    Ready:
      'Redesign the chosen workflow with AI in the loop, run it alongside the old way for a trial period, and compare the results with your baseline.',
  },
  governance: {
    Starting:
      'Write a one-page AI use guide: which tools staff may use, what data must never go into them and who to ask when unsure.',
    Building:
      'Turn your guidance into an approved AI use policy, and list every point where AI output reaches a customer or a decision.',
    Ready:
      'Brief each team on the policy, add a human sign-off wherever AI output reaches a customer or a decision, and set a date to review your AI use cases.',
  },
};

export const OVERALL_SUMMARY: Record<OverallBand, string> = {
  'Early stage':
    'You are at the start, which is a good time to set the basics: an owner, a short list of where AI should help and simple rules on data.',
  'Getting there':
    'You have some of the pieces in place. The next step is to join them up: one owner, one first process and training that reaches every team.',
  'Ready to scale':
    'You have the foundations. Your next gains come from redesigning more processes, building the integrations they need and measuring adoption.',
};

export const NINETY_DAY_PLAN = [
  { weeks: 'Weeks 1 to 4', focus: 'Strategy and governance basics: name an owner, rank your use cases and agree an AI use policy.' },
  { weeks: 'Weeks 5 to 8', focus: 'First process redesign and training: redesign one workflow with AI in the loop and train the people who run it.' },
  { weeks: 'Weeks 9 to 12', focus: 'Build or integrate and measure adoption: connect the tools the new workflow needs and track who uses them.' },
];

export type Answers = Record<string, number>;

export interface DimensionScore {
  id: DimensionId;
  name: string;
  score: number; // 0-6
  band: Band;
  action: string;
}

export interface ReadinessResult {
  total: number; // 0-30
  overall: OverallBand;
  summary: string;
  dimensions: DimensionScore[];
  weakest: DimensionScore[];
}

export function dimensionBand(score: number): Band {
  if (score <= 2) return 'Starting';
  if (score <= 4) return 'Building';
  return 'Ready';
}

export function overallBand(total: number): OverallBand {
  if (total <= 10) return 'Early stage';
  if (total <= 20) return 'Getting there';
  return 'Ready to scale';
}

export function scoreAnswers(answers: Answers): ReadinessResult {
  const dimensions: DimensionScore[] = DIMENSIONS.map((d) => {
    const score = QUESTIONS.filter((q) => q.dimension === d.id).reduce(
      (sum, q) => sum + Math.max(0, Math.min(3, answers[q.id] ?? 0)),
      0,
    );
    const band = dimensionBand(score);
    return { id: d.id, name: d.name, score, band, action: ACTIONS[d.id][band] };
  });
  const total = dimensions.reduce((s, d) => s + d.score, 0);
  const overall = overallBand(total);
  // Stable sort keeps the DIMENSIONS order on ties.
  const weakest = [...dimensions].sort((a, b) => a.score - b.score).slice(0, 2);
  return { total, overall, summary: OVERALL_SUMMARY[overall], dimensions, weakest };
}
