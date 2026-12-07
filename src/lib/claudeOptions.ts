/** Chat model and effort choices, passed to the claude CLI as --model / --effort. */
export const CHAT_MODELS = ["haiku", "sonnet", "opus", "fable"] as const;
export const CHAT_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

export type ChatModel = (typeof CHAT_MODELS)[number];
export type ChatEffort = (typeof CHAT_EFFORTS)[number];

/** One plan usage window: percent used (0-100) and when it resets (Unix seconds). */
export type LimitWindow = { pct: number; resetsAt: number | null };
export type PlanLimits = { fiveHour?: LimitWindow; sevenDay?: LimitWindow };
