import { z } from "zod";

// Placeholder for the dashboard schema (roadmap Phase 2).
// This single schema will validate LLM output on the server and type the
// data the plugin renders, so both sides always agree on the format.
export const DashboardSchema = z.object({});

export type Dashboard = z.infer<typeof DashboardSchema>;
