export type Article = {
  slug: string;
  title: string;
  description: string;
  intro: string;
  sections: { heading: string; body: string[]; bullets?: string[] }[];
  related: string[];
};

export const solutions: Article[] = [
  {
    slug: "sign-shop-software",
    title: "Sign shop software for the work before production",
    description:
      "See how a sign shop can connect leads, survey photos, mockups, estimates and approvals without losing track of which sign the customer chose.",
    intro:
      "A bakery wants letters above the door and hours on the glass. The customer thinks of this as one job. Your estimator needs two sets of dimensions, two material lists and a clear answer about which pieces to price.",
    sections: [
      {
        heading: "Start with the request you actually have",
        body: [
          "For a referral or a walk-in, use New Project in SignFlow. If the job started with an opportunity, review the evidence before creating a project from it. Either way, identify the customer, the installation address and the specific signs involved.",
          "Give each sign a name people can use on a call. “Front wall letters” and “entrance door hours” still make sense after someone adds six more photos.",
        ],
      },
      {
        heading: "Follow one change through the job",
        body: [
          "Suppose the bakery drops the door hours. Keep the original survey photos, then check every place the door graphics could still appear.",
        ],
        bullets: [
          "Design should show the selected wall lettering on the correct storefront.",
          "Estimating should remove the vinyl and its labor, then check any shared trip charge.",
          "Sales should confirm that the proposal describes the wall sign alone.",
        ],
      },
      {
        heading: "Give the shop a clear place to start",
        body: [
          "Before handing off, ask someone who missed the sales call to identify the approved design and scope. If they have to choose between two email attachments, resolve that ambiguity while the job is still with sales.",
        ],
      },
    ],
    related: [
      "/solutions/sign-business-leads",
      "/solutions/sign-site-survey",
      "/solutions/sign-proposal-software",
      "/guides/production-handoff",
    ],
  },
  {
    slug: "sign-business-leads",
    title: "Sign business leads from local storefront projects",
    description:
      "Use SignFlow to investigate local build-outs, match the right tenant and decide which potential sign jobs deserve a closer look.",
    intro:
      "A restaurant build-out gives your sales team a reason to investigate a storefront. The application alone leaves two important questions open. Does the tenant need a sign, and has anyone already won that work?",
    sections: [
      {
        heading: "Read the work description before the score",
        body: [
          "In SignFlow, start with an opportunity and check its source. A new dining room and service counter suggest a different project from a repair to the same building’s plumbing. Look for evidence of a specific business taking occupied space.",
          "Use the original application date to judge timing. A record added to a portal today can describe work that started months ago.",
        ],
      },
      {
        heading: "Check the exact storefront",
        body: [
          "Use a shopping center with several tenants as a test. Before moving a lead forward, see whether a teammate can answer these questions from the same evidence.",
        ],
        bullets: [
          "Which building, suite and tenant does the application name?",
          "Does any pending or issued sign record describe that same space?",
          "Who filed the application, and what role does the source actually give them?",
        ],
      },
      {
        heading: "Choose a next step for the lead",
        body: [
          "If two suites are still possible, keep the lead under review. A matching sign application can change its priority without telling you who won the job. When you have a real project to pursue, create it deliberately. Check contact permissions and any do-not-contact restrictions separately.",
        ],
      },
    ],
    related: [
      "/guides/permit-signals",
      "/guides/verify-tenant-suite",
      "/solutions/sign-shop-software",
    ],
  },
  {
    slug: "sign-site-survey",
    title: "Site survey software for sign shops",
    description:
      "Organize storefront photos, measurements and access notes by sign location so designers and estimators can use the same field evidence.",
    intro:
      "The crew comes back with a dozen clear photos and one measurement of 12 feet. Your designer still has to call back. Was that the width of the sign band, the entrance or the whole bay?",
    sections: [
      {
        heading: "Give each measurement a home",
        body: [
          "Use the sign locations in a SignFlow project to separate the front elevation from a side entrance or a freestanding panel. A wide shot, detail and side view of one wall all belong to the same location.",
          "Record where a dimension starts and ends. “12 ft between the inside edges of the two brick piers above the entry” gives a designer two points to find in the image.",
        ],
      },
      {
        heading: "Review what each person needs",
        body: [
          "Open the survey while the field team is still available. Ask each person to identify the first detail that would keep them from doing their part.",
        ],
        bullets: [
          "The designer needs a clear face view and identifiable reference points.",
          "The estimator needs the size, quantity and known constraints on site access.",
          "The project lead needs a list of missing details and someone to confirm each one.",
        ],
      },
      {
        heading: "Keep a useful photo even when scale is missing",
        body: [
          "A photo can still support a visual discussion about placement. Keep the concept visual only until you can match a verified measurement to a reference line on that surface. Leave exact dimensions and firm pricing open.",
        ],
      },
    ],
    related: [
      "/guides/storefront-survey",
      "/guides/storefront-photos",
      "/guides/reference-measurements",
      "/tools/site-survey-checklist",
    ],
  },
  {
    slug: "sign-mockup-software",
    title: "Sign mockup software for real storefront photos",
    description:
      "Compare sign concepts on the same storefront photo, check artwork and scale, and show clients which details still need field verification.",
    intro:
      "A customer wants to see whether a round emblem will fit beside the shop name. Showing both arrangements on the same photo lets them judge the space around the letters without guessing what changed between views.",
    sections: [
      {
        heading: "Set up one reliable view",
        body: [
          "Start with the survey photo for the right sign in SignFlow. Keep an original for comparison. If you clean up old lettering, check the resulting wall against the original before positioning artwork.",
        ],
        bullets: [
          "Compare window frames, masonry seams and the edge of the canopy.",
          "Check the logo outline and the spacing between letters against the supplied art.",
          "Confirm that the reference line follows a measured span on the sign surface.",
        ],
      },
      {
        heading: "Make the design choice easy to see",
        body: [
          "Keep the camera angle, crop and wall position fixed. For the first comparison, move just the emblem. Once the customer picks an arrangement, compare finishes or lighting using that layout.",
          "If adding the emblem makes the lettering smaller, call out that tradeoff. A close crop can make either option look large enough.",
        ],
      },
      {
        heading: "Explain what the image can support",
        body: [
          "Without a verified dimension and matching reference line, label the mockup “Visual only.” Use it to discuss layout and color. Confirm measurements separately before giving exact sizes or a firm quote.",
        ],
      },
    ],
    related: [
      "/guides/present-sign-mockups",
      "/guides/reference-measurements",
      "/guides/storefront-photos",
      "/solutions/sign-estimating-software",
    ],
  },
  {
    slug: "sign-estimating-software",
    title: "Sign estimating software for custom storefront work",
    description:
      "Build a sign estimate around the selected design, measured quantities and shop rates. Check shared costs and flag open items before quoting.",
    intro:
      "Two identical panels can have different installed prices. One fits an existing frame. The other requires a separate visit to confirm the opening. Start with what changes the work, even when the artwork looks the same.",
    sections: [
      {
        heading: "Match the estimate to a specific concept",
        body: [
          "In SignFlow, compare the project’s selected mockup with the survey before reviewing the budget. Check which sign, size, material and quantity you’re pricing. Keep a concept without confirmed scale at the budget stage.",
          "For rectangular panels, a width and height give you face area. A sheet layout, the number of printed faces and your supplier’s minimum order determine how much stock you need to buy.",
        ],
      },
      {
        heading: "Look for shared costs",
        body: [
          "For a storefront with a wall panel and window graphics, work out what happens if the buyer orders only one item.",
        ],
        bullets: [
          "Assign the panel stock and finishing time to the panel.",
          "Assign cutting, weeding and application time to the vinyl.",
          "Count a shared trip once and explain how a separate visit changes the price.",
        ],
      },
      {
        heading: "Review the budget before quoting",
        body: [
          "Check unit prices against your shop’s current rates. Identify any amount that depends on an unanswered question, such as whether the existing frame can stay. Give the customer a clear condition for confirming the final price.",
        ],
      },
    ],
    related: [
      "/guides/estimate-sign-costs",
      "/guides/sign-quote-scope",
      "/tools/sign-area-calculator",
      "/solutions/sign-proposal-software",
    ],
  },
  {
    slug: "sign-proposal-software",
    title: "Sign proposal software for design and price approval",
    description:
      "Present the storefront design, quoted scope and price together. Keep seller and client signatures tied to the same proposal revision.",
    intro:
      "A customer replies “Looks good” to a picture of a new fascia sign. Before anyone orders materials, your team still needs to agree on the finish, the installed price and what happens to the old sign.",
    sections: [
      {
        heading: "Build the proposal around the chosen sign",
        body: [
          "In SignFlow, review the selected concept alongside the price and proposal details. Use a location name the customer knows, such as “west entrance above the double doors.” Make the included work easy to match to the picture.",
        ],
        bullets: [
          "Identify the version of the artwork and the agreed dimensions.",
          "Spell out whether removal, disposal and surface repair are included.",
          "Check that optional work stays out of the total until selected.",
        ],
      },
      {
        heading: "Keep both signatures on the same version",
        body: [
          "The authorized seller signs first. The authorized client reviews and signs that same proposal. A design preference, a verbal go-ahead or one signature leaves the approval incomplete.",
          "If the buyer changes the finish after the seller signs, prepare a new version. Check the revised image, scope, price and terms together, then obtain both signatures again.",
        ],
      },
      {
        heading: "Make the handoff unambiguous",
        body: [
          "Use the signed version to identify the approved work. Keep earlier options out of the production instructions, even if one of them has a newer file date.",
        ],
      },
    ],
    related: [
      "/guides/sign-quote-scope",
      "/guides/proposal-revisions",
      "/guides/production-handoff",
      "/solutions/sign-mockup-software",
    ],
  },
];

export const guides: Article[] = [
  {
    slug: "permit-signals",
    title: "How to turn permit signals into qualified sign opportunities",
    description:
      "Review a commercial renovation application, check the tenant and timing, and decide whether a possible sign project is worth pursuing.",
    intro:
      "Two records land on your desk today. One describes a café moving into a former office. The other covers a roof repair over an existing café. The first deserves a closer look because the use of the space is changing.",
    sections: [
      {
        heading: "Start with the original filing",
        body: [
          "Open the source application and read the scope. Look for a named tenant, a unit and work tied to a new storefront. A shell building with no tenant identified gives you little to act on.",
          "Record the application date separately from the issue date and the day you found it. If you’re reviewing the last 30 days of applications, a newly issued permit filed last spring falls outside that window.",
        ],
      },
      {
        heading: "Run a separate search for sign work",
        body: [
          "Search pending applications as well as issued records. Compare the building, unit, business name and proposed work. A shopping center’s shared monument sign can appear at the same street address as a tenant’s wall sign.",
        ],
        bullets: [
          "Save the source link, record number and date you checked it.",
          "Note which record types, dates and locations the search covered.",
          "Mark missing or unavailable sources so the next reviewer knows what remains unchecked.",
        ],
      },
      {
        heading: "Decide what the evidence supports",
        body: [
          "A matching sign filing may lower the priority of a lead. It leaves the supplier decision open. If nothing matches, report only that you found no match in the records checked.",
          "Verify whether the tenant plans new signage and which local requirements apply. If the filing names an architect, preserve that role. Find out who handles sign purchases and check outreach permissions before contacting anyone.",
        ],
      },
    ],
    related: [
      "/guides/verify-tenant-suite",
      "/solutions/sign-business-leads",
      "/guides/storefront-survey",
      "/guides/sign-permit-review",
    ],
  },
  {
    slug: "storefront-survey",
    title: "What every storefront survey needs before design starts",
    description:
      "Use this field sequence to capture a storefront, document a reliable measurement and flag missing details before sending photos to design.",
    intro:
      "Picture the first five minutes back at the shop. A designer opens the survey and needs to find the right bay, locate the sign band and tell how wide it is. Plan the visit around those three questions.",
    sections: [
      {
        heading: "Walk the frontage with the customer",
        body: [
          "Confirm the suite and ask which surfaces are part of the request. At a corner store, the customer may call the parking lot entrance the front even though the street address faces another wall.",
          "Name the elevations by a stable landmark or direction. Use the same names on your sketch, photos and estimate.",
        ],
      },
      {
        heading: "Capture a set for each sign location",
        body: [
          "From an authorized vantage point, collect enough context to identify the location and enough detail to start a design. Keep the original photos available for review.",
        ],
        bullets: [
          "Take a wide photo that shows the entrance and the neighboring bays.",
          "Frame the full sign band with both ends visible in a straight-on view.",
          "Record a measured span, its units and the two points that define it.",
          "Note visible obstructions, access hours and anything you could not inspect.",
        ],
      },
      {
        heading: "Run a handoff check before leaving",
        body: [
          "Open the face view and trace the measured span with your finger. If an awning hides one endpoint, take another photo or choose a different measured span on the same surface.",
          "List outstanding questions with the person who can settle them. A designer can explore color and layout while a dimension is pending, provided the concept stays visual only.",
        ],
      },
    ],
    related: [
      "/tools/site-survey-checklist",
      "/guides/storefront-photos",
      "/guides/reference-measurements",
      "/solutions/sign-site-survey",
    ],
  },
  {
    slug: "present-sign-mockups",
    title: "How to lead a storefront sign mockup review",
    description:
      "Run a storefront proof review that separates design preferences from price approval. Show comparable options and record the next decision.",
    intro:
      "When a customer says “make it bigger,” they might mean the entire sign, the shop name or just the hours on the door. A useful proof review helps them point to the exact change before anyone redraws the sign.",
    sections: [
      {
        heading: "Open with the view the customer recognizes",
        body: [
          "Show the original storefront first. Ask the customer to confirm the entrance and the surface you’re using. Then show the concept at the same crop, with enough of the storefront in view to judge the space around it.",
          "If the survey lacks a verified reference dimension and line, mark the concept “Visual only.” Tell the customer which measurements are still needed before you can confirm size and price.",
        ],
      },
      {
        heading: "Give each option one job",
        body: [
          "For a shop with a long name, compare a single line with a stacked layout. Keep the typeface, colors and background consistent. Ask which version makes the name easier to pick out from the parking lot.",
        ],
        bullets: [
          "Use a short label for each version so feedback has a clear target.",
          "Show any change in scope or cost beside the option that causes it.",
          "Write down what the customer wants to keep as well as what should change.",
        ],
      },
      {
        heading: "Close with a decision someone can act on",
        body: [
          "A useful recap might read, “Keep the stacked name from B. Remove the tagline. Sales will confirm the revised price before sending a proposal.” That gives design a clear instruction and leaves the commercial decision with the buyer.",
        ],
      },
    ],
    related: [
      "/solutions/sign-mockup-software",
      "/guides/sign-quote-scope",
      "/guides/proposal-revisions",
      "/guides/ai-sign-proof-review",
    ],
  },
  {
    slug: "verify-tenant-suite",
    title: "How to match a permit to the right storefront suite",
    description:
      "Sort out shared addresses, conflicting unit numbers and former tenants before linking a renovation record to a potential sign customer.",
    intro:
      "A build-out lists Suite 210. A sign application at the same shopping center names Unit 201. A map drops both pins on the leasing office. Before merging the records, check what each source actually identifies.",
    sections: [
      {
        heading: "Keep the address as filed",
        body: [
          "Copy the complete address from each original document into separate notes. Preserve building letters, fractions and suite numbers. An address ending in ½ can belong to a different entrance.",
          "Use a second field for alternate spellings such as “Ste” and “Suite.” This helps you search without losing the original distinction between Building B and Unit B.",
        ],
      },
      {
        heading: "Read across three sources",
        body: [
          "For the Suite 210 example, look for a document that independently connects the tenant with a physical bay. A directory that repeats the original permit adds no new confirmation.",
        ],
        bullets: [
          "Read the project description and any publicly accessible site plan on the application.",
          "Check whether a current leasing plan locates the unit in the same building.",
          "Compare the tenant’s own location listing and opening information with the filing date.",
        ],
      },
      {
        heading: "Write down the conflict",
        body: [
          "An older directory might show who occupied Suite 210 last year. Keep the date and source with that note. If no reliable record ties 201 to 210, keep the two filings separate and ask for confirmation of the intended storefront before planning a visit.",
        ],
      },
    ],
    related: [
      "/solutions/sign-business-leads",
      "/guides/permit-signals",
      "/guides/storefront-survey",
      "/guides/tenant-panel-replacement",
    ],
  },
  {
    slug: "storefront-photos",
    title: "How to photograph a storefront for a sign mockup",
    description:
      "Capture a wide view, a clear sign face and useful detail shots. Learn how to label the photos so a designer can find the right wall.",
    intro:
      "A close-up of the old sign shows the finish beautifully. It also cuts off both ends of the fascia. Take a short sequence that lets the designer move from the street view to the exact spot where the new sign belongs.",
    sections: [
      {
        heading: "Start wide and move in",
        body: [
          "Confirm permission to photograph the site. Work from accessible areas and keep people, license plates and private information out of the frame. If a view is unavailable, record the gap.",
        ],
        bullets: [
          "For context, include the full bay, entry and an edge of each adjacent storefront.",
          "For layout, face the wall as squarely as possible and leave room around the sign band.",
          "For depth, take an angle view that shows the projection of awnings, trim or columns.",
          "For detail, photograph the visible seams and fixtures that a new layout must account for.",
        ],
      },
      {
        heading: "Check the photo at full size",
        body: [
          "Zoom in on each end of the measured span. Watch for glare across glazing, a tree covering the edge of a panel or a light fixture that disappears into shadow. A small change of viewpoint may reveal the missing detail.",
        ],
      },
      {
        heading: "Send a set the designer can navigate",
        body: [
          "Group files by location and purpose. Names such as west-entry-wide, west-entry-face and west-entry-trim keep the set together. Identify the photo that carries the reference measurement and keep any annotated copy alongside the original.",
        ],
      },
    ],
    related: [
      "/guides/reference-measurements",
      "/guides/storefront-survey",
      "/solutions/sign-mockup-software",
      "/guides/remote-sign-estimate",
    ],
  },
  {
    slug: "reference-measurements",
    title: "How to set a reference measurement for a sign mockup",
    description:
      "Choose two visible points on the sign surface, match the field dimension to the photo and catch common scale errors before quoting.",
    intro:
      "The entry door sits several feet behind the wall that will carry the sign. Even if you know the exact door width, using it to scale the wall in the photo can give the designer a misleading result.",
    sections: [
      {
        heading: "Find a span on the sign surface",
        body: [
          "Look for two distinct points on the same flat surface as the proposed sign. Two panel seams on the fascia can work if a field measurement connects those exact seams. Avoid guessing from a typical brick size or the width of a nearby window.",
          "Keep the measurement, unit, location and source together. If a plan supplies the dimension, record its revision and confirm that it matches the current building.",
        ],
      },
      {
        heading: "Match the line to the field note",
        body: [
          "Suppose the survey says the opening measures 8 ft 6 in between the inside edges of the trim. A reference line drawn to the outside edges includes two extra pieces of trim.",
        ],
        bullets: [
          "Zoom in to confirm the same pair of edges at both ends of the line.",
          "If the editor expects inches, enter 102 for the 8 ft 6 in span.",
          "Check a second known dimension on the same plane if one is available.",
        ],
      },
      {
        heading: "Investigate a mismatch",
        body: [
          "If the second measurement disagrees, check the image angle, surface, units and endpoints before using the scale. An angled shot may need perspective correction or a new face view. Keep the image visual only until the discrepancy is resolved. Verify production dimensions independently.",
        ],
      },
    ],
    related: [
      "/guides/storefront-photos",
      "/solutions/sign-mockup-software",
      "/tools/sign-area-calculator",
    ],
  },
  {
    slug: "estimate-sign-costs",
    title: "How to estimate a custom sign from field dimensions",
    description:
      "Work through a two-panel sign estimate, convert inches to square feet and separate material quantities from labor and shared costs.",
    intro:
      "A store needs two matching single-sided panels. Both measure 96 by 30 inches. The customer wants a price for the pair and wants to know how much they would save by ordering just one.",
    sections: [
      {
        heading: "Calculate the finished area",
        body: [
          "Multiply 96 by 30 to get 2,880 square inches per panel. Divide by 144 to get 20 square feet. The pair has 40 square feet of finished face area. If both sides of each panel need graphics, the print area doubles while the panel count stays at two.",
          "Sketch the pieces on the stock size your supplier sells. Check cut allowances, print direction and usable offcuts before ordering. Keep this material calculation separate from any local rules for measuring sign area.",
        ],
      },
      {
        heading: "Build the estimate in working units",
        body: [
          "Use your own supplier quotes and shop rates. Write the unit beside every quantity so someone reviewing the estimate can follow each calculation.",
        ],
        bullets: [
          "List substrate by sheet or cut piece and graphics by printed face.",
          "Allow for setup once, then count cutting and finishing time per panel.",
          "Separate delivery, site time and any outside services from fabrication.",
          "Flag any allowance that still needs a vendor price or site confirmation.",
        ],
      },
      {
        heading: "Recalculate the one-panel option",
        body: [
          "Removing one panel saves a piece of substrate and some finishing time. It may leave the same setup, supplier minimum and delivery trip. Show those items when explaining why the one-panel price can exceed half the original total.",
        ],
      },
    ],
    related: [
      "/tools/sign-area-calculator",
      "/solutions/sign-estimating-software",
      "/guides/sign-quote-scope",
      "/guides/sign-installation-estimate",
    ],
  },
  {
    slug: "sign-quote-scope",
    title: "What to include in a storefront sign quote",
    description:
      "Write a clear scope for a replacement sign. Separate fabrication and installation from removal, wall repairs, optional work and open costs.",
    intro:
      "“Replace the sign above the entrance” can mean a new face in an existing cabinet or a completely new cabinet. Those two jobs have different material lists, labor requirements and open questions.",
    sections: [
      {
        heading: "Write one sentence the crew can check",
        body: [
          "For a face replacement, a sample scope reads, “Supply and install one printed face in the existing cabinet above the south entrance. Remove and dispose of the old face. Retain the cabinet.” Add the approved artwork revision, material, finish and verified dimensions.",
        ],
      },
      {
        heading: "Name the work around the sign",
        body: [
          "Walk through the order with the buyer. Give each item an owner and identify whether its cost is included, excluded, optional or still pending.",
        ],
        bullets: [
          "Who confirms the cabinet condition and the actual face size?",
          "Who arranges property access and confirms any required approvals?",
          "Does removal include disposal, surface preparation or repainting?",
          "Which additional costs would a second site visit introduce?",
        ],
      },
      {
        heading: "Separate the base price from choices",
        body: [
          "If the customer also wants matching door graphics, list them as an option with a separate amount. Make sure the displayed total reflects only the selected work.",
          "When the cabinet condition is unknown, explain what needs inspection before you can offer a firm price. Record how long the quote remains valid and which changes would require a new version.",
        ],
      },
    ],
    related: [
      "/guides/estimate-sign-costs",
      "/solutions/sign-proposal-software",
      "/guides/proposal-revisions",
      "/guides/sign-proposal-template",
    ],
  },
  {
    slug: "proposal-revisions",
    title: "How to revise a sign proposal after sending it",
    description:
      "Handle a design or price change after sending a proposal. Compare versions, update the affected work and collect both signatures again.",
    intro:
      "The seller has signed a proposal for white channel letters. Before signing, the client requests a bronze finish at the same price. The total stays put, but the approved appearance and the materials the shop will order have changed.",
    sections: [
      {
        heading: "Preserve the sent version",
        body: [
          "Keep the original proposal intact. Create a new revision and summarize the request in plain language. For this job, identify which parts turn bronze and whether the returns and trim keep their original color.",
        ],
      },
      {
        heading: "Check the change in every view",
        body: [
          "Read the new proposal as a buyer would. A corrected image beside an old materials description still leaves two possible instructions for the shop.",
        ],
        bullets: [
          "Compare the mockup, detail view and finish specification.",
          "Confirm supplier availability and review any effect on cost or timing.",
          "Check quantities, options, total and terms against the revised quote.",
          "Identify the earlier version that this proposal replaces.",
        ],
      },
      {
        heading: "Collect fresh approvals",
        body: [
          "Changes to the concept, content, price or terms require fresh signatures in SignFlow. Have the authorized seller sign the revised version first, then send that same version to the authorized client. Keep production on hold until both have signed and the shop’s release checks are complete.",
          "If the original agreement was already signed by both parties, preserve it and follow the agreed change process before releasing revised work.",
        ],
      },
    ],
    related: [
      "/guides/present-sign-mockups",
      "/solutions/sign-proposal-software",
      "/guides/production-handoff",
    ],
  },
  {
    slug: "production-handoff",
    title: "A sign production handoff checklist for sales teams",
    description:
      "Prepare a signed sign project for production with the approved artwork, verified dimensions, scope, field notes and a final revision check.",
    intro:
      "The client signed off on a narrow wall sign and declined a matching window decal. The newest file in the art folder still shows both. What should the production lead use to decide what to make?",
    sections: [
      {
        heading: "Start with the signed scope",
        body: [
          "Find the proposal version signed by both the authorized seller and client. Match its concept, quote and artwork revision to the work being released. List the wall sign as one item and flag the declined decal so nobody includes it by accident.",
        ],
      },
      {
        heading: "Assemble one set of instructions per sign",
        body: [
          "Give the production lead a short list of files and decisions. Use the same sign name on the drawing, survey and work order.",
        ],
        bullets: [
          "Include a site overview and a labeled photo of the correct elevation.",
          "Link to the approved artwork and identify the production file separately.",
          "Provide verified dimensions, units, quantity, materials and finish references.",
          "Note access arrangements and the status of any outstanding approvals.",
          "Assign each unresolved question to someone who can clear it before release.",
        ],
      },
      {
        heading: "Ask for a readback",
        body: [
          "Have the shop lead name the sign, quantity, location and finish using only the handoff. If they pick the decal or find two different widths, stop and resolve the conflict at its source.",
          "Preserve any handoff already issued. If a correction changes what the customer approved, complete the revision and approval process before issuing a replacement package.",
        ],
      },
    ],
    related: [
      "/guides/proposal-revisions",
      "/guides/sign-quote-scope",
      "/solutions/sign-shop-software",
      "/guides/multisite-sign-rollout",
    ],
  },
  {
    slug: "ai-sign-proof-review",
    title: "How to check an AI sign mockup before showing a client",
    description:
      "Compare a generated storefront proof with the original photo and logo. Spot changes to the building, artwork, scale and lighting before review.",
    intro:
      "The rendering looks polished. Then someone notices that the AI removed a window mullion and straightened a curved wall. Give the reviewer three originals to work from before the proof reaches the client.",
    sections: [
      {
        heading: "Keep a reference set",
        body: [
          "Put the untouched photo, approved logo and field sketch beside the proposed image. Use only artwork and photos cleared for the service you’re testing. To compare a general image generator with a dedicated sign tool, give both the same job and record how long a usable correction takes.",
        ],
      },
      {
        heading: "Compare fixed details first",
        body: [
          "Check one part of the image at a time. A sales rep can flag mismatches even when a designer will make the corrections.",
        ],
        bullets: [
          "Trace the roofline, openings, awning edges and joints in the original photo.",
          "Read every letter of the name aloud, including punctuation. Check the shape of the logo’s open spaces.",
          "Compare sign placement with measured landmarks. In a night view, check that the letters stay in the same place.",
        ],
      },
      {
        heading: "Decide what to show",
        body: [
          "Reject a view that changes the storefront or identity. A live augmented reality preview may help discuss placement, but save a stable view for review. Keep unmeasured concepts visual only and confirm dimensions from field evidence.",
        ],
      },
    ],
    related: [
      "/guides/present-sign-mockups",
      "/guides/sign-shop-software-trial",
      "/guides/illuminated-sign-review",
      "/solutions/sign-mockup-software",
    ],
  },
  {
    slug: "sign-shop-software-trial",
    title: "How to test sign shop software with one sample job",
    description:
      "Try the same survey, estimating, proof and production handoff in competing sign shop tools before moving your team off desktop software.",
    intro:
      "Pick a completed job your team knows well. Remove customer details and replace confidential art with a design you own. Give every vendor the same request, including one late change and one missing measurement.",
    sections: [
      {
        heading: "Find the step worth replacing",
        body: [
          "Ask the field rep, estimator and production lead where they retype information or wait for a file. A missed field photo points to survey capture. Inconsistent material costs call for an estimating test. A missing purchase order belongs in a shop management or ERP review.",
        ],
      },
      {
        heading: "Stage a live comparison",
        body: [
          "Run the first half on a phone and the second at a desk. Let the staff who do the work drive the trial.",
        ],
        bullets: [
          "Ask a rep to capture two sign locations and flag the missing dimension. Check what an office user sees after a connection drops.",
          "Have the estimator reopen the job, change quantity and explain the resulting price.",
          "Send a revised proof to a test reviewer. Check which version they can approve.",
          "Ask production to export the files it needs and verify compatibility with its own print or cut workflow.",
        ],
      },
      {
        heading: "Put a cost on switching",
        body: [
          "Record training hours, migration work, required seats and export limitations alongside the subscription. Keep the old job history readable until the team can retrieve a past quote and its matching proof from the replacement.",
        ],
      },
    ],
    related: [
      "/guides/ai-sign-proof-review",
      "/guides/sign-quote-turnaround",
      "/guides/sign-design-rework",
      "/solutions/sign-shop-software",
    ],
  },
  {
    slug: "remote-sign-estimate",
    title: "How to prepare a remote sign estimate from customer photos",
    description:
      "Send a short photo request, check the measurement source and decide which parts of a remote sign estimate need an on-site survey.",
    intro:
      "A customer wants a budget for signs at three stores before approving travel. One has a recent survey, one has a photo and one has only a storefront address. The same estimate would hide three very different levels of uncertainty.",
    sections: [
      {
        heading: "Send a request the customer can answer",
        body: [
          "Ask for one folder per location. A sample request reads, “Please send a photo showing the entire entrance, another facing the sign band and any current drawings with dimensions. Mark the proposed location on a copy. Tell us when the photos were taken.”",
        ],
      },
      {
        heading: "Review the evidence by location",
        body: [
          "Use the strongest information available at each store and give the customer a specific next step.",
        ],
        bullets: [
          "For the surveyed store, match the dated drawing with the current storefront and confirm any changes.",
          "For the photo alone, discuss visual placement and list the span that needs verification.",
          "For the address alone, clarify the scope and arrange a survey before assigning dimensions.",
        ],
      },
      {
        heading: "Explain what could move the budget",
        body: [
          "Separate fabrication assumptions from access and installation allowances. If a customer asks for a single number, explain which parts remain open and what evidence would let you firm up each location. Never infer exact dimensions from a neighboring unit.",
        ],
      },
    ],
    related: [
      "/guides/storefront-photos",
      "/guides/reference-measurements",
      "/guides/sign-installation-estimate",
      "/tools/site-survey-checklist",
    ],
  },
  {
    slug: "sign-quote-turnaround",
    title: "Where sign quotes stall and how to measure the delay",
    description:
      "Track time from inquiry to quote, separate waiting from estimating work and compare win rates without counting open bids as losses.",
    intro:
      "A quote went out on Thursday after a Monday visit. The estimator spent 40 minutes on it. Before buying a faster calculator, find out what happened during the rest of those three days.",
    sections: [
      {
        heading: "Build a timeline for comparable bids",
        body: [
          "Choose one type of job, such as replacement faces. For each inquiry, note when the request arrived, when the survey was complete, when the estimate was ready and when the client received it. Use one time zone and a consistent definition of business hours.",
        ],
      },
      {
        heading: "Name the longest wait",
        body: [
          "Read the notes on slower jobs. Give each delay a cause your team can test on the next batch.",
        ],
        bullets: [
          "Missing site information suggests a field checklist or a clearer photo request.",
          "Repeated art changes call for one person to consolidate feedback.",
          "A price waiting on a supplier needs a named follow-up owner and a date.",
        ],
      },
      {
        heading: "Check speed and outcomes together",
        body: [
          "Suppose ten quotes produced four wins, four losses and two open decisions. The win rate among decided bids is four out of eight, or 50%. Show the two pending bids separately. Compare similar jobs after the change and check whether revisions rose. A faster reply alone cannot explain a sale.",
        ],
      },
    ],
    related: [
      "/guides/remote-sign-estimate",
      "/guides/sign-design-rework",
      "/guides/sign-shop-software-trial",
      "/solutions/sign-estimating-software",
    ],
  },
  {
    slug: "sign-design-rework",
    title: "How to measure the cost of sign design revisions",
    description:
      "Use a revision log to separate client changes from avoidable rework, estimate staff time and plan the next proof review.",
    intro:
      "The customer asks for a smaller logo. A second reviewer asks for the original size back. The designer fixes a misspelled street name at the same time. Calling that one revision hides three separate causes of work.",
    sections: [
      {
        heading: "Keep a change log beside the proof",
        body: [
          "For each request, record the proof version, who has decision authority, the requested change and the minutes spent by each role. Separate a new customer preference from a shop correction or a missing survey detail.",
        ],
      },
      {
        heading: "Add up the time that disappears",
        body: [
          "Consider one review round on a window graphic. Count the work beyond the design file itself.",
        ],
        bullets: [
          "Sales spends 15 minutes resolving conflicting feedback.",
          "Design spends 30 minutes revising the layout and exporting a proof.",
          "Estimating spends 15 minutes checking the new vinyl quantity.",
        ],
      },
      {
        heading: "Decide which delay to remove",
        body: [
          "That round used one staff hour. Apply each role’s internal hourly cost to its own share of the hour. Keep this calculation separate from what the customer owes under the agreed scope. For the next job, ask one reviewer to return a consolidated list against a single labeled proof, then compare the time spent.",
        ],
      },
    ],
    related: [
      "/guides/proposal-revisions",
      "/guides/present-sign-mockups",
      "/guides/sign-quote-turnaround",
      "/guides/sign-proposal-template",
    ],
  },
  {
    slug: "multisite-sign-rollout",
    title: "How to run a multi-site sign rollout with local exceptions",
    description:
      "Plan a pilot storefront, record local differences and keep brand approval, landlord review and production releases separate for each site.",
    intro:
      "A retailer approves a new logo for six stores. Five have flat sign bands. The sixth has an arched entrance and a landlord who limits sign placement. A single approval for the logo leaves important choices unresolved at every address.",
    sections: [
      {
        heading: "Choose a pilot that tests a real constraint",
        body: [
          "Pick a representative site with a confirmed survey and an available reviewer. Agree on the artwork, finish sample, spacing and photo views the brand team wants. Record which details can vary locally and who can authorize each variation.",
        ],
      },
      {
        heading: "Build a row for every sign at every site",
        body: [
          "A row for “Store 6, west arch” should let a project manager answer these questions without opening five other jobs.",
        ],
        bullets: [
          "Which artwork revision and measured drawing apply here?",
          "Who approved the local layout, and which property or agency reviews remain open?",
          "Which supplier and local crew have the current scope and target dates?",
          "What evidence will close the work, such as a matched photo and a resolved punch list?",
        ],
      },
      {
        heading: "Handle a change without resetting every store",
        body: [
          "If the arch requires a smaller lockup, identify the affected site, update that proof and request the necessary approvals. Keep other signed packages intact. Before ordering a shared batch, reconcile quantities against the sites actually cleared for release.",
        ],
      },
    ],
    related: [
      "/guides/landlord-sign-approval",
      "/guides/mixed-use-wayfinding",
      "/guides/tenant-panel-replacement",
      "/guides/production-handoff",
    ],
  },
  {
    slug: "landlord-sign-approval",
    title: "How to request landlord approval for a tenant sign",
    description:
      "Prepare a property review packet, highlight exceptions to the tenant sign criteria and record exactly which design the landlord approved.",
    intro:
      "A tenant sends a photo of a neighboring store and asks for the same lettering. The neighbor may have an older lease, a different frontage or an exception. Start with the current criteria for this particular space.",
    sections: [
      {
        heading: "Find the reviewer and the controlling documents",
        body: [
          "Ask the property contact for the sign criteria, any amendments, the approved submission method and the person authorized to respond. Put the date and document revision on your working copy. Confirm which elevation and tenant space each rule describes.",
        ],
      },
      {
        heading: "Make the packet easy to check",
        body: [
          "Pair a marked storefront photo with a drawing and a short list of decisions. Give an exception its own line so the reviewer can address it explicitly.",
        ],
        bullets: [
          "Identify the property, suite, sign location and drawing revision.",
          "Show overall size, placement, materials, finish and intended lighting.",
          "Compare each requested exception with the relevant criterion and provide an alternative that the tenant would accept.",
        ],
      },
      {
        heading: "Read the reply against the drawing",
        body: [
          "A note approving the logo color may leave the mounting location open. Ask for written clarification tied to the drawing revision. Track property approval, public permits and the client’s commercial acceptance separately, with a next step for each.",
        ],
      },
    ],
    related: [
      "/guides/sign-permit-review",
      "/guides/sign-area-for-permits",
      "/guides/multisite-sign-rollout",
      "/guides/sign-quote-scope",
    ],
  },
  {
    slug: "sign-permit-review",
    title: "How to organize a sign permit review and resubmission",
    description:
      "Build a site-specific sign permit file, track reviewer comments and check which drawings and costs change before resubmitting.",
    intro:
      "A reviewer asks for the tenant frontage. The plan shows a building width, the application shows a suite width and the proof shows a sign width. Sending all three files again leaves the reviewer with the same question.",
    sections: [
      {
        heading: "Confirm who reviews this site",
        body: [
          "Identify the authority for the exact parcel. Ask for the current application instructions and the requirements associated with this sign type and location. Save the official link and date checked. If the project spans jurisdictions, keep separate records.",
        ],
      },
      {
        heading: "Give every comment an answer",
        body: [
          "Copy each reviewer comment into a response log. For the frontage question, ask which boundaries the reviewer means before the designer changes the drawing.",
        ],
        bullets: [
          "Name a person to obtain the missing dimension and record the source.",
          "Identify the drawing sheet and revision where the answer appears.",
          "Check the application, site plan and sign schedule for conflicting dimensions.",
          "Keep the receipt, submission date and next review step with that revision.",
        ],
      },
      {
        heading: "Check the commercial consequences",
        body: [
          "If a change reduces the sign size, revisit artwork, fabrication quantities and the quoted scope. Separate revision costs from agency fees. Keep the original submission on file and wait for an explicit decision before recording approval.",
        ],
      },
    ],
    related: [
      "/guides/sign-area-for-permits",
      "/guides/landlord-sign-approval",
      "/guides/permit-signals",
      "/guides/proposal-revisions",
    ],
  },
  {
    slug: "sign-area-for-permits",
    title: "How to prepare a sign area worksheet for permit review",
    description:
      "Calculate the rectangle around a sign, document grouped lettering and confirm how the reviewing office treats separate logos and multiple faces.",
    intro:
      "A storefront has a wordmark, a separate emblem and a line of text below it. A customer asks how much sign area the design uses. The answer depends on the measurement method the reviewing office applies to that layout.",
    sections: [
      {
        heading: "Start with a drawing someone can reproduce",
        body: [
          "Mark the outer edges of the artwork on a measured elevation. A rectangle 12 ft wide by 3 ft high covers 36 square feet. Save the width and height alongside the result so a reviewer can check the arithmetic.",
        ],
      },
      {
        heading: "Show what a different method would change",
        body: [
          "Suppose the same layout fits into two separate rectangles of 8 ft by 3 ft and 2 ft by 2 ft. Their combined area is 28 square feet. The gap between them accounts for part of the difference. Ask the reviewing office which approach applies.",
        ],
        bullets: [
          "Label the boundary of each rectangle on the drawing.",
          "Identify each sign face and record which direction it faces.",
          "List existing signs that may affect the available allowance.",
          "Keep the applicable local definition and any written clarification with the worksheet.",
        ],
      },
      {
        heading: "Use the right number for the decision",
        body: [
          "A rectangle calculator can check the math. Confirm the applicable area rule before comparing the result with the site allowance. Estimate sheet purchases from a separate cutting layout that includes the actual material requirements.",
        ],
      },
    ],
    related: [
      "/tools/sign-area-calculator",
      "/guides/sign-permit-review",
      "/guides/estimate-sign-costs",
      "/guides/sign-letter-visibility",
    ],
  },
  {
    slug: "sign-installation-estimate",
    title: "How to estimate sign installation labor and site costs",
    description:
      "Break an installation estimate into crew hours, travel, equipment and outside services. Test the impact of a second visit before quoting.",
    intro:
      "A shopping center permits a short access window before the doors open. The job might take one visit, but the supplier has quoted equipment by the day. The estimator needs to know what another morning would add.",
    sections: [
      {
        heading: "Draw the visit on a timeline",
        body: [
          "Record travel, check-in, setup, on-site work and closeout separately. Ask the qualified installer to confirm the proposed crew and equipment. Note whether a subcontractor’s price already includes travel, equipment or disposal.",
        ],
      },
      {
        heading: "Keep hours and rental days separate",
        body: [
          "For a sample visit with two people on site for three hours, the labor entry is six person-hours. Equipment may have a different minimum billing period.",
        ],
        bullets: [
          "Apply the appropriate internal hourly cost to each person’s time.",
          "Check delivery, pickup, minimum rental and return terms against the supplier quote.",
          "List any required specialist services, approvals and site charges with a responsible party.",
          "Check whether another sign in the same order shares the visit.",
        ],
      },
      {
        heading: "Price the disruption explicitly",
        body: [
          "Run a second scenario in which the crew must return. Count repeated travel, check-in and any extra rental period. Present the access assumption to the customer and identify who will confirm the appointment before the shop commits.",
        ],
      },
    ],
    related: [
      "/guides/estimate-sign-costs",
      "/guides/freestanding-sign-bids",
      "/guides/channel-letter-quote",
      "/guides/sign-quote-scope",
    ],
  },
  {
    slug: "sign-letter-visibility",
    title: "How to review sign letter height at viewing distance",
    description:
      "Test a storefront wordmark from the places customers actually see it. Compare legibility, available sign width and the effect of a second line.",
    intro:
      "A wordmark fills the fascia beautifully in a close-up. Across the parking lot, the tagline disappears. Before making every letter larger, find out which message the customer needs people to recognize first.",
    sections: [
      {
        heading: "Choose the actual viewing positions",
        body: [
          "Ask the owner where a visitor first looks for the entrance and where they need to read the secondary message. Document the distance, sightline and obstructions from permitted stationary viewpoints. Keep a close detail and a wider context photo.",
        ],
      },
      {
        heading: "Try two layouts at the same scale",
        body: [
          "Use the approved typeface and compare the measured capital height with the full sign height. These numbers can differ substantially when a logo includes generous margins.",
        ],
        bullets: [
          "Place each option on the same verified storefront view and keep the crop constant.",
          "Ask someone unfamiliar with the business to read the name before seeing the close-up.",
          "Record which characters blend together and which details disappear against the background.",
        ],
      },
      {
        heading: "Treat the preview as a screening test",
        body: [
          "A zoomable phone image can overstate readability. If the choice depends on a few inches, arrange a full-size sample review at the intended distance. Check the permitted envelope separately. A shorter message may be easier to read within the same space.",
        ],
      },
    ],
    related: [
      "/guides/sign-area-for-permits",
      "/guides/present-sign-mockups",
      "/guides/channel-letter-quote",
    ],
  },
  {
    slug: "channel-letter-quote",
    title: "How to compare channel letter and dimensional letter quotes",
    description:
      "Request comparable prices for a storefront wordmark, account for a custom emblem and identify the extras behind an illuminated option.",
    intro:
      "A buyer asks for “raised metal letters” and sends a night photo of a backlit logo. The estimator prices solid cut letters while the buyer expects a halo. Start with two named options and a drawing that fixes their visible size.",
    sections: [
      {
        heading: "Define the appearance before comparing prices",
        body: [
          "Use the same wordmark, overall width and letter count for both options. Ask for a dimensional letter sample showing the proposed edge and finish, then request a separate channel letter proposal describing the illuminated effect. Identify any logo piece that requires its own fabrication quote.",
        ],
      },
      {
        heading: "Read the quotes line by line",
        body: [
          "A price per letter can be useful for a repeat design. For a new logo, ask each fabricator what that rate covers and where it changes.",
        ],
        bullets: [
          "Record material, depth, face, edge finish and quantity for each group of characters.",
          "Separate custom shapes, templates, packing and freight from the basic letter price.",
          "Identify who prices installation, lighting components, specialist work and site review.",
        ],
      },
      {
        heading: "Present the tradeoff in the buyer’s terms",
        body: [
          "Put the daytime appearance, intended night view and installed scope beside each option. If the halo depends on a wall finish that has yet to be sampled, keep the effect provisional and agree on a sample review before final approval.",
        ],
      },
    ],
    related: [
      "/guides/illuminated-sign-review",
      "/guides/sign-letter-visibility",
      "/guides/sign-installation-estimate",
      "/solutions/sign-estimating-software",
    ],
  },
  {
    slug: "illuminated-sign-review",
    title: "What to confirm before quoting an illuminated sign",
    description:
      "Compare halo and face lighting, plan a finish sample and request the documentation needed to review an electric sign proposal.",
    intro:
      "A customer approves a soft halo shown on a smooth white wall. The actual site has dark ribbed cladding. Before promising the effect, decide how the customer and fabricator will evaluate a representative sample.",
    sections: [
      {
        heading: "Describe the light the buyer wants",
        body: [
          "Mark which surfaces should glow on a copy of the artwork. A face-lit letter shows light through its face, while a halo design casts light onto the surrounding wall. Ask the fabricator to prepare a sample using a comparable background, finish and viewing distance.",
        ],
      },
      {
        heading: "Collect evidence for the specific assembly",
        body: [
          "Create a review list for the fabricator and qualified electrical contractor. Keep the visual decision separate from technical verification.",
        ],
        bullets: [
          "Confirm the exact product, intended setting and responsible supplier.",
          "Ask which listing or labeling documentation, including any requested UL information, applies to the finished assembly.",
          "Identify who confirms the available site services, installation scope and inspection requirements.",
          "Obtain written confirmation of any items left out of the supplier’s price.",
        ],
      },
      {
        heading: "Record the review result",
        body: [
          "Save the selected sample reference and note how the customer viewed it. Treat the night rendering as an illustration. If the wall finish changes, revisit the sample and any price impact before releasing the order.",
        ],
      },
    ],
    related: [
      "/guides/channel-letter-quote",
      "/guides/sign-permit-review",
      "/guides/digital-sign-scope",
      "/guides/production-handoff",
    ],
  },
  {
    slug: "freestanding-sign-bids",
    title: "How to compare bids for pylon and monument signs",
    description:
      "Build comparable scopes for freestanding signs. Separate cabinet, base, engineering, site work and installation responsibilities before selecting a bid.",
    intro:
      "One bid covers a cabinet delivered to the site. Another includes a new base, installation and removal of the existing structure. Both suppliers call their offer a monument sign. Put the scope on paper before comparing the totals.",
    sections: [
      {
        heading: "Define what stays and what changes",
        body: [
          "Ask for a labeled site photo and elevation. Mark the face, cabinet, supports, base and existing site features. For a tall pylon, identify the intended viewing position. For a low monument, record the finish and landscaping interfaces the property team expects.",
        ],
      },
      {
        heading: "Compare responsibilities by line item",
        body: [
          "Send all bidders the same list. Ask for an explicit inclusion, exclusion or allowance against every item.",
        ],
        bullets: [
          "Site verification and a qualified assessment of any proposed reuse.",
          "Site-specific engineering, required reviews and documentation.",
          "Fabrication, decorative finishes, tenant panels and future service access.",
          "Removal, freight, equipment, specialist services and site restoration.",
        ],
      },
      {
        heading: "Resolve unknowns before choosing",
        body: [
          "An existing base can look intact while its documentation is missing. Leave reuse pending until the responsible professional confirms suitability. Request separate prices for the known sign work and the alternative site scopes, then compare equivalent packages.",
        ],
      },
    ],
    related: [
      "/guides/tenant-panel-replacement",
      "/guides/sign-installation-estimate",
      "/guides/digital-sign-scope",
      "/guides/sign-quote-scope",
    ],
  },
  {
    slug: "tenant-panel-replacement",
    title: "How to quote a replacement tenant panel on a shared sign",
    description:
      "Identify the correct monument sign, face and tenant slot. Confirm panel details, approval responsibilities and future replacement needs.",
    intro:
      "A new tenant asks to replace the third panel from the top. The shopping center has two driveway signs with different tenant orders, and each sign has two faces. One vague instruction could send four different panels to print.",
    sections: [
      {
        heading: "Give each slot an address",
        body: [
          "Name the structure by entrance, identify the face by the direction it faces and count from a fixed point. “East drive, north face, slot three below header” is a usable reference. Mark the same slot on a wide photo and a detail.",
        ],
      },
      {
        heading: "Ask the property manager for a matching sample",
        body: [
          "Confirm the property’s design criteria and obtain the current panel specification. A visible opening alone may leave the actual panel size unknown.",
        ],
        bullets: [
          "Record which faces need replacement and whether their artwork differs.",
          "Check finished panel size, visible opening, material and finish with the supplier.",
          "Ask who removes the old insert and whether the owner needs it returned.",
          "Confirm the reviewer for tenant artwork and the reviewer for the shared structure.",
        ],
      },
      {
        heading: "Make the next turnover easier",
        body: [
          "Deliver a labeled drawing, approved color reference and final panel count. Preserve a blank layout showing margins and slot labels separately from this tenant’s artwork so the next change starts from the correct structure.",
        ],
      },
    ],
    related: [
      "/guides/freestanding-sign-bids",
      "/guides/landlord-sign-approval",
      "/guides/verify-tenant-suite",
      "/guides/vinyl-or-screen-printing",
    ],
  },
  {
    slug: "vinyl-or-screen-printing",
    title: "Screen printing or cut vinyl for a batch of signs?",
    description:
      "Compare setup, labor and repeat quantities on a panel order. Learn when a low unit price hides extra work for changing names or artwork.",
    intro:
      "A contractor needs 60 jobsite panels. The logo stays the same, but the phase name changes every ten panels. Before treating it as one print run, separate the artwork that repeats from the copy that varies.",
    sections: [
      {
        heading: "Price the actual versions",
        body: [
          "Ask for a screen printing quote that identifies setup by color and design. For cut vinyl, time a representative sample including cutting, weeding, transfer and application. Compare the same panel specification in both options, including any aluminum composite material, finish and usable sheet size.",
        ],
      },
      {
        heading: "Run a simple break-even check",
        body: [
          "Consider illustrative costs for a single unchanged design, with identical panel stock excluded from both totals.",
        ],
        bullets: [
          "Screen printing has $120 in setup and $3 per panel.",
          "Cut vinyl has $20 in setup and $8 per panel.",
          "At 20 panels, both methods cost $180. Above that quantity the sample screen cost grows more slowly.",
        ],
      },
      {
        heading: "Recalculate for changing copy",
        body: [
          "If six separate versions each need new setup, the single-design comparison no longer fits. Ask for a third price with a common printed background and variable vinyl labels. Compare supplier guidance for the intended exposure and request an approved color sample before committing to the batch.",
        ],
      },
    ],
    related: [
      "/guides/estimate-sign-costs",
      "/guides/tenant-panel-replacement",
      "/guides/sign-shop-software-trial",
      "/solutions/sign-estimating-software",
    ],
  },
  {
    slug: "digital-sign-scope",
    title: "What belongs in a digital sign quote?",
    description:
      "Scope an indoor display or outdoor electronic message center by separating hardware, content, recurring fees and day-to-day support.",
    intro:
      "A property owner asks for a digital directory. The hardware quote looks complete until the owner asks who will update tenant names, provide the connection and fix a blank screen on a weekend.",
    sections: [
      {
        heading: "Write a one-day operating scenario",
        body: [
          "Describe what the display should show at opening, during normal business and after closing. Identify the person who approves messages and the person who publishes them. Ask the vendor to demonstrate one real content change using cleared sample text.",
        ],
      },
      {
        heading: "Separate purchase costs from operating costs",
        body: [
          "Create two subtotals and label the time period for each recurring charge. Compare all bids over the same period.",
        ],
        bullets: [
          "List the display, enclosure, supporting work, delivery, setup and training as applicable.",
          "Record software subscriptions, connectivity, support and renewal dates.",
          "For an outdoor message center, identify who verifies local display restrictions and equipment suitability.",
          "Agree on the fallback screen and the contact responsible for restoring service.",
        ],
      },
      {
        heading: "Test the handoff",
        body: [
          "Before acceptance, ask the customer’s operator to replace a tenant name, schedule it and verify what appears. Confirm ownership of the content library, access recovery process and support agreement in the handoff.",
        ],
      },
    ],
    related: [
      "/guides/illuminated-sign-review",
      "/guides/freestanding-sign-bids",
      "/guides/mixed-use-wayfinding",
      "/guides/production-handoff",
    ],
  },
  {
    slug: "room-sign-schedule",
    title: "How to build a room sign schedule for accessibility review",
    description:
      "Turn floor plans and room lists into a reviewable sign schedule. Track copy, location, quantities and accessibility questions by opening.",
    intro:
      "A clinic sends a room list with 48 names. Two rooms share a public entrance, and one suite has several doors. A room count alone leaves the shop guessing how many signs to allow for and where each belongs.",
    sections: [
      {
        heading: "Use a stable location key",
        body: [
          "Start with the current plan revision and assign a reference to each proposed location. Keep the room number, public wording and door identifier in separate columns. A display name can change while the opening stays in place.",
        ],
      },
      {
        heading: "Flag items for qualified review",
        body: [
          "Ask the project’s accessibility reviewer to identify the applicable requirements for each sign, including any ADA considerations. Record who confirmed the decision and which drawing it affects.",
        ],
        bullets: [
          "Group permanent room identification, directions and changeable information separately.",
          "Track the approved text, any tactile or braille review, finish and placement decision for each location.",
          "Identify repeated signs that can share a sample and unique messages needing individual review.",
        ],
      },
      {
        heading: "Reconcile before ordering",
        body: [
          "Compare the schedule with the marked floor plan and the copy approval sheet. If the owner renames a room, search by location key to catch every affected sign. Leave unresolved locations out of the released batch until the responsible reviewer clears them.",
        ],
      },
    ],
    related: [
      "/guides/mixed-use-wayfinding",
      "/guides/multisite-sign-rollout",
      "/guides/proposal-revisions",
    ],
  },
  {
    slug: "mixed-use-wayfinding",
    title: "Planning wayfinding and branded signs for mixed-use sites",
    description:
      "Trace a visitor route through retail, residential and shared spaces. Separate directions from brand graphics and get the right reviewer for each sign.",
    intro:
      "A visitor parks below a building with apartments, shops and offices. The garage sign points to “Main Lobby.” Upstairs, two doors carry different building names. The artwork matches the brand, but the visitor still has to guess which way to go.",
    sections: [
      {
        heading: "Walk one route at a time",
        body: [
          "Start with a specific trip, such as parking to a second-floor clinic. At every turn, note what a first-time visitor can see and what they must decide. Record a location identifier and take a permitted photo looking toward that decision.",
        ],
      },
      {
        heading: "Divide the scope by purpose and owner",
        body: [
          "A decorative feature wall and a direction sign can occupy the same space. Give each item a separate job in the estimate.",
        ],
        bullets: [
          "Agree on a consistent destination name across the garage, elevator and corridor.",
          "Identify which signs the property owner controls and which belong to individual tenants.",
          "Separate decorative finishes and branded graphics from identification and directional messages.",
          "Refer accessibility, required signs and restricted routes to the responsible project reviewers.",
        ],
      },
      {
        heading: "Run a cold read",
        body: [
          "Give a colleague the destination name and a sequence of unmarked approach photos. Ask where they would turn. If they miss the lobby, test clearer wording or an earlier cue before adding another sign at the destination.",
        ],
      },
    ],
    related: [
      "/guides/room-sign-schedule",
      "/guides/digital-sign-scope",
      "/guides/multisite-sign-rollout",
      "/guides/storefront-survey",
    ],
  },
  {
    slug: "sign-proposal-template",
    title: "A sign proposal template for a storefront replacement",
    description:
      "Use a sample storefront proposal to connect the selected concept, scope, price and approval steps. Check the package before sending it.",
    intro:
      "A shop replacing window graphics needs a proposal the buyer can read and the crew can follow. Use the headings below as a starting point. Replace the example details with the verified facts for each job.",
    sections: [
      {
        heading: "Project and selected design",
        body: [
          "“South entrance, two fixed glass panels beside the door. Apply the artwork in proof B, revision 3. Door hours remain unchanged.” Attach the matching storefront view, list the confirmed panel sizes and identify the approved film and finish.",
        ],
      },
      {
        heading: "Included work and price",
        body: [
          "Give each priced item a quantity, unit and amount. Keep optional graphics outside the base total until the buyer selects them.",
        ],
        bullets: [
          "Removal covers the specified existing graphics. Identify who handles any additional surface work.",
          "Production covers the selected artwork revision, material and two finished graphics.",
          "Installation covers one agreed visit. Record access assumptions and any proposed return charge.",
          "Show the total, applicable taxes, payment schedule and quote expiration using the shop’s approved terms.",
        ],
      },
      {
        heading: "Review and signatures",
        body: [
          "Ask a teammate to locate both panels on the photo and reconcile the total with the selected lines. Identify the authorized seller and client for signature on the same proposal version. If the customer later adds door hours, prepare a revised scope and obtain both signatures again.",
        ],
      },
    ],
    related: [
      "/guides/sign-quote-scope",
      "/guides/proposal-revisions",
      "/solutions/sign-proposal-software",
      "/guides/sign-design-rework",
    ],
  },
];
