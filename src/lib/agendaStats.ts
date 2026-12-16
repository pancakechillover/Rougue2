import { TodayTodo } from '../types';

export interface AgendaDayStats {
  total: number;
  /** Rows that count as done: ticked, or whose expedition is finished. */
  completed: number;
  /** 0–1; 0 when the day had no agenda rows at all. */
  rate: number;
}

/** Minimal shape needed to decide whether an expedition-backed row is done. */
type StatusLookup = (id: string) => { status?: string } | undefined;

/**
 * One definition of "this agenda row is done", because there used to be two.
 *
 * Ticking the row is not the same as finishing the work: an expedition row is
 * done when the expedition reaches `completed`, not when someone clicks the
 * circle next to it. The live agenda (useAgenda) and the historical stats both
 * ask this function so they cannot drift apart.
 */
export function isAgendaRowDone(todo: TodayTodo, lookup: StatusLookup): boolean {
  if (todo.completed) return true;
  if (!todo.dungeonId) return false;
  return lookup(todo.dungeonId)?.status === 'completed';
}

/**
 * Agenda stats for a single settlement day.
 *
 * `todayStr` exists because rows written before the `date` field appeared have
 * none, and the live agenda reads a dateless row as "today". Without this the
 * badge silently disappeared for anyone carrying legacy rows.
 *
 * Deliberately does not apply the "paused routine" rule the live agenda uses:
 * pausing is a *current* flag, and rewriting history because a routine is
 * paused today would silently change numbers the user already looked at. A row
 * that existed that day counts that day.
 */
export function getAgendaDayStats(
  todos: TodayTodo[],
  dateStr: string,
  lookup: StatusLookup,
  todayStr?: string
): AgendaDayStats {
  const dayTodos = todos.filter(
    (t) => t.date === dateStr || (!t.date && todayStr !== undefined && dateStr === todayStr)
  );
  const completed = dayTodos.filter((t) => isAgendaRowDone(t, lookup)).length;
  return {
    total: dayTodos.length,
    completed,
    rate: dayTodos.length > 0 ? completed / dayTodos.length : 0,
  };
}
