// The user message sent on a retry: what was wrong with the model's last reply.
//
// The retry continues the conversation (system, prompt, the model's own reply,
// this message), so the model fixes its JSON instead of starting over. Issue
// paths match the model's JSON: normalizeModelOutput() only removes fields.

import type { ValidationIssue } from "@promptboard/shared";
import { MAX_FEEDBACK_ISSUES } from "../config";

const REPLY_RULE = "Reply with the complete corrected dashboard JSON object only (no prose, no code fences).";

/** Feedback for a reply that parsed but failed DashboardSchema. */
export function validationFeedback(issues: ValidationIssue[]): string {
  const shown = issues.slice(0, MAX_FEEDBACK_ISSUES).map((i) => `- ${i.path || "(root)"}: ${i.message}`);
  const more = issues.length > MAX_FEEDBACK_ISSUES ? [`- …and ${issues.length - MAX_FEEDBACK_ISSUES} more`] : [];
  return [
    "Your dashboard failed validation. Fix only these problems and keep everything else the same.",
    ...shown,
    ...more,
    "",
    REPLY_RULE,
  ].join("\n");
}

/** Feedback for a reply that wasn't a single JSON object. */
export const PARSE_FEEDBACK = `Your reply was not a single JSON object. ${REPLY_RULE}`;
