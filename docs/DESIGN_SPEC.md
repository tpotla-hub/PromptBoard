# PromptBoard Design Spec (v1: Dashboards)

This is the **source of truth for how PromptBoard output looks**. The renderer
(roadmap Phase 3) draws exactly what this spec describes. The JSON format that
carries the data is defined in `shared/src/schema/` (see §6).
`shared/src/tokens.ts` holds the same values as typed constants. Change both
together. If they disagree, this document wins.

All sizes are in px.

---

## 1. Style principles

The goal is **restrained and professional**, in the spirit of Linear and Stripe,
and deliberately not the generic AI-dashboard look.

These principles define the **minimal** mood, the default. Other moods (playful)
are opt-in exceptions with their own rules in §8; with no style words in the
prompt, output follows this section exactly.

| Principle | Rule | Why |
|---|---|---|
| Borders, not shadows | Cards are a `surface` fill with a 1px `border` on a slightly tinted `background`. No drop shadows, glows or blur. | Heavy shadows and glows are the clearest sign of a template look. Borders read as precise and calm. |
| One accent, used rarely | Accent appears only in: the active nav item, the primary chart series, donut segments, bar fills and "View all" links. | When everything is highlighted, nothing is. A rare accent points the eye at what matters. |
| Numbers first | Key numbers use `text` at the largest size. Labels around them use `textMuted`. | People read dashboards for the numbers, so the hierarchy leads straight to them. |
| Flat colour only | No gradients, glassmorphism, emoji or decorative illustrations. | Flat colour stays sharp, works in both themes and is easy to edit in Figma. |
| Few weights | Inter Regular (400), Medium (500), Semi Bold (600) only. No Bold. | Hierarchy comes from size and colour, which looks calmer than heavy type. |
| Generous whitespace | 24px card padding, 24px between cards, 32px around content. | Space is what makes a dense data screen feel calm instead of cramped. |

### Where colour is allowed

| Colour | Allowed uses | Never |
|---|---|---|
| `accent` | Active nav item (icon + 12% tinted background), primary chart line, bars, donut segments, "View all" links, avatar tint (12%) | Page or card backgrounds, KPI values, body text, borders |
| `positive` / `negative` | Trend badges, table status badges | Chart series, titles, large areas |
| Everything else | Neutrals (`background`, `surface`, `border`, `text`, `textMuted`) | — |

---

## 2. Tokens

### 2.1 Spacing

A 4/8 grid. Token names are the value divided by 4, so the name always tells you
the size.

| Token | `space[0]` | `space[1]` | `space[2]` | `space[3]` | `space[4]` | `space[6]` | `space[8]` | `space[12]` |
|---|---|---|---|---|---|---|---|---|
| Value | 0 | 4 | 8 | 12 | 16 | 24 | 32 | 48 |

**Why:** a 4/8 grid makes everything line up, and a small fixed set stops
one-off values (13, 18, 22…) from creeping in. Every padding and gap in this
spec comes from this table.

### 2.2 Corner radius

| Token | Value | Used for |
|---|---|---|
| `sm` | 4 | Badges, status pills, bar tops |
| `md` | 6 | Small controls (date range pill, nav items) |
| `lg` | 8 | Cards |
| `full` | 9999 | Avatars, legend dots |

**Why:** small radii read as professional tools. Large radii (16px and up) read
as consumer apps or AI templates.

### 2.3 Typography

Font: **Inter** (free, built into Figma, designed for screens).

| Token | Size | Line height | Weight | Letter spacing | Used for |
|---|---|---|---|---|---|
| `pageTitle` | 24 | 32 | 600 Semi Bold | -1% | Top bar title |
| `sectionTitle` | 16 | 24 | 600 Semi Bold | 0 | Card titles |
| `bigNumber` | 32 | 40 | 600 Semi Bold | -2% | KPI values, donut centre total |
| `body` | 14 | 20 | 400 Regular | 0 | Table cells, activity text, product name |
| `label` | 13 | 20 | 500 Medium | 0 | KPI labels, nav items, table headers, legend labels |
| `small` | 12 | 16 | 400 Regular | 0 | Axis labels, timestamps, trend text, badges |

**Why:** six styles cover every element, and each has one clear job. Large text
gets slightly tighter letter spacing, a standard correction that makes big
numbers look solid rather than loose.

### 2.4 Colour

Eight semantic tokens per theme. Components refer only to these names, never to
raw hex values, so switching theme means swapping one set of values.

| Token | Light | Dark | Role |
|---|---|---|---|
| `background` | `#F7F7F8` | `#0B0B0D` | Page behind the cards |
| `surface` | `#FFFFFF` | `#141417` | Cards, sidebar, top bar |
| `border` | `#E4E4E7` | `#26262B` | 1px borders, dividers, gridlines |
| `text` | `#18181B` | `#EDEDEF` | Primary text, key numbers |
| `textMuted` | `#71717A` | `#8B8B93` | Labels, axes, timestamps |
| `accent` | `#3E63DD` | `#3E63DD` | Default; **replaced by the user's choice** |
| `positive` | `#15803D` | `#3FB950` | Upward trends, good statuses |
| `negative` | `#B42318` | `#F85149` | Downward trends, bad statuses |

**Why these neutrals:** slightly cool greys, never pure black or white. Pure
`#000` on `#FFF` is harsh, and these feel calmer while staying high-contrast.

**Why this default accent:** a muted blue, deliberately not the purple-to-pink
common in AI products.

**Accessibility:** `textMuted`, `positive` and `negative` all reach WCAG AA
(≥ 4.5:1) on `surface` in both themes, so muted and status text stays readable.

#### Swappable accent

The accent is the dashboard's **primary** colour (`style.primary`, §8.1): a
palette name or a checked hex. Everything accent-related derives from it with
opacity, so any accent works in both themes without extra values:

| Derived use | Value |
|---|---|
| Tinted background (active nav item, avatar) | accent at **12%** opacity |
| Donut segments, in order | Light: accent at **100%, 70%, 45%, 25%**. Dark: **100%, 75%, 55%, 40%** (25% nearly vanishes on the dark `surface`). A 5th "Other" segment uses `textMuted` |
| Trend and status badge backgrounds | `positive` / `negative` at **12%** opacity |

---

## 3. Page layout

```
┌──────────┬──────────────────────────────────────────────────────┐
│          │ Top bar (fill × 64)                                  │
│ Sidebar  ├──────────────────────────────────────────────────────┤
│ 240 ×    │  32 padding                                          │
│ fill     │  ┌─────────┐ 24 ┌─────────┐ 24 ┌─────────┐ ← row      │
│          │  │ KPI 1/3 │    │ KPI 1/3 │    │ KPI 1/3 │            │
│          │  └─────────┘    └─────────┘    └─────────┘            │
│          │  24                                                  │
│          │  ┌──────────────────────┐ 24 ┌─────────┐              │
│          │  │ Line chart 2/3       │    │ Donut   │              │
│          │  └──────────────────────┘    └─────────┘              │
│          │  …                                                   │
└──────────┴──────────────────────────────────────────────────────┘
               1440 wide · min 900 tall · grows with content
```

| Property | Value |
|---|---|
| Frame | **1440** wide (fixed); **900** minimum height, grows to fit content; fill `background` |
| Sidebar | **240** wide (fixed), fills frame height |
| Main column | Remaining **1200** wide; vertical auto-layout: top bar, then content |
| Top bar | Fills width, **64** tall (fixed) |
| Content area | Vertical auto-layout, padding **32**, **24** between rows |
| Row | Horizontal auto-layout, fills width, **24** between cards |
| Canvas placement | First dashboard on a page is centred in view; each later one goes **120** to the right of everything already on the page, top-aligned with the previous dashboard |

**Frame structure** (auto-layout tree):

```
Dashboard (horizontal, fixed 1440, hug height, min 900)
├─ Sidebar (fixed 240, fill height)
└─ Main (vertical, fill width, fill height)
   ├─ Top bar (fill width, fixed 64)
   └─ Content (vertical, fill width, hug height, padding 32, gap 24)
      ├─ Row (horizontal, fill width, hug height, gap 24)
      │  ├─ Card (fixed width from span, stretch height)
      │  └─ …
      └─ …
```

### How cards arrange in rows

- Each card has a **span**: `1/4`, `1/3`, `1/2`, `2/3`, `3/4` or `1/1`. A row's
  spans add up to 1.
- Card width = `span × (1136 − 24 × (cardsInRow − 1))`, where 1136 is the
  content width (1200 − 2 × 32). Examples:
  - three × ⅓ → 362.67 each
  - four × ¼ → 266 each
  - two × ½ → 556 each
  - ⅔ + ⅓ → 741.33 + 370.67
  - ¾ + ¼ → 834 + 278
  - full → 1136
- Cards in a row **stretch to the tallest card** in that row, so rows have even
  bottom edges.

**Typical arrangement:**

1. KPI row: 3–4 KPI cards (`1/3` or `1/4` each).
2. Chart row: line or bar chart `2/3` + donut `1/3`, or two charts at `1/2`.
3. Detail row: data table `2/3` + activity list `1/3`, or a full-width table.

**Why fixed spans:** a few allowed widths keep every layout looking deliberate,
even when the AI chooses the arrangement. This is the "prebuilt components, not
free placement" decision applied to layout.

**Why the frame grows:** real dashboards scroll. Cutting content at 900 would
look broken, so 900 is a minimum, not a fixed size.

---

## 4. Shared conventions

### 4.1 Card base

Every component except the sidebar and top bar is a card.

| Property | Value |
|---|---|
| Fill / border | `surface`, 1px `border` (inside) |
| Radius | `lg` (8) |
| Layout | Vertical auto-layout, padding **24**, gap **16** between header and body |
| Width / height | Width from span; height hugs content, stretched to row height |
| Header | Horizontal: title (`sectionTitle`, `text`) on the left; optional right side (legend or "View all") pushed to the right |

### 4.2 Empty state

Shown when a component's list is empty (`bars`, `segments`, table `rows`, activity
`items`). A line chart always has data, so it has no empty state.

- The header stays.
- The body becomes a frame at least **160** tall, with centred text "No data yet"
  (`body`, `textMuted`).

**Why:** cards keep their size and the row stays even, so an empty card doesn't
collapse and break the layout.

### 4.3 "View all" link

When a data table or activity list has `viewAll: true`, show "View all" (`label`,
`accent`) on the right of the card header. It means "there's more data than shown".

Lists are never cut by the renderer. The schema rejects lists over their limit,
so the AI must pick the items to show and set `viewAll` itself.

**Why:** in Phase 4 invalid output triggers a retry with the error message sent
back to the AI. Silently cutting lists would hide mistakes instead of fixing them.

### 4.4 Data formatting rule

- **Display values are pre-formatted strings** (e.g. `"$48,210"`, `"12.4%"`,
  `"2 min ago"`). The renderer draws them as given.
- **Chart values are plain numbers**, so the renderer can scale them. Axis
  labels are given as strings, or derived by rounding.

**Why:** the AI handles formatting and the renderer just draws. That keeps
currency and locale logic out of the plugin and matches the core principle: the
AI decides *what*, the renderer decides *how*.

### 4.5 Text limits

Every text field has a maximum length (`textLimits` in `tokens.ts`), sized so the
text fits its slot at its type style. The schema rejects anything longer, so long
AI output can't break a layout.

| Slot | Max chars | Slot | Max chars |
|---|---|---|---|
| Page title | 40 | Card title | 40 |
| Page subtitle | 80 | KPI label | 32 |
| Date range | 24 | KPI value | 16 |
| App name | 24 | Trend change | 10 |
| Nav label | 20 | Trend comparison | 24 |
| User name | 32 | Axis label | 12 |
| Series / legend label | 24 | Chart prefix / suffix | 4 |
| Donut display value | 12 | Donut centre value | 10 |
| Donut centre label | 16 | Table column label | 20 |
| Table cell | 32 | Status badge text | 16 |
| Activity actor | 32 | Activity action | 80 |
| Activity time | 16 | Icon name | 32 |

Even within the limit, text that still doesn't fit (e.g. a narrow table column)
is truncated with "…" as described per component.

### 4.6 Icons

Icons are a **16×16** slot coloured with `textMuted` (or `accent` when active).
Where the icons come from (most likely a small, fixed set of Lucide SVGs) is
decided in Phase 3. Components must render correctly with an empty placeholder
slot.

---

## 5. Components

Size terms: **fixed** = set size; **hug** = fits its content; **fill** = takes
the remaining space in its parent.

### 5.1 Sidebar

```
┌──────────────────────┐
│ ▣ Acme Analytics     │  product row
│                      │
│ ▦ Overview      ◀ active (accent icon, 12% accent bg)
│ ▦ Orders             │
│ ▦ Customers          │  nav items
│ ▦ Products           │
│                      │
│        (spacer)      │
│ (AB) Alex Brown      │  user row
└──────────────────────┘
```

| Part | Layout | Style |
|---|---|---|
| Sidebar frame | Vertical; fixed **240** wide, fill height; padding **16**, gap **24** between sections; right border 1px `border` | `surface` fill |
| Product row | Horizontal, hug height, gap **12** | 24×24 `accent` square (radius `md`) + product name (`body` Semi Bold 600, `text`) |
| Nav list | Vertical, fill width, gap **4** | — |
| Nav item | Horizontal, fill width, fixed **36** tall, padding x **12**, gap **12**, centred vertically, radius `md` | Icon (`textMuted`) + label (`label`, `textMuted`) |
| Nav item (active) | Same as nav item | Background `accent` 12%, icon `accent`, label `text` |
| Spacer | Fill height | Pushes the user row to the bottom |
| User row | Horizontal, gap **12** | 32 avatar (initials, `small` Medium, `accent` 12% fill, `accent` text) + name (`label`, `text`) |

**Data:** `appName`, `navItems[{ label, icon?, active? }]` (4–8 items), `user?{ name }`

**States:**
- At most one item is marked active (the schema rejects more). If none is, the
  first one is shown as active.
- Without `user`, the user row is hidden.

### 5.2 Top bar

```
┌────────────────────────────────────────────────────────────────┐
│ Overview                               [ Last 30 days ▾ ] (AB) │
│ Store performance at a glance                                  │
└────────────────────────────────────────────────────────────────┘
```

| Part | Layout | Style |
|---|---|---|
| Top bar frame | Horizontal; fill width, fixed **64** tall; padding x **32**; space between; centred vertically; bottom border 1px `border` | `surface` fill |
| Title block | Vertical, hug | Title (`pageTitle`, `text`); optional subtitle (`small`, `textMuted`) |
| Right group | Horizontal, hug, gap **12** | — |
| Date range pill | Horizontal, fixed **32** tall, padding x **12**, gap **8**, radius `md`, 1px `border` | Text (`label`, `text`) + chevron icon (`textMuted`) |
| Avatar | 32×32, radius `full` | Same as the sidebar avatar |

**Data:** `title`, `subtitle?`, `dateRange?` (e.g. `"Last 30 days"`). These are
top-level dashboard fields. Without `dateRange`, the pill is hidden.

**States:**
- With a subtitle, the title block holds two lines. Title is 24/32 and subtitle
  12/16, which fits in 64.
- Without a subtitle, the title is centred alone.

### 5.3 KPI card

```
┌──────────────────────────┐
│ Revenue                  │  label
│ $48,210                  │  value
│ [↑ 12.4%] vs last month  │  trend
└──────────────────────────┘
```

| Part | Layout | Style |
|---|---|---|
| Card | Card base, but gap **8** (no header) | — |
| Label | Hug | `label`, `textMuted` |
| Value | Hug | `bigNumber`, `text` |
| Trend row | Horizontal, gap **8**, centred vertically | — |
| Trend badge | Horizontal, fixed **20** tall, padding x **8**, gap **4**, radius `sm` | Arrow + change (`small` Medium); colour and 12% background by meaning (see states) |
| Comparison | Hug | `small`, `textMuted` |

**Data:** `label`, `value` (string), `trend?{ direction: "up" | "down" | "flat", change (string, e.g. "12.4%"), comparison? (string, e.g. "vs last month"), upIsGood? (default true) }`

**States:**
- The **arrow** always shows direction: ↑ up, ↓ down, → flat.
- The **colour** shows whether the change is good, using `upIsGood`:

| Direction | `upIsGood: true` (default, e.g. revenue) | `upIsGood: false` (e.g. churn, costs) |
|---|---|---|
| Up | `positive` | `negative` |
| Down | `negative` | `positive` |
| Flat | `textMuted` on `border` | `textMuted` on `border` |

- **No trend:** the trend row is hidden. **No comparison:** only the badge shows.

**Why separate direction and meaning:** a rising churn rate is bad news. Colouring
by direction alone would show it in green and mislead the reader.

### 5.4 Line chart card

```
┌─────────────────────────────────────────────────┐
│ Revenue over time            ● This year ┅ Last │  header + legend
│ 60k ─────────────────────────────────────────── │
│ 40k ──────────────╱╲──────────╱───────────────  │  plot (240)
│ 20k ────╱───╲───╱───╲───╱──────────────────────  │
│   0 ─────────────────────────────────────────── │
│      Jan  Feb  Mar  Apr  May  Jun  Jul  Aug     │  x labels
└─────────────────────────────────────────────────┘
```

| Part | Layout | Style |
|---|---|---|
| Card | Card base | — |
| Header | Card header; legend on the right **only when there are 2 series** | Legend items gap **12**; each item is an 8px accent dot (primary) or a short dash matching the comparison line, then the name (`small`, `textMuted`), gap **8** |
| Plot area | Fill width, fixed **240** tall | — |
| Gridlines | **4** horizontal lines, evenly spaced, from 0 to a rounded max (see *Axis rules* below) | 1px `border` |
| Y labels | Left column, fixed **40** wide, **8** from the plot, right-aligned, centred on each gridline | `small`, `textMuted` |
| X labels | Below the plot, gap **8**, centred under their points; the first and last align to the plot edges | `small`, `textMuted`, truncated with "…" |
| Primary series | One vector path through the points, which run edge to edge across the plot | 2px `accent`, round joins and caps; drawn on top |
| Comparison series | Polyline | 2px `textMuted`, dashed 4/4 |

No area fill, point markers or gradients.

**Axis rules** (shared with the bar chart):
- The axis max is the data max rounded up to a tidy step: the step is 1, 1.5, 2,
  2.5, 3, 4, 5, 6 or 8 × a power of ten, so labels read like 0 / 30 / 60 / 90.
  All-zero data gets a 0–3 axis.
- Labels add `yPrefix` / `ySuffix` (`$30k`, `45 min`); zero is just `$0` / `0`.
  Without a suffix, values ≥ 10,000 are shortened (`12k`, `1.2M`).
- Plot, Y axis and X labels are plain frames (shapes are placed by value);
  everything around them is auto-layout. Shapes (gridlines, lines, bars) use
  constraints, so they stretch if a designer resizes the card.
- Axis labels are fixed-width text placed by x/y, **never `SCALE`d**: a scaled
  text box multiplies its own width. If a designer resizes the card, labels stay
  put; re-rendering places them correctly.
- The chart body is attached to the card before its plot and axes are built, so
  every fill width is the real one from the start.

**Data:** `title`, `xLabels[]` (2–24), `series[{ name, values[] }]` (1–2 series; each `values` has the same length as `xLabels`), optional `yPrefix` / `ySuffix` (e.g. `"$"`, `"k"`)

**States:**
- **1 series:** no legend.
- **2 series:** legend shown; the first series is primary.
- **Many x labels (> 12):** show every second label.
- No empty state: a line chart always has at least 2 points.

### 5.5 Bar chart card

| Part | Layout | Style |
|---|---|---|
| Card | Card base | — |
| Plot area | Fill width, fixed **240** tall; same gridlines, y labels and axis rules as the line chart | — |
| Bars | Vertical bars from the baseline; equal widths; gap between bars = 40% of bar width; max **40** wide, centred as a group if narrower. A 0 value draws no bar (its label stays) | `accent`, top corners radius `sm` |
| X labels | Centred under each bar, gap **8**; each may use bar width + gap, never past the plot edge | `small`, `textMuted`, truncated with "…" if too long |

**Data:** `title`, `bars[{ label, value }]` (3–12 bars), optional `yPrefix` / `ySuffix`

**States:**
- **Few bars (3–5):** bars hit the 40 max width and the group is centred.
- **Many bars (6–12):** bars narrow to fit.
- **Empty:** empty state. (1–2 bars or more than 12 are rejected by the schema.)

### 5.6 Donut chart card

```
┌──────────────────────────────────────┐
│ Sales by channel                     │
│    ╭───╮      ● Online    $24k  50%  │
│   │ $48k│     ● Retail    $14k  29%  │
│    ╰───╯      ● Wholesale  $7k  15%  │
│               ● Other            6%  │
└──────────────────────────────────────┘
```

| Part | Layout | Style |
|---|---|---|
| Card | Card base | — |
| Body | Horizontal, gap **32**, centred vertically. If the card is too narrow (< 400), switches to vertical | — |
| Ring | Fixed **160×160**, **24** thick; segments clockwise from 12 o'clock. Each segment is a Figma arc (ellipse with `arcData`, inner radius 0.7) so it can be selected and recoloured; a 0 value draws no arc but stays in the legend | Accent ramp by theme (§2.4): light 100/70/45/25%, dark 100/75/55/40%; "Other" uses `textMuted` |
| Centre | Centred in the ring | Total (`sectionTitle`, `text`); optional label below (`small`, `textMuted`) |
| Legend | Vertical, fill width, gap **12** | — |
| Legend row | Horizontal, gap **8**: dot, label (fill, truncated with "…"), value, percentage (fixed **32** wide, so the columns line up) | 8px dot (segment colour); label `label` `text`; value `body` `text`; % `small` `textMuted`, right-aligned |

The centre total uses `sectionTitle` rather than `bigNumber` because 32px text
crowds a 112px hole.

**Data:** `title`, `segments[{ label, value: number, displayValue? }]` (empty or 2–6), `centerValue?` (formatted total, e.g. `"$48k"`), `centerLabel?` (e.g. `"Total"`).

- The renderer computes the percentages as whole numbers that always add up to
  exactly 100% (largest remainder method; plain rounding can give 99% or 101%).
- The legend shows `displayValue`, or the raw number if it's missing.
- The centre shows `centerValue`. Without it, the centre shows only `centerLabel`,
  or nothing. The renderer doesn't format a total itself, because only the AI
  knows the currency or unit.

**States:**
- **2–4 segments:** shown as given, sorted largest first.
- **5–6 segments:** the largest 4 are shown, and the rest are summed into "Other".
  Its legend row shows only the percentage (no value): the sum can't be
  formatted by the renderer, which doesn't know the currency or unit.
- **Empty, or all values 0:** empty state.

### 5.7 Data table

```
┌─────────────────────────────────────────────────────────┐
│ Top products                                   View all │
│ PRODUCT              ORDERS     REVENUE     STATUS      │  header row
│─────────────────────────────────────────────────────────│
│ Linen shirt             412     $12,360     [In stock]  │  row (48)
│─────────────────────────────────────────────────────────│
│ Canvas tote             388      $9,700     [Low]       │
└─────────────────────────────────────────────────────────┘
```

| Part | Layout | Style |
|---|---|---|
| Card | Card base | — |
| Table | Vertical, fill width, gap 0 | — |
| Header row | Horizontal, fill width, fixed **36** tall, centred vertically; bottom border 1px `border` | `label`, `textMuted` |
| Body row | Horizontal, fill width, fixed **48** tall, centred vertically; bottom border 1px `border` (none on the last row), drawn as the row's own stroke | — |
| Cell | Padding x **12**; first column gets weight 2, others weight 1, so column widths line up across rows. In Figma: other columns have a fixed width of 1 unit (table width ÷ (columns + 1)) and the first column fills the rest, so a wider card widens the first column | — |
| Text cell | Left-aligned, single line, truncated with "…" | `body`, `text` (first column) or `textMuted` (others) |
| Number cell | Right-aligned (header too) | `body`, `text` |
| Status cell | Badge, left-aligned: fixed **20** tall, padding x **8**, radius `sm`; max width = the cell's inner width (longer text is truncated with "…") | `small` Medium; tone `positive`/`negative`/`neutral` → that colour + 12% background (`neutral` = `textMuted` on `border`); same badge as the KPI trend |

**Data:** `title`, `columns[{ label, type: "text" | "number" | "status" }]` (2–5 columns), `rows[{ cells[] }]` (0–8 rows), `viewAll?`

- Each row has one cell per column, in column order.
- Cells are strings, except in status columns, where they are
  `{ text, tone: "positive" | "negative" | "neutral" }`.

**Why cells are an ordered array, not `{ columnKey: value }`:** the AI
produces fixed-shape arrays more reliably than objects with
arbitrary keys, and the schema can check that each row has the right number of
cells.

**States:**
- **1–8 rows:** all shown; `viewAll: true` adds the "View all" link.
- **Empty:** the header row is kept and the empty state shows below it.

### 5.8 Activity list

```
┌────────────────────────────────────┐
│ Recent activity           View all │
│ (JD) Jane Doe placed order #1042   │
│      2 min ago                     │
│ (MK) Mike Kim refunded order #1038 │
│      1 h ago                       │
└────────────────────────────────────┘
```

| Part | Layout | Style |
|---|---|---|
| Card | Card base | — |
| List | Vertical, fill width, gap **16** | — |
| Item | Horizontal, fill width, gap **12**, top-aligned | — |
| Avatar | 32×32, radius `full`, initials centred | `accent` 12% fill, initials `small` Medium `accent` |
| Text block | Vertical, fill width, gap **4** | Line 1: actor (`body` Medium 500, `text`) + action (`body`, `textMuted`), max **2 lines**, truncated with "…"; Line 2: time (`small`, `textMuted`), **1 line**, truncated with "…" |

Line 1 is one paragraph: the actor comes first and is always shown in full
(it's at most 32 characters), so when the text is too long it's the action
that gets cut.

**Data:** `title`, `items[{ actor, action, time }]` (0–6 items, e.g. `{ actor: "Jane Doe", action: "placed order #1042", time: "2 min ago" }`), `viewAll?`.

**Initials** come from `actor`: the first letter of each of the first two words
that contain a letter, skipping symbols and digits (`"Jane Doe"` → JD,
`"#ops-bot"` → O, `"Mary-Jane O'Neil"` → MO). A name with no letters shows `?`.
The same rule applies to the sidebar and top-bar avatars.

**States:**
- **1–6 items:** all shown; `viewAll: true` adds the "View all" link.
- **Long text:** cut at 2 lines (time at 1 line).
- **Stretched card** (a taller card in the same row): the list stays
  top-aligned and the extra space is left at the bottom.
- **Empty:** empty state (the header, and "View all" if set, stay).

Every avatar uses the same accent tint (single-accent rule, §1).

---

## 6. Schema

The JSON the AI produces and the renderer reads is defined with Zod in
`shared/src/schema/`. Every limit in it (list lengths, text lengths, spans) is
imported from `tokens.ts`, so this spec, the tokens and the schema can't drift
apart.

```
Dashboard
  kind: "dashboard", schemaVersion: 2
  title, subtitle?, dateRange?          → top bar (5.2)
  theme: "light" | "dark"
  style: { mood?, primary?, secondary? } → §8 (mood "minimal", primary "blue" by default)
  sidebar: { appName, navItems[4–8], user? }                 (5.1)
  rows[1–6]: { components[1–4] }        → each row is a horizontal group of cards (§3)
  notes[0–3]: string (max 120 chars)    → shown in the plugin, never drawn (§8.4)

Component: one of (chosen by its "type" field)
  kpi · lineChart · barChart · donutChart · dataTable · activityList   (5.3–5.8)
  each with an optional span: "1/4" | "1/3" | "1/2" | "2/3" | "3/4" | "1/1"
```

**Span rule:** within a row, give every component a span or none. If all have
one, they must add up to 1. With none, the cards get equal widths.

**Adding a component type** (e.g. v2 website sections):
1. Describe it in this spec.
2. Add its limits to `tokens.ts`.
3. Add a schema file in `shared/src/schema/components/` and list it in
   `components/index.ts`.

Example dashboards live in `shared/examples/`; `npm run test:schema` validates
them.

---

## 7. Not in v1

- Sparklines or mini-charts in KPI cards, buttons, filters or tabs on cards,
  tooltips, chart point markers, area fills.
- Website page sections. Those are v2 and will reuse these tokens. Website
  layout values will go in a `layout.website` group next to `layout.dashboard`.

**Why:** these extras are what make AI dashboards look busy. They're good
optional variants later, once the core looks right.

---

## 8. Styles (opt-in)

The AI picks a style from bounded options; the renderer decides how each looks.
`style` sits at page level, so v2 website pages can reuse it. With no style words
in the prompt the result is the **minimal** mood: exactly §1–§5.

### 8.1 Colours: primary and secondary

`style.primary` (default `"blue"`, today's `#3E63DD`) and an optional
`style.secondary`, each a **palette name** or a **hex**.

**Palette** (`tokens.ts` `palette`): 13 named colours, each with a light and a
dark shade, so one name works in both themes:

| Name | Light | Dark | Name | Light | Dark |
|---|---|---|---|---|---|
| blue | `#3E63DD` | `#3E63DD` | saffron | `#D9730D` | `#FFA94D` |
| indigo | `#4F46E5` | `#818CF8` | marigold | `#B87A00` | `#FFC53D` |
| violet | `#7C3AED` | `#A78BFA` | green | `#15803D` | `#4ADE80` |
| pink | `#E5488F` | `#F472B6` | teal | `#0D9488` | `#2DD4BF` |
| rose | `#E11D48` | `#FB7185` | peacock | `#0E7490` | `#22B8CF` |
| madder | `#B3261E` | `#F0716A` | slate | `#475569` | `#94A3B8` |
| orange | `#E8590C` | `#FB923C` | | | |

**Contrast rules** apply wherever colour carries data or text:

| Use | Minimum | How |
|---|---|---|
| Data colours (lines, bars, donut, legend dots) | **3:1** on the card surface | Palette shades are tuned to pass (checked by `test:schema`); a hex that fails is **rejected** with a readable message, and the AI retries |
| Coloured text ("View all", avatar initials) | **4.5:1** on what it sits on | The renderer moves the colour toward the theme's `text` until it passes |
| Text on the hero card | **4.5:1** on the fill | White or dark ink, whichever contrasts more; if neither passes, the fill is darkened |

**Decorative uses are exempt** and may use light tints, so a colour like pink can
feel soft: the page tint, the date-pill tint, avatar and active-item tints (and
patterns, later).

**Where the secondary colour goes** (in every mood, only when there is one):

| Part | With a secondary | Without |
|---|---|---|
| Line chart, 2nd series (still dashed) | secondary | `textMuted` |
| Donut segments | P, S, P, S at 100/100/55/55% (light) or 100/100/65/65% (dark) | the accent ramp (§2.4) |
| Avatars (12% tint + initials) | secondary | accent |
| Page tint and pill tint (playful) | secondary | primary |
| Bars, primary line, active nav item, logo, "View all" | primary | primary |

**Status and trend badges stay green/red/grey** in every style: their colour
carries meaning (good/bad), which brand colours must not override.

### 8.2 Moods

| | Minimal (default) | Playful |
|---|---|---|
| When | No style words, or "clean", "professional" | "fun", "playful", "vibrant", "colourful", "cute" |
| Page background | `background` | `background` tinted 8% (light) / 10% (dark) with the secondary colour (or primary) |
| Card radius | 8 | 16 |
| Nav items, date pill | radius 6; pill has a border | full pills; the date pill gets a 14% tint, no border |
| Badges | radius 4 | full pills |
| Logo | radius 6 | circle |
| Hero KPI | — | The **first KPI card** is filled with the primary colour; label, value and comparison in ink (label and comparison at 80% if that still reaches 4.5:1); the trend badge becomes a solid surface pill with its tone-coloured text |

Everything else (borders not shadows, flat colour, type, spacing) stays as §1 in
every mood. "Bold" is planned after playful is reviewed.

### 8.3 Review boards

The plugin's example picker has a **Style preview** (one dashboard in each mood ×
theme, same colours) and **Palette swatches** (every colour in both themes: data
shade with its contrast, page tint, pill tint, hero fill with ink). Review boards
are for design review only; they are never part of a dashboard.

### 8.4 Notes

`notes` (0–3, each max 120 characters) are the AI's short messages to the user
about anything it substituted or couldn't do ("Gradients aren't supported; used
flat orange and pink"). The plugin shows them with the result; they are never
drawn on the canvas.

### 8.5 Patterns (step C1: paisley wallpaper)

Opt-in decorative wallpaper behind the dashboard. Off unless asked for. Until
step C9 adds `style.pattern` to the schema, a pattern is a renderer option set
by example entries; the AI can't turn it on yet.

**Choice** (`PatternChoice`, `shared/src/patterns/choice.ts`): `set`
(`indianTextiles`; `retroGroovy` later), `motif`, `placement` (`wallpaper`
default, `doodles` and `both` from C2), `strength` (`subtle` | `medium`
default | `bold`), `colors` (`primary` | `secondary` | `both` default).

**Layout with a pattern on** (`patternLayout` in tokens):
- Page padding 48; gap 40 between sidebar and main column, top bar and rows,
  rows, and cards. Rows are 1440 − 48 − 240 − 40 − 48 = **1064** wide
  (`patternRowSpacing`; `cardWidths()` takes the spacing).
- Sidebar and top bar float as cards: surface fill, 1px border on all sides,
  the mood's card radius.
- All text stays on opaque surfaces; nothing is drawn over cards.

**Colours: from contrast targets** (`patternStrength`, `wallpaperColors()`):
- Base = page background mixed with the decorative colour (secondary, else
  primary): light 5 / 8 / 12 %, dark 16 / 20 / 24 % (a deep tone, never
  black). Cards must stand apart from it by ≥ 1.15:1 (plus their border);
  the base is pushed further if not.
- Each motif layer has a weight (1 soft, 2 mid, 3 strong) and is mixed from
  the base toward its colour until it reaches its target against the base:

  | | subtle | medium | bold |
  |---|---|---|---|
  | light | 1.15 / 1.3 / 1.5 | 1.25 / 1.5 / 1.85 | 1.4 / 1.75 / 2.1 |
  | dark | 1.3 / 1.55 / 1.85 | 1.5 / 1.9 / 2.35 | 1.7 / 2.15 / 2.5 |

  Never above 2.2:1 (light) / 2.6:1 (dark). These are decorative tints, so
  the 3:1 data minimum doesn't apply (§8.1).

**How it's drawn.** Figma's PATTERN fill can't be set from a plugin (the
runtime only accepts SOLID, GRADIENT, IMAGE, VIDEO and SHADER fills), so:
- The tile is a **component** named "Pattern tile / Paisley (edit to recolour
  the wallpaper)": base fill + one vector per colour layer, named by layer,
  colour role and weight ("Echo bands · primary, mid"). It is placed on the
  canvas 40 px right of the dashboard's top-right corner.
- The wallpaper is a locked, clipped "Wallpaper" frame at the bottom of the
  dashboard (absolute, stretches with it), filled with instances of the tile
  plus two spare rows. Recolouring the tile recolours the whole wallpaper.

**Motifs** are original geometry built in code from cubic Béziers (nothing
traced), multi-colour and layered, and repeat seamlessly (shapes crossing a
tile edge are copied to the opposite side). Path data uses only M, L, C, Z.
- **Paisley** (1, Indian textiles; inspired by paisley/buta in block prints
  and shawls): 210 × 240 tile, two paisleys (the second mirrored and
  half-dropped). Layers: body, leaves, echo bands, core, outline band,
  flowers (belly flower + buti), flower centres, dots (border + triads).
  Parameters: echoes 1–3 (2), petals 5–8 (6), dot spacing (8).

**Review boards.** "Pattern board: paisley": 3 colour pairs (a orange + pink,
b indigo + madder, c teal + marigold) × light/dark × 3 strengths, swatches
320 × 320 labelled motif·theme·strength·pair ("1·L·M·b"), each with a small
card showing its contrast with the base, plus a parameter strip. "Pattern in
context: paisley": Instagram (light, playful, medium) and SaaS analytics
(dark, minimal, subtle).
