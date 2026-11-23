// Example dashboards, importable as "@promptboard/shared/examples".
// `data` is typed `unknown` on purpose: callers must validate it with
// DashboardSchema before using it, exactly like AI output.

import coffeeShop from "./coffee-shop.json";
import fitnessApp from "./fitness-app.json";
import tooManyCards from "./invalid/too-many-cards.json";
import saasAnalytics from "./saas-analytics.json";
import testCases from "./test-cases.json";

export interface Example {
  id: string;
  label: string;
  /** True for examples that are meant to fail validation. */
  invalid?: boolean;
  data: unknown;
}

export const examples: Example[] = [
  { id: "coffee-shop", label: "Coffee shop sales (light)", data: coffeeShop },
  { id: "saas-analytics", label: "SaaS analytics (dark)", data: saasAnalytics },
  { id: "fitness-app", label: "Fitness app (light)", data: fitnessApp },
  { id: "test-cases", label: "Test cases (dark)", data: testCases },
  {
    id: "too-many-cards",
    label: "Invalid example (error test)",
    invalid: true,
    data: tooManyCards,
  },
];
