// Validates the example dashboards and shows how invalid input is reported.
// Run with: npm run test:schema
//
// 1. Every file in shared/examples/ must pass DashboardSchema.
// 2. Each broken case must FAIL, and its error message is printed.
// Exits with code 1 if either expectation is not met.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as z from "zod";
import { examples as exampleList } from "../examples";
import { colors, contrast, contrastRatio, DashboardSchema, palette, paletteNames, type DashboardInput } from "../src";

const examplesDir = join(dirname(fileURLToPath(import.meta.url)), "..", "examples");

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const indent = (s: string) => s.replace(/^/gm, "    ");

let failures = 0;

/* 1. Examples must pass ---------------------------------------------- */

console.log("\nExamples (should pass)\n");

const examples: Record<string, DashboardInput> = {};

for (const file of readdirSync(examplesDir).filter((f) => f.endsWith(".json")).sort()) {
  const json = JSON.parse(readFileSync(join(examplesDir, file), "utf8"));
  examples[file] = json;
  const result = DashboardSchema.safeParse(json);
  if (result.success) {
    const types = new Set(result.data.rows.flatMap((r) => r.components.map((c) => c.type)));
    console.log(`  ${green("✓")} ${file} ${dim(`(${result.data.theme}; ${[...types].join(", ")})`)}`);
  } else {
    failures++;
    console.log(`  ${red("✗")} ${file}`);
    console.log(red(indent(z.prettifyError(result.error))));
  }
}

// Generated variants (e.g. the style preview) must pass too.
for (const example of exampleList.filter((e) => e.variants)) {
  example.variants!.forEach((variant, i) => {
    const result = DashboardSchema.safeParse(variant);
    if (result.success) {
      console.log(`  ${green("✓")} ${example.id} [${i + 1}] ${dim(`(${result.data.title})`)}`);
    } else {
      failures++;
      console.log(`  ${red("✗")} ${example.id} [${i + 1}]`);
      console.log(red(indent(z.prettifyError(result.error))));
    }
  });
}

/* 2. Palette: every named colour readable on its theme's cards -------- */

console.log(`\nPalette (each shade needs ${contrast.graphics}:1 on its theme's card surface)\n`);

for (const name of paletteNames) {
  const cells = (["light", "dark"] as const).map((theme) => {
    const hex = palette[name][theme];
    const ratio = contrastRatio(hex, colors[theme].surface);
    if (ratio < contrast.graphics) failures++;
    const shown = `${theme} ${hex} ${ratio.toFixed(2)}:1`;
    return ratio >= contrast.graphics ? shown : red(`${shown} (too low)`);
  });
  const ok = cells.every((c) => !c.includes("too low"));
  console.log(`  ${ok ? green("✓") : red("✗")} ${name.padEnd(9)} ${dim(cells.join("   "))}`);
}

/* 3. Broken cases must fail ------------------------------------------ */

// Each case starts from a valid example and breaks one thing.
// `any` is deliberate: these are intentionally invalid shapes.
const base = () => structuredClone(examples["saas-analytics.json"]) as any;

const brokenCases: { name: string; make: () => unknown }[] = [
  {
    name: "Colour is neither a palette name nor a hex",
    make: () => ({ ...base(), style: { mood: "minimal", primary: "sky blue" } }),
  },
  {
    name: "Unknown mood",
    make: () => ({ ...base(), style: { mood: "bold", primary: "blue" } }),
  },
  {
    name: "Hex too light for the light theme (orange-500, 2.8:1)",
    make: () => ({ ...base(), theme: "light", style: { mood: "playful", primary: "#F97316" } }),
  },
  {
    name: "Secondary hex too dark for the dark theme (indigo-900, 1.6:1)",
    make: () => ({ ...base(), theme: "dark", style: { mood: "minimal", primary: "blue", secondary: "#312E81" } }),
  },
  {
    name: "Four notes (max 3)",
    make: () => ({ ...base(), notes: ["a", "b", "c", "d"] }),
  },
  {
    name: "Missing style",
    make: () => {
      const d = base();
      delete d.style;
      return d;
    },
  },
  {
    name: "Unknown component type",
    make: () => {
      const d = base();
      d.rows[0].components[0] = { type: "pieChart", title: "Revenue" };
      return d;
    },
  },
  {
    name: "Five components in one row",
    make: () => {
      const d = base();
      d.rows[0].components.push(structuredClone(d.rows[0].components[0]));
      return d;
    },
  },
  {
    name: "Spans add up to more than 1",
    make: () => {
      const d = base();
      d.rows[1].components[1].span = "1/2"; // 2/3 + 1/2
      return d;
    },
  },
  {
    name: "Bar chart with 13 bars",
    make: () => {
      const d = base();
      d.rows[1].components[0] = {
        type: "barChart",
        span: "2/3",
        title: "Signups by month",
        bars: Array.from({ length: 13 }, (_, i) => ({ label: `M${i + 1}`, value: i * 10 })),
      };
      return d;
    },
  },
  {
    name: "Line series length doesn't match x labels",
    make: () => {
      const d = base();
      d.rows[1].components[0].series[1].values.pop();
      return d;
    },
  },
  {
    name: "Title too long for its slot",
    make: () => ({
      ...base(),
      title: "Quarterly product analytics overview for the whole company",
    }),
  },
  {
    name: "Two active nav items",
    make: () => {
      const d = base();
      d.sidebar.navItems[0].active = true;
      return d;
    },
  },
  {
    name: "Status column cell is a plain string",
    make: () => {
      const d = base();
      d.rows[2].components[0].rows[0].cells[4] = "Healthy";
      return d;
    },
  },
  {
    name: "Activity list with 7 items",
    make: () => {
      const d = base();
      const list = d.rows[1].components[1]; // "Recent activity"
      list.items = Array.from({ length: 7 }, (_, i) => ({ actor: `User ${i + 1}`, action: "signed in", time: `${i + 1} min ago` }));
      return d;
    },
  },
];

// Files in examples/invalid/ are broken on purpose (used to test error
// handling in the plugin), so they must fail.
const invalidDir = join(examplesDir, "invalid");
for (const file of readdirSync(invalidDir).filter((f) => f.endsWith(".json")).sort()) {
  const data = JSON.parse(readFileSync(join(invalidDir, file), "utf8"));
  brokenCases.push({ name: `examples/invalid/${file}`, make: () => data });
}

console.log("\nBroken cases (should fail, with readable errors)\n");

for (const { name, make } of brokenCases) {
  const result = DashboardSchema.safeParse(make());
  if (result.success) {
    failures++;
    console.log(`  ${red("✗")} ${name} ${red("(passed, but should have failed)")}`);
  } else {
    console.log(`  ${green("✓")} ${name}`);
    console.log(dim(indent(z.prettifyError(result.error))));
  }
}

/* Summary ------------------------------------------------------------- */

console.log();
if (failures > 0) {
  console.log(red(`${failures} problem(s) found.`));
  process.exit(1);
}
console.log(green("All schema checks passed."));
