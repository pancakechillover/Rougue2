export const APP_VERSION = 'v1.9.6';
export const LAST_UPDATE_DATE = '2026-12-25';
export const LAST_UPDATE_TIME = '20:45:00';

export interface ReleaseLog {
  version: string;
  date: string;
  time: string;
  title: string;
  items: { category: string; description: string }[];
}

export const RELEASE_HISTORY: ReleaseLog[] = [
  {
    version: 'v1.9.6',
    date: '2026-12-25',
    time: '20:45:00',
    title: 'Version 1.9.6 - Performance Boost & Ledger/Timer Workflow Polish',
    items: [
      { category: 'Performance', description: 'Debounced full-state cloud dirty-checks with safe unload flush, switched Ledger List inline text editing to local drafts with Undo support, narrowed timer store subscriptions, eliminated per-second localStorage writes and redundant 4x/sec header renders, and pre-filtered Ledger Calendar entries to the visible date window.' },
      { category: 'Ledger Live Control', description: 'Clicking any live timer entry in Ledger Calendar, List, or the 24h ribbon now opens a quick-control popover to edit live Goal / Think / Output notes or pause/resume/finish the timer in place.' },
      { category: 'Stopwatch Rest & Locate', description: 'Added an optional Stopwatch Rest soft reminder (chime & notification at target minutes without stopping Rest) in Explore Timer Settings, plus a Locate in List action on Calendar blocks with smooth auto-scroll highlight.' }
    ]
  },
  {
    version: 'v1.9.5',
    date: '2026-12-25',
    time: '20:10:00',
    title: 'Version 1.9.5 - Stopwatch Loop & Cycle Controls',
    items: [
      { category: 'Stopwatch Loop', description: 'Enabled Loop and Loop Cycles (∞ or 2+ times) settings for Stopwatch mode alongside Pomodoro Countdown, with a matching Loop progress readout inside the Stopwatch ring.' },
      { category: 'Rest Behavior', description: 'When Loop is off (or the final Loop cycle completes), finishing Stopwatch Rest automatically stops to idle instead of starting another Stopwatch; only active Loop cycles chain Rest directly into the next Stopwatch.' }
    ]
  },
  {
    version: 'v1.9.4',
    date: '2026-12-25',
    time: '19:45:00',
    title: 'Version 1.9.4 - Wider Ledger Horizontal Axis & Live Timer Entry',
    items: [
      { category: 'Ledger Layout', description: 'Unlocked full viewport width on the Ledger tab, expanded Calendar base column widths across Day / 3 Days / Week views, and raised the horizontal timeline zoom ceiling to 4x.' },
      { category: 'Live Timer Sync', description: 'Displayed actively running, paused, and resting timers (Stopwatch, Pomodoro Countdown, and Rest) as real-time live entries across Ledger Calendar, List, and the 24h ribbon without polluting saved history or duplicating entries on Stop.' }
    ]
  },
  {
    version: 'v1.9.3',
    date: '2026-12-25',
    time: '19:15:00',
    title: 'Version 1.9.3 - Ledger Calendar/List & Session Sync Fixes',
    items: [
      { category: 'Ledger Views', description: 'Fixed Calendar block editor save race where metadata edits could be overwritten by time updates, aligned Calendar default day axis with configured day reset hour, recomputed settlementDate on List time edits, and kept zero-duration/future-open entries visible on Calendar.' },
      { category: 'Session Sync', description: 'Centralized Ledger-to-Session synchronization in global state, automatically mirrored Backfill sessions into Ledger, synced Focus-to-Rest/Pause switches, splits, merges, and Ledger Undo snapshots cleanly with Session history and rewards.' }
    ]
  },
  {
    version: 'v1.9.2',
    date: '2026-12-25',
    time: '18:30:00',
    title: 'Version 1.9.2 - Auto-Pause Safety Limit & Trim Recovery',
    items: [
      { category: 'Timer', description: 'Added a configurable Auto-Pause Safety Limit (60m / 90m / 2h / 3h / 4h / custom / Off, default 2h) in Timer Settings along with a 10-minute pre-pause chime and browser notification alert.' },
      { category: 'Recovery', description: 'Upgraded the Timer Auto-Paused modal with end-time trimming (-15m / -30m / -1h / Cap at limit / exact time picker), optional Rest or Pause logging for the trimmed tail in Ledger, and confirmed Discard.' }
    ]
  },
  {
    version: 'v1.9.1',
    date: '2026-12-24',
    time: '22:45:00',
    title: 'Version 1.9.1 - Adjustable Ledger Entry Mode (Focus / Rest / Pause)',
    items: [
      { category: 'Ledger', description: 'Added freely adjustable Focus / Rest / Pause mode controls in Edit & New Time Block popovers, Calendar right-click menus, Ledger List rows, List Quick-Add bar, and multi-select Bulk Actions with Undo support.' },
      { category: 'Rewards & Stats', description: 'Switching an entry between Focus, Rest, and Pause automatically clears or enables Expedition binding and reconciles settled coins, XP, Record focus history, and awake/productive stats.' }
    ]
  },
  {
    version: 'v1.9.0',
    date: '2026-12-24',
    time: '22:30:00',
    title: 'Version 1.9.0 - Ledger Interaction Upgrades',
    items: [
      { category: 'Undo & Shortcuts', description: 'Added a Ledger-scoped Undo stack with a floating Undo toast and Cmd/Ctrl+Z support across delete, split, merge, move, resize, and bulk actions, plus keyboard shortcuts (1/2/3 view switching, N quick-add, Tab/Enter list cell navigation).' },
      { category: 'Calendar', description: 'Added hover Fill Gap quick creation for exact empty spans between blocks, right-click block context menus (Continue, Duplicate, Split, Merge with previous/next, Delete), and inline tag creation.' },
      { category: 'List & Analytics', description: 'Unified all List Category/Tag pickers onto the searchable two-column cascader, added live search, No Output / Unbound review filters, multi-select bulk actions (Classify, Bind Expedition, Merge, Delete), and direct entry jump from Analytics Outputs Log.' }
    ]
  },
  {
    version: 'v1.8.9',
    date: '2026-12-24',
    time: '22:05:00',
    title: 'Version 1.8.9 - Output Icon Update',
    items: [
      { category: 'UI Polish', description: 'Updated all Output-related icons across Ledger Calendar, Ledger List, Time Block form, and Daily Summary to Lucide BookOpenCheck.' }
    ]
  },
  {
    version: 'v1.8.8',
    date: '2026-12-24',
    time: '21:55:00',
    title: 'Version 1.8.8 - Unified Ledger Modals & Minimalist Tag Registry',
    items: [
      { category: 'Tag Registry', description: 'Redesigned Tag Registry into a clean master-detail workspace with flat hairline-separated rows, direct inline Edit access, a compact overflow menu for secondary actions (reorder, move, promote, demote, archive, delete), and full drag-and-drop support.' },
      { category: 'Ledger', description: 'Streamlined Edit and New Time Block popovers with an inline Start-to-End time bar, a single unified Category & Tag trigger opening the two-column cascader, icon-prefixed Output and Note fields, and a single crisp duration or Live indicator.' },
      { category: 'UI Polish', description: 'Unified Split Mixed Interval, Category/Tag Cascader, Time Picker, and Timer Auto-Pause dialogs under one consistent rounded surface language with calibrated contrast across all six dark and light themes.' }
    ]
  },
  {
    version: 'v1.8.7',
    date: '2026-12-24',
    time: '20:14:53',
    title: 'Version 1.8.7 - Ledger View State Memory',
    items: [
      { category: 'Ledger', description: 'The Ledger page now remembers its last view (Calendar, List or Analytics), selected date, calendar range, analytics range and list category filter, restoring them when you return, reload or reopen the app.' },
      { category: 'Ledger', description: 'If the remembered date was Today when you left, it keeps following Today on later days; a specific past date you were reviewing is restored as that date. Removed category filters fall back to All automatically.' }
    ]
  },
  {
    version: 'v1.8.6',
    date: '2026-12-24',
    time: '19:49:05',
    title: 'Version 1.8.6 - Unified Edit and New Time Block Popovers',
    items: [
      { category: 'Ledger', description: 'Edit Time Block and New Time Block now share one form: the wheel time pickers replace plain HH:mm text fields, the header previews the block duration or Live status, and the footer keeps the icon actions visible on touch screens.' },
      { category: 'Ledger', description: 'New Time Block now supports Expedition binding and a Note field just like Edit, and the ghost preview follows the chosen start and end times. Edit stages Category, Tag and Expedition changes and commits them together with Save, so closing without saving discards everything.' }
    ]
  },
  {
    version: 'v1.8.5',
    date: '2026-12-22',
    time: '23:54:25',
    title: 'Version 1.8.5 - Explore Header Timer Toggle and Ledger Routine Check-Ins',
    items: [
      { category: 'Settings', description: 'Added an Explore Header Timer toggle under Timer settings (default on). When enabled, the global timer bar stays visible on the left side of the top header on the Explore page; when turned off, Explore hides it again.' },
      { category: 'Routine Tracker', description: 'Ledger entries bound to a routine Expedition now count as Routine Tracker check-ins on their settlement date across daily, weekly and monthly views, including sub-dungeons rolling up to their parent routine. Ledger-only rows appear read-only in the cell popover, while Record totals and the routine detail modal use the same unified focus history.' }
    ]
  },
  {
    version: 'v1.8.4',
    date: '2026-12-22',
    time: '23:42:01',
    title: 'Version 1.8.4 - Ledger Expedition Binding and Focus Settlement',
    items: [
      { category: 'Ledger', description: 'Ledger editing now uses the same Expedition selector as Agenda in both list and calendar views, including completed expeditions and a Misc / No Expedition clear option. Quick-add also accepts an Expedition binding.' },
      { category: 'Ledger', description: 'Only closed non-pause, non-rest, non-sleep time bound to an Expedition earns coins and XP. Binding an existing entry pays immediately; unbinding, rebinding, resizing, splitting or deleting reconciles the difference without double rewards.' },
      { category: 'Record', description: 'Record focus time, charts, heatmap, gold and XP now count only Expedition-bound Ledger time, including manual, imported and split entries, while excluding unbound, pause, rest and sleep time.' }
    ]
  },
  {
    version: 'v1.8.3',
    date: '2026-12-22',
    time: '17:58:23',
    title: 'Version 1.8.3 - 4-Hour Auto-Pause Prompt',
    items: [
      { category: 'Timer', description: 'Focus timers now pause automatically after 4 hours of elapsed timing and ask whether to continue. Choose Continue to keep timing from the 4-hour mark without immediately re-prompting, or Keep Paused to leave the timer paused.' },
      { category: 'Timer', description: 'Removed the Stopwatch away/idle detection banner and its Keep All, Split Idle, and Discard actions.' }
    ]
  },
  {
    version: 'v1.8.2',
    date: '2026-12-22',
    time: '17:21:37',
    title: 'Version 1.8.2 - Stopwatch Location Check-In Prompt',
    items: [
      { category: 'Timer', description: 'Starting a Stopwatch focus session now shows the same Check-in Location prompt as Pomodoro when no workstation check-in is active. Selecting a location aligns the check-in start to the Stopwatch start time, bound task locations still auto check-in, and an existing active check-in skips the prompt.' }
    ]
  },
  {
    version: 'v1.8.1',
    date: '2026-12-22',
    time: '16:55:29',
    title: 'Version 1.8.1 - Routine Backfill Syncs to Ledger',
    items: [
      { category: 'Routine Tracker', description: 'Backfilling a routine cell now creates both the focus session and a linked Ledger entry on the selected date, inheriting the chosen goal or sub-task name, category and tag, location, note, and start–end times. Editing the session keeps the Ledger entry in sync, and deleting the session removes its linked Ledger entry too.' }
    ]
  },
  {
    version: 'v1.8.0',
    date: '2026-12-22',
    time: '16:40:48',
    title: 'Version 1.8.0 - Faster Routine Tracker Backfill',
    items: [
      { category: 'Routine Tracker', description: 'Backfilling a routine cell now pre-fills focus, rest, location, and past-day end time from the most recent matching routine session, with quick duration presets, custom goal chips instead of a native dropdown, a live date and start–end time preview, and a guarded submit to prevent accidental duplicate logs.' },
      { category: 'Routine Tracker', description: 'Weekly cells show seven quick day chips, monthly cells include a Today shortcut, and the tracker header gains a Today jump whenever you browse another month. Routine cells now describe whether they backfill or view an existing log, and editing or deleting existing logs stays in the same popover.' }
    ]
  },
  {
    version: 'v1.7.0',
    date: '2026-12-22',
    time: '16:30:07',
    title: 'Version 1.7.0 - Calendar Ctrl+Wheel Zoom and Precision',
    items: [
      { category: 'Ledger', description: 'The calendar timeline now supports Ctrl/Cmd + mouse wheel zoom anchored at the pointer while preventing browser page zoom. The zoom range expands from 24 to 360 px/hr, day columns widen with zoom, and zoom buttons step smoothly with their percentage shown on hover.' },
      { category: 'Ledger', description: 'Time axis precision now adapts to zoom: 30-minute and 15-minute labels, 15-minute and 5-minute minor gridlines, and drag/resize snapping down to 1 minute at high zoom. Dense tiny and simultaneous blocks stay lane-packed without visual overlap inside a day column at every zoom level.' }
    ]
  },
  {
    version: 'v1.6.0',
    date: '2026-12-22',
    time: '16:20:00',
    title: 'Version 1.6.0 - Multi-Part Split Mixed Interval',
    items: [
      { category: 'Ledger', description: 'The Split Mixed Interval modal now shows a proportional color timeline and editable part cards instead of a single slider. Every part has its own activity name and Category & Tag picker, and any part can be split again to create as many estimated segments as needed.' },
      { category: 'Ledger', description: 'Cut times are edited directly in HH:mm and only redistribute time between the two adjacent parts. Added parts can be removed with one click (time merges back into a neighbor), and the first part keeps the original id and ledger-only fields while all parts stay detached from any linked session.' }
    ]
  },
  {
    version: 'v1.5.0',
    date: '2026-12-22',
    time: '16:13:20',
    title: 'Version 1.5.0 - Session & Ledger Edit/Delete Sync',
    items: [
      { category: 'Ledger', description: 'Editing a focus session (time, Location, note / Goal / Output, Activity or tag) now mirrors the changes to its linked Ledger entry, and deleting sessions removes their linked Ledger entries while leaving manual entries untouched.' },
      { category: 'Ledger', description: 'Editing a linked Ledger entry (task name, note, Goal / Output, time, Location, Category & Tag or dungeon) now updates the matched session, and deleting a linked Ledger entry removes the session and rolls back its coins, XP and dungeon focus progress. Splitting an entry detaches the link so the original session is unchanged.' }
    ]
  },
  {
    version: 'v1.4.1',
    date: '2026-12-22',
    time: '15:58:21',
    title: 'Version 1.4.1 - Remove Auto Badge',
    items: [
      { category: 'Timer', description: 'Removed the visible Auto badge and Auto-matched tooltip hint from free-task auto-tagging in Timer Settings and the header timer. Keyword matching, manual Category or Tag locking and clear-to-reapply behavior are unchanged.' }
    ]
  },
  {
    version: 'v1.4.0',
    date: '2026-12-21',
    time: '20:54:30',
    title: 'Version 1.4.0 - Auto-Tag Free Tasks by Activity Name',
    items: [
      { category: 'Timer', description: 'Typing a free-task Activity name in Timer Settings or the header timer now auto-assigns Category & Tag from active tag names and keywords, preferring exact matches and longer keywords, and shows a small Auto badge while the selection is auto-managed. Manual Category or Tag picks stay locked and are never overwritten, while clearing to None allows auto-matching again for both free countdown and free stopwatch.' }
    ]
  },
  {
    version: 'v1.3.9',
    date: '2026-12-21',
    time: '20:33:40',
    title: 'Version 1.3.9 - Remove Agenda Glow Effects',
    items: [
      { category: 'Agenda', description: 'Removed the soft indigo glow shadows from the active focus task row, task hover state, active focus indicator dot and Focus button while keeping the crisp borders and ring highlights.' }
    ]
  },
  {
    version: 'v1.3.8',
    date: '2026-12-21',
    time: '20:30:04',
    title: 'Version 1.3.8 - Merge Locations by Drag in Time Breakdown',
    items: [
      { category: 'Time Breakdown', description: 'In the By Location list, dragging one location row onto another now merges the two locations after a confirmation dialog showing how many focus sessions, check-in intervals, interval edits and live references will be rewritten. The target keeps its name, icon and order, while the source is removed from configured locations.' }
    ]
  },
  {
    version: 'v1.3.7',
    date: '2026-12-18',
    time: '20:16:42',
    title: 'Version 1.3.7 - Recording Audit Fixes',
    items: [
      { category: 'Timer', description: 'A countdown that expired while the app was closed now ends at its scheduled end time instead of counting the whole offline gap. Open-ended Stopwatch Rest and Flexible Rest overtime auto-end at a 2-hour cap and reset to idle so an abandoned rest can never become an overnight block.' },
      { category: 'Timer', description: 'Free countdown sessions (no Expedition bound) now match free Stopwatch: no coins, XP, daily focus credit or reward chests are granted.' },
      { category: 'Ledger', description: 'Unfinished open entries from a past settlement day are capped at that day\'s end in stats, analytics and the calendar, no longer show as live, and are auto-closed at Start of Day or when a new point is inserted on a later day.' },
      { category: 'Ledger', description: 'Pause entries are excluded from unclassified prompts and from category/awake/productivity stats. Rest entries now resolve the active Leisure category and fall back to another active category if Leisure is unavailable.' },
      { category: 'Ledger', description: 'Quick add now rejects invalid time/range text with a toast, resets the manual Category & Tag preset after each add so keyword inference works again, and blocks manual intervals that overlap existing ledger entries.' }
    ]
  },
  {
    version: 'v1.3.6',
    date: '2026-12-18',
    time: '19:45:21',
    title: 'Version 1.3.6 - Category & Tag Cascader in Expedition Modal',
    items: [
      { category: 'Expedition', description: 'The CREATE / EDIT goal and tier modal now picks tags through the same dual-column Category / Tag cascader as Tag Registry and Timer Settings, instead of mixing level-1 categories and level-2 tags in one flat chip row. Single-tag rules, parent inheritance, clearing to inherited, and creating a new tag inside the active category are preserved.' }
    ]
  },
  {
    version: 'v1.3.5',
    date: '2026-12-18',
    time: '19:20:15',
    title: 'Version 1.3.5 - Explore Status Wave and Header Cleanup',
    items: [
      { category: 'Explore', description: 'Restored the sequential hopping animation for the EXPLORING / RESTING status text and icon with a standalone CSS keyframe animation that runs reliably in Explore, Timer and PiP.' },
      { category: 'Header', description: 'When the Explore page is open, the top-bar timer module and its divider are no longer rendered at all; timer controls remain unchanged on every other page.' }
    ]
  },
  {
    version: 'v1.3.4',
    date: '2026-12-18',
    time: '19:13:53',
    title: 'Version 1.3.4 - Record Rest Intervals in Ledger Timeline',
    items: [
      { category: 'Ledger', description: 'Countdown Rest, Flexible Rest overtime and the open-ended Stopwatch Rest are now recorded as Rest entries under the Leisure category in the Ledger, so they appear in the 24h Calendar and List timelines. Rest shorter than 30 seconds is ignored, and the rest start timestamp persists across reloads.' }
    ]
  },
  {
    version: 'v1.3.3',
    date: '2026-12-18',
    time: '18:44:46',
    title: 'Version 1.3.3 - Sleep, Tag Migration and Export Fixes',
    items: [
      { category: 'Ledger', description: 'Start of Day sleep reconciliation is no longer skipped because of unrelated point entries: an open Sleep entry is still closed at wake time, and a Sleep block is still created from the recorded duration unless that day already has a closed Sleep block.' },
      { category: 'Tag Registry', description: 'Saving the Tag Registry now migrates the latest tasks, Agenda, sessions and Ledger through functional updates, so entries created while the modal was open are preserved. Archived categories and tags keep resolving for historical sessions and Ledger entries instead of falling back to Work.' },
      { category: 'Expedition', description: 'Markdown export and import now include level-1 category tags. The tag filter prunes removed or archived tags, and legacy tasks with multiple tag ids display only their first single-tag badge.' }
    ]
  },
  {
    version: 'v1.3.2',
    date: '2026-12-18',
    time: '17:36:03',
    title: 'Version 1.3.2 - Timer Tag Binding & Sleep Category Protection',
    items: [
      { category: 'Timer', description: 'Unbinding or clearing the active task now clears its category and tag from timer state, so free stopwatch and countdown sessions no longer inherit the previous task\'s tags. Countdown mode now syncs the active task\'s category and tag to the Timer Settings and header, and bound sessions record the task\'s effective tag consistently in session history and the Ledger.' },
      { category: 'Ledger', description: 'Unbound countdown sessions now keep the manually selected tag in session history, and selecting only a category for a bound task binds that category as its single tag.' },
      { category: 'Tag Registry', description: 'The Sleep category is protected: it cannot be deleted, archived or demoted while it is the only Sleep category, and turning off its Sleep flag is blocked. Start of Day now resolves the active Sleep category instead of using a hardcoded id.' }
    ]
  },
  {
    version: 'v1.3.1',
    date: '2026-12-18',
    time: '17:22:26',
    title: 'Version 1.3.1 - Remove Redundant Wake up Ledger Entry',
    items: [
      { category: 'Ledger', description: 'Saving Start of Day no longer inserts an automatic "Wake up" point entry into the Ledger. Sleep-time handling is unchanged: an open sleep entry is still closed at wake time, or a Sleep block is still created from the recorded sleep duration.' }
    ]
  },
  {
    version: 'v1.3.0',
    date: '2026-12-18',
    time: '16:33:28',
    title: 'Version 1.3.0 - Dual-Column Tag Registry',
    items: [
      { category: 'Tag Registry', description: 'Rebuilt Tag Registry as a dual-column manager: level-1 categories on the left, level-2 tags on the right. Supports drag-and-drop or menu moves between categories, moving tags between hierarchy levels (promote to category, demote to tag), search, usage counts, reordering, archive/restore, keyword editing and inline delete confirmation.' },
      { category: 'Tags', description: 'Leaf tasks now carry a single tag: a task\'s own tag overrides its parent tag, otherwise it inherits the nearest ancestor tag. Expedition filtering supports multiple tags and an Untagged filter, plus batch clear tag.' },
      { category: 'Ledger', description: 'The Ledger Categories & Tags modal now uses the same dual-column Tag Registry. Moving, promoting, demoting, archiving or deleting categories and tags migrates or cleans references across tasks, Agenda, sessions, Ledger entries, favorites and the stopwatch binding, and Ledger category Productive / Sleep flags are preserved.' }
    ]
  },
  {
    version: 'v1.2.1',
    date: '2026-12-18',
    time: '15:36:04',
    title: 'Version 1.2.1 - Activate Leaf Tasks in Stopwatch Mode',
    items: [
      { category: 'Fix', description: 'Activating a leaf task from the Agenda or Expedition list now syncs to Stopwatch mode, so it appears in the header timer bar, Timer Settings and PiP and is bound to new stopwatch sessions.' }
    ]
  },
  {
    version: 'v1.2.0',
    date: '2026-12-18',
    time: '13:26:38',
    title: 'Version 1.2.0 - Stopwatch, Flexible Rest & Speed Release',
    items: [
      { category: 'Stopwatch', description: 'Stopwatch PiP now shares the Pomodoro layout with Start / Pause / Resume and Finish in place of Skip, Timer Settings keeps only the Rest toggle, and Rest runs as an open-ended count-up until the next task starts.' },
      { category: 'Pomodoro', description: 'Flexible Rest lets the Pomodoro rest countdown keep counting up as overtime after 00:00 until you start the next Focus.' },
      { category: 'Fullscreen & PiP', description: 'Stopwatch and flexible rest work across fullscreen, Picture-in-Picture and the header timer bar with clear Resting / Overtime states and Start Task / Start Focus actions.' },
      { category: 'Performance', description: 'Every route and panel is preloaded in parallel without spinner flashes, scrollbars auto-hide while idle, and Ctrl+S / Cmd+S saves from anywhere.' },
      { category: 'Fix', description: 'Restored Vercel rewrite routing for push notification and sync API subpaths.' }
    ]
  },
  {
    version: 'v1.1.52',
    date: '2026-12-18',
    time: '13:24:46',
    title: 'Version 1.1.52 - Cleaner Stopwatch Timer Settings',
    items: [
      { category: 'Stopwatch', description: 'Stopwatch Timer Settings now only keeps the Rest toggle: removed Focus (min), duration presets and the helper note. Stopwatch tasks run open-ended until you Finish, then hand off to count-up Rest until you start the next task.' }
    ]
  },
  {
    version: 'v1.1.51',
    date: '2026-12-18',
    time: '13:10:56',
    title: 'Version 1.1.51 - Open-Ended Stopwatch Rest',
    items: [
      { category: 'Stopwatch', description: 'Stopwatch Rest is now an open-ended count-up with no time limit. After a finished task session (manual Finish or Focus target), rest counts up until you start the next task.' },
      { category: 'Timer Settings', description: 'Stopwatch Timer Settings no longer show the Rest (min) field or rest durations in presets; only the Rest toggle and Focus duration remain, with a note that stopwatch rest counts up without a limit.' },
      { category: 'Fullscreen & PiP', description: 'Fullscreen stopwatch view and Picture-in-Picture now show the rest count-up with Resting status, Start Task and Finish Rest controls; the header timer bar shows Resting with a start-next-task action.' }
    ]
  },
  {
    version: 'v1.1.50',
    date: '2026-12-18',
    time: '13:02:21',
    title: 'Version 1.1.50 - Flexible Rest Time for Pomodoro',
    items: [
      { category: 'Pomodoro', description: 'Added a Flexible Rest option in Timer Settings. With Rest enabled, the rest countdown keeps counting up as overtime after reaching 00:00 until you start the next Focus.' },
      { category: 'Fullscreen & PiP', description: 'Fullscreen and Picture-in-Picture show the overtime rest timer with a Resting + status and a Start Focus action, while the header timer bar marks the rest as Overtime.' }
    ]
  },
  {
    version: 'v1.1.49',
    date: '2026-12-18',
    time: '12:54:42',
    title: 'Version 1.1.49 - Unified Stopwatch PiP & Stopwatch Rest Cycle',
    items: [
      { category: 'PiP', description: 'Stopwatch Picture-in-Picture now uses the same layout and responsive modes as Pomodoro PiP, showing live elapsed time with Start / Pause / Resume and a Finish control in place of Skip.' },
      { category: 'Stopwatch', description: 'Timer Settings now exposes the Rest toggle, presets and Focus / Rest durations for Stopwatch too. With Rest enabled, each finished or Focus-length task session hands off to a rest countdown, then automatically starts the next Count-up task.' },
      { category: 'Header', description: 'The header timer bar now displays the rest countdown and pause / resume control while a Stopwatch rest is running.' }
    ]
  },
  {
    version: 'v1.1.48',
    date: '2026-12-18',
    time: '12:06:11',
    title: 'Version 1.1.48 - Stopwatch Support in Picture-in-Picture & Fullscreen',
    items: [
      { category: 'PiP', description: 'Picture-in-Picture now mirrors the active stopwatch with live elapsed time, Start / Pause / Resume, Finish & Save, reset, distraction counters, expedition progress and the idle-away prompt instead of showing the Countdown timer.' },
      { category: 'Fullscreen', description: 'Starting a Stopwatch session now follows the same auto-PiP / auto-fullscreen preference as Pomodoro, and the fullscreen focus view stays wired to stopwatch controls.' }
    ]
  },
  {
    version: 'v1.1.47',
    date: '2026-12-18',
    time: '11:22:00',
    title: 'Version 1.1.47 - Ctrl+S Global Save Shortcut',
    items: [
      { category: 'UX', description: 'Ctrl+S / Cmd+S now triggers the active Save action everywhere: it clicks the visible save/confirm button in the topmost dialog or page, and still saves the Journal reflection directly.' }
    ]
  },
  {
    version: 'v1.1.46',
    date: '2026-12-18',
    time: '11:21:00',
    title: 'Version 1.1.46 - Restore Push Notification API Routing',
    items: [
      { category: 'Fix', description: 'Restored Vercel rewrites for /api/push/* and /api/sync/* subpaths so push subscription, VAPID key, scheduling and cancellation reach the serverless functions instead of falling through to index.html.' }
    ]
  },
  {
    version: 'v1.1.45',
    date: '2026-12-18',
    time: '11:17:23',
    title: 'Version 1.1.45 - Auto-Hiding Scrollbars',
    items: [
      { category: 'UI', description: 'Custom scrollbars now stay invisible when idle and only appear while a container is being scrolled, fading away shortly after scrolling stops.' }
    ]
  },
  {
    version: 'v1.1.44',
    date: '2026-12-18',
    time: '11:02:07',
    title: 'Version 1.1.44 - Spinner-Free Parallel Page Preloading',
    items: [
      { category: 'Performance', description: 'Preloaded every route chunk and Ledger sub-panel in parallel right after boot, removed the Suspense loading spinners so page switches never flash a spinner, prefetch on click as well as hover/touch, and trimmed the splash to 120ms.' }
    ]
  },
  {
    version: 'v1.1.43',
    date: '2026-12-18',
    time: '00:58:00',
    title: 'Version 1.1.43 - Theme Scrollbars, 3-Column Fit & Instant Launch/Page Switching',
    items: [
      { category: 'Ledger Calendar', description: 'Replaced native white scrollbars with slim theme-colored custom scrollbars across the 24h grid, popovers and Ledger modals, and made Day / 3 Days / Week columns share the available width so the 3-day view no longer needs nested horizontal scrolling.' },
      { category: 'Performance', description: 'Cut the splash screen from 2.5s to 0.28s, removed wildcard lucide-react imports (vendor-icons 854KB -> 105KB), lazy-loaded the Sage AI SDK only when used, broke the accidental recharts dependency from the entry bundle, and added idle + hover prefetching for every route and Ledger sub-panel so pages open instantly.' }
    ]
  },
  {
    version: 'v1.1.42',
    date: '2026-12-17',
    time: '23:59:59',
    title: 'Version 1.1.42 - Resilient Lazy Module Loading & Silent Preview SW Cleanup',
    items: [
      { category: 'Stability', description: 'Removed forced client navigation during preview Service Worker cleanup and added automatic retry for lazy Ledger sub-panels so switching to Analytics never fails on transient chunk fetches.' }
    ]
  },
  {
    version: 'v1.1.41',
    date: '2026-12-17',
    time: '23:59:55',
    title: 'Version 1.1.41 - Unified Expedition Task Names, Top-Bar Analytics Selector & Analytics Polish',
    items: [
      { category: 'Ledger Timeline', description: 'Unified Expedition-bound sessions across Calendar, List, 24h Ribbons, Hover cards, Timer logging, and Analytics so the bound Expedition name directly serves as the task title without duplicate secondary badges.' },
      { category: 'Ledger Analytics', description: 'Moved the Analytics range dropdown beside the view switcher, compacted the KPI strip, elevated Category Breakdown & Daily Hours above the fold, removed filler subtitles, added category spotlighting and zero-shift hover readouts to 24h Time Ribbons, and simplified Outputs Log.' },
      { category: 'Preview Cache', description: 'Prevented stale Workbox Service Worker precaches from pinning AI Studio preview reloads to prior builds.' }
    ]
  },
  {
    version: 'v1.1.40',
    date: '2026-12-17',
    time: '23:59:30',
    title: 'Version 1.1.40 - Theme-Colored Time Needle & Day/3 Days/Week Dropdown',
    items: [
      { category: 'Ledger Calendar', description: 'Updated the current-time indicator needle to use the active theme accent color (indigo-500) instead of hardcoded rose, and converted the 1D/3D/Week range toggle into a compact Day / 3 Days / Week dropdown menu.' }
    ]
  },
  {
    version: 'v1.1.39',
    date: '2026-12-17',
    time: '23:59:00',
    title: 'Version 1.1.39 - Bundled Preview Serving (Rate-Limit Fix), Columnar List & Icon-Only Controls',
    items: [
      { category: 'Performance', description: 'Added Rollup vendor manualChunks in vite.config.ts (consolidating 90+ split lucide-react icon chunks into one vendor-icons bundle) and updated server.ts to serve pre-built dist/ whenever DISABLE_HMR=true, eliminating preview Rate exceeded bursts.' },
      { category: 'Ledger UI', description: 'Converted Ledger header actions and view switcher to icon-only controls, removed the subtitle filler text, replaced the Analytics 7-button range strip with a left-aligned dropdown, and upgraded List View into a columnar single-line timeline (Task, Category, Note Goal/Think, Output) with direct inline editing.' }
    ]
  },
  {
    version: 'v1.1.38',
    date: '2026-12-17',
    time: '23:55:00',
    title: 'Version 1.1.38 - Minimalist Single-Line Ledger List & Clean Logged Bar',
    items: [
      { category: 'Ledger Calendar', description: 'Removed the redundant floating tooltip above the Logged summary bar, keeping only clean synchronized highlighting between the progress bar and the category legend chips below.' },
      { category: 'Ledger List', description: 'Redesigned List view as a continuous single-line vertical timeline with start timestamps only (removed redundant end times), consolidated competing pill badges (Pause, Dungeon, Split, Output, Category, Tag) into clean inline metadata, compacted the day KPI strip, and removed unrequested Quick Log row bloat.' }
    ]
  },
  {
    version: 'v1.1.37',
    date: '2026-12-17',
    time: '23:40:00',
    title: 'Version 1.1.37 - Zero-Jitter Logged Bar Hover & Filter Interaction',
    items: [
      { category: 'Ledger Calendar', description: 'Locked the Logged summary bar row width so hovering or filtering segments never shifts the flex-1 bar width; moved hover readouts into a pointer-events-none floating portal tooltip with synchronized legend chip highlighting.' }
    ]
  },
  {
    version: 'v1.1.36',
    date: '2026-12-17',
    time: '23:30:00',
    title: 'Version 1.1.36 - Ledger Phase 2: Drag-Move Calendar, List Quick-Log & 24h Focus/Drift Rhythm',
    items: [
      { category: 'Ledger Calendar', description: 'Added drag-to-move (same-day and cross-day with 5-minute snap), interactive Logged summary bar & category filter dimming, night-owl settlement axis toggle, rich floating hover preview card, 1-click hover resume button, -15m/+15m duration nudges & Expedition binding in the edit popover, and Left/Right/T/Esc keyboard shortcuts.' },
      { category: 'Ledger List', description: 'Added category & Untagged quick filter bar, unified calendar palette colors across the 24h ribbon and rows, start–end time spans, interval range quick-add (e.g. 14:20-15:10), and 1-click favorite Routine chips.' },
      { category: 'Ledger Analytics', description: 'Added This Week / Last Week range presets synced with the selected date, a lightweight 24h Focus vs Drift circadian rhythm chart with Peak Focus & Peak Drift callouts, and unified rounded-xl cards.' }
    ]
  },
  {
    version: 'v1.1.35',
    date: '2026-12-17',
    time: '23:14:00',
    title: 'Version 1.1.35 - Code-Split Lazy Loading & Preview Rate-Limit Optimization',
    items: [
      { category: 'Performance', description: 'Converted all 10 page views and 11 heavy modals/PiP components in App.tsx plus Ledger Analytics/Import/Tag modals to React.lazy + Suspense, and extracted renderAvatar out of TeamModule so initial dev-mode ESM request bursts drop by ~80%.' },
      { category: 'Dev Preview', description: 'Disabled VitePWA dev Service Worker when DISABLE_HMR=true (preview environment) while keeping production PWA builds unchanged.' }
    ]
  },
  {
    version: 'v1.1.34',
    date: '2026-12-17',
    time: '23:03:00',
    title: 'Version 1.1.34 - Use Exact Official Lucide Timeline Icon for Ledger',
    items: [
      { category: 'Ledger Icon', description: 'Added TimelineIcon via createLucideIcon with the exact official Lucide v1.9.0 timeline SVG paths and wired it into the Ledger sidebar nav item and PageHeader.' }
    ]
  },
  {
    version: 'v1.1.33',
    date: '2026-12-17',
    time: '22:25:00',
    title: 'Version 1.1.33 - Toggl-Style Multi-Day & Week Calendar View in Ledger',
    items: [
      { category: 'Ledger Calendar', description: 'Added a Toggl-inspired multi-day/week Calendar Timeline view (1D / 3D / Week) with Logged category summary bar, zoomable 24h grid, live current-time line, midnight-crossing slicing, and visual collision column packing.' },
      { category: 'Direct Editing', description: 'Added click-to-edit block popovers, top/bottom edge drag-to-resize handles, and click/drag empty time slots to create new blocks directly on the calendar grid.' },
      { category: 'Ledger Navigation & Cohesion', description: 'Unified the Ledger top bar (date range picker + Today + 1D/3D/Week + Calendar/List/Analytics switcher) and aligned Analytics colors and card radii with the Calendar view.' }
    ]
  },
  {
    version: 'v1.1.32',
    date: '2026-12-17',
    time: '21:34:00',
    title: 'Version 1.1.32 - Update Ledger Navigation & Header Icon to Timeline (ChartGantt)',
    items: [
      { category: 'Ledger Icon', description: 'Replaced the Ledger sidebar and PageHeader icon with Lucide ChartGantt (timeline bars).' }
    ]
  },
  {
    version: 'v1.1.31',
    date: '2026-12-17',
    time: '21:16:00',
    title: 'Version 1.1.31 - Restore Original Motion Character-Bounce Wave in TimerStatusWave',
    items: [
      { category: 'Timer Animation', description: 'Switched TimerStatusWave back to the original motion/react motion.span sequential character bounce (0.6s easeInOut, -8px hop, per-character stagger & repeatDelay) isolated inside React.memo, removing the CSS prefers-reduced-motion block so the Exploring.../Resting... wave animates reliably across Pomodoro, Stopwatch, and PiP without resetting on clock ticks.' }
    ]
  },
  {
    version: 'v1.1.30',
    date: '2026-12-17',
    time: '20:38:00',
    title: 'Version 1.1.30 - Restore Smooth Timer Character Wave Animation & Clean Tag Control',
    items: [
      { category: 'Timer Animation', description: 'Extracted a React.memo TimerStatusWave component driven by pure CSS keyframes (@keyframes timer-char-hop) across Pomodoro, Stopwatch, and PiP CompactTimer so the sequential character-bouncing animation on Exploring.../Resting... runs smoothly at 60fps without resetting on clock ticks.' },
      { category: 'Timer Settings UI', description: 'Removed the redundant leading color dot inside the Category & Tag selector button in Timer Settings.' }
    ]
  },
  {
    version: 'v1.1.29',
    date: '2026-12-17',
    time: '20:28:00',
    title: 'Version 1.1.29 - Unified Activity/Expedition Field, Auto-Bind Tag & Top Bar Goal Sync',
    items: [
      { category: 'Timer Settings Activity', description: 'Merged Activity and Expedition into a single unified Activity field (text input on the left, Expedition picker button on the right that morphs into an X clear button while typing); free-text entries act as the task name with free Category/Tag selection.' },
      { category: 'Expedition Tag Binding', description: 'When an Expedition is bound, picking a Tag in either Timer Settings or the top HeaderTimerBar automatically binds and overwrites that Tag directly on the Expedition (prioritizing the Expedition own bound tag over inherited ancestor tags).' },
      { category: 'Top Header Bar Input', description: 'Dual-mode HeaderTimerBar input: edits the Activity task name when no Expedition is bound, and live-syncs to Session Notes Goal (note_goal) whenever an Expedition is bound, with an inline X clear button while typing.' }
    ]
  },
  {
    version: 'v1.1.28',
    date: '2026-12-17',
    time: '20:17:00',
    title: 'Version 1.1.28 - Align Timer Settings & Session Notes Spacing and Toggles',
    items: [
      { category: 'Timer Settings UI', description: 'Removed the redundant mode label next to Timer Settings, unified Rest and Loop toggle track/thumb dimensions and typography (with pure white switch thumbs across light themes), centered duration preset chips, and tightened field heights across Timer Settings and Session Notes so every field displays completely without vertical clipping.' }
    ]
  },
  {
    version: 'v1.1.27',
    date: '2026-12-17',
    time: '20:09:00',
    title: 'Version 1.1.27 - Polish Timer Settings Controls & Corners',
    items: [
      { category: 'Timer Settings UI', description: 'Removed the redundant Open-Ended Stopwatch info card, stripped duplicate inner leading icons from Expedition and Category & Tag trigger buttons, and refined Timer Settings & Session Notes control corners to crisp rounded-lg so borders and progress bars sit flush.' }
    ]
  },
  {
    version: 'v1.1.26',
    date: '2026-12-17',
    time: '19:58:00',
    title: 'Version 1.1.26 - Explore 3-Column Layout & Unified Timer Settings',
    items: [
      { category: 'Explore Layout', description: 'Separated Timer Settings and Session Notes into two dedicated full-height columns beside the main Timer stage (3-column viewport-fitted desktop grid with automatic 2-column wrap on narrower split screens) and removed Quick Switch from Stopwatch mode.' },
      { category: 'Timer Settings', description: 'Added Activity Name, Active Expedition, and Category & Tag selectors directly into Timer Settings (live-synced with the top HeaderTimerBar across both Stopwatch and Pomodoro modes, with manual Tag overrides respected in Pomodoro Ledger logs) alongside Pomodoro duration and loop controls.' }
    ]
  },
  {
    version: 'v1.1.25',
    date: '2026-12-17',
    time: '18:00:00',
    title: 'Version 1.1.25 - Strict Focus = End - Start & Unified Pause/Resume State Machine',
    items: [
      { category: 'Session Integrity', description: 'Enforced Focus time = End time - Start time across live Pomodoro, Stopwatch, manual/bulk creation, Routine cell logging, and Edit Session (auto-syncing start/end/focus fields and removing erroneous rest-time subtraction).' },
      { category: 'Timer Pause & Resume', description: 'Unified Pomodoro and Stopwatch pause/resume/complete transitions into pure state-machine planners with synchronous guards: >= 1m pauses now split cleanly into non-overlapping Focus + Pause + Focus segments with zero double-counting, Rest pauses never pollute Focus state, and Pomodoro-to-Stopwatch switching preserves only uncommitted elapsed time.' }
    ]
  },
  {
    version: 'v1.1.24',
    date: '2026-12-17',
    time: '17:36:00',
    title: 'Version 1.1.24 - Disable Distraction Recording During Rest',
    items: [
      { category: 'Timer', description: 'Disabled the Internal, External, and Unavoidable distraction buttons during Pomodoro Rest (both in Explore and PiP CompactTimer) while keeping the bottom bar layout fixed so there is no height shift.' }
    ]
  },
  {
    version: 'v1.1.23',
    date: '2026-12-17',
    time: '16:28:00',
    title: 'Version 1.1.23 - Record All Stopwatch Sessions into Recent Sessions',
    items: [
      { category: 'Stopwatch History', description: 'Recorded all committed Stopwatch runs (>= 30s) into Recent Sessions regardless of whether an Expedition is bound, carrying over activity name, Session Notes (Goal/Think/Output), Distractions, Tag, and Workstation location while keeping Coins/XP rewards exclusive to Expedition-bound runs.' },
      { category: 'Recent Sessions UI', description: 'Added live Running/Paused Stopwatch rows in Recent Sessions alongside Pomodoro, displayed Stopwatch activity titles and clean Stopwatch duration labels (omitting + 0 min rest), rendered a clean dash for unrewarded misc runs, and included Stopwatch activity names in search, sorting, and CSV export.' }
    ]
  },
  {
    version: 'v1.1.22',
    date: '2026-12-16',
    time: '23:25:00',
    title: 'Version 1.1.22 - Zero-Scroll Explore First Screen & Strict 7:3 Desktop Split',
    items: [
      { category: 'Explore Layout', description: 'Switched the desktop Explore grid to a proportional 7:3 split (minmax(0,7fr)_minmax(0,3fr)) and calibrated first-screen vertical padding and viewport height so both the main timer card (including Distractions) and the right sidebar (including Goal/Think/Output) fit 100% above the fold without scrolling.' },
      { category: 'Responsive Ring & Sidebar', description: 'Refactored both Pomodoro and Stopwatch rings to height-driven aspect-square scaling so they stay full-sized on standard screens and scale smoothly on shorter laptops, and compacted TimerSettings, Quick Switch, and SessionNotesCard spacing for flush bottom alignment.' }
    ]
  },
  {
    version: 'v1.1.21',
    date: '2026-12-16',
    time: '22:50:00',
    title: 'Version 1.1.21 - Fixed Distractions Bar & Structured Session Notes Sidebar',
    items: [
      { category: 'Timer Stage', description: 'Locked the bottom bar of both Pomodoro and Stopwatch permanently to the 3 Distractions buttons (Internal, External, Unavoidable), eliminating height-jump flashes when pausing or resuming.' },
      { category: 'Session Notes', description: 'Added a Session Notes card to the Explore right sidebar below Quick Switch and Timer Settings with Goal, Think, and Output fields during normal sessions, switching cleanly to a single Pause Reason input when paused in either Stopwatch or Pomodoro.' },
      { category: 'Ledger Sync', description: 'Persisted Goal, Think, Output, and unified Pause Reason fields automatically into Lyubishev Ledger entries upon session/pause commit.' }
    ]
  },
  {
    version: 'v1.1.20',
    date: '2026-12-16',
    time: '22:18:00',
    title: 'Version 1.1.20 - Restore Stopwatch/Pomodoro Toggle in Explore Timer Toolbar',
    items: [
      { category: 'Explore', description: 'Restored the Stopwatch/Pomodoro mode switch in the center of the Explore timer card top toolbar on desktop as well as narrow viewports.' }
    ]
  },
  {
    version: 'v1.1.19',
    date: '2026-12-16',
    time: '21:58:00',
    title: 'Version 1.1.19 - Original Timer Ring Proportions, Bouncing Icon+Text & Unified Stopwatch Controls',
    items: [
      { category: 'Timer Ring & Animation', description: 'Restored the original compact ring proportions (max 256/288/304px) and bolder 12px stroke thickness across both Pomodoro and Stopwatch, and restored the exact sequential bouncing animation covering both the Sword/Coffee icon and the Exploring.../Resting... text.' },
      { category: 'Stopwatch Parity', description: 'Aligned Stopwatch status label to use Sword + Exploring... / Ready to Delve (removing Tracking/Track wording) and matched all 3 bottom controls and colors to Pomodoro (Reset, Play/Pause, Finish), moving Quick Switch pinning cleanly into the Quick Switch card header.' }
    ]
  },
  {
    version: 'v1.1.18',
    date: '2026-12-16',
    time: '19:20:00',
    title: 'Version 1.1.18 - Bounded Cascader Grid & Pinned Quick Timer Layout',
    items: [
      { category: 'Cascader Overflow Fix', description: 'Locked explicit grid row bounds (grid-rows-[minmax(0,1fr)] + overflow-hidden + min-h-0) in CategoryTagCascaderPanel so Category and Tag columns scroll independently without ever spilling past the panel border or overlapping buttons below, and shortened the narrow create button to + New tag.' },
      { category: 'Quick Timer Layout', description: 'Pinned the Quick Timer header and Detailed Timer / Done footer around a clean scrollable body and coordinated inline Expedition and Category & Tag pickers so expanding Expedition collapses Category & Tag into a compact summary row.' }
    ]
  },
  {
    version: 'v1.1.17',
    date: '2026-12-16',
    time: '19:10:00',
    title: 'Version 1.1.17 - Two-Column Cascading Category & Tag Picker in Narrow Quick Timer',
    items: [
      { category: 'Quick Timer', description: 'Extracted reusable CategoryTagCascaderPanel and replaced the stacked Category/Tag chip lists inside the narrow-screen Quick Timer with the same left-right two-column cascading selector (Category on left, scoped Tags and inline + New tag creation on right).' }
    ]
  },
  {
    version: 'v1.1.16',
    date: '2026-12-16',
    time: '19:00:00',
    title: 'Version 1.1.16 - Narrow Header Cleanup, Inline Quick Timer Expedition Picker & Clear Fix',
    items: [
      { category: 'Narrow Header', description: 'Removed the redundant Stopwatch/Pomodoro switch from the narrow (< lg) header bar since mode switching already lives inside Quick Timer and mobile Explore.' },
      { category: 'Quick Timer Picker', description: 'Replaced the nested floating Expedition popup inside Quick Timer with an inline expandable ExpeditionTreePicker, eliminating double-popover overlap and fixing the mousedown dismiss bug that prevented selecting Misc / No Expedition or other tiers inside Quick Timer.' }
    ]
  },
  {
    version: 'v1.1.15',
    date: '2026-12-16',
    time: '18:45:00',
    title: 'Version 1.1.15 - Minimalist Explore Stage, Zero Header Duplication & Bouncing Status Text',
    items: [
      { category: 'Visual Cleanup', description: 'Removed the ambient glow halo behind the timer ring and all pulsing breathing dots across Stopwatch, Pomodoro, and Quick Switch, and restored the signature staggered letter-bouncing animation on Exploring..., Resting..., and Tracking...' },
      { category: 'De-duplication', description: 'Removed components on Explore that duplicated the global top header bar—including the Stopwatch Activity/Expedition/Tag context strip, Pomodoro Expedition strip, Explore toolbar Location dropdown, and desktop-redundant Mode switcher (kept on mobile only)—leaving a clean, focused timer stage.' },
      { category: 'Sidebar', description: 'Removed the retired Current Build card from the Explore right sidebar so Quick Switch (Stopwatch) and Timer Settings (Pomodoro) stand cleanly on their own.' }
    ]
  },
  {
    version: 'v1.1.14',
    date: '2026-12-16',
    time: '18:30:00',
    title: 'Version 1.1.14 - Calm Neutral Paused State & Explore Stage Refinement',
    items: [
      { category: 'Paused State', description: 'Removed all yellow/amber paused styling across HeaderTimerBar, StopwatchPanel, and Pomodoro Timer in favor of calm neutral slate tones, dimmed theme-primary rings, and theme-primary Pause buttons.' },
      { category: 'Timer Stage', description: 'Unified Stopwatch and Pomodoro into identical 4-band vertical geometry with matching h-10 top context bars (inline Break Reason swap when paused, bound Expedition progress in Pomodoro), refined 6px rounded SVG rings with subtle running ambient halo, balanced circular controls, and an airy Distractions strip.' },
      { category: 'Explore Layout', description: 'Refined Explore outer cards to rounded-3xl with crisp ghost toolbar icon buttons, tightened the right sidebar column, polished TimerSettings and Quick Switch rows, and reorganized Current Build into a balanced 2x2 metric grid.' }
    ]
  },
  {
    version: 'v1.1.13',
    date: '2026-12-16',
    time: '18:05:00',
    title: 'Version 1.1.13 - Explore Timer Stage Unification, Dual-Mode Fullscreen & Shared Pickers',
    items: [
      { category: 'Stopwatch Stage', description: 'Upgraded StopwatchPanel to an isomorphic circular ring stage matching Pomodoro with a 60s sweep arc, amber paused state and inline break-reason input, circular primary controls, unified single-row Activity/Expedition/Category-Tag context bar, and bottom Distractions bar.' },
      { category: 'Explore Toolbar & Fullscreen', description: 'Moved the Stopwatch/Pomodoro segmented toggle into the Explore card top toolbar with uniform button heights and upgraded Fullscreen mode to natively render both Stopwatch and Pomodoro timers with active header context.' },
      { category: 'Shared Pickers & Sidebar', description: 'Extracted reusable CategoryTagCascaderPopover shared by HeaderTimerBar and StopwatchPanel, enriched Quick Switch items with live tracking status and Tag/Expedition metadata without # prefixes, made Current Build Stopwatch-aware, and distinguished paused Pomodoro state with an amber ring and label.' }
    ]
  },
  {
    version: 'v1.1.12',
    date: '2026-12-16',
    time: '17:30:00',
    title: 'Version 1.1.12 - Fix Timer Render Loop Crash & Theme-Colored Input Caret',
    items: [
      { category: 'Bug Fix', description: 'Fixed Maximum update depth exceeded crash when opening Explore while a countdown timer is running by stabilizing handleComplete via ref in Timer.tsx and short-circuiting redundant Zustand timer store updates.' },
      { category: 'Header Polish', description: 'Styled the active HeaderTimerBar description text cursor (caret) to use each theme primary color (deep indigo-blue in Daylight, warm orange in Warm, magenta in Candy, and bright primary accents in dark themes).' }
    ]
  },
  {
    version: 'v1.1.11',
    date: '2026-12-16',
    time: '17:20:00',
    title: 'Version 1.1.11 - Seamless Pomodoro/Stopwatch Switching & Zero-Drift Pause/Resume',
    items: [
      { category: 'Seamless Mode Switch', description: 'Switching between Stopwatch (count-up) and Pomodoro (countdown) now seamlessly converts the active or paused session—carrying over exact elapsed time, activity name, Expedition, and Category/Tag without running two timers concurrently.' },
      { category: 'Pause & Resume Precision', description: 'Added global background ticking for Countdown across all tabs, millisecond-exact remainingMs/accumulatedMs snapshotting on pause/resume, deferred Stopwatch segment commits across brief (< 1m) pauses, and unified paused clock display in HeaderTimerBar so elapsed time freezes accurately instead of resetting to 0:00:00.' }
    ]
  },
  {
    version: 'v1.1.10',
    date: '2026-12-16',
    time: '17:05:00',
    title: 'Version 1.1.10 - Restore Original Light-Theme Palette & Theme-Aware Accents',
    items: [
      { category: 'Theme Palette', description: 'Removed the global v1.1.3 light-theme CSS overrides on .text-*-400/.text-amber-500 that darkened Daily overview cards, icons, and Warm/Candy accents across the app, restoring the original crisp Daylight/Warm/Candy palette.' },
      { category: 'Accent Tokens', description: 'Fixed .ld-indigo so it uses var(--color-indigo-400) in Forest and Ocean themes instead of hardcoded purple, brightened muddy .ld-* and .tb-* light-theme shades, and fixed an invalid group-hover:ld-indigo class in ExpeditionTreePicker.' }
    ]
  },
  {
    version: 'v1.1.9',
    date: '2026-12-16',
    time: '16:55:00',
    title: 'Version 1.1.9 - Two-Column Cascading Category & Tag Picker',
    items: [
      { category: 'Header Pills', description: 'Fixed descender clipping on HeaderTimerBar Tag and Expedition labels by replacing tight leading-none with leading-[1.35], and removed the # prefix from tag labels.' },
      { category: 'Cascading Picker', description: 'Converted HeaderTimerBar Category & Tag popover into a two-column cascading selector (Category column on the left, scoped Tags and inline + New tag creation on the right), with matching cascading Tag chips in the compact mobile popover.' }
    ]
  },
  {
    version: 'v1.1.8',
    date: '2026-12-16',
    time: '16:40:00',
    title: 'Version 1.1.8 - Unified Header Control Height & Responsive Simplification',
    items: [
      { category: 'Visual Alignment', description: 'Standardized all left-side header controls (Workstation chip, Activity input, Expedition & Tag pills, Clock, circular Play/Pause/Stop/Reset buttons, and a compact horizontal sliding Mode toggle) to a uniform 24px (h-6) height matching the right-side stats row.' },
      { category: 'Responsive Header', description: 'Added progressive narrow-viewport simplification across breakpoints: compact Quick Timer bar below lg, icon-only Tag pill and Workstation chip at lg, and progressive hiding of secondary right-side metadata (XP numeric text below 2xl, Talent Scrolls and Streak unit below xl, XP bar below lg) without crowding.' }
    ]
  },
  {
    version: 'v1.1.7',
    date: '2026-12-16',
    time: '16:25:00',
    title: 'Version 1.1.7 - Top Header Spacing, Equal Controls & Concise Demo Data',
    items: [
      { category: 'Header Layout', description: 'Shifted the left header cluster (Workstation chip and HeaderTimerBar) further left with tighter left padding and widened fixed Expedition and Tag slots so names remain crisp and readable.' },
      { category: 'Timer Controls', description: 'Removed the redundant Coins status indicator from HeaderTimerBar and standardized Play, Pause, Resume, Stop, and Reset buttons to identical 32px circular dimensions.' },
      { category: 'Demo Data', description: 'Simplified preview demo Expeditions, Tiers, Tags (linked to Ledger categories), and Workstation locations to concise 1-2 word English labels and refreshed the preview seed key.' }
    ]
  },
  {
    version: 'v1.1.6',
    date: '2026-12-16',
    time: '15:55:00',
    title: 'Version 1.1.6 - Selected Row Contrast & Toggl-Style Tag Picker',
    items: [
      { category: 'Contrast', description: 'Replaced washed-out pale indigo-200/300 selected row, Tier pill, and duration text in ExpeditionTreePicker with high-contrast text-slate-100, solid bg-indigo-600 Tier badges, and theme-aware .ld-indigo accents legible across all 6 dark and light themes.' },
      { category: 'Tag Picker', description: 'Redesigned HeaderTimerBar Category & Tag popover after Toggl Track with top search input, None chip, high-contrast vertical checkbox rows with vivid colored tag glyphs, and inline + Create tag creation.' }
    ]
  },
  {
    version: 'v1.1.5',
    date: '2026-12-16',
    time: '15:25:00',
    title: 'Version 1.1.5 - Zero-Jitter Top Header & Shared Agenda Expedition Picker',
    items: [
      { category: 'Header Stability', description: 'Locked fixed slot widths for Expedition, Tag, Coins, Clock, and Action controls (plus stable min-width on WorkstationStatusChip and tabular numerals on header stats) so switching modes, starting/pausing, or binding tags never shifts neighboring controls.' },
      { category: 'Expedition Picker', description: 'Unified HeaderTimerBar Expedition selection (desktop and mobile) onto the shared Agenda ExpeditionSelect / ExpeditionTreePicker with hierarchy, search, progress stats, and a Misc / No Expedition clear option.' }
    ]
  },
  {
    version: 'v1.1.4',
    date: '2026-12-16',
    time: '14:15:00',
    title: 'Version 1.1.4 - Toggl-Style Top Header Bar & Left-Anchored Workstation',
    items: [
      { category: 'Header Timer Bar', description: 'Redesigned HeaderTimerBar after Toggl Track: borderless activity input, dashed + Expedition / # Tag ghost pills (with bottom hairline progress when bound), gold Coin status icon, borderless monospace clock, circular Play/Pause/Stop controls, and a vertical sliding pill toggle to switch directly between Stopwatch and Pomodoro Countdown.' },
      { category: 'Header Layout', description: 'Moved WorkstationStatusChip to the far left beside HeaderTimerBar with a hairline divider so it stays anchored without floating mid-bar, migrated its menu to PopoverPortal, and improved light-theme label contrast.' }
    ]
  },
  {
    version: 'v1.1.3',
    date: '2026-12-16',
    time: '13:40:00',
    title: 'Version 1.1.3 - Light Theme Icon & Coin Color Calibration',
    items: [
      { category: 'Theme Icons', description: 'Restored bright golden Coins (#f59e0b / #d97706 in Warm) across HeaderTimerBar, StopwatchPanel, and Explore chest/stats instead of muddy brown .ld-amber or washed-out yellow.' },
      { category: 'Contrast', description: 'Calibrated .ld-* accents (matching theme primaries in Daylight/Warm/Candy) and darkened dark-mode pastel -400 icon/accent tokens across light themes while keeping icons inside solid dark buttons bright.' }
    ]
  },
  {
    version: 'v1.1.2',
    date: '2026-12-16',
    time: '13:15:00',
    title: 'Version 1.1.2 - Top Header & Quick Switch Fit Polish',
    items: [
      { category: 'Header', description: 'Made HeaderTimerBar flexibly shrink its text input and optional badges cleanly before colliding with WorkstationStatusChip or the LV/XP stats bar at 1280px laptop widths.' },
      { category: 'Explore', description: 'Expanded Quick Switch Favorites list height slightly so starter presets display cleanly without partial bottom-card clipping.' }
    ]
  },
  {
    version: 'v1.1.1',
    date: '2026-12-16',
    time: '13:05:00',
    title: 'Version 1.1.1 - Ledger & Stopwatch Visual Overhaul',
    items: [
      { category: 'Contrast', description: 'Added theme-safe .ld-* color tokens in index.css and eliminated all pale *-200/300 button/banner contrast failures across light themes (Daylight, Warm, Candy), including Paused banners, Stop buttons, and bound Expedition pills.' },
      { category: 'Ledger', description: 'Expanded LedgerView to full viewport width matching all peer views, replaced all native <select> and date inputs with shared DatePicker, PopoverPortal, TagBadge, and swatch pickers, added an inline 24h Day Timeline bar, and turned rows into clean click-to-edit entries.' },
      { category: 'Explore & Header', description: 'Refined HeaderTimerBar into a lightweight native header strip with the mini Expedition progress bar restored, unwrapped StopwatchPanel from its double-nested card, and swapped the Pomodoro-only right column panel for Quick Switch Favorites in Stopwatch mode.' },
      { category: 'Analytics & Rituals', description: 'Added an interactive SVG Category Donut alongside tag drill-down in LedgerAnalyticsPanel, taller 24h ribbons with gridlines and legend, theme-aware Recharts tooltips, and a compact collapsible Ledger Settlement triage card in End of the Day.' }
    ]
  },
  {
    version: 'v1.1.0',
    date: '2026-12-15',
    time: '15:35:00',
    title: 'Version 1.1.0 - Lyubishev Time Ledger & Universal Stopwatch',
    items: [
      { category: 'Ledger', description: 'Added standalone Ledger page to desktop sidebar and 6-tab mobile bottom bar with time-point chain logging, inline time ripple editing, mixed-interval splitting, shorthand paste, and personal analytics (24h ribbons, category-to-tag drill-down, coverage trend, weekly comparison, and outputs log).' },
      { category: 'Timer', description: 'Replaced the global top header focus slot with a persistent Toggl-style HeaderTimerBar (activity input, Category/Tag picker, optional Expedition binding, and live Stopwatch controls). Explore now supports Stopwatch (count-up) and Countdown (Pomodoro) modes, Favorites quick-switch, and idle detection.' },
      { category: 'Economy', description: 'General/misc stopwatch activities log straight to the Ledger with zero coins or chest popups; focus coins (1/min) are awarded only when an Expedition is actively bound. Pausing for 1 minute or longer automatically records a separate Pause entry in the Ledger.' },
      { category: 'Categories & Tags', description: 'Introduced freely editable Categories (defaulting to Work, Study, Life, Leisure, Social, Sleep, Drift) with two-way Tag linkage and automatic Dungeon tag/category inheritance.' },
      { category: 'Import & Rituals', description: 'Added in-browser .xlsx Lyubishev workbook import (imported ledger takes precedence on conflicting dates while preserving legacy history) and integrated Start of the Day wake anchors and End of the Day ledger settlement + Save & Sleep Now.' }
    ]
  },
  {
    version: 'v1.0.6',
    date: '2026-12-14',
    time: '18:06:53',
    title: 'Version 1.0.6 - Settings Search Anchor Fix',
    items: [
      { category: 'Settings', description: 'Renamed the Reward Log search anchor from settings-vault to setting-vault so Settings search highlights the section properly and matches the anchor convention checked by tests.' }
    ]
  },
  {
    version: 'v1.0.5',
    date: '2026-12-14',
    time: '17:47:14',
    title: 'Version 1.0.5 - Cleanup & Dropdown Polish',
    items: [
      { category: 'Internal', description: 'Removed four unreferenced legacy files left behind after the v1.0 simplification: TalentIcon (and the empty talents directory), RewardModal, WorkstationHeaderControls, and the empty timerStore stub.' },
      { category: 'Journal', description: 'The Reflection Templates dropdown no longer slides off the left edge of narrow screens. It now renders through the shared PopoverPortal, clamping itself inside the viewport next to the Templates button, and closes on Escape or any click outside it.' }
    ]
  },
  {
    version: 'v1.0.4',
    date: '2026-12-13',
    time: '23:58:24',
    title: 'Version 1.0.4 - Tidy Logs, Honest Sessions',
    items: [
      { category: 'Mobile', description: 'The login modal now fits narrow phones: tighter padding, smaller headings, and a wrapping captcha row so the image and input no longer get clipped.' },
      { category: 'Mobile', description: 'Start of the Day, End of the Day and Journal are now true full-page views: the floating bottom bar is hidden, and the Save button no longer sits behind it. The End of the Day editor also follows the visual viewport, so the iPad keyboard no longer leaves a black band under the page.' },
      { category: 'Timer', description: 'Pausing and resuming no longer leaves the paused minutes inside the recorded session. A finished focus block is always startTime + focusDuration; rest is excluded from its endTime.' },
      { category: 'Recent Sessions', description: 'While a focus is running (including while paused) Recent Sessions shows a live row with the start time, goal and planned focus/rest. It is not written to history and does not affect totals or exports.' },
      { category: 'Vault', description: 'The old sidebar Vault is now Settings → Log → Reward Log, with its three compartments shown as a Settings-style list. Old /vault links and in-app shortcuts redirect there.' },
      { category: 'Record', description: 'Desk Intervals in Time Breakdown can be removed again: a manual interval is deleted, an auto interval is hidden from this view without deleting its focus sessions.' },
      { category: 'Dashboard', description: 'The Recent 7 / This Week switch now lives inside the date picker instead of a separate dropdown next to it.' },
      { category: 'Settings', description: 'The Saving… / Saved labels are gone from the Start of the Day and End of the Day headers; autosave still runs silently.' }
    ]
  },
  {
    version: 'v1.0.3',
    date: '2026-12-12',
    time: '10:06:43',
    title: 'Version 1.0.3 - No-Sleep Nights',
    items: [
      { category: 'Sleep', description: 'Sleep Tracker can now record an all-nighter or a night of insomnia instead of forcing a fake bedtime. Both the Start of Day card and the Stats editor offer Slept, All-nighter and Insomnia; the two no-sleep states save 0h and leave bedtime and wake time empty.' },
      { category: 'Visual', description: 'A no-sleep night shows as a short red tick at 0h on the Sleep Duration chart, with a 0h label and a Status row in the tooltip. The Sleep Times chart leaves that night blank because there is no bedtime to plot; the calendar still marks the day as tracked.' },
      { category: 'Data', description: 'DailyLog.sleepStatus is optional and defaults to "slept" for every existing record, so old saves, cloud sync and the demo data keep working without a migration.' }
    ]
  },
  {
    version: 'v1.0.2',
    date: '2026-12-11',
    time: '20:02:00',
    title: 'Version 1.0.2 - Vault Hygiene',
    items: [
      { category: 'Data', description: 'Inventory ids that no longer resolve to a card in either reward pool are now stripped on load. A retired coin card, or any card deleted in the pool editor, used to leave a dead id behind that every cloud sync carried around forever; now the list heals itself every time the app starts.' },
      { category: 'Data', description: 'The Vault counters were never affected — they read their own tallies (Talent Scrolls, medals, Double XP cards), not the inventory list. This cleanup changes nothing on screen; it just stops dead ids from riding along in the save.' }
    ]
  },
  {
    version: 'v1.0.1',
    date: '2026-12-11',
    time: '19:43:00',
    title: 'Version 1.0.1 - Your Own Chest Rhythm',
    items: [
      { category: 'Economy', description: 'How often a reward chest opens is now a setting instead of a hard-wired 25 minutes. Settings → Timer → Session Reward Settings has a "Reward Chest Interval" field: a 90-minute session opens floor(90 / interval) chests, never fewer than one. Short intervals mean more, smaller choices; long ones mean fewer, bigger hauls.' },
      { category: 'Economy', description: 'This does not touch the payout. Gold and XP are still focused minutes x rate, so changing the chest interval never changes how much a minute is worth — only how often you get to pick a card.' },
      { category: 'Visual', description: 'The Economy Expectation modal now models one chest at your configured interval instead of a fixed "per 25-minute session", and it reads the live per-minute rates rather than the deleted developer overrides.' },
      { category: 'Internal', description: 'MINUTES_PER_ROOM is now LEGACY_MINUTES_PER_SESSION, because it no longer describes anything the app measures — it converts old session counts to minutes (completed sessions, old targets, old daily goals, old expedition plans). The chest rhythm got its own named constant.' }
    ]
  },
  {
    version: 'v1.0.0',
    date: '2026-12-11',
    time: '19:15:00',
    title: 'Version 1.0.0 - The Simplified Economy',
    items: [
      { category: 'Economy', description: 'Gold is now one coin per focused minute. Rest minutes earn nothing, and no multiplier, buff or dice roll touches the payout. The rate is adjustable in Settings for anyone who wants a different pace.' },
      { category: 'Economy', description: 'Expeditions no longer hand out 100 coins by default. A new expedition starts with no reward attached; add one only when it means something.' },
      { category: 'Economy', description: 'Coin cards are gone from the reward pool (double coins, percentage bonuses). They multiplied a number that is no longer multiplied. Existing copies are cleaned out of the pool on load so nothing dead keeps dropping.' },
      { category: 'Talent Tree', description: 'The Talent Tree, the shard economy, the crit roll and the talent-triggered popups are gone. Talent Scrolls are still granted at every level-up and kept in the Vault, but nothing consumes them yet.' },
      { category: 'Quests', description: 'Quests and achievements are removed along with their board, bulk-claim modal and notification settings. Expeditions are the only long-form goal now.' },
      { category: 'Economy', description: 'XP follows the same rule as gold: one XP per focused minute, adjustable in Settings, fixed or random. A 50-minute session pays exactly twice a 25-minute one — the old "standard session" block multiplier and its random 50-150 roll are gone.' },
      { category: 'Settings', description: 'Time-Based Calculation is removed. Standard focus/rest duration and the "count rest time as task time" switch no longer exist: a session unit is 25 minutes wherever a number has to be quoted, and rest minutes never count as work. Session Reward Settings now holds both per-minute rates, Fixed or Random, integers only.' },
      { category: 'Settings', description: 'The daily progress goal is minutes instead of a session count, defaulting to 200. Old saves are converted once (sessions × 25) so the numbers on screen do not jump.' },
      { category: 'Settings', description: 'Settings search stopped pointing at things that no longer exist: the Time-Based Calculation entry was a link to a deleted block, and the heatmap entry pointed at a panel that moved to the Record page. A test now cross-checks every entry against the sections that actually render, so a deleted block cannot leave a dead result behind again.' },
      { category: 'Explore', description: 'Expedition plan tiers are measured in minutes (targetMinutes) instead of a session count. Plans from older Sage prompts still load: a session count is converted at 25 minutes per session, so an old "14 sessions" tier becomes 350 minutes instead of being read as 14.' },
      { category: 'Data', description: 'AppState.dailySessions is now dailyFocusMinutes. The field had been holding minutes for a while while its name said sessions; a v5 migration moves the value and drops the old key.' },
      { category: 'Visual', description: 'Every duration on screen now reads as hours and minutes once it passes an hour ("3h20m", never "200m"), and the digits are bold while the h/m units are lighter. One component renders all of it, so the expedition rows, the timer header, session lists and stat cards finally agree.' },
      { category: 'Data', description: 'Saves are migrated once on load: retired fields (quests, talent state, coin buffs, the whole Time-Based set, the per-session dev overrides) are deleted rather than parked, retired reward cards are filtered out of both pools, and the goal is converted to minutes.' },
      { category: 'Developer', description: 'New Developer Panel action: Clear Expedition Coin Rewards. Expeditions created before this release still carry the old 100-coin default, and clearing them one by one is tedious, so this sweeps every expedition and major dungeon in one pass and reports how many payouts it found first. XP, text and item rewards are left alone.' }
    ]
  },
  {
    version: 'v9.9.8',
    date: '2026-12-11',
    time: '00:15:00',
    title: 'Version 9.9.8',
    items: [
      { category: 'Record', description: 'Switching the day while a journal draft was open wrote that draft onto the newly selected day. The editing session is now pinned to the day it was opened on, and moving the picker saves the draft to its own day and exits the editor.' },
      { category: 'Record', description: 'Heatmap popovers can now set the mood directly: five faces, one click, without touching the rating or reflection for that day.' },
      { category: 'Record', description: 'Heatmap popovers also show how much of the agenda for that day got done.' },
      { category: 'Explore', description: 'New view-settings menu on the Expedition page: hide tags (also hidden in the Agenda) and hide finished tasks. The panel hides itself with a short explanation when everything is filtered out.' },
      { category: 'Explore', description: 'The Expedition page remembers which goals and tasks were expanded. Collapsing a branch used to be undone on the next render, so it never stuck, let alone survived a reload.' },
      { category: 'Agenda', description: 'The agenda existed twice — one copy inside the dashboard panel and another inside Start of the Day — and every fix had to be made twice. Both now share a single implementation, and the completion rule (ticking a row is not finishing an expedition) lives in one place.' }
    ]
  },
  {
    version: 'v9.9.7',
    date: '2026-12-02',
    time: '19:15:00',
    title: 'Version 9.9.7',
    items: [
      { category: 'Record', description: 'Added direct Edit Interval, Edit Session, inline session previews, and View All Sessions buttons inside Time Breakdown ring popovers across Day, 7 Days, 30 Days, and All Time.' },
      { category: 'Explore', description: 'Fixed Recent Sessions CSV export and Filter matching: exports only filtered records when any filter is active (otherwise all records), and includes all descendant sub-dungeons when filtering by a Major or parent Dungeon.' }
    ]
  },
  {
    version: 'v9.9.6',
    date: '2026-12-02',
    time: '00:48:30',
    title: 'Version 9.9.6',
    items: [
      { category: 'Explore', description: 'Moving a tier could break the tree: the guard that rejects illegal destinations treated the returned object as a boolean, so it never blocked anything. The picker also listed the sub-tiers of the item being moved, and moving into one created a parent/child loop that made both tasks vanish from the list.' },
      { category: 'Explore', description: 'Illegal moves are now rejected with a reason instead of silently doing nothing, and the destination list no longer offers the descendants of the item being moved, or anything below Tier 3.' }
    ]
  },
  {
    version: 'v9.9.5',
    date: '2026-12-01',
    time: '22:58:10',
    title: 'Version 9.9.5',
    items: [
      { category: 'Record', description: 'Removed the invented "Unlocated" band added in 9.9.3. A day with no located focus draws its tag ring on its own again, with no extra category, hub label or legend line.' },
      { category: 'Record', description: 'Fixed days whose only location comes from an empty desk interval (presence but zero focus) being treated as located, which left the ring grey instead of showing tags.' },
      { category: 'Record', description: 'In the 7-Day dial, the popover action now reads "Return to Day" and opens that date in the Day view.' },
      { category: 'Record', description: 'Desk Intervals gained an Auto button: it fills locations that were never recorded, using where each tag is usually logged. Shown in Day view and in 7 Days once a day is focused.' }
    ]
  },
  {
    version: 'v9.9.4',
    date: '2026-12-01',
    time: '21:35:41',
    title: 'Version 9.9.4',
    items: [
      { category: 'Record', description: 'The outer and inner rings of Time Breakdown are now the same width, so the two layers read as one unit. The gap between them, not the stroke weight, is what separates location from tag.' }
    ]
  },
  {
    version: 'v9.9.3',
    date: '2026-12-01',
    time: '21:18:04',
    title: 'Version 9.9.3',
    items: [
      { category: 'Record', description: 'Time Breakdown no longer drops minutes that were logged without a location. A day that is only partly located now gets a neutral "Unlocated" band on the outer ring, and the tags of those minutes are drawn on the inner ring instead of vanishing.' },
      { category: 'Record', description: 'Same fix for the 30-Day and All-Time rings, which used to stop short of a full circle and hid every tag family that only appeared in unlocated time.' }
    ]
  },
  {
    version: 'v9.9.2',
    date: '2026-12-01',
    time: '16:49:30',
    title: 'Version 9.9.2',
    items: [
      { category: 'Record', description: 'Fixed the Time Breakdown ring going blank when the location layer had no data: the tag ring is drawn on its own instead of disappearing with the empty location ring, in the 7-Day dial, 30-Day and All-Time views.' }
    ]
  },
  {
    version: 'v9.9.1',
    date: '2026-12-01',
    time: '16:37:38',
    title: 'Version 9.9.1',
    items: [
      { category: 'Explore', description: 'Bulk import now also catches rows inside the same paste that overlap each other, keeping the earlier row and flagging the later one instead of writing both.' }
    ]
  },
  {
    version: 'v9.9.0',
    date: '2026-12-01',
    time: '16:23:15',
    title: 'Version 9.9.0',
    items: [
      { category: 'Explore', description: 'Added Bulk Session Import: paste from Excel/CSV/Markdown or load a file, with automatic header detection for both the session sheet and a time-log sheet, per-row objective override, overlap detection against existing records, and an optional XP/Gold grant toggle.' },
      { category: 'Explore', description: 'Import reads 12-hour and Chinese clock styles (下午2点半, 9点, 1435), single-cell spans (14:00-14:45, 下午2点到3点半), spoken durations (半小时, 一个半小时) and a 分心 column listing internal/external/unavoidable kinds.' },
      { category: 'Settings', description: 'Added an optional 24-hour clock used by every time picker, session row and timestamp in the app.' },
      { category: 'Record', description: 'Restored Routine pause: pausing a task pauses the routines under it, with their resets and to-dos held until it resumes.' },
      { category: 'Dungeons', description: 'Fixed the "Invalid Input" error that blocked every task edit on saves whose tasks carry totalSessions instead of targetMinutes.' }
    ]
  },
  {
    version: 'v9.8.1',
    date: '2026-12-01',
    time: '01:00:00',
    title: 'Version 9.8.1',
    items: [
      { category: 'Record', description: 'Fixed Routine Tracker cell editor, weekly/monthly views, detail completion rates, and upgraded cell backfilling to log full standard sessions.' },
      { category: 'Explore', description: 'Added Default Location binding on tasks/routines with automatic top-bar check-in, timer-start location prompt, and ±1h check-in/out session snapping.' },
      { category: 'Record', description: 'Refined Time Breakdown dual-ring size, separated Cool Brand Location colors from vivid Tag colors, and kept unlocated historical sessions out of default Home blocks.' }
    ]
  },
  {
    version: 'v9.8.0',
    date: '2026-11-30',
    time: '12:15:00',
    title: 'Version 9.8.0',
    items: [
      { category: 'Record', description: 'Merged Tag Breakdown and Workstation Tracker into a unified Time Breakdown panel with Day 24h Clock, 7-Day Dial (smooth 1/7 single-day extraction), 30-Day / All-Time proportional rings, and interactive Daily Trend.' },
      { category: 'Record', description: 'Added automatic On-Desk interval inference from adjacent same-location focus sessions (configurable 15/30/45/60m merge gap), manual interval priority with zero double-counting, and 3-level editing (intervals, individual session location, and location library).' },
      { category: 'Explore', description: 'Added a lightweight Session Location pill beside the timer (defaults to active check-in or last used location) and migrated sessions to record exact start and end times across focus and rest.' },
      { category: 'Explore', description: 'Redesigned Bulk Session Manage (Backfill & Manage tabs with distraction counters), added Start/End/Focus auto-calc helpers in Edit Session, and added pagination and filter persistence in Recent Sessions.' },
      { category: 'Dungeons', description: 'Split target-time input into hours and minutes, preserved accumulated time when a task first becomes a parent, and synced parent open-ended status with child tasks.' }
    ]
  },
  {
    version: 'v9.7.24',
    date: '2026-11-29',
    time: '01:25:00',
    title: 'Version 9.7.24',
    items: []
  },
  {
    version: 'v9.7.23',
    date: '2026-11-29',
    time: '01:05:00',
    title: 'Version 9.7.23',
    items: []
  },
  {
    version: 'v9.7.22',
    date: '2026-11-28',
    time: '21:33:00',
    title: 'Version 9.7.22',
    items: []
  },
  {
    version: 'v9.7.21',
    date: '2026-11-28',
    time: '21:00:00',
    title: 'Version 9.7.21',
    items: []
  },
  {
    version: 'v9.7.20',
    date: '2026-11-28',
    time: '20:56:00',
    title: 'Version 9.7.20: A Tool For The Doubles',
    items: [
      { category: 'New', description: 'Settings → Developer → Session Audit. It reads the whole history and lists every group of records that are the same run of the timer written twice: same dungeon, same study block, seconds apart, each with its own random coins and its own reward. Each group shows which copy is kept — the oldest — and what the extras earned, so the list can be checked before anything is touched. Remove one group, or all of them at once; both ask first.' },
      { category: 'Change', description: 'The audit keeps the oldest copy of each group and deletes the rest, which is the only order that makes sense: the first report is the session that happened, the ones after it are the timer talking twice. About thirty seconds counts as the same run — wide enough for the second report to arrive after a remount, far too narrow to catch honest back-to-back sessions. A rest that got counted differently (28 minutes logged for a 25 minute block) is still the same run; a different dungeon or a different study length never is.' },
      { category: 'Expedition', description: 'Deletion goes through the bulk path even for a single record, because that is the one that reverses dungeon progress and completion rewards in the same pass. Deleting one at a time recomputes the same dungeon from a copy that is already stale, and the counter drifts. Eleven tests pin the grouping: pairs, triples, another dungeon, another length, the window anchored on the first copy rather than the previous one, unsorted input, unusable timestamps.' },
      { category: 'Fix', description: 'This is the cleanup half of 9.7.19. That release stopped the timer from recording a run twice; it could not do anything about the doubles already in the save. Running the audit on an 866 session history finds 37 groups and 42 extra records, and removing them leaves the save consistent: XP, gold, dungeon counters and the streak all go back with the records.' }
    ]
  },
  {
    version: 'v9.7.19',
    date: '2026-11-28',
    time: '20:28:00',
    title: 'Version 9.7.19: One Run, One Session',
    items: [
      { category: 'Fix', description: 'The same focus session was being recorded twice, seconds apart, with identical dungeon and length but different random coins — the duplicate rows in Recent Sessions that nobody could reproduce. A session ends when the countdown reaches zero, and the timer can reach zero more than once for one run: its countdown effect is rebuilt whenever the completion callback changes identity, and the fullscreen portal unmounts and remounts the timer entirely. Each of those paths reported finishing again. The guard that was supposed to catch it fingerprinted the call and included the distraction counters, which the first completion zeroes — so the second call always looked like a different session and went straight through.' },
      { category: 'Expedition', description: 'Completion now asks the history instead: is there already a session for this dungeon, this length, within five seconds of now? If there is, the repeat is dropped before it can award XP, coins, a chest or a reward. Distractions are deliberately not part of that comparison; they are the one thing that changes between the two reports of the same run. Nine tests pin what counts as a duplicate and what does not — another dungeon, another length, the same length twenty minutes later, a missing focus length, free study, an unusable timestamp.' },
      { category: 'Fix', description: 'Deleting a record could take the whole app down with "Cannot read properties of null (reading \'type\')". Deleting reverses XP, and when the reversal pushes the level back, the rollback asks getDefaultRewardForLevel what that level paid — a function that returns null for every level that grants no talent scroll, which is most of them. The null was read without a check, so the error boundary caught it and replaced the entire page. It needs a session worth more XP than the level currently holds, which is why it looked random; both the single and the bulk path are guarded now, along with blank reward rows left behind by the dungeon and level editors.' },
      { category: 'Fix', description: 'Deleting also undid things twice, and in the bulk path it undid the wrong amount. The dungeon half of the reversal was being written from inside the state updater — which React runs twice under StrictMode, and which also lands after the state half has already been calculated, so a dungeon completed by the deleted session never gave its completion reward back. Both paths now work the numbers out first and hand over finished values, the same way the session editor does.' },
      { category: 'Change', description: 'The error screen opens its diagnostics by default and the "Inspect" affordance is gone — it was a second click to see the only part of that card worth reading. The panel now shows the real stack as well as the component stack, so the next report names a file and a line instead of just "something broke".' }
    ]
  },
  {
    version: 'v9.7.18',
    date: '2026-11-28',
    time: '20:03:00',
    title: 'Version 9.7.18: The Newest Is Not The Last',
    items: [
      { category: 'Fix', description: 'The note box under the timer was writing to the last row of the session list, on the assumption that the last row is the newest session. It is not. The list is kept in the order sessions were added, so a session that was finished earlier and edited later sits behind one that was never edited at all — the note typed into the timer landed on a session from two days ago while the one just finished stayed empty. Both note boxes now ask for the newest session by timestamp, and prefer the session the timer actually stamped when it finished if that one is not older.' },
      { category: 'Fix', description: 'The other half of the same pair: editing a note in Edit Session updated the session and the journal, but never the note box, which went on showing whatever draft was in it from before. The box is now written back whenever the session it belongs to is edited, from the session editor and from a day save alike, and only when the text actually differs — an untouched box is not disturbed mid-sentence.' },
      { category: 'Change', description: 'The order was checked against a real save rather than assumed: 866 sessions, first row older than the last, which is exactly the case the old assumption breaks on. Seventeen tests cover the note contract now, four of them on which session a note box should write to — unsorted rows, a missing finish stamp, a check-in created after the session it refers to, and an empty history.' }
    ]
  },
  {
    version: 'v9.7.17',
    date: '2026-11-28',
    time: '18:57:00',
    title: 'Version 9.7.17: A Date Is Not A Number',
    items: [
      { category: 'Fix', description: 'Edit Session could change a session\'s start time, but only the time moved. Every day-based view reads a session\'s day from `assignedDateStr`, a stamp pinned when the session is finished, and the editor never touched it — so redating a session to yesterday left the routine grid with a check mark on today and nothing on yesterday. The stamp is re-pinned whenever an edit crosses a day boundary, and only then: a session deliberately assigned to yesterday and worked on today keeps its assignment when its hour changes.' },
      { category: 'Expedition', description: 'A routine\'s progress is a counter that gets zeroed at the boundary, not a lifetime total, so a session leaving today has to leave the counter with it. Redating a routine session to yesterday used to leave the routine reading as done today — the counter took the change as zero because the dungeon had not changed. It now steps back by the session\'s weight when the session leaves the current period, and forward when one arrives, on the same boundary hour the reset sweep uses. Weekly and monthly routines work off their own anchors.' },
      { category: 'Fix', description: 'The dungeon counters were being updated from inside a state updater, and React runs an updater twice under StrictMode. Every edit therefore landed twice: changing a 25 minute session to 50 added 1.67 blocks instead of 0.83, and the redate above emptied a counter of 2 instead of stepping it to 1. The counters are now computed once in the handler and handed over as absolute targets, which cannot be applied twice.' },
      { category: 'Record', description: 'A session moved to another dungeon now also only counts against the two dungeons involved when it was actually inside the receiving or leaving period, so carrying an old session into a routine no longer inflates the counter that was already reset. Eight tests pin the period arithmetic: the boundary hour, the "a reset before the boundary belongs to the day that is ending" shift, and the weekly and monthly anchors.' }
    ]
  },
  {
    version: 'v9.7.16',
    date: '2026-11-28',
    time: '18:44:00',
    title: 'Version 9.7.16: One Note, Kept In Two Places',
    items: [
      { category: 'Fix', description: 'Editing a session\'s study note changed the session and nothing else. The journal was a separate copy that happened to be written once, when the session finished, so re-typing the note in Edit Session looked like it had been thrown away: the WYSIWYG text on the record card and in the journal still showed the old words. The note and its "- 17:15 - 30m - Admax 导出功能 - ..." bullet are now the same text in both directions, and the bullet travels with the session — retime it, lengthen it or move it to another dungeon and the old line is replaced instead of a second one appearing beside it.' },
      { category: 'Fix', description: 'The line parser only understood 14:35 and 02:35 PM. The app spells the clock with toLocaleTimeString, which under a Chinese locale is 下午02:35, so on this machine not one bullet matched and every sync attempt silently did nothing. The day period before the digits and AM/PM after them are both accepted now, and the two are compared after whitespace normalisation.' },
      { category: 'Journal', description: 'The other direction: saving a day reads its bullets back into the sessions they belong to, so typing straight into the journal is an equal way to edit a note. A bullet that was deleted is deliberately not read as "clear this note" — deleting a line is one keystroke away and losing the note with it was not what anybody asked for. Two sessions that start in the same minute keep their own text; the clock alone is only trusted when it is unambiguous.' },
      { category: 'Change', description: 'The bullet format used to be built in three places — the timer\'s note box, the explore page\'s note box, and the session editor — and the third one forgot. There is one module now (lib/sessionJournalSync.ts) and the two note boxes no longer touch dailyLogs at all: they write the note to the session and the session mirrors it. Thirteen tests pin the format and both directions.' }
    ]
  },
  {
    version: 'v9.7.15',
    date: '2026-11-28',
    time: '18:18:00',
    title: 'Version 9.7.15: The Second Half Of A Fix',
    items: [
      { category: 'Fix', description: 'The Efficiency caption sat two pixels to the right of every other left edge on the daily record card. The padding behind it was removed once already, but the card renders that caption twice — once as a label in the summary, once as the heading of the editor — and the earlier edit matched only the first, indented copy. The editor copy kept its padding, which is the one users see while editing. Both are flush now, together with the Feelings caption, the mood chips and the title icon: same left edge, no padding, no border.' }
    ]
  },
  {
    version: 'v9.7.14',
    date: '2026-11-28',
    time: '18:08:00',
    title: 'Version 9.7.14: Selection Without Clipping',
    items: [
      { category: 'Fix', description: 'The selected mood chip was enlarged by five percent, and its row scrolls horizontally — a scroll container clips the other axis too, so the top of the chip was sliced flat. The selection is drawn as an inset outline two pixels inside the button now, in the mood\'s own colour: nothing leaves the button box, so nothing can be cut, and the chip keeps its full rounded corner.' },
      { category: 'Change', description: 'The Saving… / Saved readout next to the Back button is gone. The entry saves on its own and does not need a status line to say so.' }
    ]
  },
  {
    version: 'v9.7.13',
    date: '2026-11-28',
    time: '17:34:00',
    title: 'Version 9.7.13: The Heading Outranks The Entry',
    items: [
      { category: 'Fix', description: 'Journal titles were pinned at 12px while the entry body defaulted to 14px and could be raised to 18, so on the record card the entry was larger than its own heading. The heading is now derived from the body size instead of hard-coded — two points above it, floor 13, ceiling 20 — which means 16/14 at the default and 20/18 at the largest body. Applied to the record card, the fullscreen journal, the daily summary and the start of day page, and to the read-only title on the card as well.' },
      { category: 'Fix', description: 'A larger heading left less room in the record card, where the title shares one row with the template and export buttons. The row now wraps: the title takes the full width and the controls move to a second, right-aligned row instead of the title being cut off with an ellipsis.' }
    ]
  },
  {
    version: 'v9.7.12',
    date: '2026-11-28',
    time: '17:18:00',
    title: 'Version 9.7.12: The Demo Speaks Like A Student',
    items: [
      { category: 'Change', description: 'The preview dataset was written in the voice of a conference bio — "Evaluate needle-in-a-haystack recall across sparsity ratios", "Fixed lock contention in concurrent subscriber registry". Every name and description is rewritten short and plain, in Chinese, around a biology student finishing a thesis: 跑第三批细胞 / 前一天复苏，别忘了, 整理 WB 条带 / 灰度值导出来算比值, 背单词 / 25 分钟，别开手机. Tags followed — 论文, 代码, 运动, 文献, 写稿, 画画, 英语, 旧课.' },
      { category: 'Change', description: 'The seeded journals were four tidy markdown sections per day with emoji headings. They are now five uneven first-person entries, reused across the fortnight: "早上五公里，回来洗个澡就开始干活，一上午是这周状态最好的。下午计数又数错一次，重来。烦，但也就那样。" Session notes, reward vouchers, shop items, the gacha pools, the fellowship chat and the Sage conversation follow the same rule — one clause, no adjectives.' },
      { category: 'Change', description: 'Workstation locations are 实验室 / 图书馆 / 家, and the saved reflection templates are 常规复盘 / 3-2-1 / KISS 复盘 so the journal template picker matches the language of the entries it fills.' }
    ]
  },
  {
    version: 'v9.7.11',
    date: '2026-11-28',
    time: '16:51:00',
    title: 'Version 9.7.11: Demo Data On The Right Scale',
    items: [
      { category: 'Fix', description: 'The preview dataset wrote its daily efficiency as a percentage — 82, 87, 92 — into a field the app stores on a five-point scale, so every seeded day rendered as a number between 1640% and 1840% and the journal panel showed it at headline size. The seed now converts before storing, and keeps the percentage only for the sentence inside the reflection, which reads "Maintained 82% efficiency" either way.' }
    ]
  },
  {
    version: 'v9.7.10',
    date: '2026-11-28',
    time: '16:47:00',
    title: 'Version 9.7.10: One Less Cross',
    items: [
      { category: 'Change', description: 'The small X that sat between the journal title and the Templates button is gone. It cleared the title so the date placeholder came back, but an emptied title already reads as the date, and the button crowded the one row where the title, the templates and the export controls meet. Removed from all four places that draw a journal title: the fullscreen journal, the daily record card, the daily summary and the start of day page.' }
    ]
  },
  {
    version: 'v9.7.9',
    date: '2026-11-28',
    time: '16:26:00',
    title: 'Version 9.7.9: Nothing To Confirm',
    items: [
      { category: 'Fix', description: 'The daily record card was the last editor in the app that still demanded a Save click — the journal page and the daily summary had been writing on their own for months. Every star, mood chip, title and reflection keystroke now schedules its own write half a second later, Cancel and Save are gone, and a single Back button leaves the card. Its label turns to "Saving…" and then "Saved" so it is visible that the text is already stored.' },
      { category: 'Fix', description: 'Leaving the card without touching anything no longer creates an empty log entry, and opening the fullscreen journal flushes a pending edit instead of dropping it.' },
      { category: 'Fix', description: 'The Efficiency caption carried two pixels of left padding that the Feelings caption, the mood chips and the date row did not, so the first label of the card sat slightly to the right of every other left edge.' }
    ]
  },
  {
    version: 'v9.7.8',
    date: '2026-11-28',
    time: '16:05:00',
    title: 'Version 9.7.8: One Opinion About Rest',
    items: [
      { category: 'Fix', description: 'The same dungeon reported three different amounts of progress: the header widget and the floating timer multiplied the session count by the focus length alone, while the dungeon list multiplied it by focus plus rest. With "Include Rest Time in Tasks" on, the list and the timer disagreed by five minutes per session, and the timer could show more minutes than the dungeon had. Every surface now converts sessions to time through one function that reads the setting, and open-ended dungeons report recorded focus time instead of a fraction with no target.' },
      { category: 'Fix', description: 'The fullscreen focus view and the expedition picker had the same division by the wrong number, the picker with a session length hard-coded to 25 minutes.' },
      { category: 'Fix', description: 'The daily talent bonus asked for 480 recorded minutes but then measured the day as sessions times the focus length, so with rest included it could show a requirement as met and then refuse the claim. It divides by the same unit now.' }
    ]
  },
  {
    version: 'v9.7.7',
    date: '2026-11-28',
    time: '14:52:00',
    title: 'Version 9.7.7: Readable On Any Screen',
    items: [
      { category: 'UI', description: 'The Update Available panel had no height limit, so a release with long notes grew past the bottom of the window and took the buttons with it — and nothing inside it could scroll, leaving a short screen with a dialog that could be neither read nor dismissed. The panel now stops at the viewport, the header and the buttons stay in place, and only the notes scroll, with a visible scrollbar so it is obvious there is more to read.' }
    ]
  },
  {
    version: 'v9.7.6',
    date: '2026-11-28',
    time: '14:45:00',
    title: 'Version 9.7.6: The Sync That Never Ran',
    items: [
      { category: 'Fix', description: 'Saves written before the auto-sync preference existed carried no value for it. The loops in the app asked whether the mode was "manual", decided it was not, then looked for a debounce or interval branch that a blank value could never match — so nothing was ever scheduled. Settings showed that same blank value as "Manual", which is why the archive only moved when someone pressed Sync Now. An unset preference now resolves to the default automatic mode everywhere, through one shared resolver instead of three copies of the same guess.' },
      { category: 'Fix', description: 'The unsynced marker is written to local storage and outlived the session that created it, and the only thing that cleared it was a successful upload. The upload fired when the tab closed, where its reply never arrives, so the marker stayed set. A silent check that finds the cloud copy identical now clears it, because a save that matches the archive has nothing left to send.' },
      { category: 'Fix', description: 'Scholar Passport opened on every launch because of that marker: the start-of-day gate offered the archive comparison before the silent check had a chance to run, then returned before Start of the Day and never recorded that the day had been prompted. The gate now waits for the check, offers the comparison at most once per settlement day, and opens Start of the Day after a short wait if the check hangs or the server refuses to answer.' },
      { category: 'Fix', description: 'A startup check that failed, was refused for missing credentials, or found no network left its "first check done" gate shut forever, which would have withheld Start of the Day behind it. Every path where a check cannot run or gives up now closes that gate.' }
    ]
  },
  {
    version: 'v9.7.5',
    date: '2026-10-31',
    time: '17:05:00',
    title: 'Version 9.7.5: Seats Are For Accounts',
    items: [
      { category: 'Security', description: 'The 300-scholar quota was counting sync codes as if they were people. Any code the server had not seen before took a seat, and the sync endpoint answers callers who are not signed in, so a few hundred made-up strings were enough to fill the server and turn away real sign-ups until those entries aged out. Only a Scholar Account holds a seat now, and the leftovers are cleared on the next registration.' },
      { category: 'Fix', description: 'The username check used to answer "available" whenever it could not reach the database. It now says it could not check, because the sign-up would have failed a moment later for a reason nobody could see.' }
    ]
  },
  {
    version: 'v9.7.4',
    date: '2026-10-30',
    time: '18:19:00',
    title: 'Version 9.7.4: The Last of the Secret Codes',
    items: [
      { category: 'Maintenance', description: 'Guild and reminder requests stop sending your secret code along with them. Both services have keyed themselves by the signed-in account for a while, so the field was riding along unread, and anything unread invites someone to read it again.' },
      { category: 'Maintenance', description: 'The reminder controls now ask for a Scholar Account instead of an old sync code, because that is what actually decides whose reminders get scheduled.' }
    ]
  },
  {
    version: 'v9.7.3',
    date: '2026-10-30',
    time: '18:07:00',
    title: 'Version 9.7.3: Behind the Guild Door',
    items: [
      { category: 'Security', description: 'A guild\'s roster, chat log and pending applications were readable by anyone who knew the guild id, without signing in. The lobby stays open so you can see what exists before joining; everything inside a guild now needs a session.' },
      { category: 'Fellowship', description: 'The app no longer sends your account id as a header on guild requests. It was only ever there because the server used to read it as proof of who you were, and it is now ignored on the other side too.' }
    ]
  },
  {
    version: 'v9.7.2',
    date: '2026-10-30',
    time: '17:46:00',
    title: 'Version 9.7.2: A Name Is Not A Password',
    items: [
      { category: 'Security', description: 'A Scholar Passport id is printed in every guild member list, so quoting one used to be enough to read, overwrite or delete that player\'s whole cloud save. The save endpoints now act as the signed-in session and refuse a bare account id, which never authenticated anyone in the first place.' },
      { category: 'Security', description: 'A guild page could be made to write as someone else. Opening a guild while naming another member\'s id or name let the caller rewrite that member\'s name, avatar, bio, title, level and focus total through request headers, because a read was also a write. A read now writes nothing for anyone without a session.' }
    ]
  },
  {
    version: 'v9.7.1',
    date: '2026-10-30',
    time: '17:20:00',
    title: 'Version 9.7.1: Legacy Migration, Actually Gone',
    items: [
      { category: 'Security', description: 'The old secret-code account migration is gone for good. An earlier pass had stopped it from working but left the endpoint answering 410 and kept the field it used to store, so the client and the API still carried the name of a feature nobody should be able to call.' },
      { category: 'Security', description: 'A Scholar Passport no longer reports the old code it was once tied to, because that field is no longer read, written or returned.' }
    ]
  },
  {
    version: 'v9.7.0',
    date: '2026-10-30',
    time: '00:22:00',
    title: 'Version 9.7.0: The Numbers Start Agreeing',
    items: [
      { category: 'Journal', description: 'The reflection on the day-open and day-close pages writes itself about a second after you stop typing, marked Saving then Saved. Pressing Back, switching tabs or closing the window no longer throws the text away.' },
      { category: 'Journal', description: 'The journal\'s reflection box has a height of its own now. A long entry scrolls inside it instead of stretching the open book taller and taller and pushing the page-turn buttons off-screen.' },
      { category: 'Record', description: 'Tag Breakdown was a full day behind, so its 7-day window never included today and its Today button looked dead. It reads the same day as everything else now.' },
      { category: 'Record', description: 'A session belongs to one tag. Tag Breakdown used to credit a session\'s whole duration to every tag on it, which is why its own total read 18h30m while its donut claimed 26h30m and every share was divided by the inflated sum.' },
      { category: 'Record', description: 'Distracted per hour counts unavoidable interruptions like the rest of the app, and focus time no longer gets padded with a rest the session never recorded.' },
      { category: 'Merchant', description: 'The + Stock button on an empty shelf slot opens the item editor right there instead of sending you to Settings to hunt for it.' }
    ]
  },
  {
    version: 'v9.6.19',
    date: '2026-10-30',
    time: '00:17:00',
    title: 'Version 9.6.19: Stocking a Shelf from the Shelf',
    items: [
      { category: 'Merchant', description: 'The + Stock button on an empty shelf slot opens the item editor right there. It used to send you to Settings → Merchant and leave you to find the New Item button yourself.' },
      { category: 'Merchant', description: 'That editor is now one shared dialog, so a new item started from the shelf and one started from settings are the same form with the same fields and the same price check.' }
    ]
  },
  {
    version: 'v9.6.18',
    date: '2026-10-30',
    time: '00:06:00',
    title: 'Version 9.6.18: One Session, One Tag',
    items: [
      { category: 'Record', description: 'A session now carries a single tag. Tag Breakdown credited the full duration of a session to every tag on it, so a session with three tags was counted three times: the card reported 19h30m of focus while its donut claimed 29h, and each tag\'s share was divided by the inflated sum — a tag worth 40% of your time read as 28%.' },
      { category: 'Record', description: 'Picking a tag in the session editor replaces the previous one instead of adding to it, and picking the current tag clears it. Dungeons and the batch tag action work the same way.' },
      { category: 'Record', description: 'Sessions saved before this change keep their stored tag ids untouched. Only the first one counts now, so old history adds up immediately; re-tagging a session rewrites it to a single id.' },
      { category: 'Record', description: 'Tag shares are a percentage of the time actually focused now, and the minutes in the list add up to the total printed in the donut.' },
      { category: 'Record', description: 'All Time no longer wears a meaningless date, and its arrows are disabled instead of quietly dropping the view back to 7 Days.' },
      { category: 'Record', description: 'The section follows your configured timezone, and a page left open across the day boundary now notices the new day instead of holding yesterday.' }
    ]
  },
  {
    version: 'v9.6.17',
    date: '2026-10-29',
    time: '22:52:00',
    title: 'Version 9.6.17: Tag Breakdown Reads the Same Day as the Rest of the App',
    items: [
      { category: 'Record', description: 'Tag Breakdown was a full day behind. Its anchor date ran the settlement-day conversion a second time on a value that had already been through it, and midnight reads as "before the day starts", so every window slid back one day: 7 Days showed Oct 22-28 on the 29th, the label never said Today, and the Today button appeared to do nothing.' },
      { category: 'Record', description: 'Distracted per hour counted only internal and external interruptions, while the daily report counts unavoidable ones too. The same day read 1.3/h in one place and 0.7/h here. Older sessions that stored distractions as a plain number no longer lose their count either.' },
      { category: 'Record', description: 'Focus time on this card was padded with a 5 minute rest for sessions that never recorded one, so its total could exceed the daily report for the same sessions. It now measures exactly like the rest of the app.' },
      { category: 'Record', description: 'The calendar in its date picker now knows your day boundary, so at 01:00 the ring sits on the day that is still running.' }
    ]
  },
  {
    version: 'v9.6.16',
    date: '2026-10-29',
    time: '22:46:00',
    title: 'Version 9.6.16: The Bookmark Ribbon Joins the Palette',
    items: [
      { category: 'Journal', description: 'The bookmark button above the date tabs is indigo now, the colour the rest of the journal uses for anything selected. It had been amber, which stood out against every other accent on the page.' }
    ]
  },
  {
    version: 'v9.6.15',
    date: '2026-10-29',
    time: '22:35:00',
    title: 'Version 9.6.15: The Journal Page Keeps Its Shape',
    items: [
      { category: 'Journal', description: 'The reflection box on the journal page now holds a fixed writing area. A long entry used to stretch the page taller and taller, pushing the footer and the page-turn controls out of view; the text now scrolls inside the box instead.' },
      { category: 'Journal', description: 'A short entry still fills the page as before, so the open-book spread keeps its proportions on an ordinary day.' }
    ]
  },
  {
    version: 'v9.6.14',
    date: '2026-10-29',
    time: '22:24:00',
    title: 'Version 9.6.14: The Day Pages Write as You Type',
    items: [
      { category: 'Journal', description: 'The reflection on the day-open and day-close pages now saves itself about a second after you stop typing, and a small Saving / Saved note appears beside the section header. Previously the text lived only in the page, so pressing Back, switching tabs or closing the window threw it away unless you had reached the button at the bottom.' },
      { category: 'Journal', description: 'Leaving the page flushes the pending write first, so the last few keystrokes before you close it still land.' },
      { category: 'Journal', description: 'A template that fills the reflection automatically is not saved until you touch it. Opening a day with nothing written used to risk storing the blank template as if it were your own text.' },
      { category: 'Journal', description: 'The day-close page no longer keeps one shared draft for every date. Unsaved text from one evening used to reappear on the next one; the page now reads what that particular day actually stored.' }
    ]
  },
  {
    version: 'v9.6.13',
    date: '2026-10-29',
    time: '21:52:00',
    title: 'Version 9.6.13: A Quieter Edit Session Header',
    items: [
      { category: 'Record', description: 'The total-duration pill next to the Edit Session title is gone. The two inputs below it already show Focus and Rest time, so the pill only repeated their sum.' },
      { category: 'Record', description: 'The objective picker no longer repeats the target icon that already sits beside the "Dungeon Objective" label. The objective name now starts at the left edge of the field.' }
    ]
  },
  {
    version: 'v9.6.12',
    date: '2026-10-29',
    time: '21:42:00',
    title: 'Version 9.6.12: The Sections Line Up',
    items: [
      { category: 'Record', description: 'On the daily report the little icon beside each section title now sits on one vertical line. Daily Progress, Today\'s Record, Feelings and Efficiency each started at a slightly different inset, so the column of icons wobbled down the page.' },
      { category: 'Record', description: 'Today\'s Record sits on the page itself rather than on a card, so its header and stat cards are now indented to match the content inside the cards around it.' }
    ]
  },
  {
    version: 'v9.6.11',
    date: '2026-10-29',
    time: '20:31:00',
    title: 'Version 9.6.11: Every Screen Starts the Day at the Same Hour',
    items: [
      { category: 'Record', description: 'The daily report, the Sanctum overview, the day-open screen and the focus limit now open the day at the same hour your peak periods do. They had each been reading the morning block start, which is not where the day begins when a night block runs past midnight.' },
      { category: 'Record', description: 'The daily report header no longer stretches its range to the night block end. On the default peaks it claimed a 16-hour day; it now shows the full 24 hours it actually covers.' },
      { category: 'Record', description: 'The Stats and Journal screens now open on the day that is still in progress when you check in at dawn, instead of the day that has only just begun.' },
      { category: 'Record', description: 'Sessions, rewards, completed goals, quests and achievements on the daily report are filed by the same rule as everywhere else, so a 02:00 session stops landing on tomorrow.' },
      { category: 'Focus', description: 'The daily goal limit resets at your real day boundary. A night owl who hit the limit before dawn is no longer handed a fresh allowance while the same day is still running.' }
    ]
  },
  {
    version: 'v9.6.10',
    date: '2026-10-29',
    time: '20:19:00',
    title: 'Version 9.6.10: The Journal Header Reads the Same Clock',
    items: [
      { category: 'Record', description: 'The date range under the Journal title now starts where your day starts. It showed the morning block opened the day even when a night block crossing midnight was what actually did it.' },
      { category: 'Record', description: 'The end of that range now reads the clock instead of a hardcoded 24:00, which claimed the day finished at midnight while it actually ran until the next morning.' }
    ]
  },
  {
    version: 'v9.6.9',
    date: '2026-10-29',
    time: '20:05:00',
    title: 'Version 9.6.9: One Answer to "Which Day Is It"',
    items: [
      { category: 'Record', description: 'Every place that says "Today" now uses the same day boundary your peak periods define. At 01:00 the date header on the daily report, the ring on the calendar, and the Today highlight on the Sanctum all point at the day still in progress instead of the one that has barely started.' },
      { category: 'Record', description: 'A session started at 01:00 now lights up the calendar cell of the day it is filed under. It used to light the next cell, so opening that cell showed an empty day.' },
      { category: 'Vault', description: 'The reward log time filter follows the same boundary. At 01:00, "Today" covers the session still running rather than restarting at midnight.' },
      { category: 'Record', description: 'The 24-hour clock view now starts and ends where your day does, so the ring lines up with the totals beside it.' }
    ]
  },
  {
    version: 'v9.6.8',
    date: '2026-10-29',
    time: '19:20:00',
    title: 'Version 9.6.8: Your Model Key Stays Where You Typed It',
    items: [
      { category: 'Sage', description: 'The API key you enter for your own model is no longer uploaded with your save to the cloud. It stays on the device where you entered it, like your login token and your WebDAV password already did.' },
      { category: 'Sage', description: 'The catch: your key no longer follows you to a second device. Each device now holds its own key, so a new phone or browser asks for it once. Restoring a cloud save on the device that already has the key leaves it alone.' },
      { category: 'Sync', description: 'Editing a key no longer marks the save as out of date, because the key is not part of what gets compared against the cloud copy.' }
    ]
  },
  {
    version: 'v9.6.7',
    date: '2026-10-29',
    time: '18:40:00',
    title: 'Version 9.6.7: The Reward Log Says What It Keeps',
    items: [
      { category: 'Vault', description: 'The All Rewards page now says the log keeps its 500 most recent entries — once under the page title and once at the foot of the table — so a trimmed history reads as a rule rather than a surprise.' }
    ]
  },
  {
    version: 'v9.6.6',
    date: '2026-10-29',
    time: '18:20:00',
    title: 'Version 9.6.6: A Lighter Save',
    items: [
      { category: 'Data', description: 'The reward log is now capped at 500 entries, matching the transaction log beside it. It had never been trimmed and had grown to 1280 entries — a quarter of the entire save file, re-serialized on every single change.' },
      { category: 'Data', description: 'Saving to local storage is grouped, so a burst of updates costs one write instead of one per update, and the last write is flushed before the tab closes. A full storage quota now reports itself in the console instead of leaving a blank page.' },
      { category: 'Fellowship', description: 'The guild poll runs every 30 seconds and stops while the tab is in the background, instead of every 10 seconds regardless.' },
      { category: 'Performance', description: 'Scroll and resize handlers measure once per frame. Dragging a window edge no longer forces dozens of layout reads per second across every open popover, picker and chart.' }
    ]
  },
  {
    version: 'v9.6.5',
    date: '2026-10-29',
    time: '18:00:00',
    title: 'Version 9.6.5: Push and Sage Ask Who You Are',
    items: [
      { category: 'Reminders', description: 'Subscribing, scheduling and cancelling a reminder now require a signed-in account. Naming someone else\'s secret code used to be enough to schedule a notification on their device, wipe their subscriptions, or quietly receive their reminders too.' },
      { category: 'Reminders', description: 'The scheduler endpoint no longer reports which reminders it delivered, so its reply can no longer be read as a list of user identities. It also accepts a CRON_SECRET, which locks it to your scheduler once that variable is set.' },
      { category: 'Sage', description: 'The AI proxy that spends this deployment\'s Gemini key now requires a signed-in account. A personal API key entered in Settings keeps working without one.' }
    ]
  },
  {
    version: 'v9.6.4',
    date: '2026-10-29',
    time: '17:35:00',
    title: 'Version 9.6.4: Legacy Migration Retired',
    items: [
      { category: 'Account', description: 'The endpoint that bound an old secret code to an account now answers that it is retired and does nothing. Nothing in the app called it any more, and the only thing it still did was let a stranger inherit an account by guessing its code.' },
      { category: 'Account', description: 'Its supporting machinery is gone with it — the in-place guild list rewriter, the migration rate limits and the client hook behind the old card.' }
    ]
  },
  {
    version: 'v9.6.3',
    date: '2026-10-29',
    time: '16:04:00',
    title: 'Version 9.6.3: Safer Legacy Migration',
    items: [
      { category: 'Account', description: 'Binding an older secret code to an account now requires that code to have been idle for 24 hours. A code that is still syncing on another device can no longer be claimed by a different account.' },
      { category: 'Settings', description: 'Closing the account window within a second of signing in or copying your ID no longer leaves a pending check or update running afterwards.' }
    ]
  },
  {
    version: 'v9.6.2',
    date: '2026-10-29',
    time: '15:53:00',
    title: 'Version 9.6.2: No More Legacy Migration Card',
    items: [
      { category: 'Account', description: 'The Legacy Secret Code Migration card is gone from the Scholar Passport. Accounts are created and signed in on this page alone.' }
    ]
  },
  {
    version: 'v9.6.1',
    date: '2026-10-29',
    time: '01:35:00',
    title: 'Version 9.6.1: Tighter Expedition Spacing',
    items: [
      { category: 'Dungeons', description: 'A goal\'s tags are shown once, on the goal. Its tiers used to repeat every inherited tag as a second, dimmer pill, so a branch of five tiers read as five copies of the same label down the column.' },
      { category: 'Dungeons', description: 'The tab bar sits against the header instead of floating below it, the filter bar hugs the list it filters, and the space between a goal\'s title and its progress and actions is tighter.' },
      { category: 'Explore', description: 'The gap between the page title and the timer is one step smaller, in line with the rest of the app.' }
    ]
  },
  {
    version: 'v9.6.0',
    date: '2026-10-29',
    time: '01:00:00',
    title: 'Version 9.6.0: The Whole Day, End to End',
    items: [
      { category: 'Navigation', description: 'Start of the Day and End of the Day became full pages at /start-of-day and /end-of-day, reachable by URL, bookmarkable, and no longer covering whatever tab you were on. Their dialog versions are gone rather than kept alongside.' },
      { category: 'Journal', description: 'The journal is a page of its own: entries in a rail down the left, the day plan on the left page and the writing on the right, with a title you can name per entry and slash commands in the editor.' },
      { category: 'Record', description: 'The Sleep Times axis follows the week instead of a fixed 24-hour band, and still draws the plain 18:00 to 18:00 axis on a week with no records.' },
      { category: 'Record', description: 'Every card on this page — heatmap squares, donut slices, all four charts — opens on hover, survives the trip to the pointer, and pins on click. Charts use our own anchored card now; the library\'s tooltip followed the cursor and could not be reached.' },
      { category: 'Explore', description: 'Active Talents cards stay open when you move onto them, so the descriptions and claim buttons are finally usable.' },
      { category: 'Record', description: 'Animations play once per appearance: pinning a card that is already on screen no longer replays the entrance.' }
    ]
  },
  {
    version: 'v9.5.16',
    date: '2026-10-29',
    time: '02:45:00',
    title: 'Version 9.5.16: Chart Cards That Stay Put',
    items: [
      { category: 'Record', description: 'Every chart card on this page is now ours rather than the chart library\'s. The library pins its tooltip to the pointer, so a hover-opened card ran away from the cursor and could never be reached; these hang off the hovered column and hold still.' },
      { category: 'Record', description: 'Daily, Weekly bars, Weekly efficiency and both Sleep charts behave the same way now: rest on a column to open, move onto the card to read or copy from it, click to pin it in place, click again or away to let go.' },
      { category: 'Explore', description: 'Active Talents cards finally survive the trip from the icon to the card. The old code opened on hover and closed the instant the pointer left the icon, which made the card impossible to read, let alone click.' },
      { category: 'Record', description: 'Touch has no hover, so a tap opens and pins in one gesture and a second tap releases it — no dwell, no grace period, nothing to hover.' },
      { category: 'Record', description: 'The entrance animation plays once per appearance. Re-placing or pinning a card that is already on screen no longer replays it, which is what made pinning look like a flicker.' }
    ]
  },
  {
    version: 'v9.5.15',
    date: '2026-10-28',
    time: '23:55:00',
    title: 'Version 9.5.15: Popovers You Can Actually Reach',
    items: [
      { category: 'Record', description: 'The cards on this page open on hover now. Before, every one of them needed a click, and the chart tooltips were click-only, so reading a bar meant committing to a selection first.' },
      { category: 'Record', description: 'A card stays open while the pointer is on it, which is what makes the numbers selectable and the Edit button clickable. Leaving grants a quarter of a second to cross the gap; before this, moving toward the card closed it halfway there.' },
      { category: 'Record', description: 'Heatmap squares and donut slices require a short dwell before anything appears. Their targets sit a few pixels apart, so opening on the first pixel of contact fired a card per square while the pointer was only passing through.' },
      { category: 'Record', description: 'A click still pins the heatmap and donut cards, and clicking it again, clicking away or pressing Escape releases it. The three charts keep their old behaviour — click to open, and the card stays put — because recharts draws its own tooltip and pins it to the pointer.' }
    ]
  },
  {
    version: 'v9.5.14',
    date: '2026-10-28',
    time: '22:00:00',
    title: 'Version 9.5.14: Sleep Times Axis Hugs the Data',
    items: [
      { category: 'Record', description: 'The Sleep Times chart no longer runs on a fixed 18:00 to 18:00 band. Its axis now spans the earliest bedtime and latest wake-up of the week with two hours either side, so a week of 00:30 to 07:30 nights fills the chart instead of hugging the middle of an empty one.' },
      { category: 'Record', description: 'Tick spacing follows the window — an hour apart when the week is tight, two or three when it is wide — and every label stays on the hour, so the axis reads as clock times with midnight wherever it actually falls.' },
      { category: 'Record', description: 'A week with no sleep records at all falls back to the old 18:00 to 18:00 window rather than collapsing.' }
    ]
  },
  {
    version: 'v9.5.13',
    date: '2026-10-28',
    time: '21:05:00',
    title: 'Version 9.5.13: Start and End of Day as Pages',
    items: [
      { category: 'Navigation', description: 'Start of the Day and End of the Day are pages now, at /start-of-day and /end-of-day, the same way the journal is. You can bookmark them, share the link, or reload without losing your place — none of which worked when they were dialogs painted over whatever tab you happened to be on.' },
      { category: 'Navigation', description: 'Both take the whole window: the rail and the global header step aside, so the planner gets the width instead of the 256px the rail used to eat.' },
      { category: 'Navigation', description: 'Closing either one returns you to the tab you opened it from, not to the dashboard. Coming from Record puts you back in Record. Save & Rest still lands on Record, because that is where the numbers you just wrote live.' },
      { category: 'Navigation', description: 'The old dialog versions are gone rather than kept alongside — one implementation of each screen, no backdrop, no scroll lock, no z-index ladder.' }
    ]
  },
  {
    version: 'v9.5.12',
    date: '2026-10-28',
    time: '19:40:00',
    title: 'Version 9.5.12: Journal Page and Slash Commands',
    items: [
      { category: 'Journal', description: 'The journal is a page of its own now, not an overlay. Entries sit in a rail down the left with the date, mood word and rating; the writing area is a two-page spread with the day plan on the left and the page itself on the right.' },
      { category: 'Journal', description: 'Each entry can be named. The heading above the page is an editable field that falls back to the date when you clear it, so a month of entries is no longer a column of identical dates.' },
      { category: 'Journal', description: 'Type a slash in the editor to reach formatting and insert commands without leaving the keyboard.' },
      { category: 'Journal', description: 'The old fullscreen writing overlay is gone. The expand button above a reflection now saves the entry and opens it in the journal, so there is one place a reflection is edited instead of two.' },
      { category: 'Record', description: 'Mood moved to the journal entry, where the rest of the day plan already lives.' },
      { category: 'Team', description: 'A message you just sent no longer disappears for a moment when the team list refreshes, and tapping any message opens that scholar profile even when they have left the team.' }
    ]
  },
  {
    version: 'v9.5.11',
    date: '2026-10-28',
    time: '18:52:00',
    title: 'Version 9.5.11: Level Summary and Calendar',
    items: [
      { category: 'Record', description: 'The summary panel and the calendar beside it now share one top edge and one bottom edge exactly. They were a few pixels apart because the flex row is as tall as whichever column needs more, and the shorter one was centred — so on a 1024 to 1279 window the calendar floated about three pixels inside the panel on both sides.' },
      { category: 'Record', description: 'The panel now adopts the calendar height instead of the other way round, which is the way round the design reads. Nothing is clipped at any width, and the year view is untouched because it stacks.' }
    ]
  },
  {
    version: 'v9.5.10',
    date: '2026-10-28',
    time: '18:34:00',
    title: 'Version 9.5.10: Tidy Summary Cards',
    items: [
      { category: 'Record', description: 'The four summary cards next to the heatmap now stay two-by-two on every screen. On a very wide window they used to spread into one row of four, and each card ended up narrower than it was tall — a 191px wide card holding thirty 4px bars that read as scattered noise rather than a shape.' },
      { category: 'Record', description: 'Cards are now roughly 400px wide and half as tall, so the bar strip sits in a short readable band instead of a tall empty column.' }
    ]
  },
  {
    version: 'v9.5.9',
    date: '2026-10-28',
    time: '18:20:00',
    title: 'Version 9.5.9: Tag Breakdown Detail Card',
    items: [
      { category: 'Record', description: 'Tapping a slice of the Tag Breakdown donut now opens the same card the Daily columns and the heatmap use — tag name, then Study Time, Share, Sessions, average per session, and distraction rate when there is any. Tapping it again, or anywhere outside, closes it.' },
      { category: 'Record', description: 'The card opens on tap rather than on hover, so it works on a phone. Hover still dims the other slices on a desktop, but nothing opens until you tap.' },
      { category: 'Record', description: 'The one-line readout that used to sit under the donut is gone. It carried only name, time and share, and read like a different product next to the rest of the stats page.' },
      { category: 'Record', description: 'Both card frames now come from a single exported style, so a future popover cannot quietly drift away from the others.' },
      { category: 'Expedition', description: 'The picker panel is wider and its header no longer wraps onto two lines. The tier count next to the filter is gone — the filter already says what it filters.' },
      { category: 'Expedition', description: 'The per-goal "Select" button and the COMPLETED badge on both goals and tiers are removed. A completed tier still shows a green dot; the numbers already told that story.' },
      { category: 'Expedition', description: 'The All / Active switch is now All / Incomplete, which is what it actually filters.' },
      { category: 'Expedition', description: 'A panel that opens upwards could lose its header off the top of the viewport when it was taller than the space above. It now slides down until the first row is fully visible.' }
    ]
  },
  {
    version: 'v9.5.8',
    date: '2026-10-28',
    time: '17:28:00',
    title: 'Version 9.5.8: One Expedition Picker Everywhere',
    items: [
      { category: 'Expedition', description: 'The picker behind "Select from Expedition" existed in three slightly different shapes — one opened upwards, one opened downwards, one stretched to its field. All three now share a single panel that flips to whichever side has room, stays inside the viewport on narrow screens, and is never clipped by a full-screen modal.' },
      { category: 'Expedition', description: 'Picking a target for a task or for a past session now always shows the full tree: the All / Active switch, completed badges, the Free Study row where it applies, and a tick on the current selection.' },
      { category: 'Expedition', description: 'Dismissing is consistent — outside click or Escape — and no longer depends on remembering to add a CSS marker class to the right wrapper. The three hand-rolled copies of that listener are gone.' }
    ]
  },
  {
    version: 'v9.4.30',
    date: '2026-10-28',
    time: '12:45:00',
    title: 'Version 9.4.30: Compare Archives Before the Day Starts',
    items: [
      { category: 'Startup', description: 'Start of the Day could open on top of unsynced local changes without ever offering the archive comparison. The comparison now comes first when sync is configured and this device holds changes the cloud has not seen; dismissing it lets Start of the Day proceed.' }
    ]
  },
  {
    version: 'v9.4.29',
    date: '2026-10-28',
    time: '12:15:00',
    title: 'Version 9.4.29: Quieter Archive',
    items: [
      { category: 'Expedition', description: 'Undo and the archive toggle were amber, which read as a warning next to the indigo toolbar. Both use the accent colour now.' },
      { category: 'Expedition', description: 'The archive count badge is gone.' },
      { category: 'Expedition', description: 'The archive view is a plain table again — no outer card, no 32px corners, no heavy shadow. Rows are shorter and the Unarchive action is a text button instead of a bordered box.' }
    ]
  },
  {
    version: 'v9.4.28',
    date: '2026-10-28',
    time: '13:30:00',
    title: 'Version 9.4.28: Undo Covers Deletes, Archive Shows Its Count',
    items: [
      { category: 'Expedition', description: 'Undo only ever recorded drag and move operations, so after deleting a goal or a task the button stayed grey and could not bring it back. Both delete paths now snapshot first.' },
      { category: 'Expedition', description: 'The archive button now carries a count of what is in there, and its tooltip says which direction it switches. It previously looked like an action ("archive this") while actually being a view toggle.' }
    ]
  },
  {
    version: 'v9.4.27',
    date: '2026-10-28',
    time: '11:50:00',
    title: 'Version 9.4.27: Drag Without Selecting Text',
    items: [
      { category: 'Expedition', description: 'Dragging a row highlighted its text instead of moving it. The handle only blocked the browser default for touch input, so with a mouse the browser started a text selection first. It is blocked for every input type now, and rows no longer allow text selection at all.' }
    ]
  },
  {
    version: 'v9.4.26',
    date: '2026-10-28',
    time: '12:20:00',
    title: 'Version 9.4.26: Expedition Actions Move Into a Menu',
    items: [
      { category: 'Expedition', description: 'Each task row carried seven permanent icons — move to top, move up, move down, add sub-task, edit, delete, complete. Reordering already had a drag handle, so three of those were a second entrance to the same operation. Rows now show the drag handle, the checkbox and a single menu button.' },
      { category: 'Expedition', description: 'The menu holds edit, add sub-task, the three reorder commands and delete. It is rendered against the viewport, so it cannot be clipped by the scrolling list.' },
      { category: 'Expedition', description: 'Dungeon goals got the same treatment. The edit toggle in the toolbar is now a Select button that only governs batch selection; undo is available without entering a mode first.' }
    ]
  },
  {
    version: 'v9.4.25',
    date: '2026-10-28',
    time: '02:05:00',
    title: 'Version 9.4.25: Real Heatmap Equal Height',
    items: [
      { category: 'Record', description: 'The calendar and the summary still did not match on iPad. They were never going to: five columns by six rows at 40px cells tops out around 270px while the summary needs roughly 400px, so no amount of alignment fixes the column height. Cells now scale with the breakpoint (56px from 1024, 60px from 1280) and the two measure exactly equal.' },
      { category: 'Settings', description: 'Locking body overflow alone did not stop iOS Safari from scrolling the document. The root element is locked too now, and overscroll behaviour is disabled while Settings is open.' }
    ]
  },
  {
    version: 'v9.4.24',
    date: '2026-10-28',
    time: '01:55:00',
    title: 'Version 9.4.24: Heatmap Alignment and iOS Scroll Lock',
    items: [
      { category: 'Record', description: 'The 30-day calendar and the summary card now share a top and bottom edge. The row already stretched, but the calendar column aligned its grid to the top, leaving a strip of dead space underneath. It is centred and fills the column now, and the gap between the two is tighter.' },
      { category: 'Settings', description: 'Measuring the pane height was not enough on iOS Safari — the page stayed scrollable and a swipe over the rail still dragged it. On desktop widths the body scroll is now locked while Settings is open, so the gesture has nothing to move, and the scroll position is restored on the way out.' }
    ]
  },
  {
    version: 'v9.4.23',
    date: '2026-10-28',
    time: '01:25:00',
    title: 'Version 9.4.23: Settings Panes on iOS',
    items: [
      { category: 'Settings', description: 'On iPad the rail and content still scrolled together. The pane height was a hard-coded calc(100dvh - 73px): Safari resolves dvh against the viewport with its toolbars hidden and the chrome above the panel is a different height, so the page stayed taller than the screen and a swipe over the rail dragged the whole page. The pane now measures its own available height, and re-measures when the toolbar slides or the device rotates.' },
      { category: 'Settings', description: 'Both panes also stop scroll chaining, so a swipe that reaches the end of one pane no longer pulls the page behind it.' }
    ]
  },
  {
    version: 'v9.4.22',
    date: '2026-10-28',
    time: '01:10:00',
    title: 'Version 9.4.22: Settings Page Cannot Scroll',
    items: [
      { category: 'Settings', description: 'Wheeling over the rail still scrolled the whole page. The pane height was 100dvh, but the top status bar (41px) and the app wrapper padding (32px) sit outside it, so the page stayed 73px taller than the viewport and the wheel fell through to it. The height now subtracts both, the page is exactly viewport-tall, and the wheel has nowhere to go except the pane under the cursor.' }
    ]
  },
  {
    version: 'v9.4.21',
    date: '2026-10-28',
    time: '00:55:00',
    title: 'Version 9.4.21: Two Independent Panes',
    items: [
      { category: 'Settings', description: 'The rail and the content column now scroll separately instead of the whole page scrolling as one. On desktop the settings screen occupies the viewport and each pane owns its own scrollbar.' },
      { category: 'Settings', description: 'Removed the extra top padding that left a blank band above the search field; the search box now lines up with the content heading.' },
      { category: 'Settings', description: 'Widened the rail so the longest label no longer truncates.' }
    ]
  },
  {
    version: 'v9.4.20',
    date: '2026-10-28',
    time: '00:45:00',
    title: 'Version 9.4.20: Icon Rail and Search',
    items: [
      { category: 'Settings', description: 'Every rail entry now carries its section icon, so the list can be scanned by shape instead of reading each label.' },
      { category: 'Settings', description: 'Search sits at the top of the rail. Results render in the content column and jump straight to the matching control, then clear the query so the section is visible.' },
      { category: 'Settings', description: 'The rail sticks to the top of the viewport and scrolls on its own if it ever outgrows the screen, so it no longer trails the content column while scrolling.' }
    ]
  },
  {
    version: 'v9.4.19',
    date: '2026-10-27',
    time: '23:40:00',
    title: 'Version 9.4.19: Settings Rail',
    items: [
      { category: 'Settings', description: 'Settings now uses a left rail on desktop — Personal / Data / Gameplay / About — with the section you are in highlighted. Opening /settings lands on General instead of a redundant entry list.' },
      { category: 'Settings', description: 'The outer card around the whole panel is gone. It added a border, a translucent fill and a backdrop blur that did nothing on a solid background, while eating 30px of content width.' },
      { category: 'Settings', description: 'Content sits in one consistent column at a fixed maximum width, so wide screens no longer leave a dead strip on the right and ultrawide screens no longer stretch a single toggle across the page.' },
      { category: 'Settings', description: 'On phones the rail becomes its usual entry list with grouped headers and hairline dividers, and each section keeps a back button — same group data, one component, two presentations.' }
    ]
  },
  {
    version: 'v9.4.18',
    date: '2026-10-27',
    time: '23:30:00',
    title: 'Version 9.4.18: Settings Restructure',
    items: [
      { category: 'Settings', description: 'The settings menu is one continuous list instead of a stack of cards — smaller icons, hairline separators, and no per-row borders or oversized corners.' },
      { category: 'Settings', description: 'Data Management moved up to sit right after General Settings.' },
      { category: 'Settings', description: 'Every compartment now has its own URL (/settings/general, /settings/cloud …), so the address bar reflects where you are, a refresh reopens the same page, and back/forward work.' },
      { category: 'Settings', description: 'Heatmap saturation moved out of General Settings into the Record page layout panel, next to the Activity Heatmap toggle it belongs with.' },
      { category: 'Settings', description: 'The "End of the day" block is now "Start/End of the day" and also holds Tasks Default to Open-Ended and the Start of the Day prompt, instead of them sitting in their own section.' }
    ]
  },
  {
    version: 'v9.4.17',
    date: '2026-10-27',
    time: '22:45:00',
    title: 'Version 9.4.17: No More Popover Jitter',
    items: [
      { category: 'Record', description: 'The day popover drifted vertically right after it opened. The anchor cell scales up on select, and the portal was re-reading the anchor every animation frame — getBoundingClientRect includes transforms, so the card kept chasing the zoom. Anchor tracking is now event-driven (scroll / resize only), so the card is placed once and stays put.' },
      { category: 'Record', description: 'The card is also measured before it is placed, instead of being positioned with a guessed height and corrected afterwards — the corrected pass could flip it from above the cell to below it, which looked like a hop.' },
      { category: 'Record', description: 'Chart tooltips no longer recompute their clamping on every render, and they measure against the content width rather than the window width.' }
    ]
  },
  {
    version: 'v9.4.16',
    date: '2026-10-27',
    time: '22:20:00',
    title: 'Version 9.4.16: One Popover Everywhere',
    items: [
      { category: 'Record', description: 'The day popover existed twice — once shared, once copied inside the weekly section — and they had drifted: different stat rows, different footer buttons. There is now a single implementation, so the heatmap and the weekly chart show the same card.' },
      { category: 'Record', description: 'The heatmap cell ring was being clipped on the right edge by the scrolling container. The container no longer clips, so the selected cell can pop out properly again.' },
      { category: 'Record', description: 'Efficiency is shown as a percentage rather than a raw rating, and the day popover gained the Return to Day shortcut.' }
    ]
  },
  {
    version: 'v9.4.15',
    date: '2026-10-27',
    time: '22:00:00',
    title: 'Version 9.4.15: Heatmap Scrollbar and Selection',
    items: [
      { category: 'Record', description: 'A stray horizontal scrollbar could appear under the heatmap: sub-pixel rounding sometimes made the content one pixel wider than its box. The bar is now hidden while scrolling still works.' },
      { category: 'Record', description: 'The selected day used to scale up by a quarter, which pushed it over its neighbours and made it read as a floating white block. It now gets an inset ring instead, so the grid stays perfectly regular.' }
    ]
  },
  {
    version: 'v9.4.14',
    date: '2026-10-27',
    time: '19:40:00',
    title: 'Version 9.4.14: Phone Layout Fixes',
    items: [
      { category: 'Mobile', description: 'The Expedition Horizon heading refused to shrink and ran into the range controls on phones, so the two overlapped. It now shrinks, and screens narrower than 640px get the short label instead of the full name.' },
      { category: 'Mobile', description: 'The 24h Presence & Focus Ring heading and its "tap ring segments" hint were forced onto one line and collided. They now wrap onto a second line when there is not enough room.' }
    ]
  },
  {
    version: 'v9.4.13',
    date: '2026-10-27',
    time: '18:45:00',
    title: 'Version 9.4.13: Popover Clamping Actually Works Now',
    items: [
      { category: 'UI', description: 'The popover centred itself with translateX(-50%) and clamped that centre against a half-width taken from a 260px fallback. Real panels are wider than that, so the right edge still pushed past the card and was clipped. Positioning now uses an absolute left edge and clamps the panel width first, then its left edge, which makes an overflow impossible.' },
      { category: 'UI', description: 'The panel is also measured only when its content changes. Measuring on every anchor frame kept re-rendering and left the geometry one frame behind the truth.' }
    ]
  },
  {
    version: 'v9.4.12',
    date: '2026-10-27',
    time: '18:30:00',
    title: 'Version 9.4.12: Popovers No Longer Tuck Under the Scrollbar',
    items: [
      { category: 'UI', description: 'Floating panels were clamped against window.innerWidth, which includes the width of the vertical scrollbar. The last stretch of every popover therefore slid under the scrollbar and looked clipped by the card edge; they now clamp against the actual content width.' }
    ]
  },
  {
    version: 'v9.4.11',
    date: '2026-10-27',
    time: '18:10:00',
    title: 'Version 9.4.11: Trend Strips and Streaks',
    items: [
      { category: 'Record', description: 'Each summary card now carries a 30-day bar strip of its own metric, so the tall card is filled with something worth reading instead of empty space. The strip normalises to the busiest day, which keeps a quiet month readable.' },
      { category: 'Record', description: 'Focused Days now also reports the current and best run of consecutive active days.' },
      { category: 'Record', description: 'The Study Time / Efficiency toggle is remembered between visits instead of resetting to Study Time every time.' }
    ]
  },
  {
    version: 'v9.4.10',
    date: '2026-10-27',
    time: '17:50:00',
    title: 'Version 9.4.10: No Scrollbar, Responsive Year Grid',
    items: [
      { category: 'Heatmap', description: 'The year view no longer spills into a horizontal scrollbar. Its wrapper was still pinned to max-content width, so the 53 columns pushed past the card; it now shares the same shrinkable grid as the other views and stays inside its container.' },
      { category: 'Heatmap', description: 'Cell size follows the space actually available, so collapsing the sidebar makes every cell grow to fill the extra width instead of leaving it unused.' },
      { category: 'Heatmap', description: 'The year summary card now spans the full row with its stat blocks flowing into up to five columns, and the month labels span two tracks so they are no longer clipped to a single letter.' }
    ]
  },
  {
    version: 'v9.4.9',
    date: '2026-10-27',
    time: '17:00:00',
    title: 'Version 9.4.9: Year Heatmap Fills the Row',
    items: [
      { category: 'Heatmap', description: 'The year view now spreads its 53 week-columns across the full width instead of huddling in the middle, and every cell keeps a square shape by deriving its height from its width. Because the columns are narrow, filling the row barely changes the height of the chart.' },
      { category: 'Heatmap', description: 'The month labels and the weekday labels now share the exact same column tracks as the cells, so they stay aligned when the columns resize.' }
    ]
  },
  {
    version: 'v9.4.8',
    date: '2026-10-27',
    time: '16:35:00',
    title: 'Version 9.4.8: Flexible Heatmap Cells',
    items: [
      { category: 'Heatmap', description: 'The calendar cells now size themselves to the space they are given instead of a fixed pixel value. The weekday column and the cell grid share one set of column tracks, so the month labels stay locked over their own week at any width.' },
      { category: 'Heatmap', description: 'The dead space between the calendar and the summary card is gone. The two columns now split the row, leaving only the regular gap between them, and a floor on the summary width keeps its stat blocks readable on narrower screens.' }
    ]
  },
  {
    version: 'v9.4.7',
    date: '2026-10-27',
    time: '15:10:00',
    title: 'Version 9.4.7: Heatmap Alignment',
    items: [
      { category: 'Heatmap', description: 'The calendar and the summary card now share a single top edge and a single bottom edge. The row used to be top-aligned only, so the summary card ended roughly 40px short of the grid and the two blocks looked like they were floating at different heights.' },
      { category: 'Heatmap', description: 'The stat rows inside the summary split the leftover height instead of leaving a band of dead space, and the calendar column no longer reserves extra padding below the last row of cells.' }
    ]
  },
  {
    version: 'v9.4.6',
    date: '2026-10-27',
    time: '14:40:00',
    title: 'Version 9.4.6: Heatmap Layout Balance',
    items: [
      { category: 'Heatmap', description: 'The summary card now grows to fill the leftover width instead of sitting at a fixed 288px. A 30-day grid is only five columns wide, so the old layout left roughly 270px of empty space on each side; the stats are now laid out as one full-width row plus a 2x2 block, which finally has room to breathe.' },
      { category: 'Heatmap', description: 'Cells grow to 48px on wide screens, and the card is sized to its content rather than stretched to match the calendar height.' }
    ]
  },
  {
    version: 'v9.4.5',
    date: '2026-10-27',
    time: '13:50:00',
    title: 'Version 9.4.5: No More Pointless Comparisons & Record Header Layout',
    items: [
      { category: 'Cloud Sync', description: 'Restoring a cloud save no longer pops the comparison dialog again. Two things caused it: the "identical data" shortcut was skipped whenever the caller asked to force the modal, and a check that was still in its delay could wake up after the conflict had been resolved and write a fresh comparison. Identical saves are now always silent, and resolving a conflict cancels any check still in flight.' },
      { category: 'Record Layout', description: 'The chart-layer filter moved from beside the card title to the right-hand control row, next to the date stepper, so all interactive controls sit together and the title row stays clean. Applied to both Daily and Weekly.' }
    ]
  },
  {
    version: 'v9.4.4',
    date: '2026-10-27',
    time: '01:10:00',
    title: 'Version 9.4.4: Sleep Charts Split, Unified Date Stepper & Gacha Fixes',
    items: [
      { category: 'Sleep Tracker', description: 'Split into two charts that answer different questions: when you slept (two lines for bedtime and wake time) and how much you slept (one bar per night). They share a single date control, sit side by side on wide screens and stack on narrow ones, and the block no longer carries a border.' },
      { category: 'Calendar Markers', description: 'Days with sleep but no study session showed nothing in the date picker, because only study sessions and reflections fed the markers. Sleep now counts as activity too.' },
      { category: 'Date Navigation', description: 'Every date control in Record, Today, Workstation and Journal now uses one stepper component: previous / next / back-to-today. The Heatmap had no back-to-today at all and now has one; Today, Workstation and Journal gained it for consistency. Step sizes stay with each page, so a week, a month or a year still moves by a week, a month or a year.' },
      { category: 'Sleep Entry', description: 'The entry dialog now warns when a date already has a record, and offers three one-tap presets for the most common bedtime/wake patterns.' },
      { category: 'Gacha Reliability', description: 'Roll results are computed before the state update instead of being collected inside it, so a deferred update can no longer return an empty result list. Charging is now tied to pulls that actually produce an item, which fixes a case where hitting an unconfigured rarity counted as a pull but cost nothing.' },
      { category: 'Gacha Pools', description: 'Multiple items can now share one rarity and all of them are reachable; previously only the first configured entry could ever be drawn.' }
    ]
  },
  {
    version: 'v9.4.3',
    date: '2026-10-27',
    time: '00:20:00',
    title: 'Version 9.4.3: Account Rule Consistency & Enumeration Hardening',
    items: [
      { category: 'Sign-Up Validation', description: 'The client accepted usernames up to 20 characters and passwords up to 64, while the server allowed 24 and 128. Accounts created through the API with the longer values could never sign in from the web form, which rejected them outright. Both sides now share one set of limits (3–20 / 6–64) defined in a single module, and a test asserts the two ends agree on the boundaries so they cannot drift apart again.' },
      { category: 'Sign-In Tolerance', description: 'Sign-in deliberately checks the username more loosely than sign-up (length floor and character set only). Tightening the server to 20 would otherwise have locked out any account that already used 21–24 characters.' },
      { category: 'Enumeration', description: 'The live username-availability lookup could be polled without limit to discover which names exist. The per-IP budget is now tighter; the lookup itself is kept because it is the only way to tell a user their name is taken before they submit.' },
      { category: 'Sign-In Errors', description: 'A missing account and a wrong password now return the same status and message, so the response no longer reveals whether a name is registered.' },
      { category: 'Rate Limiting', description: 'Registration and sign-in no longer share one budget. Failing to sign in ten times used to block creating a new account for five minutes; the two flows now have separate limits.' }
    ]
  },
  {
    version: 'v9.4.2',
    date: '2026-10-26',
    time: '23:59:00',
    title: 'Version 9.4.2: Passport Dialog Fixes & Verification Hardening',
    items: [
      { category: 'Verification', description: 'Verification characters are now drawn as a dot matrix rather than text nodes, so the answer can no longer be pulled out of the markup with a single regular expression. The client-side fallback challenge was removed: the server only accepts codes it signed itself, and an unreachable challenge now shows a retry state instead of a code that could never pass.' },
      { category: 'Passport Dialog', description: 'Dismissing the red error banner no longer closes the entire window.' },
      { category: 'Passport Dialog', description: 'The compact view no longer offers "Dismiss Comparison" when there is nothing to compare; in that state it reads "Not Now".' },
      { category: 'Comparison', description: 'The comparison table now covers the five fields that decide the choice: level/XP, gold, session count, last update, and which device saved each side.' },
      { category: 'Cloud Sync', description: 'Initializing a cloud archive no longer pops a second comparison straight afterwards. Automatic checks pause briefly once a conflict has been resolved, while explicit checks still run.' },
      { category: 'Device Identity', description: 'Restoring a cloud save no longer overwrites this browser\'s device code, so Chrome and Edge on the same computer keep separate identities instead of being treated as one device. New codes carry a browser prefix, and a reset control is available when an identity has already been shared.' }
    ]
  },
  {
    version: 'v9.4.0',
    date: '2026-10-23',
    time: '17:01:00',
    title: 'Version 9.4: Workstation Session Architecture Consolidation',
    items: [
      { category: 'Workstation Refactor', description: 'Consolidated four duplicated punch-in / punch-out implementations (header controls, workstation modal, workstation view and the 4-hour timeout effect) into a single useWorkstation hook. Session start, settle, timeout and cloud sync now share one code path.' },
      { category: 'Dependency Fix', description: 'Replaced the unresolved framer-motion import with motion/react, which previously crashed the app under strict package managers.' },
      { category: 'Versioning', description: 'Unified the package.json version with the runtime APP_VERSION so the in-app update checker can no longer drift.' },
      { category: 'Performance', description: 'Stabilized the workstation hook callbacks with a state ref, so the 4-hour timeout interval is no longer torn down and rebuilt on every render.' },
      { category: 'Workstation Status Chip', description: 'Added a top-bar status chip using the user\'s own location icon: grey when idle, coloured while on duty, click to check in or out. Shows the day total on wide screens. The duplicated Check In / Desk Log controls were removed from the Explore header.' },
      { category: 'Location Management', description: 'The check-in popover now exposes a Manage entry that opens the location editor. Extracted it into a shared ManageLocationsModal, and added a confirmation step with explicit data-loss warning before resetting to the three defaults.' },
      { category: 'Duration Typography', description: 'Durations now render with a bold number and a lighter, smaller unit (e.g. 1h30m) via a shared DurationText component. Applied to the Sanctum today card, Record overview cards, weekly heatmap totals and Journal day summary.' },
      { category: 'Error Boundary', description: 'Added a render-error boundary around the whole app and around the active page. A crashing view now shows a recoverable panel (try again / reload / export data) instead of a blank screen, and the sidebar keeps working.' },
      { category: 'Save Versioning', description: 'Saves now carry a schema version. Loading, cloud restore and file import all go through the same migration path, and the previous save is snapshotted before any migration or import so bad data can be recovered.' },
      { category: 'Cloud Sync Hardening', description: 'Secret codes are now format-validated before any backend work, and cloud sync endpoints apply a per-IP rate limit (60s / 20 requests) on top of the existing 300-user quota.' },
      { category: 'Lint Setup', description: 'Added ESLint 9 flat config (typescript-eslint + react-hooks) and Prettier. The first audit caught a duplicate interface, dead code and a misleading hook-like callback name; lint passes with 0 errors.' },
      { category: 'CI', description: 'Every push and pull request now runs install, typecheck, lint, tests and a full build on GitHub Actions. Failures block the PR and upload the build output for diagnosis.' },
      { category: 'Routing', description: 'Page state now lives in the URL path (/explore, /stats, ...). Refreshing, deep-linking and the mobile back button all work; unknown paths fall back to the dashboard, and legacy #/tab bookmarks are migrated automatically.' }
    ]
  },
  {
    version: 'v9.3.0',
    date: '2026-09-08',
    time: '02:30:00',
    title: 'Version 9.3 Major Update: Multi-Window Synchronization & Focus Architecture Hardening',
    items: [
      { category: 'Multi-Window & PiP Hardening', description: 'Eliminated dual-instance session duplication bug caused by simultaneous rendering of fullscreen portal and standard explore timer views during PiP and popup transitions.' },
      { category: 'Session Deduplication Guard', description: 'Implemented global sub-second completion deduplication engine in state manager to guarantee idempotent focus session logging across all window modes.' },
      { category: 'Efficiency & Progress Engine', description: 'Hardened rest duration calculations and added customizable efficiency bounds (capped vs uncapped) with dynamic weight formula annotations and batch historical recalculation tools.' },
      { category: 'Workstation Tracking & Analytics', description: 'Enhanced workstation presence monitoring with 4-hour continuous duration safety limits, auto-timeout prompts, multi-layer distraction rate charts (/h), and full theme adaptation.' }
    ]
  },
  {
    version: 'v9.2.0',
    date: '2026-09-06',
    time: '03:00:00',
    title: 'Version 9.2 Major Update: Workstation Presence Tracking & Precision Focus System',
    items: [
      { category: 'Workstation Tracking', description: 'Replaced fixed target focus time with real-time workstation presence tracking. Check in across locations (Office, Lab, Library, Home Desk, Cafe) with automatic conversion rate metrics and fallback support.' },
      { category: 'Presence & Efficiency Hub', description: 'Integrated Presence Hub with location distribution bars, live status tracking, manual interval logging, and retroactive punch-card adjustments.' },
      { category: 'Location Icon Library', description: 'Customizable 12-icon preset library for check-in locations with responsive selector grids and seamless in-place editing.' },
      { category: 'Visual Polish & Consistency', description: 'Standardized header banners, subtitle time range formats, theme-aware color palettes, and precision TimePicker wheel controls across Agenda, Workstation, and Journal.' }
    ]
  },
  {
    version: 'v9.0.0',
    date: '2026-06-23',
    time: '01:00:00',
    title: 'Version 9.0 Major Update: Loot Pool fixed mode, performance tweaks & QOLs',
    items: [
      { category: 'Loot Pool Config', description: 'Added Fixed/Free Loot Pool modes. Fixed Mode restricts edits to maintain a default 100-point balanced experience across 6 rarities while allowing customizations to text descriptions. Free mode preserves previous setups.' },
      { category: 'Performance', description: 'Decoupled the timer state using Zustand. It significantly boosts performance by preventing massive VDOM re-renders during countdowns.' },
      { category: 'Study Notes & Reflections', description: 'Users can now log study notes directly at the end of sessions. Added features to edit previous notes, hashtag filters, and automatic integration into daily reflections.' },
      { category: 'Routine Tracker', description: 'Revamped Routine Tracker to allow adding stats, inline duration editing, and hiding tasks. Includes a detailed full-screen stats view with date ranges.' },
      { category: 'Fellowship Tools', description: 'Captains can now Reclaim captaincy if they leave and rejoin. Captains can also directly Banish (Kick) inactive members, syncing stats immediately.' },
      { category: 'UI & Polish', description: 'Re-enabled theme-aware custom scrollbars. Added Merchant Outpost shortcut, adjusted Alchemy scaling multiplier (+15%), and re-scaled Grandmaster rank boundary.' }
    ]
  }
];
