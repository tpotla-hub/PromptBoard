import * as z from "zod";
import { components } from "../../tokens";
import { cardBase, text } from "../primitives";

const { maxItems } = components.activityList;

export const ActivityItemSchema = z.object({
  actor: text("actor").describe("Person's name; initials are taken from it."),
  action: text("action").describe('e.g. "placed order #1042"'),
  time: text("time").describe('e.g. "2 min ago"'),
});

export const ActivityListSchema = z.object({
  type: z.literal("activityList"),
  ...cardBase,
  items: z.array(ActivityItemSchema).max(maxItems, `must have at most ${maxItems} items`),
  viewAll: z.boolean().optional().describe('Show a "View all" link (there is more data).'),
});

export type ActivityItem = z.output<typeof ActivityItemSchema>;
export type ActivityListComponent = z.output<typeof ActivityListSchema>;
