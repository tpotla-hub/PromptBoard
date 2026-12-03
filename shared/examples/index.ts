// Example dashboards, importable as "@promptboard/shared/examples".
// `data` is typed `unknown` on purpose: callers must validate it with
// DashboardSchema before using it, exactly like AI output.

import coffeeShop from "./coffee-shop.json";
import fitnessApp from "./fitness-app.json";
import instaCreator from "./insta-creator.json";
import tooManyCards from "./invalid/too-many-cards.json";
import saasAnalytics from "./saas-analytics.json";
import testCases from "./test-cases.json";
import type { PatternChoice } from "../src/patterns/choice";

export interface Example {
  id: string;
  label: string;
  /** True for examples that are meant to fail validation. */
  invalid?: boolean;
  /** One dashboard. */
  data?: unknown;
  /** Several dashboards, drawn side by side (each validated on its own). */
  variants?: unknown[];
  /** A review board that isn't a dashboard, drawn by the plugin's preview renderer. */
  board?: "palette" | "paisley";
  /**
   * A pattern per dashboard (index-aligned with `variants`; [0] for `data`).
   * Renderer options until the schema gets `style.pattern` in step C9.
   */
  patterns?: (PatternChoice | undefined)[];
}

/**
 * The style preview: one dashboard in each mood × theme, same colours, so the
 * moods can be compared side by side. Titles say which variant is which.
 */
function styleVariants(base: unknown, colors: string): unknown[] {
  const variants: { mood: string; theme: "light" | "dark" }[] = [
    { mood: "minimal", theme: "light" },
    { mood: "playful", theme: "light" },
    { mood: "minimal", theme: "dark" },
    { mood: "playful", theme: "dark" },
  ];
  return variants.map(({ mood, theme }) => {
    const d = JSON.parse(JSON.stringify(base)) as { title: string; theme: string; style: { mood: string } }; // structuredClone may be missing in Figma's sandbox
    d.title = `${mood[0].toUpperCase()}${mood.slice(1)} · ${theme} · ${colors}`;
    d.theme = theme;
    d.style.mood = mood;
    return d;
  });
}

function paisley(strength: PatternChoice["strength"]): PatternChoice {
  return { set: "indianTextiles", motif: "paisley", placement: "wallpaper", strength, colors: "both" };
}

export const examples: Example[] = [
  { id: "coffee-shop", label: "Coffee shop sales (light)", data: coffeeShop },
  { id: "saas-analytics", label: "SaaS analytics (dark)", data: saasAnalytics },
  { id: "fitness-app", label: "Fitness app (light)", data: fitnessApp },
  { id: "insta-creator", label: "Instagram creator (playful, orange + pink)", data: instaCreator },
  {
    id: "style-preview",
    label: "Style preview: orange + pink (4 dashboards)",
    variants: styleVariants(instaCreator, "orange + pink"),
  },
  { id: "palette", label: "Palette swatches (light + dark)", board: "palette" },
  { id: "pattern-paisley", label: "Pattern board: paisley (3 pairs × light/dark × 3 strengths)", board: "paisley" },
  {
    id: "pattern-in-context",
    label: "Pattern in context: paisley (Instagram light medium, SaaS dark subtle)",
    variants: [instaCreator, saasAnalytics],
    patterns: [paisley("medium"), paisley("subtle")],
  },
  { id: "test-cases", label: "Test cases (dark)", data: testCases },
  {
    id: "too-many-cards",
    label: "Invalid example (error test)",
    invalid: true,
    data: tooManyCards,
  },
];
