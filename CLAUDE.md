# PromptBoard

A Figma plugin that turns a plain-English prompt (e.g. "Dark analytics dashboard for an
e-commerce store with revenue, orders, and a top-products table") into a **fully editable
dashboard design**: real Figma layers (frames, auto-layout, text, components), not an image.

Goal: a **portfolio piece** that shows LLM integration, backend work and the Figma Plugin API
working end to end. It is not a commercial product.

**Full project overview: `docs/PROJECT.pdf`.** Check it when you need more detail on scope,
the reasons behind a decision, or the roadmap.

**How things look: `docs/DESIGN_SPEC.md` is the source of truth** for tokens, page layout and
every component (parts, auto-layout, sizing, data fields, states). Read it before building or
changing anything visual. `shared/src/tokens.ts` holds the same values as typed constants:
change both together; if they disagree, the spec wins. Renderer code must use tokens, never
hard-coded colours or sizes.

## Core principle

**The AI decides *what* goes on the dashboard; our renderer decides *how* it looks.**
The LLM never draws shapes or writes Figma code. It returns structured JSON in our schema,
and the plugin renders it with prebuilt components and auto-layout.

## Request flow

1. User types a prompt in the plugin UI.
2. Plugin sends the prompt to our backend (Hono).
3. Backend asks the LLM to describe the dashboard as JSON in our schema.
4. Backend validates the JSON with Zod; invalid output triggers a retry.
5. Plugin receives valid JSON and renders each part with prebuilt components + auto-layout.
6. User gets an editable dashboard on the canvas.

## v1 scope

- **In:** desktop dashboards only; ~8–10 components (sidebar, top bar, KPI card, bar chart,
  line chart, donut chart, data table, activity list); light/dark themes; a style layer
  (primary + optional secondary colour from a palette or a checked hex, moods: minimal
  (default) and playful, later bold), and opt-in Indian-textile pattern sets (planned,
  DESIGN_SPEC §8); realistic placeholder data; prompt box, generate button, loading and
  error states.
- **Out of v1:** website pages (planned for v2, see below), mobile screens,
  arbitrary/custom components, importing the user's design system, real data sources,
  accounts/payments/history.
- **Possible later variants** (not v1): activity list items with a tone (e.g. a red
  marker for "refunded") or an icon instead of the initials avatar.

Keep the scope narrow. Don't add out-of-scope features without asking.

## v2: website pages (planned, not started)

v2 will extend PromptBoard to website pages: navbar, hero, product grid, about, gallery,
CTA and footer. It will use the **same pipeline** (prompt → LLM → Zod-validated JSON →
renderer).

**Don't build anything for websites yet.** But design v1 so v2 only *adds* things:
- **Schema:** model components as a discriminated union on a `type` field, so a new
  component is one new variant. Keep page-level structure (theme, layout, sections) separate
  from dashboard-specific parts, so a `website` page kind can be added next to `dashboard`
  later.
- **Renderer:** map each component `type` to its own render function through a registry or
  lookup, not one big `switch` mixed with layout code. Adding a component type should mean
  adding a schema variant and a render function, not changing the existing ones.
- Share theme tokens (colors, spacing, type sizes) across all components, so website
  sections reuse the same theming.

## Tech stack

| Part | Choice |
|---|---|
| Language | TypeScript everywhere |
| Plugin logic | Figma Plugin API + `@figma/plugin-typings` |
| Plugin UI | Plain HTML/CSS (+ TypeScript later). **No React** unless the UI grows |
| Bundler | esbuild (Figma needs single-file bundles) |
| Schema/validation | Zod, in `shared/` |
| Backend | Node.js + TypeScript with Hono |
| Hosting | Vercel or Cloudflare Workers (serverless) |
| AI | Claude API (JSON described in the prompt, validated with Zod) |

## Repo structure (npm workspaces monorepo)

```
plugin/   Figma plugin. manifest.json → dist/code.js, dist/ui.html; bundled by build.mjs
          (every build fails if dist/ has a key-shaped "sk-ant-…"; --prod = build:prod needs
          PROMPTBOARD_API_URL, https, its host in manifest allowedDomains, now ["none"])
  src/code.ts           sandbox entry: validateAndRender() for a bundled example or the
                        backend's dashboard (untrusted: always re-validated)
  src/ui.html           plain HTML/CSS + small inline script: prompt box (fetches
                        /api/generate; "Generating… N s"; result shows attempts + time;
                        422 issues as readable paths "Row 2 › card 1 › title", max 8)
                        + example picker. "__API_URL__"
                        is replaced by build.mjs (PROMPTBOARD_API_URL, default
                        http://localhost:8787); the host must be in manifest networkAccess
                        (localhost is in devAllowedDomains)
  src/messages.ts       UI ↔ sandbox message types
  src/render/           renderer: index.ts (page shell + rows), layout.ts (frame/text
                        helpers), theme.ts (RenderContext: resolved colours, mood, page
                        tint, hero KPI, textPaint), fonts.ts, card.ts (card base, empty
                        state, View all), badge.ts (tone badge), parts.ts, trend.ts
  src/render/preview/   review boards (not dashboards): palette.ts (palette swatches),
                        patternBoard.ts (one motif: pairs × themes × strengths)
  src/render/pattern/   wallpaper.ts: tile component (one vector per colour layer) +
                        grid of its instances (Figma's PATTERN fill can't be set)
  src/render/chart/     shared chart helper: scale.ts (pure maths: axis rounding,
                        bar layout, number formatting), segments.ts (pure donut maths:
                        "Other" grouping, percentages, arc angles), axes.ts (plot,
                        gridlines, axis labels, legend markers)
  src/render/components/  one file per component + index.ts registry (type → renderer;
                        the map must cover every type, so a missing renderer is a
                        type error)
server/   Backend (Hono on Cloudflare Workers) that calls the LLM; holds the API key.
          src/ must not use Node APIs (Workers); scripts/ run in Node.
  src/app.ts            createApp({ callModel }) (tests inject a fake model); Hono,
                        runtime-agnostic: CORS from ALLOWED_ORIGINS, 8 KB
                        body limit, JSON 404/500; routes /api/health, /api/generate
  src/rateLimit.ts      per-IP limit on POST /api/generate (CF-Connecting-IP) via the
                        GENERATE_LIMITER binding; runs before every other check; no
                        binding (Node dev server, tests) = no limit
  src/routes/generate.ts  request checks (GenerateRequestSchema) → dashboard; the
                        caller's theme/accent override the AI's (accent → style.primary);
                        output re-validated
  src/generate.ts       generateDashboard(prompt, env, callModel): up to MAX_ATTEMPTS calls;
                        each reply: strip a ```json fence → JSON.parse → normalizeModelOutput
                        → DashboardSchema. Parse/Zod failures retry by continuing the
                        conversation (the model's exact reply + feedback); refused,
                        api_error and max_tokens don't retry; no new attempt after
                        RETRY_DEADLINE_MS (45 s); each call's timeout is min(60 s, time
                        left of TOTAL_BUDGET_MS 80 s), under the plugin's 90 s. Never repairs output. Result lists each
                        failed attempt's issues and feedback
  src/llm/client.ts     callModel(messages, env): the only LLM call (Sonnet 5.5, no
                        output_config.format, effort "low", cached system prompt); returns
                        text + the assistant turn to replay, or a typed failure
                        (refused / max_tokens / no_api_key / api_error) + usage
  src/llm/feedback.ts   the retry message: Zod issues as "- path: message" (max 20, then
                        "…and N more"), or the not-a-JSON-object message
  src/llm/prompt.ts     SYSTEM_PROMPT, limits interpolated from tokens.ts; user's explicit
                        layout choices first, default layout only for the rest; ends
                        with schemaDescription() + an example in the model's shape
  src/config.ts         MODEL, MAX_ATTEMPTS, RETRY_DEADLINE_MS, TOTAL_BUDGET_MS,
                        CALL_TIMEOUT_MS, MAX_FEEDBACK_ISSUES, body limit, Env (ANTHROPIC_API_KEY,
                        GENERATION_ENABLED, ALLOWED_ORIGINS, GENERATE_LIMITER binding)
  src/errors.ts         sendError(): every non-200 is an ApiError { error, message, issues? }
  src/worker.ts         Cloudflare Workers entry
  wrangler.jsonc        Worker config (promptboard-api, workers.dev): ALLOWED_ORIGINS var,
                        GENERATE_LIMITER 3 per 60 s per IP. Secrets (API key,
                        GENERATION_ENABLED) are set with wrangler, never in the repo
  .dev.vars.example     local env template (copy to .dev.vars, gitignored; read by both
                        dev:server and dev:worker)
  src/llm/jsonSchema.ts DashboardSchema → the model's schema: limits (lengths, counts,
                        ranges, pattern, default) become description text; requireScalars
                        (every optional string/boolean required, "" = none);
                        schemaDescription() renders it as compact TypeScript for the
                        prompt; throws on a keyword it can't render
  src/llm/modelShape.ts normalizeModelOutput() (model shape → DashboardSchema input: "" on
                        an optional field → missing, unknown keys dropped; "" on a
                        required field is left for Zod to reject) and toModelShape()
                        (the prompt's example); both driven by DashboardSchema's JSON Schema
  scripts/              dev.ts (local Node server, :8787 or PORT; logs LLM spend; dev-only
                        --fake=retry / --fake=invalid via fakes.ts), test-api.ts
                        (in-process, fake model, free), print-json-schema.ts,
                        count-tokens.ts (free input-size check), smoke.ts (REAL calls through
                        the retry loop, asks first, budget guard; --forced-retry: canned
                        broken attempt 1, real attempt 2), spend.ts (ledger in
                        .spend-log.jsonl, attempt number per call)
shared/   @promptboard/shared, used by plugin AND server. Exports TS source directly
          (no build step).
  src/tokens.ts         design tokens + all limits (list lengths, text lengths)
  src/spans.ts          span → card width maths (used by schema and renderer)
  src/patterns/         pure pattern engine: geometry.ts (shapes, transforms, wrap,
                        path data M/L/C/Z), colors.ts (wallpaper colours from contrast
                        targets), tile.ts, choice.ts (PatternChoice), sets/<set>/<motif>.ts,
                        index.ts (registry set → motif); tests in scripts/test-patterns.ts
  src/color.ts          pure colour maths: resolveColor (palette name/hex → theme hex),
                        contrastRatio, mix, textSafe, readableFill (hero fill + ink)
  src/api.ts            /api/generate contract: GenerateRequestSchema, GenerateResponse,
                        ApiError codes; client-agnostic (plugin now, website later)
  src/schema/           Zod schema: primitives.ts, components/ (one file per type,
                        combined in components/index.ts), dashboard.ts (+ the hex
                        contrast check), style.ts (style + notes), issues.ts
                        (formatIssues(): Zod error → [{ path, message }], used by the
                        plugin's error display and the server's retry feedback)
  examples/             example dashboards (renderer test fixtures), exported as
                        "@promptboard/shared/examples"; test-cases.json covers edge
                        cases per component; invalid/ holds ones meant to fail. An entry
                        has `data` (one dashboard), `variants` (several side by side:
                        the style preview) or `board` (a review board, e.g. "palette")
  scripts/              test-schema.ts (Node-only; has its own tsconfig)
scripts/  check-no-secrets.mjs: fails if a directory contains an Anthropic key ("sk-ant-"
          + 20 or more key chars; plugin build, deploy:check). Not the bare "sk-ant": the
          SDK's doc comment "`sk-ant-req-...`" reaches the Worker's source map
design/   Design notes and exports (screenshots of rendered output, etc.)
docs/     PROJECT.pdf, DESIGN_SPEC.md, case study, screenshots, diagrams
```

- `tsconfig.base.json` at the root holds shared compiler settings; each package extends it.
- `code.ts` runs in Figma's sandbox (canvas access, no DOM). `ui.html` runs in an iframe
  (DOM, no canvas). They communicate via `postMessage`.
- Figma's UI iframe can't load external script files. When the UI gets TypeScript, bundle it
  and inline it into `ui.html` in `build.mjs`.
- `shared/src` and `plugin/src` must not use Node.js APIs; they run in Figma's sandbox.
  Their tsconfigs deliberately exclude Node types.

## Renderer rules

- **Validate before drawing.** code.ts runs `DashboardSchema.safeParse`; on failure it
  shows errors (figma.notify + UI) and draws nothing. The renderer only takes `Dashboard`.
- **No hard-coded design values.** Every colour, size, gap, radius and font comes from
  `tokens.ts`; colours via `ctx.paint("tokenName", opacity?)`. Tokens that differ by
  theme are keyed `{ light, dark }` and read with `ctx.theme`.
- **Styles (DESIGN_SPEC §8).** Radii and tints come from `ctx.mood`; a palette colour
  used as text goes through `ctx.textPaint(name, background)` (≥ 4.5:1); computed
  colours (tints, hero fill/ink) via `ctx.paintHex()`, always derived from tokens.
  Status/trend badges stay green/red/grey in every style.
- **Everything is auto-layout** with readable layer names ("KPI card / Revenue",
  "Nav item / Overview (active)"). Use `frame()` / `text()` / `append()` from layout.ts;
  FILL sizing is set in `append()` because it needs the parent.
- Cards get fixed widths from `cardWidths()`; in each row the tallest card hugs and the
  others fill its height.
- New dashboards never overlap: the first on a page is centred in view; later ones go
  `canvasGap` (120) to the right of everything on the page (`placeOnCanvas` in render/index.ts).
- Charts: plot, Y axis and X labels are plain frames (`plainFrame()`) because shapes are
  placed by data value; everything around them is auto-layout. Shapes get constraints so
  they stretch with the card. Put chart maths in `chart/scale.ts` / `chart/segments.ts` (no `figma.*`).
- **Never `SCALE` text.** Axis labels are fixed-width, placed by x/y, constraints `MIN`
  (Y labels `MAX` horizontally). SCALE on text multiplied the line chart's X labels ~643×
  (Jan was 18,871 px wide; the rest were pushed off the card and clipped).
- **Build top-down.** Attach a frame to its fixed-width parent *before* setting FILL on
  its children. A FILL chain built detached passes through a ~1 px width and then grows,
  which fires constraints. `chartBody(ctx, card, …)` appends itself to the card first.
- Donut segments are real arcs (ellipse + `arcData`), one per segment.
- Empty lists render `emptyState()` from card.ts; `viewAll` uses `viewAllLink()`.
- Tone badges (KPI trend, table status) use `badge()` from badge.ts.
- Tables are row by row; non-first columns are fixed-width units and the first column
  FILLs (Figma has no flex weights).
- Mixed weight/colour in one paragraph (activity "**actor** action") uses `richText()`
  from layout.ts: one text node with runs, so it wraps and truncates as a whole.
- Long text in fixed-width slots truncates with "…": pass `maxLines` to `text()` and append
  with `{ h: "FILL" }`, or call `truncate(node, lines)` after resizing to a fixed width.
  The line limit must be set *after* the width is fixed (auto height → truncation →
  maxLines); set earlier, it didn't stick and table text wrapped onto 2–3 lines.
- Badges with `maxWidth` truncate their last text part; never clip text with `clipsContent`
  (clipping showed the middle of the text: "attent").
- Import Zod as `import * as z from "zod"` (not `{ z }`), so esbuild can drop Zod's
  unused locales: this keeps the plugin bundle ~250 KB instead of ~850 KB.
- The plugin sets `z.config({ jitless: true })` because Figma's sandbox may block eval.

## Schema rules

- **Layout = rows of components.** Dashboard → `rows[]` → `components[]` (1–4) with an
  optional `span`. Maps 1:1 to Figma auto-layout; the AI never handles coordinates.
- **Components are a discriminated union on `type`.** To add a type: spec section →
  limits in `tokens.ts` → schema file in `components/` → add to `componentSchemas`.
- **Never hard-code limits in the schema.** Import them from `tokens.ts`.
- **Keep it JSON-Schema friendly** (it becomes the schema description in the LLM's prompt):
  no transforms; cross-field checks via `refine`/`superRefine` with readable messages,
  since those messages are fed back to the AI on retry.
- **Reject, don't truncate.** Over-limit lists fail validation; `viewAll: true` signals
  "there's more". Display values are pre-formatted strings; chart values are numbers.
- Export `z.output` types for the renderer (`Dashboard`) and `z.input` for AI output
  (`DashboardInput`).
- When the schema changes, update the examples and `scripts/test-schema.ts` too.

## Key decisions (don't reverse without discussion)

- **Figma plugin, not a website.** The REST API can't easily create designs; a plugin can.
- **AI outputs structured JSON, not drawings or code.** Output stays consistent and on-brand,
  and broken output is caught before rendering.
- **Prebuilt components arranged by the AI**, not free-placed rectangles.
- **Dashboards first, websites in v2.** A narrow v1 done well beats a broad, rough one.
  Keep the schema and renderer extensible so website sections can be added later.
- **Renderer first, AI second.** A good renderer makes AI bugs easy to see.
- **The API key lives only on the backend.** Never put it in plugin code, which ships to users.
- **One repo, TypeScript everywhere**, so plugin and server share one schema.
- **Zod guarantees shape and limits; the retry loop fixes failures.** The model gets the
  schema as a description in its system prompt (no API-enforced output format; see
  Phase 4 decisions). The server validates with Zod and retries with the issues as
  feedback (max 3 attempts). Never trim or repair AI output; stripping a ```json fence
  around the whole reply counts as parsing.

## Phase 4 decisions

- **Model:** `claude-sonnet-5-5` by default, in one config constant so it's easy to switch.
  The 4.8 eval compares Sonnet 5.5 vs Haiku 5.5. No Opus.
- **Hosting:** Cloudflare Workers (free tier). Hono app is runtime-agnostic; a Node entry
  is for local dev only.
- **No refusal fallback, no beta headers.** A refusal returns 502 `refused`.
- **No structured outputs (tried in 4.4, dropped).** Sending DashboardSchema as
  `output_config.format` was rejected on every request with 400 "The compiled grammar
  is too large, which would cause performance issues". It was at the documented limits
  (24 optional properties, max 24; 2 union properties, max 16). Making every optional
  scalar required (24 → 2 optional, no new unions) still got the same 400, so the size
  comes from the structure itself (6-way component union in `rows[].components[]`, each
  variant with nested arrays), which the docs say can fail even under every limit.
  Shrinking it would mean cutting components or splitting the request, so we switched:
  the schema is described in the cached system prompt, and Zod + retries guarantee the
  result. Rejected requests cost nothing.
- **Model shape: every field present.** The model always gives every string and
  boolean ("" = none, spans always given); `normalizeModelOutput()` maps that back to
  DashboardSchema before Zod, so the plugin receives exactly DashboardSchema.
- **Budget: $5 of prepaid credits for all of Phase 4** (auto-reload off). Before every
  real LLM run, state the estimated cost and wait for approval. Keep smoke tests minimal;
  cache the system prompt.
- **Portfolio demo is a video.** The deployed server keeps a strict per-IP rate limit and
  an env flag that turns generation off ("demo disabled" error).
- **4.7: deploy-ready, not deployed.** Going live adds an abuse surface and upkeep for
  little visible gain while visitors watch a video; it's needed only if the plugin is
  published to Figma Community (Phase 6 decision). Everything is in place to go live in
  ~15 minutes (see "Going live later").
- **Rate limit:** Cloudflare's Rate Limiting binding, 3 per 60 s per IP (periods can only
  be 10 or 60 s). Per location and approximate: a brake, not a hard cap. The money cap is
  the prepaid Anthropic credits with auto-reload off. No global daily cap (would need a
  Durable Object).
- **Demo switch = a Workers secret** (`GENERATION_ENABLED`), not a `vars` entry: it takes
  effect in seconds with no build, and `wrangler deploy` never resets it.

## Going live later (manual steps; not done)

1. Create a free Cloudflare account (dash.cloudflare.com; no card needed).
2. `cd server && npx wrangler login` (browser login, stored on this machine).
3. Optional, recommended: a separate Anthropic API key just for production
   (`promptboard-prod`), so it can be revoked without touching local dev.
4. `npx wrangler secret put ANTHROPIC_API_KEY` (paste the key; before the first deploy
   wrangler offers to create the Worker), then `npm run demo:off` so it starts with
   generation off.
5. `npm run deploy` (runs deploy:check first). On the first deploy, pick the workers.dev
   subdomain; the URL is `https://promptboard-api.<subdomain>.workers.dev`.
6. Put that URL in `plugin/manifest.json` `allowedDomains` (replacing `"none"`; keep
   localhost in `devAllowedDomains`), then
   `PROMPTBOARD_API_URL=<url> npm run build:prod` and test in Figma.

Then: free checks (`curl <url>/api/health`; a POST while off → 503), `npm run demo:on`,
one real generation (~$0.02, ask first), `npm run demo:off` when done.

**CPU-limit risk:** the free plan allows 10 ms CPU per request. Waiting on the LLM doesn't
count; `JSON.parse`, normalizing and Zod (jitless) do. Unmeasured: run
`npx wrangler tail` during the first real request and look for "exceeded CPU". If it's
exceeded: the $5/month paid plan, or cheaper validation.

**Cost:** Workers free plan, workers.dev URL, secrets and rate limiting are $0; LLM
~$0.01–0.03 per generation (up to ~$0.08 with 3 attempts). Production calls aren't in
`npm run spend`; check the Anthropic console. **Shut down:** `npm run demo:off`
(seconds) → `cd server && npx wrangler delete` (removes Worker + URL) → revoke the key.

## Long-term direction (don't build yet)

Users may later generate dashboards from a chatbot on a PromptBoard website; the plugin
would receive the result via a short code and only draw it. So:
- Keep `/api/generate` independent of the plugin: no plugin-specific fields or assumptions
  in the request or response.
- Keep CORS config easy to extend to a website origin (one list, not per-route logic).

## Roadmap

1. Define the design system in code (changed from the PDF's "design by hand in Figma"):
   `docs/DESIGN_SPEC.md` + `shared/src/tokens.ts`. **Done.**
2. Define the schema in `shared/src/schema/` + 3 example dashboards. **Done.**
3. Build the renderer with no AI: a hardcoded description renders cleanly. Hardest phase.
4. Add the AI: backend calls the LLM, validates the result with Zod, retries on failure.
   Order from here: 4.7 deploy-ready (done) → 4.9 style layer (B1 schema + renderer +
   Style preview, B2 prompt rules + notes in the UI) → 4.10 Indian-textile patterns
   (C1 engine + kantha, C2–C5 one motif each, C6 schema + prompt) → bold mood → 4.8
   Sonnet vs Haiku eval (on the prompt we'll ship).
5. Polish: prompt UI, theme/color picker, loading/error states, realistic data, and a
   dashboard width option (e.g. 1280 / 1440 / 1920) set by the renderer, not the AI.
6. Package for the portfolio: README, demo GIF, case study, maybe Figma Community.

**Current status:** monorepo skeleton set up; the plugin shows a "PromptBoard" window.
Phases 1 (design spec + tokens), 2 (schema + examples) and 3 (renderer) done. Phase 3:
step 1 (example picker, validation, page shell, sidebar, top bar, KPI card) and
step 2 (line + bar charts, shared chart helper), step 3 (donut chart) and step 4 (data
table) and step 5 (activity list) done, all verified in Figma. All six component types
have renderers (placeholderCard.ts deleted).

Phase 4 in progress: step 4.1 (shared `formatIssues()`, `server/src/llm/jsonSchema.ts`,
`npm run schema:json`) done; 4.2 (Hono skeleton: /api/health, /api/generate returning
the SaaS fixture, request checks, CORS, error mapping, `npm run test:api`) done; 4.3
(plugin prompt box → local server → validate-then-render) done, verified in Figma.
4.4 (real LLM call, single attempt: prompt, client, spend ledger, smoke script) done,
verified in Figma (2 real prompts rendered and followed the user's choices). Structured
outputs dropped after the "compiled grammar is too large" 400 (see Phase 4 decisions);
now schema-in-prompt + normalize + Zod. Smoke test: 4/4 valid on the first attempt
(incl. teal accent, 6-plan donut, pie → donut, full-width bar on top, requested order),
~$0.012–0.027 per call, 6–9 s.
4.5 (retry loop: continue the conversation with Zod feedback, max 3 attempts, no retry on
refused / api_error / max_tokens, 45 s deadline for a new attempt) done, verified in Figma
(real dashboard rendered; server log shows the attempts). Forced retry (canned reply with a 61-char title and spans
1/2 + 1/3): attempt 2 fixed both and changed nothing else ($0.03). Smoke --layout: 4/4 on
the first attempt, 4/4 final ($0.06). Phase 4 spend so far $0.19 of $5. Next: 4.6 (end to
end in Figma: UI shows the attempt count and readable 422 issues).
4.6 done, tested in Figma: UI timer, "first attempt / after N attempts", readable issue
paths (max 8); server total budget 80 s (per call min(60 s, time left), 1 SDK retry);
dev-only `--fake=retry|invalid` (canned attempt 1 on every request, not just the first).
Figma checks passed: --fake=retry twice in a row ("after 2 attempts", timer visible),
--fake=invalid (red 422 with readable paths, nothing drawn), server stopped ("Can't
reach the server…"), example picker unchanged.
4.7 deploy-ready, NOT deployed (decision: go live later, if ever; see "Going live later"):
wrangler.jsonc, per-IP rate limit (3/60 s, 6 API tests), API-key scan on the plugin build
and the Worker bundle, build:prod checks (URL set, https, in allowedDomains; manifest still
["none"]), demo:on/off as a Workers secret. Free checks passed: deploy:check (1.48 MB,
gzip 267 KB); wrangler dev with generation off: 503, 503, 503, then 429.
4.9 B1 done, reviewed in Figma (orange hero with dark text, pink dashed line, two-colour
donut). Decisions: keep the text-contrast fix in all moods, keep dark hero text, keep the
8%/10% page tint. Built: schemaVersion 2 with
`style` { mood, primary, secondary } + `notes`; 13-colour palette (light + dark shades,
all ≥ 3:1); hex contrast check (rejects e.g. #F97316 on light, 2.8:1); playful mood;
hero KPI; secondary colour in line/donut/avatars; insta-creator example; Style preview
(4 dashboards) and Palette swatches in the picker. Prompt: only renamed accent →
style.primary (rules are B2). Dev server saves each reply to server/.smoke/dev/.
Minimal changes on purpose: "View all" and avatar initials are now ≥ 4.5:1 (moved
toward the text colour), which shifts them slightly in saas (dark), fitness, test-cases.
Part C (patterns) approved plan: wallpaper (default) / doodle edges / both; sets
"Indian textiles" (paisley, block-print buti, Kalamkari-style floral without lotus or
figures, bandhani, Ajrakh-style geometric) and "Retro groovy" (swirl bands, retro
flower); layered multi-colour original geometry; strength by contrast targets, default
MEDIUM; colours default both; pattern on → floating opaque sidebar + top bar, page
padding 48, gaps 40; all text stays on opaque surfaces. B2 prompt rules are written
together with the pattern rules in C9 (one prompt-cache rewrite).
C1 built, waiting for Figma review (DESIGN_SPEC §8.5): render time in the plugin
("drawn in N s"). Spike result: PATTERN fills are rejected by the plugin runtime (only
SOLID/GRADIENT/IMAGE/VIDEO/SHADER), merged vectors and instances both worked (236 vs
294 ms); chose instances: the tile is a component "Pattern tile / Paisley (edit to
recolour the wallpaper)" placed 40 px right of the dashboard; the wallpaper is a
locked absolute frame of its instances. Engine in shared/src/patterns/ (geometry,
colours from contrast targets, tile wrap, registry; `npm run test:patterns`); pattern
layout 48/40 with floating sidebar + top bar (`patternRowSpacing`); paisley motif;
picker: "Pattern board: paisley" and "Pattern in context: paisley". Until C9 a pattern
is a renderer option from example entries (`Example.patterns`), not in the schema.
Backlog: Kalamkari-style birds (peacock, parrot) as a later motif.

Edge-case fixture: "Test cases (dark)" (`shared/examples/test-cases.json`, replaced
`donut-cases.json`) covers donut, table and activity list states.

Fixed and verified in Figma: chart X-axis labels (were ~643× too wide, only "Jan"
visible) via top-down `chartBody` and no SCALE on text; line and bar charts.

Data table (step 4, verified in Figma): `components/dataTable.ts` (+ `badge.ts`,
`viewAllLink()` and `emptyState()` in `card.ts`). viewAll link and empty state (header
kept) work. Fixed and verified: text wrapped instead of truncating (`maxLines` was set
before the width was fixed; now `truncate()`), and the clipped status badge showed the
middle of its text ("attent"; now truncates to "Needs atte…").

Activity list (step 5, verified in Figma): `components/activityList.ts`. Line 1 is one `richText()` node
(actor Medium + action muted, max 2 lines, so the action is what's cut); time is 1 line.
`initials()` (parts.ts) now skips non-letters ("#ops-bot" → "O", no letters → "?"); this
also affects the sidebar and top-bar avatars.

Donut decisions (built and verified in Figma, dark and light):
- **Per-theme ramp:** `accentOpacity.donutRamp.light` `[1, 0.7, 0.45, 0.25]`, `.dark`
  `[1, 0.75, 0.55, 0.4]` (25% nearly vanished on dark). Picked via `ctx.theme`.
- **"Other" legend row shows only the percentage**, no value (the renderer can't format
  a summed value without the unit). No schema change.

## Commands (run from the repo root)

```
npm install         # install all workspaces
npm run build       # bundle plugin → plugin/dist (local server; fails on an API key in dist)
npm run build:prod  # PROMPTBOARD_API_URL=https://… required; host must be in allowedDomains
npm run dev         # rebuild plugin on save
npm run typecheck   # tsc --noEmit across all packages (esbuild doesn't type-check)
npm run test:schema # validate shared/examples + check broken cases fail
npm run test:patterns # pattern engine: path data, seamless tiles, contrast targets
npm run schema:json # print + check the prompt's schema description (-- --json adds the JSON Schema)
npm run dev:server  # local backend on http://localhost:8787 (restarts on save; REAL LLM)
                    #   -- --fake=retry (canned broken attempt 1, real attempt 2)
                    #   -- --fake=invalid (always broken: free 422); demo mode:
                    #   GENERATION_ENABLED=false npm run dev:server
npm run test:api    # API tests in-process (fake model: no network, no LLM, free)
npm run count-tokens # free: input tokens of one generation request (needs the key)
npm run smoke       # REAL LLM calls (costs money; asks first; -- --layout adds prompt 4;
                    #   -- --forced-retry: one canned broken reply, real fix attempt)
npm run spend       # LLM spend so far vs the $5 Phase 4 budget
npm run dev:worker  # wrangler dev: Workers runtime + rate limiter locally; reads
                    #   server/.dev.vars (REAL LLM if the key is set and generation on)
npm run deploy:check # free: wrangler dry-run bundle (size) + API-key scan; uploads nothing
npm run deploy      # deploy:check, then wrangler deploy (needs wrangler login; not done yet)
npm run demo:off    # production: generation off (Workers secret; no redeploy)
npm run demo:on     # production: generation on
```

Load in Figma desktop: Plugins → Development → Import plugin from manifest… →
`plugin/manifest.json`.
