// Exact notice required by Chicago's reviewed Data Terms of Use. This is a
// source condition, not a claim of accuracy, ownership or outreach consent.
export const CHICAGO_DATA_NOTICE =
  "This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, the official website of the City of Chicago. The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any of the data provided at this site. The data provided at this site is subject to change at any time. It is understood that the data provided at this site is being used at one’s own risk.";

const CHICAGO_TERMS =
  "https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html";

export function opportunitySourceNotice(
  evidence: Readonly<{ url: string; licenseUrl?: string | null }>,
): string | null {
  try {
    const url = new URL(evidence.url);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === "data.cityofchicago.org" ||
        evidence.licenseUrl === CHICAGO_TERMS)
    )
      return CHICAGO_DATA_NOTICE;
  } catch {
    // Invalid evidence addresses do not gain an attribution or a city identity.
  }
  return null;
}
