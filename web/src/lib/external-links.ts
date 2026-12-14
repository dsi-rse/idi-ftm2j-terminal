/**
 * Addresses outside FTM2J that more than one page links to: the IDI tool
 * family, the partners, and the code. One place each, so a moved site is a
 * one-line change rather than a hunt through About, Methodology, and the
 * footer. A link used on a single page (an SEC rule, say) stays on that page.
 */

/** Inclusive Development International's site. */
export const IDI_URL = "https://www.inclusivedevelopment.net/";

/** The University of Chicago Data Science Institute, IDI's partner on FTM2J. */
export const DSI_URL = "https://datascience.uchicago.edu/";

/** FTM2J's source code. */
export const GITHUB_REPO_URL = "https://github.com/dsi-rse/idi-ftm2j-terminal";

/** LSEG PermID, the public registry whose IDs key each company page. */
export const PERMID_URL = "https://permid.org/";

/** DeBIT, IDI's tracker of development finance projects. */
export const DEBIT_URL = "https://debit.inclusivedevelopment.net/";

/** The Shareholder Tracker, whose data feeds the Shareholders section. */
export const SHAREHOLDER_TRACKER_URL =
  "https://sharetracker.inclusivedevelopment.net/";

/**
 * The Commercial Debt Tracker's public demo, whose data feeds the Commercial
 * Debt section. Each instrument's own link is built by the data pipeline from
 * `CDT_DASHBOARD_URL` in `jobs/constants.py`, which cannot import this; change
 * both together.
 */
export const COMMERCIAL_DEBT_TRACKER_URL = "https://cdt-demo.uchicago-dsi.org/";

/** Following the Money to Justice, IDI's guide to advocacy research. */
export const FOLLOWING_THE_MONEY_URL = "https://www.followingthemoney.org/";
