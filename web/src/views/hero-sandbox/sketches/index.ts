import type { Sketch } from "../kit";

import { sketch as s01 } from "./01-exhibit-21";
import { sketch as s02 } from "./02-follow-the-thread";
import { sketch as s03 } from "./03-capital-sankey";
import { sketch as s04 } from "./04-dot-map";
import { sketch as s05 } from "./05-radial-ownership";
import { sketch as s06 } from "./06-corporate-network";
import { sketch as s07 } from "./07-redacted-record";
import { sketch as s08 } from "./08-ledger-tape";
import { sketch as s09 } from "./09-nested-shells";
import { sketch as s10 } from "./10-strata";
import { sketch as s11 } from "./11-contours";
import { sketch as s12 } from "./12-flow-field";
import { sketch as s13 } from "./13-identifier-resolve";
import { sketch as s14 } from "./14-chord";
import { sketch as s15 } from "./15-lens";
import { sketch as s16 } from "./16-treemap";
import { sketch as s17 } from "./17-pinboard";
import { sketch as s18 } from "./18-dot-ripple";
import { sketch as s19 } from "./19-concentration";
import { sketch as s20 } from "./20-ascii-globe";

/** Picker order. Index 0 in the sandbox is the current globe, so these are 1–20. */
export const SKETCHES: Sketch[] = [
  s01, s02, s03, s04, s05, s06, s07, s08, s09, s10,
  s11, s12, s13, s14, s15, s16, s17, s18, s19, s20,
];
