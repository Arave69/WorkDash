-- Move Growth's kind = 'project' plan items into projects, keeping their ids.
INSERT INTO `projects` (`id`, `name`, `summary`, `status`, `target_date`, `end_date`, `goal_id`, `hidden_from_claude`, `created_at`, `updated_at`)
SELECT `id`, `title`, `description`, `status`, `target_date`,
	CASE WHEN `status` = 'done' AND `completed_at` IS NOT NULL THEN date(`completed_at` / 1000, 'unixepoch', '+8 hours') END,
	`goal_id`, 0, `created_at`, `updated_at`
FROM `plan_items` WHERE `kind` = 'project';
--> statement-breakpoint
-- One link per moved item, so the item id doubles as the link id.
INSERT INTO `project_links` (`id`, `project_id`, `label`, `url`, `sort_order`)
SELECT `id`, `id`, 'Link', `url`, 0 FROM `plan_items` WHERE `kind` = 'project' AND `url` IS NOT NULL AND `url` <> '';
--> statement-breakpoint
UPDATE `tasks` SET `project_id` = `plan_item_id`, `plan_item_id` = NULL
WHERE `plan_item_id` IN (SELECT `id` FROM `plan_items` WHERE `kind` = 'project');
--> statement-breakpoint
UPDATE `resume_bullets` SET `project_id` = `plan_item_id`, `plan_item_id` = NULL
WHERE `plan_item_id` IN (SELECT `id` FROM `plan_items` WHERE `kind` = 'project');
--> statement-breakpoint
-- Pending task/bullet cards keep working: planItemId becomes projectId.
UPDATE `suggestions`
SET `payload` = json_remove(json_set(`payload`, '$.payload.projectId', json_extract(`payload`, '$.payload.planItemId')), '$.payload.planItemId'),
	`updated_at` = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE `status` = 'pending' AND `type` IN ('task.create', 'resume_bullet.create')
	AND json_extract(`payload`, '$.payload.planItemId') IN (SELECT `id` FROM `plan_items` WHERE `kind` = 'project');
--> statement-breakpoint
UPDATE `suggestions`
SET `status` = 'failed', `error` = 'Moved to Projects',
	`resolved_at` = CAST(strftime('%s', 'now') AS INTEGER) * 1000,
	`updated_at` = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE `status` = 'pending' AND `type` = 'plan_item.update'
	AND json_extract(`payload`, '$.payload.id') IN (SELECT `id` FROM `plan_items` WHERE `kind` = 'project');
--> statement-breakpoint
DELETE FROM `plan_items` WHERE `kind` = 'project';
