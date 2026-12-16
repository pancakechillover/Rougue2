import { useCallback, useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { AppState, Dungeon, MajorDungeon, TodayTodo } from '../types';
import {
  getSettlementDay,
  isDungeonRoutinePaused,
  sortAgendaTodos,
  getSessionUnitMinutes,
  getDungeonCompletedMinutes,
  getDungeonTargetMinutes,
} from '../lib/utils';
import { isAgendaRowDone } from '../lib/agendaStats';

export type AgendaImportSource = 'yesterday' | 'ddl' | 'routine';

export interface AgendaImportable {
  title: string;
  dungeonId?: string;
  durationMinutes?: number;
  source: AgendaImportSource;
}

interface UseAgendaArgs {
  /** The day being viewed; converted to a settlement day internally. */
  day?: Date;
  /**
   * An already-resolved settlement day (yyyy-MM-dd).
   *
   * StartOfDayView is *always* looking at one settlement day and holds it as a
   * string. Round-tripping that through a Date and back is lossy — `new Date()`
   * or `parseISO()` land at 00:00/08:00 local, which getSettlementDay pushes
   * back to the previous day whenever the day start hour is later than that.
   * So when the caller already knows the day, it says so and we don't guess.
   */
  settlementDate?: string;
  state: AppState;
  dungeons?: Dungeon[];
  majorDungeons?: MajorDungeon[];
  /**
   * The one write path. Callers wrap their own setter (TodayView uses
   * setState, StartOfDayView uses onUpdateState) so the agenda logic below
   * never has to know which one it is talking to.
   */
  patchTodos: (next: (prev: TodayTodo[]) => TodayTodo[]) => void;
}

/**
 * All the agenda logic that used to exist twice.
 *
 * TodayView and StartOfDayView had a hand-copied version each: same filter,
 * same import scanner, same reorder splice. Every fix had to be made twice and
 * the two slowly drifted. This is now the single implementation — the views
 * keep their own markup, everything else is here.
 */
export function useAgenda({
  day,
  settlementDate,
  state,
  dungeons = [],
  majorDungeons = [],
  patchTodos,
}: UseAgendaArgs) {
  const dateStr = settlementDate ?? getSettlementDay(day ?? new Date(), state.timeSettings);
  const allTodos = state.todayTodos || [];

  const todos = useMemo(
    () =>
      allTodos.filter((t) => {
        const matchesDay =
          t.date === dateStr ||
          (!t.date && dateStr === getSettlementDay(new Date(), state.timeSettings));
        if (!matchesDay) return false;
        // A paused routine has no business appearing as an unfinished item.
        if (!t.completed && t.dungeonId && isDungeonRoutinePaused(t.dungeonId, dungeons, majorDungeons)) {
          return false;
        }
        return true;
      }),
    [allTodos, dateStr, state.timeSettings, dungeons, majorDungeons]
  );

  const dungeonMap = useMemo(() => {
    const map = new Map<string, Dungeon>();
    for (const d of dungeons) map.set(d.id, d);
    return map;
  }, [dungeons]);

  const majorDungeonMap = useMemo(() => {
    const map = new Map<string, MajorDungeon>();
    for (const m of majorDungeons) map.set(m.id, m);
    return map;
  }, [majorDungeons]);

  const importableTasks = useMemo<AgendaImportable[]>(() => {
    const timePerRoom = getSessionUnitMinutes(state);
    const targetDate = new Date(dateStr);
    const yesterdayDateStr = format(subDays(targetDate, 1), 'yyyy-MM-dd');
    const existingDungeonIds = new Set(todos.map((t) => t.dungeonId).filter(Boolean));
    const existingTitles = new Set(todos.map((t) => t.title.toLowerCase().trim()));

    const itemsToAdd: AgendaImportable[] = [];

    // 1. Yesterday's uncompleted agenda items
    const yesterdayTodos = allTodos.filter((t) => {
      const isYesterday =
        t.date === yesterdayDateStr ||
        (!t.date && yesterdayDateStr === getSettlementDay(subDays(new Date(), 1), state.timeSettings));
      return isYesterday && !t.completed;
    });

    for (const yTodo of yesterdayTodos) {
      const cleanTitle = yTodo.title.replace(/^\[Tier\s*\d+\]\s*/i, '').trim();
      if (yTodo.dungeonId) {
        const dungeon = dungeonMap.get(yTodo.dungeonId);
        const majorDungeon = majorDungeonMap.get(yTodo.dungeonId);
        if (!dungeon && !majorDungeon) continue;
        if (isDungeonRoutinePaused(yTodo.dungeonId, dungeons, majorDungeons)) continue;
        if (dungeon && (dungeon.status === 'completed' || dungeon.status === 'archived')) continue;
        if (majorDungeon && (majorDungeon.status === 'completed' || majorDungeon.status === 'archived')) continue;
        if (dungeon?.parentId) {
          const parentMajor = majorDungeonMap.get(dungeon.parentId);
          if (parentMajor && (parentMajor.status === 'completed' || parentMajor.status === 'archived')) continue;
        }
        if (existingDungeonIds.has(yTodo.dungeonId)) continue;
        existingDungeonIds.add(yTodo.dungeonId);
        itemsToAdd.push({
          title: cleanTitle,
          dungeonId: yTodo.dungeonId,
          durationMinutes: yTodo.durationMinutes,
          source: 'yesterday',
        });
      } else {
        const normalizedTitle = cleanTitle.toLowerCase().trim();
        if (existingTitles.has(normalizedTitle)) continue;
        existingTitles.add(normalizedTitle);
        itemsToAdd.push({
          title: cleanTitle,
          durationMinutes: yTodo.durationMinutes,
          source: 'yesterday',
        });
      }
    }

    // 2. Uncompleted expeditions with a deadline
    const activeDungeonsWithDeadline = dungeons.filter((d) => {
      if (d.status === 'completed' || d.status === 'archived') return false;
      if (isDungeonRoutinePaused(d.id, dungeons, majorDungeons)) return false;
      if (
        !d.isOpenEnded &&
        getDungeonCompletedMinutes(d, timePerRoom) >= getDungeonTargetMinutes(d, timePerRoom) &&
        getDungeonTargetMinutes(d, timePerRoom) > 0
      )
        return false;
      const parentMajor = d.parentId ? majorDungeonMap.get(d.parentId) : undefined;
      if (parentMajor && (parentMajor.status === 'completed' || parentMajor.status === 'archived')) return false;
      const hasDeadline =
        (d.deadline && d.deadline.trim() !== '') ||
        (parentMajor?.deadline && parentMajor.deadline.trim() !== '');
      return Boolean(hasDeadline);
    });

    for (const d of activeDungeonsWithDeadline) {
      if (existingDungeonIds.has(d.id)) continue;
      existingDungeonIds.add(d.id);
      itemsToAdd.push({
        title: d.name.replace(/^\[Tier\s*\d+\]\s*/i, '').trim(),
        dungeonId: d.id,
        source: 'ddl',
      });
    }

    // 3. Uncompleted expeditions that are routines
    const activeRoutineDungeons = dungeons.filter((d) => {
      if (d.status === 'completed' || d.status === 'archived') return false;
      if (isDungeonRoutinePaused(d.id, dungeons, majorDungeons)) return false;
      if (
        !d.isOpenEnded &&
        getDungeonCompletedMinutes(d, timePerRoom) >= getDungeonTargetMinutes(d, timePerRoom) &&
        getDungeonTargetMinutes(d, timePerRoom) > 0
      )
        return false;
      const parentMajor = d.parentId ? majorDungeonMap.get(d.parentId) : undefined;
      if (parentMajor && (parentMajor.status === 'completed' || parentMajor.status === 'archived')) return false;
      return Boolean(d.isRoutine || parentMajor?.isRoutine);
    });

    for (const d of activeRoutineDungeons) {
      if (existingDungeonIds.has(d.id)) continue;
      existingDungeonIds.add(d.id);
      itemsToAdd.push({
        title: d.name.replace(/^\[Tier\s*\d+\]\s*/i, '').trim(),
        dungeonId: d.id,
        source: 'routine',
      });
    }

    // 4. Routine goals themselves
    const activeRoutineMajors = majorDungeons.filter((m) => {
      if (m.status === 'completed' || m.status === 'archived') return false;
      if (m.isRoutine && m.isRoutinePaused) return false;
      return Boolean(m.isRoutine);
    });

    for (const m of activeRoutineMajors) {
      if (existingDungeonIds.has(m.id)) continue;
      existingDungeonIds.add(m.id);
      itemsToAdd.push({
        title: m.name.replace(/^\[Tier\s*\d+\]\s*/i, '').trim(),
        dungeonId: m.id,
        source: 'routine',
      });
    }

    return itemsToAdd;
  }, [allTodos, dateStr, dungeons, majorDungeons, dungeonMap, majorDungeonMap, state, todos]);

  /**
   * An expedition item counts as done when the expedition itself is finished,
   * not merely when the checklist row was ticked — ticking a Tier does not
   * complete it, spending the time does. That rule lives in lib/agendaStats so
   * the stats pages read the same one.
   */
  const completedCount = useMemo(
    () =>
      todos.filter((t) => isAgendaRowDone(t, (id) => dungeonMap.get(id) ?? majorDungeonMap.get(id))).length,
    [todos, dungeonMap, majorDungeonMap]
  );

  const toggleTodo = useCallback(
    (id: string) => {
      patchTodos((prev) => prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
    },
    [patchTodos]
  );

  const removeTodo = useCallback(
    (id: string) => {
      patchTodos((prev) => prev.filter((t) => t.id !== id));
    },
    [patchTodos]
  );

  const addTodo = useCallback(
    (title: string, dungeonId?: string) => {
      const cleanTitle = title.replace(/^\[Tier\s*\d+\]\s*/i, '').trim();
      if (!cleanTitle) return;
      const newTodo: TodayTodo = {
        id: Math.random().toString(36).substr(2, 9),
        title: cleanTitle,
        dungeonId,
        completed: false,
        date: dateStr,
        source: dungeonId ? 'expedition' : 'manual',
      };
      patchTodos((prev) => [...prev, newTodo]);
    },
    [patchTodos, dateStr]
  );

  const importPending = useCallback(() => {
    if (importableTasks.length === 0) return;
    const newTodos: TodayTodo[] = importableTasks.map((item) => ({
      id: Math.random().toString(36).substr(2, 9),
      title: item.title,
      dungeonId: item.dungeonId,
      durationMinutes: item.durationMinutes,
      completed: false,
      date: dateStr,
      source: item.source,
    }));
    patchTodos((prev) => [...prev, ...newTodos]);
  }, [importableTasks, patchTodos, dateStr]);

  /** Splice the reordered subset back into the full list, leaving other days alone. */
  const reorderTodos = useCallback(
    (nextFiltered: TodayTodo[]) => {
      const currentIds = new Set(nextFiltered.map((t) => t.id));
      const merged: TodayTodo[] = [];
      let insertIndex = 0;
      for (const todo of allTodos) {
        if (currentIds.has(todo.id)) {
          if (insertIndex < nextFiltered.length) {
            merged.push(nextFiltered[insertIndex]);
            insertIndex++;
          }
        } else {
          merged.push(todo);
        }
      }
      while (insertIndex < nextFiltered.length) {
        merged.push(nextFiltered[insertIndex]);
        insertIndex++;
      }
      patchTodos(() => merged);
    },
    [allTodos, patchTodos]
  );

  const autoSort = useCallback(() => {
    if (todos.length <= 1) return;
    reorderTodos(sortAgendaTodos(todos, dungeons, majorDungeons, new Date(dateStr)));
  }, [todos, dungeons, majorDungeons, dateStr, reorderTodos]);

  return {
    dateStr,
    todos,
    dungeonMap,
    majorDungeonMap,
    importableTasks,
    completedCount,
    toggleTodo,
    removeTodo,
    addTodo,
    importPending,
    reorderTodos,
    autoSort,
  };
}
