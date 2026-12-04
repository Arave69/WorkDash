CREATE TABLE `briefings` (
	`id` text PRIMARY KEY NOT NULL,
	`content_md` text NOT NULL,
	`citations` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `labs` (
	`id` text PRIMARY KEY NOT NULL,
	`scenario_type` text NOT NULL,
	`cloud` text NOT NULL,
	`difficulty` text NOT NULL,
	`runtime` text NOT NULL,
	`title` text NOT NULL,
	`brief_md` text NOT NULL,
	`setup_code` text,
	`hints_md` text,
	`rubric_md` text NOT NULL,
	`solution` text,
	`result_sample` text,
	`feedback_md` text,
	`status` text DEFAULT 'active' NOT NULL,
	`thread_id` text,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`thread_id`) REFERENCES `chat_threads`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `radar_items` (
	`id` text PRIMARY KEY NOT NULL,
	`briefing_id` text,
	`feed_id` text,
	`title` text NOT NULL,
	`url` text NOT NULL,
	`source_name` text,
	`summary` text,
	`category` text NOT NULL,
	`published_at` text,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`briefing_id`) REFERENCES `briefings`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`feed_id`) REFERENCES `rss_feeds`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `radar_items_url_unique` ON `radar_items` (`url`);--> statement-breakpoint
CREATE TABLE `rss_feeds` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rss_feeds_url_unique` ON `rss_feeds` (`url`);