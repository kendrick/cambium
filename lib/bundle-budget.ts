/**
 * The ceiling on what a visitor downloads.
 *
 * Measured baseline when these numbers were set: the scaffold build shipped 176.0 kB gzipped JS
 * across seven chunks plus 5.8 kB of CSS, and every chunk was first-load because there was one
 * route.
 *
 * First-load applies to each exported route on its own, since any of them can be somebody's first
 * visit. At #24, `/` measured 196.6 kB and `/workspace` 193.2 kB, the latter only after its shell
 * moved behind a dynamic import. Shipped with the page, the shell put it at 205.1 kB.
 *
 * First-load sits at 200 kB against that 176 kB, and the 24 kB of headroom is the point. The
 * research notes project the full library set at roughly 185 kB gzipped if everything were
 * imported eagerly, so the budget forces every pipeline library behind a dynamic import. The
 * landing route is an upload screen that needs none of them.
 *
 * Total is the backstop. Code-splitting moves weight out of first-load rather than removing it,
 * and without a second number the lazy chunks grow unwatched.
 *
 * Total rose from 400 kB to 450 kB at #26 and #28. The build measured 398.6 kB just before, so the
 * backstop had no room for any lazy code. #26's override schema added 4.4 kB, and #28's token
 * preview about 36 kB, 25 kB of that Floating UI for the popover. First-load didn't move.
 *
 * Total rose again, from 450 kB to 500 kB, ahead of #25 and #29 (ADR-0006). After #8 the build
 * measured 449.0 kB, leaving 1.0 kB, and both issues add new code to the lazy workspace chunk:
 * #29 the DTCG and stylesheet adapters the chunk doesn't load yet, #25 an editor for every seed
 * field. Each PR states its measured delta. First-load stays at 200 kB.
 *
 * Total rose again, from 500 kB to 530 kB, for wave 2 (ADR-0009). `main` measured 476.3 kB, and
 * #40 and #158 merged measure 513.4 kB. #158's 17.9 kB is mostly a second copy of the generate
 * panel and its nested chunks, because Turbopack builds one chunk tree per dynamic-import path and
 * the landing and the workspace each lazy-load the panel. The merged build has about 16.6 kB of
 * headroom under 530 kB. First-load stays at 200 kB.
 *
 * First-load rose from 200 kB to 205 kB after #197 (ADR-0012). That bump took Next to 16.4.2 and
 * React to 19.3.1, and the shared runtime grew: `/` went from 199.4 kB to 200.3 kB with no app
 * code moving, and the framework-only `/404` grew 1.7 kB. Total fell from 520.8 kB to 436.0 kB in
 * the same bump and stays at 530 kB.
 *
 * These live in TypeScript rather than JSON so they are typechecked, greppable, and can carry
 * this comment.
 */
export const FIRST_LOAD_BUDGET_BYTES = 205_000;

export const TOTAL_JS_BUDGET_BYTES = 530_000;
