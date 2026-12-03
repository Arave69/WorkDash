import { index, integer, sqliteTable, text, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { ulid } from "ulid";

export const newId = () => ulid();

const id = () => text("id").primaryKey().$defaultFn(newId);
const timestamps = {
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
  updatedAt: integer("updated_at").notNull().$defaultFn(() => Date.now()).$onUpdateFn(() => Date.now()),
};

export const goals = sqliteTable("goals", {
  id: id(),
  title: text("title").notNull(),
  description: text("description"),
  horizon: text("horizon", { enum: ["short", "long"] }).notNull(),
  targetDate: text("target_date"),
  status: text("status", { enum: ["active", "done", "dropped"] }).notNull().default("active"),
  progressManual: integer("progress_manual"),
  ...timestamps,
});

export const planItems = sqliteTable("plan_items", {
  id: id(),
  kind: text("kind", { enum: ["skill", "certification", "project", "achievement"] }).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status", { enum: ["planned", "in_progress", "done"] }).notNull().default("planned"),
  targetDate: text("target_date"),
  url: text("url"),
  goalId: text("goal_id").references((): AnySQLiteColumn => goals.id, { onDelete: "set null" }),
  completedAt: integer("completed_at"),
  ...timestamps,
});

export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    title: text("title").notNull(),
    notes: text("notes"),
    status: text("status", { enum: ["todo", "in_progress", "done"] }).notNull().default("todo"),
    priority: integer("priority").notNull().default(2),
    scheduledFor: text("scheduled_for"),
    dueDate: text("due_date"),
    estimateMin: integer("estimate_min"),
    actualMin: integer("actual_min").notNull().default(0),
    timerStartedAt: integer("timer_started_at"),
    goalId: text("goal_id").references(() => goals.id, { onDelete: "set null" }),
    planItemId: text("plan_item_id").references(() => planItems.id, { onDelete: "set null" }),
    source: text("source", { enum: ["manual", "ai", "radar", "lab"] }).notNull().default("manual"),
    completedAt: integer("completed_at"),
    ...timestamps,
  },
  (t) => [index("tasks_scheduled_for_idx").on(t.scheduledFor)],
);

export const resumeProfile = sqliteTable("resume_profile", {
  id: id(),
  fullName: text("full_name"),
  headline: text("headline"),
  summary: text("summary"),
  location: text("location"),
  links: text("links", { mode: "json" }).$type<{ label: string; url: string }[]>(),
  ...timestamps,
});

export const experiences = sqliteTable("experiences", {
  id: id(),
  company: text("company").notNull(),
  role: text("role").notNull(),
  location: text("location"),
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
});

export const education = sqliteTable("education", {
  id: id(),
  institution: text("institution").notNull(),
  qualification: text("qualification").notNull(),
  field: text("field"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  ...timestamps,
});

export const resumeBullets = sqliteTable("resume_bullets", {
  id: id(),
  text: text("text").notNull(),
  status: text("status", { enum: ["draft", "final"] }).notNull().default("draft"),
  experienceId: text("experience_id").references(() => experiences.id, { onDelete: "set null" }),
  planItemId: text("plan_item_id").references(() => planItems.id, { onDelete: "set null" }),
  // FK to labs is added in Phase 3 when the labs table exists.
  labId: text("lab_id"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
});

export const chatThreads = sqliteTable("chat_threads", {
  id: id(),
  title: text("title").notNull(),
  // Two Claude sessions so --resume never carries private context into research.
  adviceSessionId: text("advice_session_id"),
  researchSessionId: text("research_session_id"),
  ...timestamps,
});

export const chatMessages = sqliteTable(
  "chat_messages",
  {
    id: id(),
    threadId: text("thread_id")
      .notNull()
      .references(() => chatThreads.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    mode: text("mode", { enum: ["advice", "research"] }).notNull(),
    content: text("content").notNull(),
    invalidCount: integer("invalid_count").notNull().default(0),
    isError: integer("is_error", { mode: "boolean" }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index("chat_messages_thread_idx").on(t.threadId)],
);

export const suggestions = sqliteTable(
  "suggestions",
  {
    id: id(),
    messageId: text("message_id")
      .notNull()
      .references(() => chatMessages.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    // The whole validated suggestion ({ type, payload }); re-validated on accept.
    payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
    status: text("status", { enum: ["pending", "accepted", "dismissed", "failed"] }).notNull().default("pending"),
    error: text("error"),
    resolvedAt: integer("resolved_at"),
    ...timestamps,
  },
  (t) => [index("suggestions_message_idx").on(t.messageId)],
);

export type Goal = typeof goals.$inferSelect;
export type PlanItem = typeof planItems.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type ResumeProfile = typeof resumeProfile.$inferSelect;
export type Experience = typeof experiences.$inferSelect;
export type Education = typeof education.$inferSelect;
export type ResumeBullet = typeof resumeBullets.$inferSelect;
export type ChatThread = typeof chatThreads.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type SuggestionRow = typeof suggestions.$inferSelect;
