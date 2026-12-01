import type { Sketch } from "../kit";

import { sketch as corporateTree } from "./01-corporate-tree";
import { sketch as exhibitToTree } from "./02-exhibit-to-tree";
import { sketch as allOfThem } from "./03-all-of-them";
import { sketch as treeOnTheMap } from "./04-tree-on-the-map";
import { sketch as provenance } from "./05-provenance";

/** Picker order. Index 0 in the sandbox is the current globe, so these are 1–5. */
export const SKETCHES: Sketch[] = [corporateTree, exhibitToTree, allOfThem, treeOnTheMap, provenance];
