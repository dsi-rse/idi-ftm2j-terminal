// Writes public/build.json with the moment this build started. Run by the
// `build` script before `next build`.
//
// The same CI run pulls the processors' published output from S3 (see
// .github/workflows/deploy.yaml), so this is when the data was pulled, not when
// the processors produced it, which can be earlier.
//
// It is a separate file rather than an inlined env var so the timestamp never
// lands in a prerendered page or a JS bundle: either would make every company
// page differ on every build, and each deploy would re-upload all of them. The
// footer, the Cite button and the About and Methodology pages read it in the
// browser through `useBuildDate`.
import { writeFileSync } from "node:fs";

writeFileSync(
  new URL("../public/build.json", import.meta.url),
  `${JSON.stringify({ builtAt: new Date().toISOString() })}\n`,
);
