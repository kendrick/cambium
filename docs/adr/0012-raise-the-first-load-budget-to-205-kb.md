# Raise the First-Load Budget to 205 kB

The production dependency bump in `5872196` (#197) took `/` from 199.4 kB to 200.3 kB of first-load JS, 0.3 kB over the 200 kB budget in `lib/bundle-budget.ts`. Nothing in the app's own code moved. The bump took Next from 16.3.8 to 16.4.2 and React from 19.3.0 to 19.3.1, and `/404`, which ships only the framework runtime, grew by the same order: 173.3 kB to 175.0 kB. `/workspace` went from 194.9 kB to 195.9 kB. The rename to unbranded-theme that followed measures the same as `5872196` on every route.

The same bump cut total JS from 520.8 kB to 436.0 kB, so the lazy chunks got much smaller while the shared runtime got slightly bigger.

## Considered Options

### Hold 200 kB and Trim `/`

Finding 0.3 kB in the landing route is possible, but the growth is in the framework runtime every route shares. A trim buys back one framework patch release, and the next bump would put the budget back where it is now.

### Pin Next and React Below the Bump

That would hold the budget by skipping the release, and Dependabot would propose the same bump again every week. Framework patch releases carry fixes, security ones among them, and 0.3 kB of JS doesn't justify falling behind on them.

## Consequences

`FIRST_LOAD_BUDGET_BYTES` is `205_000`, and the `bundle-budget.ts` docblock records the rise beside the earlier ones. `/` has 4.7 kB of headroom, still small enough that a pipeline library imported eagerly into the landing route fails the test, which is the job the first-load budget was set up to do. Total stays at 530 kB, which now leaves 94 kB of headroom, so it could come down in a later change.
