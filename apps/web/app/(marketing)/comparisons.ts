export const comparisonHub = {
  slug: "compare",
  title: "Compare sign shop software",
  description:
    "Compare SignFlow with six sign shop software products. Pick a job like yours and see what to test in a demo, from storefront surveys to production.",
};

// Resource navigation loads a fresh document so the consent script reads
// the destination's own canonical URL before recording an opted-in visit.
export const comparisonHubPath = "/solutions/" + comparisonHub.slug;

type Comparison = {
  slug: `signflow-vs-${string}`;
  brand: string;
  focus: string;
  description: string;
  recommendation: string;
  source: string;
  rows: [task: string, signflow: string, vendor: string][];
  exercise: string;
  steps: string[];
  decision: string;
  related: string[];
};

const vendors: Comparison[] = [
  {
    slug: "signflow-vs-vuely",
    brand: "Vuely",
    focus: "Storefront mockups and proofs",
    description:
      "Compare SignFlow and Vuely for storefront surveys, photo measurements and client proofs. Test both with a channel letter design that changes after review.",
    recommendation:
      "Start with Vuely if you need to show day and night options during a sales visit. Try SignFlow first if your team needs to trace a design change back to the survey and get both parties to sign the revised price.",
    source: "https://vuely.co/",
    rows: [
      [
        "Site survey",
        "Group the wide shot and detail photos under the same sign location. Keep a second wall separate.",
        "Vuely describes on-site surveys and virtual surveys using street imagery.",
      ],
      [
        "Photo scale",
        "A mockup stays visual only until a verified measurement matches a reference line on that surface. Leave exact sizes and firm pricing open.",
        "Vuely shows how to mark a surface in perspective and measure features on a photo.",
      ],
      [
        "Client proof",
        "Review the selected concept, scope and price together. A changed design needs a new proposal version and fresh seller and client signatures.",
        "Vuely shows day and night views, a dimension drawing, permit research and a quote in a client proof.",
      ],
    ],
    exercise: "Move a set of illuminated letters",
    steps: [
      "Bring a straight-on photo of a café and one taken from the corner. Withhold the field measurement and ask what the salesperson can safely promise.",
      "Supply the measured width of the fascia. Ask the rep to show exactly where that measurement applies on the angled photo.",
      "Move the letters above the awning after the first review. Ask which drawing the client will see and whether the change affects lift access or price.",
    ],
    decision:
      "Hand the final proof to someone who missed the visit. Can they point to the measured wall, identify the latest position and tell which price still needs approval?",
    related: [
      "/solutions/sign-mockup-software",
      "/tools/site-survey-checklist",
      "/guides/illuminated-sign-review",
      "/solutions/signflow-vs-signtracker",
    ],
  },
  {
    slug: "signflow-vs-shopvox",
    brand: "shopVOX",
    focus: "Print and sign orders",
    description:
      "Considering a shopVOX alternative for sign work? Compare proofing, pricing and accounting needs using a repeat print order and a custom storefront sign.",
    recommendation:
      "Try shopVOX first if your print counter needs job tracking and accounting integrations. Start with SignFlow if most revisions happen when customers see a custom sign on their own storefront.",
    source: "https://shopvox.com/pricing/",
    rows: [
      [
        "New work",
        "Start a project directly for a returning customer, or review a local opportunity before converting it into a project.",
        "shopVOX lists job management in Express and adds sales leads and CRM in PRO.",
      ],
      [
        "Artwork review",
        "Place the proposed sign on a survey photo so the customer can check its position against the entrance.",
        "shopVOX includes online proofing for customer artwork review in both Express and PRO.",
      ],
      [
        "Quote and billing",
        "Check the selected design and installation scope against the proposed price. Keep your accounting system in the demo if invoice sync matters.",
        "shopVOX lists pricing tools and integrations with QuickBooks Online and Xero.",
      ],
    ],
    exercise: "Separate a reprint from a custom install",
    steps: [
      "Give both reps a bakery order for 200 repeat labels and one new fascia sign. Supply approved label art and a photo of the shop.",
      "Approve the labels today. Tomorrow, change just the sign finish and ask to see what the printer and the installer each receive.",
      "Have your bookkeeper check how the finished labels would be invoiced while the storefront price is still open.",
    ],
    decision:
      "Count the entries your bookkeeper has to repeat and check whether an approved print run can proceed independently. If reprints dominate your week, weight those steps heavily.",
    related: [
      "/solutions/sign-shop-software",
      "/guides/vinyl-or-screen-printing",
      "/guides/proposal-revisions",
      "/solutions/signflow-vs-corebridge",
    ],
  },
  {
    slug: "signflow-vs-corebridge",
    brand: "CoreBridge",
    focus: "Sales to production",
    description:
      "Compare CoreBridge and SignFlow for a sign order that changes before production. See how to evaluate estimates, approved artwork, job boards and invoicing.",
    recommendation:
      "Look at CoreBridge first if the shop floor needs a shared order board and a path to invoicing. Try SignFlow first if production often has to call sales to find out which drawing and price the customer approved.",
    source: "https://www.corebridge.net/",
    rows: [
      [
        "Estimate",
        "Check the chosen mockup against the survey and separate confirmed work from items that still need a site check.",
        "CoreBridge describes estimates that account for material, labor and vendor costs.",
      ],
      [
        "Production",
        "Use the signed proposal version to identify the agreed sign, finish and scope at handoff.",
        "CoreBridge shows production boards with order status, milestone photos and team notifications.",
      ],
      [
        "Closeout",
        "Keep the signed agreement as the reference for what was sold. Ask how your billing team would access that version.",
        "CoreBridge describes turning an approved estimate into an invoice with customer and line item details carried over.",
      ],
    ],
    exercise: "Release just one of two signs",
    steps: [
      "Quote a building sign and a freestanding panel for the same property. Include one shared delivery charge.",
      "Put the panel on hold before approval. Ask each rep to release only the building sign and explain what happens to delivery.",
      "Give the work instructions to fabrication and the billing details to accounting. Ask each person to name the item and amount that can proceed.",
    ],
    decision:
      "Check for two expensive mistakes. The held panel should stay off the active work order, and the delivery charge should appear only once across the work you actually bill.",
    related: [
      "/guides/production-handoff",
      "/solutions/sign-proposal-software",
      "/guides/sign-quote-scope",
      "/solutions/signflow-vs-cyrious-control",
    ],
  },
  {
    slug: "signflow-vs-signtracker",
    brand: "SignTracker",
    focus: "Field work and job tracking",
    description:
      "Compare SignTracker and SignFlow for sign project management. Use a missed site measurement to test task ownership, survey photos and the next crew visit.",
    recommendation:
      "Start with SignTracker if the daily question is who owns each open task. Start with SignFlow if crews keep returning to a site because sales and design are working from photos of different entrances.",
    source:
      "https://support.sign-tracker.com/hc/en-us/articles/46723978085915-What-is-SignTracker",
    rows: [
      [
        "Work intake",
        "Start with a customer project or convert a reviewed opportunity. Identify the site and each sign location before the visit.",
        "SignTracker describes tracking a job from intake through completion and assigning tasks to teammates.",
      ],
      [
        "Field evidence",
        "Keep several views of one wall together. Record the reference measurement against the wall the designer will use.",
        "SignTracker lists shared storage for artwork, proofs and other customer files.",
      ],
      [
        "Follow-up",
        "Keep the unmeasured concept visual only. Confirm the missing dimension and reference line before giving an exact size or firm quote.",
        "SignTracker describes team and customer collaboration alongside task management and estimating.",
      ],
    ],
    exercise: "Send a second crew to the right door",
    steps: [
      "Load photos of two nearly identical entrances. Supply a measured span for the east entrance only.",
      "Ask the project manager to assign a return visit for the west side. Change the available crew before the visit.",
      "Have the replacement installer find the correct photo without calling the office, then ask design which sign still needs a field check.",
    ],
    decision:
      "Time how long it takes the new installer to identify the door, the missing measurement and the person expecting it. Record any details that had to travel by text.",
    related: [
      "/solutions/sign-site-survey",
      "/tools/site-survey-checklist",
      "/guides/storefront-photos",
      "/solutions/signflow-vs-vuely",
    ],
  },
  {
    slug: "signflow-vs-signagent",
    brand: "SignAgent",
    focus: "Wayfinding and sign assets",
    description:
      "Compare SignAgent and SignFlow for wayfinding and storefront work. Test a room change, a new entrance sign and the records a facilities team will need.",
    recommendation:
      "Evaluate SignAgent first for a campus sign inventory that facilities will maintain for years. Try SignFlow first for a storefront or entrance project where the buyer needs a visual, a price and a signed scope.",
    source: "https://signagent.com/",
    rows: [
      [
        "Unit of work",
        "A customer project contains specific sign locations. Several survey photos can describe a single entrance sign.",
        "SignAgent organizes sign information across a wayfinding program, from design through ongoing asset management.",
      ],
      [
        "Field visit",
        "Collect the site photos and reference measurements needed to review an entrance concept with the buyer.",
        "SignAgent describes a mobile app for sign surveys, installation and punch lists.",
      ],
      [
        "After approval",
        "The signed proposal preserves the agreed design and scope. A later change to the agreement requires a new version.",
        "SignAgent describes ongoing management of installed signs and design standards by the facility.",
      ],
    ],
    exercise: "Rename a clinic after installation",
    steps: [
      "Bring a room schedule with two door signs, a lobby directory and one exterior entrance sign. Give each item a stable ID.",
      "Rename one clinic. Ask how facilities would find every directional reference to the old name, including the listing in the lobby.",
      "Have the shop price a new entrance face. Ask what preserves the original approved scope when the facility updates its live records.",
    ],
    decision:
      "Ask the facilities manager and the estimator to retrieve the records they need six months later. One needs today’s sign inventory. The other needs the exact replacement the client bought.",
    related: [
      "/guides/room-sign-schedule",
      "/guides/mixed-use-wayfinding",
      "/guides/multisite-sign-rollout",
      "/solutions/signflow-vs-signtracker",
    ],
  },
  {
    slug: "signflow-vs-cyrious-control",
    brand: "Cyrious Control",
    focus: "Sign estimating and job costs",
    description:
      "Compare SignFlow and Cyrious Control for sign estimating. Test how pricing methods, material requirements and a change in lift access affect a panel quote.",
    recommendation:
      "Start with Cyrious Control if estimators need shared pricing formulas and bills of materials. Try SignFlow first if quote revisions usually start with a site condition or a different design chosen by the customer.",
    source: "https://www.cyrious.com/products/control/",
    rows: [
      [
        "Pricing basis",
        "Review sign dimensions, quantity and material against the selected design. Keep unverified measurements at the budget stage.",
        "Control lists area, cost-plus, table-based and custom pricing methods.",
      ],
      [
        "Cost review",
        "Check the survey for mounting conditions and access. Separate the cost of a shared trip from work on each sign.",
        "Control describes selecting materials and equipment, viewing estimated margin and generating a bill of materials.",
      ],
      [
        "Release",
        "A changed scope or price requires a fresh proposal version with both seller and client signatures.",
        "Control describes creating work orders from estimates with materials, equipment and production notes.",
      ],
    ],
    exercise: "Reprice a panel without changing its area",
    steps: [
      "Price two identical 4 × 8 ft panels. Both use the same stock and initially share a single lift rental.",
      "Move one installation to a separate day. Ask each estimator to show the extra trip and rental while keeping the total face area at 64 sq ft.",
      "Check which cost changed, what the client will see and which price the shop can use after the revision.",
    ],
    decision:
      "Give the same inputs to a second estimator. Compare the two totals line by line. The extra visit should be easy to explain without changing the amount of panel stock.",
    related: [
      "/solutions/sign-estimating-software",
      "/tools/sign-area-calculator",
      "/guides/sign-installation-estimate",
      "/solutions/signflow-vs-shopvox",
    ],
  },
];

export const comparisons = vendors.map((vendor) => ({
  ...vendor,
  title: `SignFlow vs ${vendor.brand}`,
}));
export const comparisonPages = [comparisonHub, ...comparisons];
