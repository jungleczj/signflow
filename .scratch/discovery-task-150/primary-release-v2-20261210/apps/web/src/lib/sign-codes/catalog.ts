/**
 * Published reference information, not sample project data or a live permit decision.
 * Source review: docs/research/us-local-sign-codes-2026-11-22.md and its source notes.
 * OBSERVED facts are paraphrased only within the research scope. All local limits
 * remain unverified until the project address, jurisdiction and sign conditions match.
 * A UI refresh selects this dated reference; it does not re-check the source websites.
 */
export type SignCodeSource = Readonly<{ title: string; url: string }>;
export type StateSignCodeReference = Readonly<{
  stateCode: string;
  stateName: string;
  sources: readonly SignCodeSource[];
  guidance: readonly string[];
  reviewRequired: boolean;
}>;

export const SIGN_CODE_REFERENCE_REVIEWED_AT = "2026-11-22";

const REFERENCES: readonly StateSignCodeReference[] = [
  {
    stateCode: "AL",
    stateName: "Alabama",
    guidance: [
      "ALDOT regulates outdoor advertising along controlled highway routes. Its collected law allows certain on-site activity signs, but this does not establish a blanket permit exemption; current state and local conditions require review.",
    ],
    sources: [
      {
        title: "Alabama official sign guidance",
        url: "https://www.dot.state.al.us/business/permits/hba.html",
      },
      {
        title: "Alabama official rule or application reference",
        url: "https://www.dot.state.al.us/publications/Maintenance/pdf/Permits/OutdoorAdvertisingLaw.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "AK",
    stateName: "Alaska",
    guidance: [
      "Alaska retains restrictions on paid off-premise billboards visible from highways, with specific exceptions. This is not a prohibition on every business sign; on-premise and municipal requirements still need site-specific review.",
    ],
    sources: [
      {
        title: "Alaska official sign guidance",
        url: "https://dot.alaska.gov/FAQ.shtml",
      },
      {
        title: "Alaska official rule or application reference",
        url: "https://dot.alaska.gov/stwddes/dcsrow/assets/pdf/campaignsigns/Political_Signs.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "AZ",
    stateName: "Arizona",
    guidance: [
      "Qualifying signs advertising activities on the same premises do not need the ADOT outdoor-advertising permit. Off-premise billboards along regulated highways require state review; local sign permits and zoning remain separate.",
    ],
    sources: [
      {
        title: "Arizona official sign guidance",
        url: "https://azdot.gov/business/permits/outdoor-advertising-sign-permits",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "AR",
    stateName: "Arkansas",
    guidance: [
      "Arkansas rule 27 CAR Part 130 provides defined state-permit exceptions for qualifying on-premise and property sale or lease signs. State-recognized zoning and local sign conditions must be checked separately.",
    ],
    sources: [
      {
        title: "Arkansas official sign guidance",
        url: "https://webftp.blr.arkansas.gov/Home/FTPDocument?path=CAR%2FParts%2F27CARpt130.pdf",
      },
      {
        title: "Arkansas official rule or application reference",
        url: "https://ardot.gov/permits/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "CA",
    stateName: "California",
    guidance: [
      "Caltrans regulates outdoor advertising visible from controlled highways. State advertising applications call for local building approval or local-agency action; the exact on-premise exception and local zoning requirements require review.",
    ],
    sources: [
      {
        title: "California official sign guidance",
        url: "https://dot.ca.gov/programs/traffic-operations/oda",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "CO",
    stateName: "Colorado",
    guidance: [
      "CDOT outdoor-advertising permits generally apply to off-premise advertising along state highways. The state application includes local zoning certification, with additional local rules for electronic variable-message signs.",
    ],
    sources: [
      {
        title: "Colorado official sign guidance",
        url: "https://www.codot.gov/programs/signs/outdoor-advertising",
      },
      {
        title: "Colorado official rule or application reference",
        url: "https://www.codot.gov/programs/signs/assets/outdoor-advertising-permit-application.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "CT",
    stateName: "Connecticut",
    guidance: [
      "The Connecticut state-sign application requires local building or zoning certification for off-premise signs. The on-premise statutory exceptions and current supplements were not fully reviewed; obtain the applicable municipal requirements.",
    ],
    sources: [
      {
        title: "Connecticut official sign guidance",
        url: "https://portal.ct.gov/dot/permits/outdoor-advertising-permit",
      },
      {
        title: "Connecticut official rule or application reference",
        url: "https://portal.ct.gov/dot/-/media/dot/permits/application-for-state-sign-permits.pdf?hash=32F01D0C3B2B66C64CBE9D6C60A140F3&rev=e90b9531b25744a996d34f82e6b5dbc4",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "DE",
    stateName: "Delaware",
    guidance: [
      "Delaware does not issue a state advertising permit for a new sign that violates local law or ordinance. Defined business-identification exceptions have conditions and must not be treated as an exemption for every on-premise sign.",
    ],
    sources: [
      {
        title: "Delaware official sign guidance",
        url: "https://delcode.delaware.gov/title17/c011/sc01/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "FL",
    stateName: "Florida",
    guidance: [
      "Florida law exempts qualifying on-site activity and merchandise signs from the chapter permit, while retaining specified restrictions. Where a local sign ordinance applies, FDOT requires evidence of local compliance.",
    ],
    sources: [
      {
        title: "Florida official sign guidance",
        url: "https://www.fdot.gov/rightofway/OutdoorAdvertisingFAQ.shtm",
      },
      {
        title: "Florida official rule or application reference",
        url: "https://www.flsenate.gov/Laws/Statutes/2026/479.16",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "GA",
    stateName: "Georgia",
    guidance: [
      "GDOT outdoor-advertising applications for controlled routes include local government certification. The precise on-premise exceptions require review under the current state statutes and rules; state and local approvals are separate.",
    ],
    sources: [
      {
        title: "Georgia official sign guidance",
        url: "https://www.dot.ga.gov/GDOT/Pages/OutdoorAdvertising.aspx",
      },
      {
        title: "Georgia official rule or application reference",
        url: "https://rules.sos.ga.gov/gac/672-6",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "HI",
    stateName: "Hawaii",
    guidance: [
      "Hawaii uses a general outdoor-advertising prohibition with enumerated exceptions, including qualifying on-site business identification and goods or services. Counties may regulate signs that state law does not prohibit; an exception is not automatic local approval.",
    ],
    sources: [
      {
        title: "Hawaii official sign guidance",
        url: "https://data.capitol.hawaii.gov/hrscurrent/Vol10_Ch0436-0474/HRS0445/HRS_0445-0112.htm",
      },
      {
        title: "Hawaii official rule or application reference",
        url: "https://data.capitol.hawaii.gov/hrscurrent/Vol10_Ch0436-0474/HRS0445/HRS_0445-0113.htm",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "ID",
    stateName: "Idaho",
    guidance: [
      "Qualifying on-premise signs do not need an ITD outdoor-advertising permit, but remain subject to applicable restrictions and city or county ordinances. Advertising a business on another property follows the ITD permit process and applicable local approvals.",
    ],
    sources: [
      {
        title: "Idaho official sign guidance",
        url: "https://itd.idaho.gov/guide/roadway-signs-guide/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "IL",
    stateName: "Illinois",
    guidance: [
      "IDOT regulates advertising of off-site activities along controlled highway routes. Counties and municipalities may have their own sign ordinances; state and local approvals do not replace each other, and classification requires review under Part 522.",
    ],
    sources: [
      {
        title: "Illinois official sign guidance",
        url: "https://idot.illinois.gov/doing-business/permit-and-sales-marketplace/outdoor-advertising.html",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "IN",
    stateName: "Indiana",
    guidance: [
      "INDOT guidance distinguishes qualifying on-premise activity or property sale and lease signs from controlled advertising. Adding off-site business advertising can change that classification; confirm current state rules and local zoning before relying on an exception.",
    ],
    sources: [
      {
        title: "Indiana official sign guidance",
        url: "https://www.in.gov/indot/doing-business-with-indot/permits/",
      },
      {
        title: "Indiana official rule or application reference",
        url: "https://www.in.gov/indot/doing-business-with-indot/files/INDOT_Guide_To_Outdoor_Advertising.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "IA",
    stateName: "Iowa",
    guidance: [
      "Iowa DOT generally exempts qualifying on-premise business signs from its advertising permit process. Local rules still require review, and an LED sign displaying advertising for another business can trigger outdoor-advertising review.",
    ],
    sources: [
      {
        title: "Iowa official sign guidance",
        url: "https://iowadot.gov/consultants-contractors/traffic-safety/road-sign-programs/advertising-signs",
      },
      {
        title: "Iowa official rule or application reference",
        url: "https://iowadot.gov/consultants-contractors/traffic-safety/road-sign-programs/premise-business-signs",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "KS",
    stateName: "Kansas",
    guidance: [
      "Kansas provides state permit and license exceptions for defined on-property sale or lease signs and on-site activity signs. Local zoning controls and interstate-specific boundaries remain relevant; the exception is not a municipal permit decision.",
    ],
    sources: [
      {
        title: "Kansas official sign guidance",
        url: "https://kslegislature.gov/b2025_26/laws/068_000_0000_chapter/068_022_0000_article/068_022_0036_section/068_022_0036_k/",
      },
      {
        title: "Kansas official rule or application reference",
        url: "https://www.ksdot.gov/doing-business/permits",
      },
      {
        title: "Kansas official rule or application reference",
        url: "https://kslegislature.gov/b2025_26/laws/068_000_0000_chapter/068_022_0000_article/068_022_0033_section/068_022_0033_k/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "KY",
    stateName: "Kentucky",
    guidance: [
      "Qualifying static on-premise devices may not need the Kentucky outdoor-advertising permit, but location and other conditions still apply. Local zoning, sign and building restrictions remain separate; electronic-device requirements need additional review.",
    ],
    sources: [
      {
        title: "Kentucky official sign guidance",
        url: "https://transportation.ky.gov/Permits/Pages/Outdoor-Advertising-Devices.aspx",
      },
      {
        title: "Kentucky official rule or application reference",
        url: "https://apps.legislature.ky.gov/law/kar/titles/603/010/010/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "LA",
    stateName: "Louisiana",
    guidance: [
      "Louisiana DOTD provides an outdoor-advertising application and state rule references. The detailed current on-premise and off-premise rule text was not fully reviewed because the available rule document was not readable; do not infer a permit exception.",
    ],
    sources: [
      {
        title: "Louisiana official sign guidance",
        url: "https://www.dotd.louisiana.gov/about/office-of-operations/outdoor-advertising/",
      },
      {
        title: "Louisiana state rule reference — detailed text not reviewed",
        url: "https://dotd.la.gov/media/4l3ffw2z/title_70.pdf",
      },
    ],
    reviewRequired: true,
  },
  {
    stateCode: "ME",
    stateName: "Maine",
    guidance: [
      "Maine generally does not require the referenced state license or permit for on-premise signs, subject to statutory exceptions near public ways. Some urban compact areas involve local administration, while interstate-adjacent signs retain state considerations.",
    ],
    sources: [
      {
        title: "Maine official sign guidance",
        url: "https://legislature.maine.gov/legis/statutes/23/title23sec1914.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "MD",
    stateName: "Maryland",
    guidance: [
      "Maryland on-premise classification depends on the goods or activities and the sign location in relation to the business. Off-premise signs require SHA review; municipalities and counties may impose separate sign rules or permits.",
    ],
    sources: [
      {
        title: "Maryland official sign guidance",
        url: "https://roads.maryland.gov/mdotsha/pages/index.aspx?PageId=807",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "MA",
    stateName: "Massachusetts",
    guidance: [
      "Massachusetts highway-advertising law provides exceptions for defined on-site activities, while cities and towns may impose further restrictions. Current permit exceptions and the complete applicable rule text require additional review.",
    ],
    sources: [
      {
        title: "Massachusetts official sign guidance",
        url: "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXV/Chapter93D/Section2",
      },
      {
        title: "Massachusetts official rule or application reference",
        url: "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXV/Chapter93/Section29",
      },
      {
        title: "Massachusetts official rule or application reference",
        url: "https://www.mass.gov/how-to/apply-for-an-unlicensed-outdoor-advertising-permit",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "MI",
    stateName: "Michigan",
    guidance: [
      "MDOT guidance states that qualifying on-premises and official signs do not need its highway-advertising permit. That exemption does not establish an exemption from municipal zoning, sign, building or electrical requirements.",
    ],
    sources: [
      {
        title: "Michigan official sign guidance",
        url: "https://www.michigan.gov/mdot/business/permits/highway-advertising-billboards",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "MN",
    stateName: "Minnesota",
    guidance: [
      "Minnesota allows defined on-site activity and property sale or lease categories, with highway-adjacent permit rules. A qualifying local zoning permit system can affect the state permit process; do not assume the same approval sequence for every address.",
    ],
    sources: [
      {
        title: "Minnesota official sign guidance",
        url: "https://www.dot.state.mn.us/roadsides/billboards/control-act.html",
      },
      {
        title: "Minnesota official rule or application reference",
        url: "https://www.revisor.mn.gov/statutes/cite/173.08",
      },
      {
        title: "Minnesota official rule or application reference",
        url: "https://www.revisor.mn.gov/statutes/cite/173.13",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "MS",
    stateName: "Mississippi",
    guidance: [
      "Mississippi rules exclude defined on-premise signs from the referenced outdoor-advertising control and regulate off-premise advertising on controlled routes. Structural work must follow applicable standards and any stricter local sign code or ordinance.",
    ],
    sources: [
      {
        title: "Mississippi official sign guidance",
        url: "https://oda.mdot.ms.gov/Documents.aspx",
      },
      {
        title: "Mississippi official rule or application reference",
        url: "https://mdot.ms.gov/documents/Maintenance/ODA/37.I.7501.09002.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "MO",
    stateName: "Missouri",
    guidance: [
      "MoDOT requires permits for off-premise signs along controlled travelways and distinguishes qualifying on-premise signs. The official guidance directs applicants to check county or municipal advertising ordinances separately.",
    ],
    sources: [
      {
        title: "Missouri official sign guidance",
        url: "https://epg.modot.org/index.php/236.16_Outdoor_Advertising",
      },
      {
        title: "Missouri official rule or application reference",
        url: "https://www.modot.org/sites/default/files/documents/Outdoor%20Advertising%20Rules%20and%20Regulations_11.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "MT",
    stateName: "Montana",
    guidance: [
      "Qualifying on-property sale or lease signs and signs for products or services provided on the property do not need the referenced MDT outdoor-advertising permit. Local zoning approval and other municipal requirements remain separate.",
    ],
    sources: [
      {
        title: "Montana official sign guidance",
        url: "https://www.mdt.mt.gov/business/oac/forms.aspx",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "NE",
    stateName: "Nebraska",
    guidance: [
      "Nebraska divides Class II signs by road and use; some interstate and Bonus Area on-premise categories require a state permit. Do not assume every on-premise sign is exempt. Applicable local zoning and stricter local size, lighting or spacing rules must also be reviewed.",
    ],
    sources: [
      {
        title: "Nebraska official sign guidance",
        url: "https://dot.nebraska.gov/business-center/permits/row/hwy-beaut/",
      },
      {
        title: "Nebraska official rule or application reference",
        url: "https://dot.nebraska.gov/media/hiqf3tc5/title-410-chapter-3-5_1_2026.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "NV",
    stateName: "Nevada",
    guidance: [
      "Nevada distinguishes qualifying on-premise signs using the actual business location and purpose, including third-party advertising or rental tests. Controlled-area off-premise advertising requires a state permit; local sign and construction review remains site-specific.",
    ],
    sources: [
      {
        title: "Nevada official sign guidance",
        url: "https://www.leg.state.nv.us/NAC/NAC-410.html",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "NH",
    stateName: "New Hampshire",
    guidance: [
      "New Hampshire rules distinguish qualifying on-premise exceptions from permitted off-premise devices on controlled routes. State applications include municipal certification of zoning and local conditions; confirm the current rule and the project jurisdiction.",
    ],
    sources: [
      {
        title: "New Hampshire official sign guidance",
        url: "https://www.gc.nh.gov/rules/state_agencies/tra600.html",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "NJ",
    stateName: "New Jersey",
    guidance: [
      "New Jersey requires state permits and licensing for off-premise advertising, with location-dependent size, spacing, lighting and zoning conditions. The exact current on-premise exemption needs review; an older official rule PDF was expired and was not accepted as current law.",
    ],
    sources: [
      {
        title: "New Jersey official sign guidance",
        url: "https://njdotlocalhub.nj.gov/outdoor-advertising-services-junkyard/outdoor-advertising/",
      },
      {
        title: "New Jersey official rule or application reference",
        url: "https://www.nj.gov/transportation/about/rules/documents/16-41C-Current.pdf",
      },
    ],
    reviewRequired: true,
  },
  {
    stateCode: "NM",
    stateName: "New Mexico",
    guidance: [
      "New Mexico provides defined state-permit exceptions for qualifying on-premise signs and certain property sale signs, while retaining other restrictions. Where local zoning requires a permit, the state application requires local approval evidence.",
    ],
    sources: [
      {
        title: "New Mexico official sign guidance",
        url: "https://www.srca.nm.gov/parts/title18/18.021.0005.html",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "NY",
    stateName: "New York",
    guidance: [
      "New York on-premise classification depends on an integrated business site; common ownership alone does not make a separate sign parcel eligible. On-premise signs in a controlled area may still require registration under Highway Law 86; local rules must also be checked.",
    ],
    sources: [
      {
        title: "New York official sign guidance",
        url: "https://www.dot.ny.gov/programs/nys-signs",
      },
      {
        title: "New York official rule or application reference",
        url: "https://www.dot.ny.gov/programs/nys-signs/on-premise",
      },
      {
        title: "New York official rule or application reference",
        url: "https://www.dot.ny.gov/programs/nys-signs/off-premise",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "NC",
    stateName: "North Carolina",
    guidance: [
      "North Carolina controls outdoor advertising along defined highway systems and provides certain on-property exceptions. The detailed on-premise tests and conversions require review under current rules, together with the applicable local ordinance.",
    ],
    sources: [
      {
        title: "North Carolina official sign guidance",
        url: "https://www.ncleg.gov/EnactedLegislation/Statutes/html/bychapter/chapter_136.html",
      },
      {
        title: "North Carolina official rule or application reference",
        url: "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_160D/GS_160D-912.html",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "ND",
    stateName: "North Dakota",
    guidance: [
      "North Dakota requires permits for commercial off-premise signs on controlled routes and distinguishes other sign categories. Local zoning certification and city or county rules must be checked; a state-category exception is not a local approval.",
    ],
    sources: [
      {
        title: "North Dakota official sign guidance",
        url: "https://www.dot.nd.gov/construction-and-planning/transportation-plans-programs/roadside-advertising-information",
      },
      {
        title: "North Dakota official rule or application reference",
        url: "https://www.dot.nd.gov/sites/www/files/documents/Roadside-Advertising-in-ND.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "OH",
    stateName: "Ohio",
    guidance: [
      "Ohio highway-advertising law includes compensation for placing the message in its advertising-device definition. Compensation, road and property conditions matter in addition to the on-premise label; state rules preserve applicable local controls.",
    ],
    sources: [
      {
        title: "Ohio official sign guidance",
        url: "https://codes.ohio.gov/ohio-revised-code/chapter-5516",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "OK",
    stateName: "Oklahoma",
    guidance: [
      "Oklahoma uses location and purpose tests for on-premise classification; ownership of the land alone is insufficient. State outdoor-advertising registration and local zoning or construction approval are separate processes.",
    ],
    sources: [
      {
        title: "Oklahoma official sign guidance",
        url: "https://oklahoma.gov/odot/business-center/outdoor-advertising-signs.html",
      },
      {
        title: "Oklahoma official rule or application reference",
        url: "https://oklahoma.gov/content/dam/ok/en/odot/documents/Sign%20Registration%20Packet-04262024.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "OR",
    stateName: "Oregon",
    guidance: [
      "Oregon asks whether a sign is posted for compensation and whether it is at a business or activity open to the public. Most outdoor-advertising permits follow a cap-and-replace system; a simple on-premise label does not establish an exemption or a new permit entitlement.",
    ],
    sources: [
      {
        title: "Oregon official sign guidance",
        url: "https://www.oregon.gov/ODOT/ROW/Pages/Permits-and-Exemptions.aspx",
      },
      {
        title: "Oregon official rule or application reference",
        url: "https://www.oregon.gov/odot/Forms/2ODOT/7342667.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "PA",
    stateName: "Pennsylvania",
    guidance: [
      "PennDOT requires a state permit for on-premise signs along an interstate, while qualifying non-interstate on-premise signs are treated differently. Off-premise signs along controlled routes require state review; local sign and construction approvals must be checked separately.",
    ],
    sources: [
      {
        title: "Pennsylvania official sign guidance",
        url: "https://www.pa.gov/agencies/penndot/programs-and-doing-business/road-design/outdoor-advertising-control",
      },
      {
        title: "Pennsylvania official rule or application reference",
        url: "https://www.pa.gov/content/dam/copapwp-pagov/en/penndot/documents/public/pubsforms/publications/pub%20930.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "RI",
    stateName: "Rhode Island",
    guidance: [
      "Rhode Island provides conditional on-premise permit treatment based on the actual activity location, with additional interstate and highway rules. State permission does not replace municipal or other agency requirements; new sign technology can need separate written approval.",
    ],
    sources: [
      {
        title: "Rhode Island official sign guidance",
        url: "https://rules.sos.ri.gov/regulations/part/290-30-00-1",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "SC",
    stateName: "South Carolina",
    guidance: [
      "South Carolina lists qualifying on-premise and property sale or lease signs among its outdoor-advertising permit exceptions. Its application process also calls for local-authority approval; the exception does not establish local compliance.",
    ],
    sources: [
      {
        title: "South Carolina official sign guidance",
        url: "https://www.scdot.org/business/outdoor-advertising.html",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "SD",
    stateName: "South Dakota",
    guidance: [
      "South Dakota distinguishes qualifying on-premise signs from off-premise advertising. Inside incorporated city limits a state permit may not be required while state monitoring and city permits can still apply; county requirements must also be checked.",
    ],
    sources: [
      {
        title: "South Dakota official sign guidance",
        url: "https://dot.sd.gov/programs-services/outdoor-business-signing/billboards",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "TN",
    stateName: "Tennessee",
    guidance: [
      "Tennessee current outdoor-advertising rule text was not successfully reviewed; available TDOT and Secretary of State rule links returned access errors. The historical enacted legislation discusses third-party compensation, but cannot establish a current permit exemption or local approval.",
    ],
    sources: [
      {
        title: "Tennessee historical enacted legislation",
        url: "https://wapp.capitol.tn.gov/apps/BillInfo/default.aspx?BillNumber=HB2255&GA=111",
      },
      {
        title: "TDOT current guidance — rule text not reviewed",
        url: "https://www.tn.gov/tdot/right-of-way-division/outdooradvertising.html",
      },
      {
        title: "Secretary of State rules — text not reviewed",
        url: "https://publications.tnsosfiles.com/rules/1680/1680-06/1680-06-03.20240514.pdf",
      },
    ],
    reviewRequired: true,
  },
  {
    stateCode: "TX",
    stateName: "Texas",
    guidance: [
      "Texas Chapter 391 uses compensation and sign-site occupation criteria for commercial signs, while Chapter 394 separately addresses rural-road on-premise and off-premise signs. Road jurisdiction and applicable city or county controls must be determined before a permit conclusion.",
    ],
    sources: [
      {
        title: "Texas official sign guidance",
        url: "https://www.txdot.gov/business/right-of-way/commercial-signs-regulatory-program.html",
      },
      {
        title: "Texas official rule or application reference",
        url: "https://tcss.legis.texas.gov/resources/TN/htm/TN.391.htm",
      },
      {
        title: "Texas official rule or application reference",
        url: "https://tcss.legis.texas.gov/resources/TN/htm/TN.394.htm",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "UT",
    stateName: "Utah",
    guidance: [
      "UDOT regulates off-premise outdoor advertising along state routes, including applications for new work, alteration or transfer. Local approval alone does not establish compliance with state law; narrow commercial-development waivers must not be generalized.",
    ],
    sources: [
      {
        title: "Utah official sign guidance",
        url: "https://connect.udot.utah.gov/business/permits/outdoor-advertising-control/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "VT",
    stateName: "Vermont",
    guidance: [
      "Vermont generally prohibits outdoor advertising unless the chapter permits it, with defined on-premises permissions and other exceptions subject to restrictions. Do not assume a general new-billboard application is available; municipal rules need separate review.",
    ],
    sources: [
      {
        title: "Vermont official sign guidance",
        url: "https://legislature.vermont.gov/statutes/fullchapter/10/021",
      },
      {
        title: "Vermont official rule or application reference",
        url: "https://vtrans.vermont.gov/highway/sign-information",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "VA",
    stateName: "Virginia",
    guidance: [
      "Virginia requires state review for off-premise advertising adjacent to highway rights-of-way and prohibits signs within or over those rights-of-way. Local permission is often also needed; the detailed on-premise exception requires further review.",
    ],
    sources: [
      {
        title: "Virginia official sign guidance",
        url: "https://www.vdot.virginia.gov/about/our-system/signs-signals/signs-business/outdoor-advertising/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "WA",
    stateName: "Washington",
    guidance: [
      "Washington rules distinguish specified sign types from permitted advertising visible along controlled highways. The on-premise classification needs its detailed rule tests; a state permit does not replace applicable local sign or structure approval.",
    ],
    sources: [
      {
        title: "Washington official sign guidance",
        url: "https://app.leg.wa.gov/WAC/default.aspx?cite=468-66-210",
      },
      {
        title: "Washington official rule or application reference",
        url: "https://wsdot.wa.gov/business-wsdot/highway-signs/advertising-services-signs-highways/rules-billboards-and-other-advertising-signs-highways",
      },
      {
        title: "Washington official rule or application reference",
        url: "https://wsdot.wa.gov/publications/manuals/fulltext/M51-02/Chapter8.pdf",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "WV",
    stateName: "West Virginia",
    guidance: [
      "West Virginia lists defined on-property sale or lease and on-site activity signs as exceptions to a referenced control provision. That is not a blanket exemption from every permit, lighting restriction or municipal requirement.",
    ],
    sources: [
      {
        title: "West Virginia official sign guidance",
        url: "https://transportation.wv.gov/outdoor-advertising",
      },
      {
        title: "West Virginia official rule or application reference",
        url: "https://code.wvlegislature.gov/17-22-7/",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "WI",
    stateName: "Wisconsin",
    guidance: [
      "Qualifying on-property signs do not need the referenced WisDOT permit, while off-property signs along state-controlled highways do. State and local approval requirements are separate, and stricter applicable controls still need review.",
    ],
    sources: [
      {
        title: "Wisconsin official sign guidance",
        url: "https://www.wisconsindot.gov/Pages/doing-bus/real-estate/outdoor-adv/default.aspx",
      },
    ],
    reviewRequired: false,
  },
  {
    stateCode: "WY",
    stateName: "Wyoming",
    guidance: [
      "Wyoming distinguishes on-premises, official and certain directional signs from its permit process, with written permission still required for some categories. Local rules may be stricter; the current state-linked rule PDF carries an older revision and its current applicability needs confirmation.",
    ],
    sources: [
      {
        title: "Wyoming official sign guidance",
        url: "https://www.dot.state.wy.us/home/engineering_technical_programs/right_of_way/outdoor-advertising.html",
      },
      {
        title: "Wyoming official rule or application reference",
        url: "https://www.dot.state.wy.us/files/live/sites/wydot/files/shared/Right_of_Way/State%20of%20Wyoming%20OA%20Rules%20and%20Regulations.pdf",
      },
    ],
    reviewRequired: true,
  },
  {
    stateCode: "DC",
    stateName: "District of Columbia",
    guidance: [
      "The District of Columbia Department of Buildings lists sign erection and exterior sign replacement among work needing permit review. Sign Permit and Special Sign Permit paths exist; zoning, historic-district and construction conditions must be checked for the actual location.",
    ],
    sources: [
      {
        title: "District of Columbia official sign guidance",
        url: "https://dob.dc.gov/page/get-permit",
      },
    ],
    reviewRequired: false,
  },
];

export const STATE_SIGN_CODE_REFERENCES: Readonly<
  Record<string, StateSignCodeReference>
> = Object.freeze(
  Object.fromEntries(
    REFERENCES.map((reference) => [
      reference.stateCode,
      Object.freeze(reference),
    ]),
  ),
);
