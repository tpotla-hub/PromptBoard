// PromptBoard design tokens.
//
// These values mirror docs/DESIGN_SPEC.md, which is the source of truth.
// Change both together. If they disagree, the spec wins.
//
// Values only, no logic: the renderer (Phase 3) reads these and converts them
// to Figma properties (e.g. hex → RGB, letterSpacing % → Figma PERCENT units).

/* ------------------------------------------------------------------ */
/* Spacing: 4/8 grid. Key = value / 4, so space[6] === 24.             */
/* ------------------------------------------------------------------ */

export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  6: 24,
  8: 32,
  12: 48,
} as const;

export type SpaceToken = keyof typeof space;

/* ------------------------------------------------------------------ */
/* Corner radius                                                       */
/* ------------------------------------------------------------------ */

export const radius = {
  sm: 4, // badges, status pills, bar tops
  md: 6, // small controls (date range pill)
  lg: 8, // cards
  full: 9999, // avatars, legend dots
} as const;

export type RadiusToken = keyof typeof radius;

/* ------------------------------------------------------------------ */
/* Typography: Inter, three weights only                               */
/* ------------------------------------------------------------------ */

export const fontFamily = "Inter" as const;

/** Figma style names for each weight, used with figma.loadFontAsync. */
export const fontWeightStyle = {
  400: "Regular",
  500: "Medium",
  600: "Semi Bold",
} as const;

export type FontWeight = keyof typeof fontWeightStyle;

export interface TextStyle {
  /** Font size in px. */
  readonly fontSize: number;
  /** Line height in px. */
  readonly lineHeight: number;
  readonly fontWeight: FontWeight;
  /** Letter spacing as a percentage of font size (e.g. -2 = -2%). */
  readonly letterSpacing: number;
}

export const typography = {
  pageTitle: { fontSize: 24, lineHeight: 32, fontWeight: 600, letterSpacing: -1 },
  sectionTitle: { fontSize: 16, lineHeight: 24, fontWeight: 600, letterSpacing: 0 },
  bigNumber: { fontSize: 32, lineHeight: 40, fontWeight: 600, letterSpacing: -2 },
  body: { fontSize: 14, lineHeight: 20, fontWeight: 400, letterSpacing: 0 },
  label: { fontSize: 13, lineHeight: 20, fontWeight: 500, letterSpacing: 0 },
  small: { fontSize: 12, lineHeight: 16, fontWeight: 400, letterSpacing: 0 },
} as const satisfies Record<string, TextStyle>;

export type TypographyToken = keyof typeof typography;

/* ------------------------------------------------------------------ */
/* Color                                                               */
/* ------------------------------------------------------------------ */

export type ThemeName = "light" | "dark";

export interface ColorTokens {
  /** Page background behind cards. */
  readonly background: string;
  /** Card and sidebar fill. */
  readonly surface: string;
  /** 1px borders, dividers, chart gridlines. */
  readonly border: string;
  /** Primary text and key numbers. */
  readonly text: string;
  /** Labels, axis text, timestamps. */
  readonly textMuted: string;
  /** Default accent. Replaced at render time by the user's chosen accent. */
  readonly accent: string;
  /** Upward trends, success statuses. */
  readonly positive: string;
  /** Downward trends, failure statuses. */
  readonly negative: string;
}

/** Default accent: a muted blue, used when the user doesn't choose one. */
export const DEFAULT_ACCENT = "#3E63DD";

export const colors = {
  light: {
    background: "#F7F7F8",
    surface: "#FFFFFF",
    border: "#E4E4E7",
    text: "#18181B",
    textMuted: "#71717A",
    accent: DEFAULT_ACCENT,
    positive: "#15803D",
    negative: "#B42318",
  },
  dark: {
    background: "#0B0B0D",
    surface: "#141417",
    border: "#26262B",
    text: "#EDEDEF",
    textMuted: "#8B8B93",
    accent: DEFAULT_ACCENT,
    positive: "#3FB950",
    negative: "#F85149",
  },
} as const satisfies Record<ThemeName, ColorTokens>;

/**
 * Opacities applied to the (user-chosen) accent, so a single accent color
 * works in both themes without extra hex values.
 */
export const accentOpacity = {
  /** Tinted backgrounds: active nav item, avatar fills. */
  subtle: 0.12,
  /**
   * Donut segments in order, per theme. A 5th+ segment ("Other") uses `textMuted`.
   * Dark is higher at the bottom: 25% accent nearly vanishes on the dark surface.
   */
  donutRamp: {
    light: [1, 0.7, 0.45, 0.25],
    dark: [1, 0.75, 0.55, 0.4],
  },
} as const satisfies { subtle: number; donutRamp: Record<ThemeName, readonly number[]> };

/** Opacity for subtle positive/negative backgrounds (trend and status badges). */
export const statusBadgeOpacity = 0.12;

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

export const layout = {
  dashboard: {
    /** Desktop frame. Width is fixed; height is a minimum and grows with content. */
    frameWidth: 1440,
    frameMinHeight: 900,
    sidebarWidth: 240,
    topBarHeight: 64,
    /** Padding around the content area (right of sidebar, below top bar). */
    contentPadding: space[8],
    /** Vertical gap between rows. */
    rowGap: space[6],
    /** Horizontal gap between cards in a row. */
    cardGap: space[6],
    /** Allowed card widths, as fractions of the content row. */
    cardSpans: ["1/4", "1/3", "1/2", "2/3", "3/4", "1/1"],
    maxRows: 6,
    minComponentsPerRow: 1,
    maxComponentsPerRow: 4,
    /** Space between dashboards placed side by side on the canvas. */
    canvasGap: 120,
  },
  // v2: a `website` group will sit next to `dashboard`.
} as const;

export type CardSpan = (typeof layout.dashboard.cardSpans)[number];

/* ------------------------------------------------------------------ */
/* Component constants shared across components                        */
/* ------------------------------------------------------------------ */

/** Width of every border, divider and outline. */
export const borderWidth = 1;

export const card = {
  padding: space[6],
  gap: space[4],
  radius: radius.lg,
  borderWidth,
  /** Minimum body height so empty cards don't collapse. */
  emptyMinHeight: 160,
} as const;

export const iconSize = 16;
export const avatarSize = 32;

/* ------------------------------------------------------------------ */
/* Component-specific constants (see DESIGN_SPEC.md, "Components")      */
/* ------------------------------------------------------------------ */

/** Plot and axes shared by the line and bar charts (DESIGN_SPEC.md §5.4–5.5). */
const chartAxes = {
  plotHeight: 240,
  /** Horizontal gridlines from 0 to a rounded max, evenly spaced. */
  gridlines: 4,
  yAxisLabelWidth: 40,
  /** Between the plot and its axis labels (below it and to its left). */
  axisLabelGap: space[2],
} as const;

export const components = {
  sidebar: {
    padding: space[4],
    sectionGap: space[6],
    logoSize: 24,
    productRowGap: space[3],
    userRowGap: space[3],
    navItemGap: space[1],
    navItemHeight: 36,
    navItemPaddingX: space[3],
    navItemIconGap: space[3],
    navItemRadius: radius.md,
    minNavItems: 4,
    maxNavItems: 8,
  },
  topBar: {
    paddingX: space[8],
    gap: space[3],
    dateRangeHeight: 32,
    dateRangePaddingX: space[3],
    dateRangeGap: space[2],
  },
  kpiCard: {
    gap: space[2],
    trendGap: space[2],
    badgePaddingX: space[2],
    badgeGap: space[1],
    badgeHeight: 20,
  },
  /** Shared by the line and bar charts (same plot, gridlines and axes). */
  chart: chartAxes,
  lineChart: {
    ...chartAxes,
    lineWidth: 2,
    comparisonDash: [4, 4],
    legendGap: space[3],
    legendDotSize: 8,
    /** Between a legend marker (dot or dash) and its name. */
    legendMarkerGap: space[2],
    minSeries: 1,
    maxSeries: 2,
    minPoints: 2,
    maxPoints: 24,
    /** Above this many x labels, show every second one. */
    maxXLabels: 12,
  },
  barChart: {
    ...chartAxes,
    minBars: 3,
    maxBars: 12,
    barGapRatio: 0.4, // gap between bars as a fraction of bar width
    maxBarWidth: 40,
    barRadius: radius.sm,
  },
  donutChart: {
    diameter: 160,
    thickness: 24,
    legendGap: space[3],
    legendRowGap: space[2],
    legendDotSize: 8,
    /** Fixed width of the percentage column, fits "100%", so legend columns line up. */
    legendPercentWidth: 32,
    bodyGap: space[8],
    /** Below this card width, the legend moves under the ring. */
    stackBelowWidth: 400,
    /** Segments drawn with the accent ramp; any beyond are summed into "Other". */
    maxNamedSegments: 4,
    minSegments: 2,
    maxSegments: 6,
  },
  dataTable: {
    headerRowHeight: 36,
    rowHeight: 48,
    cellPaddingX: space[3],
    /** Width weight of the first column; others are 1. */
    firstColumnWeight: 2,
    minColumns: 2,
    maxColumns: 5,
    maxRows: 8,
    statusBadgeHeight: 20,
    statusBadgePaddingX: space[2],
  },
  activityList: {
    itemGap: space[4],
    itemInnerGap: space[3],
    textGap: space[1],
    maxTextLines: 2,
    maxItems: 6,
  },
} as const;

/* ------------------------------------------------------------------ */
/* Text limits: max characters per text slot, so long AI output can't   */
/* break layouts. Sized to fit each slot's width at its type style.     */
/* ------------------------------------------------------------------ */

export const textLimits = {
  // Page & top bar
  pageTitle: 40,
  pageSubtitle: 80,
  dateRange: 24,
  // Sidebar
  appName: 24,
  navLabel: 20,
  iconName: 32,
  userName: 32,
  // Cards (shared)
  cardTitle: 40,
  // KPI card
  kpiLabel: 32,
  kpiValue: 16,
  trendChange: 10,
  trendComparison: 24,
  // Charts
  axisLabel: 12,
  seriesName: 24,
  legendLabel: 24,
  valueAffix: 4,
  displayValue: 12,
  centerValue: 10,
  centerLabel: 16,
  // Data table
  columnLabel: 20,
  tableCell: 32,
  statusText: 16,
  // Activity list
  actor: 32,
  action: 80,
  time: 16,
} as const;

export type TextLimit = keyof typeof textLimits;
