# unbranded-theme

Turn a reference image into an accessible, semantic design token set that explains every choice.

- [The Problem](#the-problem)
- [What unbranded-theme Does](#what-unbranded-theme-does)
- [Try It](#try-it)
- [Design Constraints](#design-constraints)
- [What's Here](#whats-here)
- [Development](#development)
- [Contributing](#contributing)
- [License](#license)

## The Problem

Standing up the token layer of a design system takes a day, and most of that day is guesswork.

You have a brand. A logo, a moodboard, a photograph of packaging, an album cover, a screenshot. What you need is a semantic token set: a primary, surfaces, borders, a radius scale, a type scale, a neutral ramp, status colors, all of it working in light and dark.

Tools that exist give you a palette dump. Here are the twelve most common colors in your image. That isn't a design system. It has no neutral ramp, no destructive color, no hover state, no dark mode, and no idea whether any two of its colors pass contrast. Turning that dump into something a team can build against is the actual work.

And when you do it by hand, the reasoning evaporates. Six months later the file says `border: oklch(0.89 0.01 265)` and nobody remembers why.

## What unbranded-theme Does

It reads your image as **inspiration, not inventory**. Rather than recovering the exact colors you uploaded, it uses them to seed a system that is internally consistent, accessible in both color schemes, and complete enough to build on.

Most screenshots contain no destructive color, no full neutral ramp, and no popover surface. unbranded-theme invents those deliberately, then tells you it did.

```mermaid
flowchart LR
  A[Reference<br/>images] --> B[Read<br/>one model call]
  B --> C[Brand Seed<br/>~12 fields]
  C --> D[Interpret<br/>local, deterministic]
  D --> E[Tokens<br/>light + dark]
  E --> F[DTCG · shadcn · Tailwind<br/>unbranded-ds]
```

Everything to the right of the Brand Seed is OKLCH math running in your browser. It needs no network call and costs nothing, which is what makes the rest work:

- Interpretation presets are live. Switching between Faithful, Balanced, and Expressive re-derives the whole system in a frame.
- Dark mode is free. Both palettes come from one seed, generated independently against the same step roles rather than inverted from each other.
- Results are reproducible. The same seed always produces the same tokens.
- A failed model call can't lose work. Generation produces a new immutable version, so failure just means no new version appeared.

The seed is about a dozen fields, which is small enough to show you all of it. So there's no evidence pane showing a sample of what the model saw. The seed is the thing you edit: change any field, pin the values you care about, and everything downstream re-derives.

Every token carries its provenance—`observed` from your image, `derived` by the pipeline, or `invented` to fill a gap—plus a one-line reason. That travels in the exported file's `$extensions`, so the reasoning outlives the tool that produced it.

## Try It

You'll need Node 22.2 or later and pnpm 10. There's no hosted copy yet, so you run it locally.

```sh
git clone https://github.com/kendrick/unbranded-theme.git
cd unbranded-theme
pnpm install
pnpm dev
```

Next prints the address once it's up:

```
   ▲ Next.js 16.4.2
   - Local:        http://localhost:3000
```

Open it and you have three ways in:

- Open a demo. Eight canned records, each made from a public reference image, load with no key and no model call. This is the quickest way to see the workspace.
- Upload one to three reference images without a key. The browser extracts the colors, and the rest of the pipeline runs as usual.
- Add an Anthropic API key and generate. The model reads your images into a Brand Seed. The generate panel shows an estimated cost before anything is sent.

Every record lands in a library in your browser (IndexedDB), so you can come back to it, rename it, or delete it.

### In the Workspace

The seed rail holds the seed: key colors, image classifications, and the image regions each color came from. Edit or pin a field and the rest of the workspace re-derives. Switch between the Faithful, Balanced, and Expressive presets, or flip between light and dark.

The accessibility panel lists every foreground/background pair the token set declares, its WCAG contrast, and every repair the pipeline applied to make it pass. To keep the original color, decline the repair.

### Export

The export panel downloads everything as one zip, or any file on its own:

| File | What it is |
|---|---|
| `DESIGN.md` | A readable write-up of the system, including the seed and every contrast repair. |
| `tokens/light.tokens.json`, `tokens/dark.tokens.json` | The canonical DTCG token files, provenance and rationale in `$extensions`. |
| `tokens/tokens.css` | CSS custom properties for both schemes, plus a Tailwind v4 theme block in the shape a shadcn/ui project expects. |
| `tokens/theme.css` | The Tailwind v4 theme block on its own. It reads properties `tokens.css` declares, so it doesn't pair with a stock shadcn `globals.css`. |
| `unbranded-ds/…` | Runtime themes and source files for [unbranded-ds](https://github.com/kendrick/unbranded-ds), laid out to drop into that repo. |

### Headless

You can also run the color pipeline from the command line:

```sh
pnpm generate scripts/fixtures/seed.json   # print the repaired token set as JSON
pnpm evaluate scripts/fixtures/seed.json   # write swatches/seed.html, every ramp measured against its contrast floors
pnpm swatches                              # write swatches/index.html, the Radix and Tailwind reference scales
```

`pnpm generate` prints the token set, starting like this:

```json
{
  "primitives": {
    "brand": [
      {
        "l": 0.232545,
        "c": 0.002808,
        "h": 259.8,
        "step": 1,
        "$extensions": {
          "com.unbranded.theme": {
            "provenance": "derived",
            "rationale": "Step 1, the page background, curved from the brand key colour's hue and chroma",
```

## Design Constraints

These are settled, and they shape most of the decisions above.

| | |
|---|---|
| **No server** | Static export. No route handlers, no server actions, no middleware. |
| **Your key, your browser** | You supply the API key. It is held for the browser tab's session, and the page sends it only to Anthropic. |
| **Works without a key** | A keyless path extracts colors locally, and canned records demo the rest. |
| **DTCG first** | [W3C Design Tokens 2025.10](https://tr.designtokens.org/format/) is the canonical output. Everything else is an adapter. |
| **No client material** | Test and demo data are public brands and generic imagery. |

Stack: Next.js 16 (App Router, static export), TypeScript, Tailwind v4, shadcn/ui on Base UI, culori for the color math.

## What's Here

| Path | What it holds |
|---|---|
| [`core/`](core/) | The pipeline: seed parsing, the OKLCH scale engine, the semantic layer, contrast checks and repairs, and the export adapters. Pure, with no browser or network access. |
| [`app/`](app/) | The Next.js routes, plus the readers (Anthropic and local extraction), generation, storage, and the demo records. |
| [`components/`](components/) | The landing page, the workspace, and the shadcn/ui primitives they share. |
| [`scripts/`](scripts/) | The headless CLIs and build helpers. |
| [`e2e/`](e2e/) | Playwright specs, including axe accessibility checks. |
| [`docs/adr/`](docs/adr/) | Decisions that would look wrong without the reasoning: why the font tag data is fetched rather than vendored, which libraries are adopted, why the JS bundle budget was raised, and how contrast repair is allowed to change a key color. |
| [`docs/research/oss-landscape.md`](docs/research/oss-landscape.md) | Which libraries to use for color math, contrast, and DTCG, and which to avoid. Sizes measured locally, every claim cited. |
| [`docs/agents/`](docs/agents/) | Conventions for agents working in this repo: issue tracker, triage labels, domain docs, testing, and what each script does with a path. |
| [`AGENTS.md`](AGENTS.md) | Entry point for coding agents. `CLAUDE.md` imports it. |
| [Issue #1](https://github.com/kendrick/unbranded-theme/issues/1) | The spec. Problem, solution, user stories, implementation and testing decisions. |

## Development

```sh
pnpm test        # Vitest unit tests
pnpm verify      # typecheck, lint, format check, unit tests, build, bundle-size tests
```

The browser tests run against the static export. Before the first run, install Chromium:

```sh
pnpm exec playwright install chromium
pnpm build && pnpm test:e2e
```

`pnpm build` writes the static site to `out/`. To serve it under a subpath, such as a GitHub Pages project site, set `UNBRANDED_THEME_BASE_PATH` at build time:

```sh
UNBRANDED_THEME_BASE_PATH=/unbranded-theme pnpm build
```

[`docs/agents/commands.md`](docs/agents/commands.md) covers what every script does with a path argument, including the two that rewrite the whole tree when you call them bare.

Build order was deliberate. The color pipeline was built and evaluated headless, behind a CLI, before any interface existed. Generating a twelve-step scale that lands on its contrast targets is the part that can fail on quality rather than plumbing, and finding that out on day one beat finding it out after a week of UI work.

## Contributing

This is a personal project, so there's no contribution process to speak of. Issues and observations are welcome anyway.

## License

[MIT](LICENSE)

Brand names and any reference images used in demos belong to their owners. unbranded-theme is not affiliated with them.
