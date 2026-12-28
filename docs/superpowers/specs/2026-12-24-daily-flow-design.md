# Daily flow: work log, progress and wrap-up: design

Date: 2026-12-24. Status: approved by the owner.

Items marked **(Claude's call)** were not stated by the owner. They are listed again at the end so the owner can check them.

## Why

The owner loses track at two moments. At the start of the day they forget to list their tasks. During the day they forget to stop a task's timer. Week-long tasks drop out of Today after one day, and changing a task's time or day takes a full form.

There is a longer aim behind this. The owner wants to keep track of what they have done, learned and researched, and is starting more personal projects to become more employable and earn a higher salary at their next company. So the end-of-day summary is not only a diary. It collects evidence they can use later in a resume or an interview.

## Goals

- Today always shows what to work on, including tasks that run for several days.
- Each task shows progress: finished steps, or time against the estimate when it has no steps.
- Steps can be added in seconds while working, because they become clear along the way.
- A forgotten timer is noticed, and its time is easy to correct.
- Time, duration and day can be changed from the task row.
- The day starts with a short plan and ends with a wrap-up that is mostly filled in already.
- Learnings, research and results are kept, searchable, and saved on the project they belong to.
- After each wrap-up the owner gets advice.

## Non-goals

- Job tracking, applications and salary research. That is a separate project after this one.
- A version of the wrap-up for a manager or anyone else. It is only for the owner.
- Recurring tasks, a calendar view, and calendar or email sync.
- Detecting whether the owner is at the keyboard.
- Reminders while Command Center is closed. The owner usually keeps it open in a tab.
- Public holidays. Only Saturday and Sunday count as non-working days.
- Setting a multi-day duration from quick add or from a Claude card.

## Anti-goals (failure even if it works)

- **Private content reaching Claude.** Email tasks, hidden projects and their tasks never reach Claude, not even as a number.
- **Lost time or work.** Skipping a wrap-up, closing the tab or forgetting a timer must not lose what was recorded.
- **Work about work.** Every prompt can be skipped. A wrap-up should take a couple of minutes.
- **Punishing honesty.** Adding a step never makes progress look smaller. There are no scores and no streaks.

## Constraints

- Local only, one owner, one process. SQLite through Drizzle. No new npm packages.
- All days are calendar days in Asia/Kuala_Lumpur, as in `src/lib/dates.ts`.
- Claude output never writes to the database. Only Accept on an Approval Card does.
- The migration may only create tables and add columns. If the generated SQL rebuilds an existing table, stop: Drizzle runs it with foreign keys on, which deletes linked rows (audit item 13).
- The owner's live server runs from this folder. Do not run `npm run build` here without asking.

## Approaches

**A. Full work log (the owner's choice).** Every stretch of work is saved with its task, day and minutes. Today, progress, the wrap-up, the Log page and the advice all read from it. It is the most work, but hours per day are right even for week-long tasks, a forgotten timer can be corrected later, and a skipped wrap-up loses nothing.

**B. Daily snapshot.** Timers stay as they are and the wrap-up saves the day's totals. It is smaller, but one skipped wrap-up blurs two days into one, and the owner's problem is forgetting.

Ruled out: an outside time tracker, because work data would leave the laptop and would not feed the resume; and a wrap-up written by Claude, because it would have to leave out email and hidden tasks.

## How it works

### Multi-day tasks

A task has a start day (`scheduled_for`) and an optional end day (`end_date`). No end day means one day. The due date keeps its own meaning: an outside deadline.

- Duration choices: 1 day, 3 days, 1 week, or a custom end day. They count working days, so 1 week is 5 working days. A task can opt in to weekends, and then 1 week is 7 days.
- An unfinished multi-day task is on Today on every working day from its start to its end, shown as "Day 3 of 5".
- After its end day it stays on Today, marked "2 days over", until the owner finishes, extends or moves it. Days over are counted the same way as the task's own days.
- Weekend skipping applies only to multi-day tasks. A multi-day task without the weekend option is not on Today on a Saturday or Sunday, unless it has a running timer or logged time that day. A one-day task always shows on its own day, so a task added on a Saturday stays there.
- An unfinished one-day task from an earlier day stays in the existing "Unfinished from earlier days" section.
- A task finished today stays visible on Today for the rest of the day, whatever day it was planned for.

**Moving** a task sets a new start day and keeps its length in working days. **Extending** changes only the end day. Accepting a Claude card that changes `scheduledFor` follows the moving rule too.

### Steps and progress

- A task can have steps: a short text, done or not, in order. They can be added, renamed, ticked, unticked, reordered and deleted on the task row's expanded area.
- With steps, the bar shows one filled block per finished step, then one empty block per open step, with the text "2 done · next: Test load". It never shows a percentage. Above 12 steps, show the text and a plain count instead of blocks.
- Without steps, the bar shows total time against the estimate. Over the estimate, the bar is full and the text says how much over.
- With neither, there is no bar. The row shows the time spent, if any.
- Finishing every step does not finish the task. The owner ticks the task.

### Timer

- Only one timer runs. Starting a task stops the running one and saves its time, in one transaction.
- A finished task cannot be started.
- **Stop saves first, then asks.** The row then shows, in place: "Logged 48m · Edit", "What did you finish?" (tick an open step or type a new one, saved as done) and "What's next?" (saved as an open step). Both can be skipped. It is not a dialog and does not take over the page.
- When a stretch of work crosses midnight, its minutes are split between the two days.
- Less than one minute is not logged.
- **Deleting a task** with a running timer saves the time first, or asks the question below first when it applies.
- **Long or forgotten timers.** If a timer has run for more than 3 hours, or started on an earlier day, stopping it (also by ticking the task or starting another one) first asks "When did you stop?". The choices are now, a time the owner enters, or no time at all. Nothing is saved until they answer, and the timer keeps its start time. The server refuses an unconfirmed stop in this case, so another tab cannot save 14 hours by accident. Accepting a Claude card that would finish such a task changes nothing: the card stays pending and says to stop the timer first.

### Quick changes on the row

- Click the estimate, the time or the day to change only that. Each saves only its own field, so another open tab is not overwritten.
- **Time** opens the task's log: one line per entry with day and minutes, each editable or deletable, plus "Add time" for work done without a timer. Time recorded before this feature has no day and is shown as one editable line, "Earlier time".
- **Day** offers the next working day by name ("Tomorrow", or "Monday" on a Friday), Next Monday, Pick a day, and No day.
- **Duration** offers the choices above, the weekend option, and "Extend by a day" or "by a week" for a task that has started.
- The full edit form stays, and also sends only changed fields.
- The estimate limit rises from 24 hours to 100 hours for the owner's own edits, because a week-long task can exceed a day. Quick add and Claude cards keep their limits.

### Reminders

A small client component in the dashboard layout runs while any Command Center tab is open. It checks a new session-protected GET route about every 30 seconds.

| Reminder | When | Goes to |
|---|---|---|
| Plan your day | From 09:00 on a working day, if the day has no plan yet | Today's plan panel |
| Still working? | When the task's total time reaches its estimate; if it has none or is already past it, after 60 minutes. Never later than 3 hours after the start, so a long estimate cannot hide a forgotten timer. Then every 60 minutes | The running task: keep going, stop now, or stop at an earlier time |
| Wrap up | From 17:30 on a working day, if there is logged work or a finished task and no wrap-up yet | The wrap-up |

- Each one shows inside the app, and as a Windows notification once the owner turns notifications on with a button. The browser's permission prompt appears only after that click.
- Notification text never contains a task title, because Windows can show it on the lock screen or a shared screen.
- Plan and wrap-up reminders each send one Windows notification a day. With several tabs open, only one notification is sent.
- Times, and each reminder's on/off switch, can be changed from a "Reminders" control on Today. They are stored in the browser with the existing `useStored` helper.
- When the tab was closed or asleep, the next visit shows what is still open: a running timer, a missing plan, or an unfinished wrap-up for the last day with activity.
- Browsers can put a background tab to sleep. The Reminders control says so and tells the owner to exclude this site in the browser's sleeping-tabs setting. Verify this in the owner's browser during Part 1.

### Morning plan

A panel at the top of Today while the day has no plan. Everything in it can be skipped.

1. Unfinished one-day tasks from earlier days, each with: Today, the next working day, Pick a day, or Backlog (removes the day; it does not delete the task).
2. Tasks already on today's list, including multi-day ones.
3. Unscheduled tasks due within 3 days, with "Add to today".
4. Quick add.
5. The total estimate for the day.

"Start my day" saves that the day is planned and closes the panel. A quiet link opens it again.

### Wrap-up

The wrap-up is the Log page for one day (`/log/YYYY-MM-DD`), so any day can be opened or completed later. A "Wrap up" button on Today opens it for today.

- **Done**, filled in: finished tasks, and tasks with logged time or steps finished that day, each with its minutes. Minutes can be corrected here.
- **Learned or researched:** text, an optional link, and an optional project.
- **Result worth keeping:** the same, with a hint to include a number ("Cut report time from 20 to 3 minutes").
- **Not finished** (only for today): one-day tasks with the same choices as the morning plan, and multi-day tasks that are on their last day or over, with Extend. Other multi-day tasks need no decision.
- **Finish wrap-up** marks the day as wrapped and shows advice. Everything stays editable afterwards.

Learnings and results can also be added at any time from Today and from a running task. The project defaults to the task's project, except for an email task, where the owner has to choose one. When a visible project is chosen, a short line says that notes on it can reach Claude.

### Where learnings and results are stored

Each note exists in one place only:

- **With a project:** as a normal project entry. A learning becomes `learning` and a result becomes `outcome`, so "Add to resume" and the existing Claude helpers work with no extra step.
- **Without a project:** in a new `day_notes` table, shown only in the Log and never sent to Claude.

Choosing a project later moves the note, in one transaction. The Log reads both places. Entries added directly on a project page also appear in the Log on the day they were added.

### Log page

`/log`, with a sidebar link after Tasks. It shows a day, week or month: total time, finished tasks, steps, learnings, results, and hours per project with personal projects marked. Search covers task titles, notes and links over all time.

Projects get a "Personal project" checkbox, so the owner can see whether personal projects get real time.

Deleting a task keeps its logged time in the Log under the task's last title. Its steps are deleted with it.

Deleting a project offers "Keep its learnings and results in the Log". It is ticked by default for a visible project and not ticked for a hidden one, because deleting a hidden project may be meant to remove client content. When ticked, those entries become notes without a project, in the same transaction, and they and the logged hours keep the project's name as plain text. When not ticked, the entries are deleted as they are today and the hours stay without a project name.

### Advice worked out on the laptop

Shown after "Finish wrap-up", at most three lines, each with a fact and one suggested action. It is a pure function over the owner's data, with no Claude call.

| Rule | Condition |
|---|---|
| Estimates run short | Over the last 14 days, at least 5 finished tasks had an estimate, and the middle value of actual ÷ estimate is 1.3 or more |
| A task keeps moving | An unfinished task was moved to a later day 3 or more times: split it or drop it |
| A task is over | A multi-day task is 2 or more days over: extend it or cut it down |
| No personal project time | A personal project is in progress and has no logged time in the last 5 working days |
| No learnings | No learning in the last 5 days that have logged work |
| Results not on the resume | A project got an outcome in the last 30 days, and no resume bullet for that project was created after it |

When more than three apply, prefer the order above. When none apply, show one line about what moved that day.

### Advice from Claude

A button, "Ask Claude for advice", next to the local advice. Nothing is sent without the click.

- **Before the click,** the owner can open "What Claude will see", which shows everything sent: the message and the background summary that advice mode always adds (today's tasks, goals, projects, Growth items and the active lab). If any of it changed between the preview and the click, the app shows the new version instead of sending.
- **What is sent:** the last 7 days of visible tasks with minutes, estimate, status and steps; learnings and outcomes logged in those days on visible projects; and the local advice lines, computed only from the visible data.
- **Never sent:** email tasks, tasks of hidden projects, notes without a project, logged time whose task was deleted, and any total that includes them.
- The request says the owner's aim: become more employable and earn more at their next company, partly through personal projects. It asks for a few concrete suggestions.
- It opens in the chat panel as a new share kind, uses the existing advice mode, and records which projects were sent, as the other helpers do. Suggested changes come as the existing Approval Cards.

**Parts 1 and 2 must not send Claude more than today.** The background summary uses the same query as the Today page. Until Part 3, it keeps its own query with today's rule (tasks whose start day is today) and does not gain multi-day tasks, steps or logged time. The visible notes the owner saves on a project are the one exception; they follow the existing project rules.

**This part may not ship before audit items 1 to 4 are fixed**, because it sends Claude more of the owner's work. They are: tasks of a deleted hidden project become visible; an old chat resumes hidden content; old cards can be accepted after hiding; goal progress counts excluded tasks. Details are in `AUDIT-2026-12-22.md`, one folder above the repo.

## Data

New tables:

- `work_log`: `id`, `task_id` (FK tasks, set null), `project_id` (FK projects, set null), `title` (the task's title when logged, updated if the task is renamed), `day`, `minutes` (1 or more), `started_at` and `ended_at` (both null for time added by hand), `project_name` (only filled when a deleted project's name is kept), timestamps. Index on `day` and on `task_id`. Changing a task's project updates its rows.
- `task_steps`: `id`, `task_id` (FK tasks, cascade), `text`, `done_at` (null while open), `sort_order`, timestamps.
- `day_notes`: `id`, `day`, `kind` (`learning` | `result`), `text`, `url`, `task_id` (FK tasks, set null), `project_name` (as above), timestamps.
- `day_logs`: `day` (primary key), `planned_at`, `wrapped_at`.

New columns:

- `tasks`: `end_date`; `include_weekends` (default false); `moved_count` (default 0), raised when an unfinished task's start day moves later.
- `projects`: `is_personal` (default false).
- `project_entries`: `url`; `logged_on` (the day it belongs to; when null, use the day it was created).

Kept as they are:

- `tasks.timer_started_at` still marks the running timer, so a timer running during the upgrade survives.
- `tasks.actual_min` becomes "Earlier time": what was recorded before the log. New time never goes there. A task's total is `actual_min` plus its log rows, computed in one shared function.

Rules checked on the server: `end_date` needs a start day and is not before it; dates are real calendar dates, using one shared check with `src/lib/emailTasks.ts`; links are http or https only.

Everything above is added in Part 1's migration, so later parts need none, except the column for audit item 1 in Part 3.

## Changes to existing numbers

- **Done today**, "Last 7 days" and "Done per day" count tasks by the day they were **finished**. Today they count by the day a task was planned for, so past charts will change.
- **The day's plan** is one-day tasks planned for that day, finished or not, plus multi-day tasks that are running or over on that day, up to and including the day they are finished. Today also *shows* other tasks finished today or with time today, but they are not part of the plan.
- **Planned** counts the day's plan. Finished counts every task finished that day, so it can be higher.
- **The "Last 7 days" bars** show finished tasks, scaled to the busiest of the seven days, with planned as text. Today they show finished ÷ planned, which could now pass 100%.
- **Time spent** is the time logged that day on any task, plus the running timer.
- **The day's estimate** adds up, for each task in the plan, its estimate minus time logged before that day, never below zero. For a multi-day task this is divided by the planned days left, with a minimum of one. It does not shrink while the owner works, and a finished task keeps its share. The tile, the Planned text and the morning plan use this one number.
- **The day bar** covers the day's plan. It counts a task as complete for the day when it is finished, or when it is a multi-day task before its last day with logged time or a finished step today. Otherwise a week-long task would keep the day from ever being complete.

## Parts

One branch and one PR to `main` per part, each useful alone.

1. **Tasks and timers.** The migration, work log, one timer, the long-timer question, steps and bars, multi-day tasks, quick changes, changed numbers, and the "Still working?" reminder with the notification switch. It also fixes what the audit found in the files it rewrites: the task form dropping a finished goal or Growth item (item 6), losing typed text on error (item 8) and overwriting a newer edit (item 12), and starting a finished task.
2. **Morning and evening.** The morning plan, its reminders, notes, the wrap-up, the Log page, the personal project checkbox, and advice from the laptop.
3. **Claude advice.** Audit items 1 to 4 first, each with a test, then the button.

Before each part goes live, the owner backs up `data/`, as the handover describes.

## Tests

- **Days:** spans over weekends, weekend option on and off, first and last day, over by N, month and year ends, moving on a Friday.
- **Log:** crossing midnight, under a minute, starting a second timer, the refused unconfirmed stop, manual edits, totals with Earlier time, deleting a task.
- **Notes:** each note appears once in the Log, before and after gaining a project, and after deleting that project with the option on and off.
- **Claude's background summary:** unchanged by Parts 1 and 2, checked with multi-day tasks present.
- **Advice:** each rule just below and just above its limit.
- **Claude:** with an email task, a hidden project, a deleted hidden project, an unlinked note and an orphaned log row present, none of their text or numbers is in the message, the preview or the context. The preview equals what is sent.
- **Migration:** on a copy with existing rows, including a running timer, every row count and value is unchanged.
- **Sign-in:** the new route and every new action refuse a signed-out request.
- **Browser,** on port 3002 with a throwaway database: the stop flow, keyboard use, screen-reader names, 375px width, reduced motion, and a real Windows notification.

## Decisions by Claude (owner to check)

- Weekends are skipped unless a task opts in.
- Reminder times are 09:00 and 17:30, on working days, and can be changed.
- "Still working?" appears at the estimate, or after 60 minutes without one, and at the latest after 3 hours. Then hourly.
- A timer over 3 hours, or from an earlier day, asks when you really stopped.
- Windows notifications never show task titles.
- "Done today" now means finished today.
- A week-long task counts toward today's bar when you made any progress on it today.
- "Backlog" removes the day from a task. It does not delete it.
- Deleting a task keeps its time in the Log.
- Deleting a project asks whether to keep its learnings and results: yes by default, no by default for a hidden project.
- A learning from an email task gets no project unless you choose one, so it never reaches Claude by default.
- Projects get a "Personal project" checkbox.
- Claude sees the last 7 days, only when you click, with a preview.

## Left to the builder

- Component breakdown, file and function names, and exact wording.
- How the row expands on phones, within the existing glass style.
- How tabs agree on which one sends a notification.
- Limits on text lengths and list sizes, following similar existing fields.
- The layout of the week and month views.
