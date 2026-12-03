import {
  accentOpacity,
  colors,
  defaultRowSpacing,
  getMotif,
  mix,
  moods,
  patternRowSpacing,
  resolveColor,
  textSafe,
  wallpaperColors,
  type Motif,
  type PatternChoice,
  type RowSpacing,
  type WallpaperColors,
  type ColorTokens,
  type Dashboard,
  type KpiComponent,
  type MoodTokens,
  type ThemeName,
} from "@promptboard/shared";

/** Theme tokens plus the style's second colour (equal to the accent when there's none). */
export type ColorName = keyof ColorTokens | "secondary";

/** Render options that aren't in the schema yet (C1: patterns come from example entries until C9). */
export interface RenderOptions {
  pattern?: PatternChoice;
}

/** A pattern that is on: what to draw and its colours (DESIGN_SPEC.md §8.5). */
export interface ActivePattern {
  choice: PatternChoice;
  motif: Motif<any>;
  colors: WallpaperColors;
}

/** Everything components need to know about the current theme and style. */
export interface RenderContext {
  /** Current theme, for the few tokens that differ by theme (e.g. the donut ramp). */
  theme: ThemeName;
  /** Mood preset (DESIGN_SPEC.md §8.2): radii, page tint, hero card. */
  mood: MoodTokens;
  /** Theme colours with the style applied: accent = primary, secondary = secondary (or primary). */
  colors: Record<ColorName, string>;
  /** Whether the dashboard has a secondary colour (otherwise secondary-coloured parts fall back). */
  hasSecondary: boolean;
  /** Page background: the theme's, tinted in moods with a page tint. */
  pageBackground: string;
  /** Colour for decorative tints (page tint, pill, avatar): secondary if there is one, else primary. */
  decorColor: string;
  /** The pattern, if one is on. Then the sidebar and top bar float as cards, spacing is 48/40. */
  pattern?: ActivePattern;
  /** Row width and card gap (wider gaps with a pattern on). */
  rowSpacing: RowSpacing;
  /** The KPI drawn as the filled hero card (moods with heroKpi): the first KPI on the page. */
  heroKpi?: KpiComponent;
  /** Solid fill for a colour token, optionally at an opacity (0–1). */
  paint(name: ColorName, opacity?: number): SolidPaint[];
  /** Solid fill for a colour computed from tokens (tints, ink on a fill). */
  paintHex(hex: string, opacity?: number): SolidPaint[];
  /** A colour token used as TEXT on `background`: adjusted until it reaches the text contrast minimum. */
  textPaint(name: ColorName, background: string): SolidPaint[];
}

export function createContext(dashboard: Dashboard, options: RenderOptions = {}): RenderContext {
  const theme = dashboard.theme;
  const { style } = dashboard;
  const primary = resolveColor(style.primary, theme);
  const secondary = style.secondary !== undefined ? resolveColor(style.secondary, theme) : undefined;
  const resolved: Record<ColorName, string> = { ...colors[theme], accent: primary, secondary: secondary ?? primary };
  const mood = moods[style.mood];
  const decorColor = secondary ?? primary;
  const paintHex = (hex: string, opacity = 1): SolidPaint[] => [{ type: "SOLID", color: hexToRgb(hex), opacity }];
  const choice = options.pattern;
  const pattern: ActivePattern | undefined = choice && {
    choice,
    motif: getMotif(choice.set, choice.motif),
    colors: wallpaperColors(theme, choice.strength, primary, secondary, choice.colors),
  };

  return {
    theme,
    mood,
    colors: resolved,
    hasSecondary: secondary !== undefined,
    // With a pattern, the page is the wallpaper's base (it replaces the mood's page tint).
    pageBackground: pattern ? pattern.colors.ground : mix(resolved.background, decorColor, mood.pageTint[theme]),
    decorColor,
    pattern,
    rowSpacing: pattern ? patternRowSpacing : defaultRowSpacing,
    heroKpi: mood.heroKpi ? firstKpi(dashboard) : undefined,
    paint: (name, opacity = 1) => paintHex(resolved[name], opacity),
    paintHex,
    textPaint: (name, background) => paintHex(textSafe(resolved[name], background, theme)),
  };
}

function firstKpi(dashboard: Dashboard): KpiComponent | undefined {
  for (const row of dashboard.rows) {
    for (const component of row.components) if (component.type === "kpi") return component;
  }
  return undefined;
}

/** What an avatar's or active item's 12% tint looks like on the surface (for text contrast). */
export function subtleTintOn(base: string, color: string): string {
  return mix(base, color, accentOpacity.subtle);
}

/** "#3E63DD" → Figma RGB (0–1 channels). Hex is already validated by the schema. */
export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}
