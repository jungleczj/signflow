import { guides, solutions } from "./content";
import { comparisonPages } from "./comparisons";

export const origin = "https://signflow.cn";
export const tools = [
  {
    slug: "sign-area-calculator",
    title: "Sign area calculator",
    description:
      "Enter a rectangular sign’s width and height in feet and inches to calculate square feet, square inches and square meters.",
  },
  {
    slug: "site-survey-checklist",
    title: "Sign site survey checklist",
    description:
      "Use this free, printable checklist to record a storefront’s location, photos, reference measurements and open questions before design.",
  },
];

export const collections = {
  solutions: {
    label: "Solutions",
    title: "Software for sign shops",
    description:
      "Follow a sign job from the first lead to an approved proposal. See what to capture at each step and how SignFlow keeps the work together.",
    entries: solutions,
  },
  guides: {
    label: "Guides",
    title: "Field guides for sign shops",
    description:
      "Practical answers for the people who find jobs, survey storefronts, price signs and get designs approved.",
    entries: guides,
  },
  tools: {
    label: "Free tools",
    title: "Free sign shop tools",
    description:
      "Check a sign’s area or take a printable checklist to your next site visit. Both tools work in your browser without an account.",
    entries: tools,
  },
};
export type Collection = keyof typeof collections;
export const groups = Object.keys(collections) as Collection[];
export const publicPaths: string[] = [
  "/",
  ...groups.flatMap((group) => [
    `/${group}`,
    ...collections[group].entries.map(({ slug }) => `/${group}/${slug}`),
  ]),
  ...comparisonPages.map(({ slug }) => "/solutions/" + slug),
];

export const guideTopics = [
  {
    id: "sales",
    label: "Leads & sales",
    slugs: [
      "permit-signals",
      "verify-tenant-suite",
      "sign-shop-software-trial",
      "sign-quote-turnaround",
      "multisite-sign-rollout",
    ],
  },
  {
    id: "survey",
    label: "Site surveys",
    slugs: [
      "storefront-survey",
      "storefront-photos",
      "reference-measurements",
      "remote-sign-estimate",
    ],
  },
  {
    id: "design",
    label: "Design & mockups",
    slugs: [
      "present-sign-mockups",
      "ai-sign-proof-review",
      "sign-design-rework",
      "illuminated-sign-review",
      "sign-letter-visibility",
    ],
  },
  {
    id: "permits",
    label: "Permits & approvals",
    slugs: [
      "sign-area-for-permits",
      "landlord-sign-approval",
      "sign-permit-review",
      "tenant-panel-replacement",
    ],
  },
  {
    id: "specs",
    label: "Sign types",
    slugs: [
      "channel-letter-quote",
      "freestanding-sign-bids",
      "vinyl-or-screen-printing",
      "digital-sign-scope",
      "room-sign-schedule",
      "mixed-use-wayfinding",
    ],
  },
  {
    id: "quotes",
    label: "Quotes & handoff",
    slugs: [
      "estimate-sign-costs",
      "sign-installation-estimate",
      "sign-quote-scope",
      "sign-proposal-template",
      "proposal-revisions",
      "production-handoff",
    ],
  },
];
