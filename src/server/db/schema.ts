import { index, integer, primaryKey, sqliteTable, text, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { ulid } from "ulid";
import { HORIZONS } from "../../lib/horizons"; // relative: drizzle-kit loads this file without the @/ alias

export const newId = () => ulid();

const id = () => text("id").primaryKey().$defaultFn(newId);
const timestamps = {
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
  updatedAt: integer("updated_at").notNull().$defaultFn(() => Date.now()).$onUpdateFn(() => Date.now()),
};

// Plain text column (no CHECK), so new horizons need no migration.
export { HORIZONS };

export const goals = sqliteTable("goals", {
  id: id(),
  title: text("title").notNull(),
  description: text("description"),
  horizon: text("horizon", { enum: HORIZONS }).notNull(),
  targetDate: text("target_date"),
  status: text("status", { enum: ["active", "done", "dropped"] }).notNull().default("active"),
  progressManual: integer("progress_manual"),
  ...timestamps,
});

export const planItems = sqliteTable("plan_items", {
  id: id(),
  kind: text("kind", { enum: ["skill", "certification", "achievement"] }).notNull(),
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
    endDate: text("end_date"),
    includeWeekends: integer("include_weekends", { mode: "boolean" }).notNull().default(false),
    movedCount: integer("moved_count").notNull().default(0),
    dueDate: text("due_date"),
    estimateMin: integer("estimate_min"),
    // Time recorded before work_log existed; new time goes to work_log only.
    actualMin: integer("actual_min").notNull().default(0),
    timerStartedAt: integer("timer_started_at"),
    goalId: text("goal_id").references(() => goals.id, { onDelete: "set null" }),
    planItemId: text("plan_item_id").references(() => planItems.id, { onDelete: "set null" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    source: text("source", { enum: ["manual", "ai", "radar", "lab", "email"] }).notNull().default("manual"),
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
  projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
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

export const briefings = sqliteTable("briefings", {
  id: id(),
  contentMd: text("content_md").notNull(),
  citations: text("citations", { mode: "json" }).$type<{ title: string; url: string }[]>().notNull(),
  ...timestamps,
});

export const rssFeeds = sqliteTable("rss_feeds", {
  id: id(),
  name: text("name").notNull(),
  url: text("url").notNull().unique(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  lastError: text("last_error"),
  ...timestamps,
});

export const radarItems = sqliteTable("radar_items", {
  id: id(),
  briefingId: text("briefing_id").references(() => briefings.id, { onDelete: "set null" }),
  feedId: text("feed_id").references(() => rssFeeds.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  url: text("url").notNull().unique(),
  sourceName: text("source_name"),
  summary: text("summary"),
  category: text("category", { enum: ["claude_model", "claude_code", "mcp", "cloud_data_tool", "other"] }).notNull(),
  publishedAt: text("published_at"),
  status: text("status", { enum: ["new", "saved", "dismissed"] }).notNull().default("new"),
  ...timestamps,
});

export const SCENARIO_TYPES = ["sql_optimize", "etl_debug", "architecture", "cost_spike", "custom"] as const;
export const CLOUDS = ["aws", "gcp", "azure", "none"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const RUNTIMES = ["sql", "python", "text"] as const;

export const labs = sqliteTable("labs", {
  id: id(),
  scenarioType: text("scenario_type", { enum: SCENARIO_TYPES }).notNull(),
  cloud: text("cloud", { enum: CLOUDS }).notNull(),
  difficulty: text("difficulty", { enum: DIFFICULTIES }).notNull(),
  runtime: text("runtime", { enum: RUNTIMES }).notNull(),
  title: text("title").notNull(),
  briefMd: text("brief_md").notNull(),
  setupCode: text("setup_code"),
  hintsMd: text("hints_md"),
  rubricMd: text("rubric_md").notNull(),
  solution: text("solution"),
  resultSample: text("result_sample"),
  feedbackMd: text("feedback_md"),
  status: text("status", { enum: ["active", "submitted", "reviewed"] }).notNull().default("active"),
  threadId: text("thread_id").references(() => chatThreads.id, { onDelete: "set null" }),
  completedAt: integer("completed_at"),
  ...timestamps,
});

export const projects = sqliteTable("projects", {
  id: id(),
  name: text("name").notNull(),
  summary: text("summary"),
  context: text("context"),
  status: text("status", { enum: ["planned", "in_progress", "done"] }).notNull().default("planned"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  targetDate: text("target_date"),
  goalId: text("goal_id").references(() => goals.id, { onDelete: "set null" }),
  hiddenFromClaude: integer("hidden_from_claude", { mode: "boolean" }).notNull().default(false),
  isPersonal: integer("is_personal", { mode: "boolean" }).notNull().default(false),
  ...timestamps,
});

export const projectEntries = sqliteTable("project_entries", {
  id: id(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["learning", "problem", "outcome"] }).notNull(),
  text: text("text").notNull(),
  // Problems only: the fix.
  solution: text("solution"),
  url: text("url"),
  // The day it belongs to; null means the day it was created.
  loggedOn: text("logged_on"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
});

export const projectLinks = sqliteTable("project_links", {
  id: id(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  url: text("url").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const projectScreenshots = sqliteTable(
  "project_screenshots",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // <ulid>.<ext>, generated on the server; never a client file name.
    fileName: text("file_name").notNull(),
    mime: text("mime", { enum: ["image/png", "image/jpeg", "image/webp"] }).notNull(),
    size: integer("size").notNull(),
    caption: text("caption"),
    ...timestamps,
  },
  (t) => [index("project_screenshots_project_idx").on(t.projectId)],
);

export const snippets = sqliteTable("snippets", {
  id: id(),
  title: text("title").notNull(),
  language: text("language"),
  code: text("code").notNull(),
  adaptNotes: text("adapt_notes"),
  hiddenFromClaude: integer("hidden_from_claude", { mode: "boolean" }).notNull().default(false),
  ...timestamps,
});

export const projectSnippets = sqliteTable(
  "project_snippets",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    snippetId: text("snippet_id")
      .notNull()
      .references(() => snippets.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.snippetId] })],
);

// One tag list for projects and snippets; `key` is the lower-cased, trimmed name.
export const tags = sqliteTable("tags", {
  id: id(),
  name: text("name").notNull(),
  key: text("key").notNull().unique(),
});

export const projectTags = sqliteTable(
  "project_tags",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.tagId] })],
);

export const snippetTags = sqliteTable(
  "snippet_tags",
  {
    snippetId: text("snippet_id")
      .notNull()
      .references(() => snippets.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.snippetId, t.tagId] })],
);

// Which chats received a project's or snippet's content, so hiding can list them.
export const claudeShares = sqliteTable("claude_shares", {
  id: id(),
  threadId: text("thread_id")
    .notNull()
    .references(() => chatThreads.id, { onDelete: "cascade" }),
  projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
  snippetId: text("snippet_id").references(() => snippets.id, { onDelete: "cascade" }),
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
});

export const workLog = sqliteTable(
  "work_log",
  {
    id: id(),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    // Only filled when a deleted project's name is kept.
    projectName: text("project_name"),
    title: text("title").notNull(),
    day: text("day").notNull(),
    minutes: integer("minutes").notNull(),
    // Both null for time added by hand.
    startedAt: integer("started_at"),
    endedAt: integer("ended_at"),
    ...timestamps,
  },
  (t) => [index("work_log_day_idx").on(t.day), index("work_log_task_idx").on(t.taskId)],
);

export const taskSteps = sqliteTable(
  "task_steps",
  {
    id: id(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    doneAt: integer("done_at"),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("task_steps_task_idx").on(t.taskId)],
);

export const dayNotes = sqliteTable(
  "day_notes",
  {
    id: id(),
    day: text("day").notNull(),
    kind: text("kind", { enum: ["learning", "result"] }).notNull(),
    text: text("text").notNull(),
    url: text("url"),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    // Only filled when a deleted project's name is kept.
    projectName: text("project_name"),
    ...timestamps,
  },
  (t) => [index("day_notes_day_idx").on(t.day)],
);

export const dayLogs = sqliteTable("day_logs", {
  day: text("day").primaryKey(),
  plannedAt: integer("planned_at"),
  wrappedAt: integer("wrapped_at"),
});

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
export type Briefing = typeof briefings.$inferSelect;
export type RadarItem = typeof radarItems.$inferSelect;
export type RssFeed = typeof rssFeeds.$inferSelect;
export type Lab = typeof labs.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type ProjectStatus = Project["status"];
export type ProjectEntry = typeof projectEntries.$inferSelect;
export type EntryKind = ProjectEntry["kind"];
export type ProjectLink = typeof projectLinks.$inferSelect;
export type ProjectScreenshot = typeof projectScreenshots.$inferSelect;
export type Snippet = typeof snippets.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type WorkLog = typeof workLog.$inferSelect;
export type TaskStep = typeof taskSteps.$inferSelect;
export type DayNote = typeof dayNotes.$inferSelect;
export type DayLog = typeof dayLogs.$inferSelect;
