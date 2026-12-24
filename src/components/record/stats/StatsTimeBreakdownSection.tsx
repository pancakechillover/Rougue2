import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  addDays,
  format,
  isSameDay,
  parseISO,
  startOfDay,
  subDays,
} from 'date-fns';
import {
  ArrowRight,
  Calendar,
  Clock,
  Edit3,
  GripVertical,
  Layers,
  Plus,
  Settings2,
  Trash2,
  TrendingUp,
  Wand2,
  Zap,
} from 'lucide-react';
import type { AppState, Dungeon, MajorDungeon, StudySession, Tag } from '../../../types';
import { cn, getDayStartHour, getSettlementDay } from '../../../lib/utils';
import {
  countWorkstationLocationReferences,
  getWorkstationLocations,
  mergeWorkstationLocations,
} from '../../../lib/workstationUtils';
import {
  aggregateTimeBreakdown,
  buildTagLocationHistory,
  DEFAULT_MERGE_GAP_MINS,
  DeskBlock,
  formatDurationPlain,
  formatMinutesHHMM,
  guessUnlocatedBlockLocations,
  MergeGapOption,
  TimeBreakdownRange,
  UNTAGGED_HEX,
  UNTAGGED_ID,
} from '../../../lib/timeBreakdownUtils';
import { TAG_COLOR_STYLES } from '../../../lib/tags';
import { useWorkstation } from '../../../hooks/useWorkstation';
import { DatePicker } from '../../common/DatePicker';
import { DurationText } from '../../common/DurationText';
import { TagBadge } from '../../common/TagBadge';
import { LocationIcon } from '../../workstation/LocationIcon';
import { ManageLocationsModal } from '../../workstation/ManageLocationsModal';
import { TimeBreakdownFilterMenu } from './TimeBreakdownFilterMenu';
import { TimeBreakdownIntervalModal } from './TimeBreakdownIntervalModal';
import { ConfirmModal } from '../../modals/ConfirmModal';
import { IdleBadge, TimeBreakdownRing } from './TimeBreakdownRing';
import { TimeBreakdownTrend } from './TimeBreakdownTrend';
import type { SessionSubsetFilter } from '../DailySessionsModal';

interface StatsTimeBreakdownSectionProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  syncToCloud?: (forceOverwrite?: boolean, specificState?: AppState, syncMethod?: any) => void;
  updateSession?: (id: string, updates: Partial<StudySession>) => void;
  onEditSession?: (session: StudySession) => void;
  onOpenDailySessions?: (dateStr: string) => void;
  onOpenSessionSubset?: (filter: SessionSubsetFilter) => void;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  tags: Tag[];
  dateIndicators?: Record<string, { highlight?: boolean; star?: boolean }>;
  now?: Date;
}

const RANGE_OPTIONS: Array<[TimeBreakdownRange, string]> = [
  ['day', 'Day'],
  ['7d', '7 Days'],
  ['30d', '30 Days'],
  ['all', 'All Time'],
];

export const StatsTimeBreakdownSection: React.FC<StatsTimeBreakdownSectionProps> = ({
  state,
  setState,
  syncToCloud,
  updateSession,
  onEditSession,
  onOpenDailySessions,
  onOpenSessionSubset,
  dungeons,
  majorDungeons,
  tags,
  dateIndicators,
  now: externalNow,
}) => {
  const computeToday = useCallback(() => {
    const baseNow = externalNow || new Date();
    let localNow = baseNow;
    if (state.timezone) {
      try {
        localNow = new Date(baseNow.toLocaleString('en-US', { timeZone: state.timezone }));
      } catch {
        localNow = baseNow;
      }
    }
    return parseISO(getSettlementDay(localNow, state.timeSettings));
  }, [externalNow, state.timeSettings, state.timezone]);

  const [todayDate, setTodayDate] = useState<Date>(computeToday);
  const [liveNow, setLiveNow] = useState<Date>(() => externalNow || new Date());

  useEffect(() => {
    setTodayDate(computeToday());
  }, [computeToday]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTodayDate((prev) => {
        const next = computeToday();
        return isSameDay(prev, next) ? prev : next;
      });
    }, 60_000);
    return () => window.clearInterval(id);
  }, [computeToday]);

  // Keep live active check-in ticking while active
  useEffect(() => {
    if (!state.activeWorkstationSession) return;
    const id = window.setInterval(() => setLiveNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, [state.activeWorkstationSession]);

  const [range, setRange] = useState<TimeBreakdownRange>('day');
  const [anchorDateRaw, setAnchorDateRaw] = useState<Date>(() => todayDate);
  const [dayMode, setDayMode] = useState<'clock' | 'share'>('clock');
  const [weekMode, setWeekMode] = useState<'dial' | 'share'>('dial');
  const [showLocRing, setShowLocRing] = useState(true);
  const [showTagRing, setShowTagRing] = useState(true);
  const [showIdle, setShowIdle] = useState(true);
  const [selectedLocs, setSelectedLocs] = useState<Set<string>>(() => new Set());
  const [selectedTags, setSelectedTags] = useState<Set<string>>(() => new Set());
  const [focusedWeekDay, setFocusedWeekDay] = useState<number | null>(null);

  // Cross-panel hover linkage
  const [hoveredTagId, setHoveredTagId] = useState<string | null>(null);
  const [hoveredLoc, setHoveredLoc] = useState<string | null>(null);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);
  const [hoveredDaySlot, setHoveredDaySlot] = useState<number | null>(null);
  const [externalPinRequest, setExternalPinRequest] = useState<{
    tagId?: string;
    nonce: number;
  } | null>(null);

  // Modals
  const [intervalModal, setIntervalModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    block: DeskBlock | null;
  }>({ open: false, mode: 'add', block: null });
  const [intervalToDelete, setIntervalToDelete] = useState<DeskBlock | null>(null);
  const [manageLocsOpen, setManageLocsOpen] = useState(false);
  const [draggingLoc, setDraggingLoc] = useState<string | null>(null);
  const [dragOverLoc, setDragOverLoc] = useState<string | null>(null);
  const [pendingLocationMerge, setPendingLocationMerge] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [mergeToast, setMergeToast] = useState<string | null>(null);
  const dragEndedAtRef = useRef(0);

  // Follow rollover when sitting on today
  const prevTodayRef = useRef(todayDate);
  useEffect(() => {
    const prev = prevTodayRef.current;
    prevTodayRef.current = todayDate;
    if (isSameDay(prev, todayDate)) return;
    setAnchorDateRaw((curr) => (isSameDay(curr, prev) ? todayDate : curr));
  }, [todayDate]);

  const anchorDate = useMemo(() => startOfDay(anchorDateRaw), [anchorDateRaw]);
  const anchorDateStr = useMemo(() => format(anchorDate, 'yyyy-MM-dd'), [anchorDate]);

  const configuredLocations = useMemo(
    () => getWorkstationLocations(state),
    [state.workstationLocations]
  );

  const mergeGapMins: MergeGapOption =
    state.timeBreakdownMergeGapMins &&
    ([15, 30, 45, 60] as const).includes(state.timeBreakdownMergeGapMins)
      ? state.timeBreakdownMergeGapMins
      : DEFAULT_MERGE_GAP_MINS;

  const { saveInterval, deleteInterval } = useWorkstation({
    state,
    setState,
    syncToCloud,
    defaultLocation: configuredLocations[0] || 'Home',
  });

  const agg = useMemo(
    () =>
      aggregateTimeBreakdown({
        range,
        anchorDate,
        focusedWeekDay: range === '7d' ? focusedWeekDay : null,
        selectedLocs,
        selectedTags,
        mergeGapMins,
        state,
        dungeons,
        majorDungeons,
        tags,
        now: externalNow || liveNow,
      }),
    [
      range,
      anchorDate,
      focusedWeekDay,
      selectedLocs,
      selectedTags,
      mergeGapMins,
      state,
      dungeons,
      majorDungeons,
      tags,
      externalNow,
      liveNow,
    ]
  );

  // Prune any removed locations from selectedLocs
  useEffect(() => {
    if (selectedLocs.size === 0) return;
    const valid = new Set(agg.allKnownLocations);
    let changed = false;
    const next = new Set<string>();
    selectedLocs.forEach((loc) => {
      if (valid.has(loc)) next.add(loc);
      else changed = true;
    });
    if (changed) setSelectedLocs(next);
  }, [agg.allKnownLocations, selectedLocs]);

  // Available tags for the Filter dropdown
  const availableTags = useMemo(() => {
    const list: Array<{ id: string; name: string; tag?: Tag; hex: string }> = tags
      .filter((t) => !t.archived)
      .map((t) => ({
        id: t.id,
        name: t.name,
        tag: t,
        hex: (TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.indigo).hex,
      }));
    if (agg.tagEntries.some((r) => r.tagId === UNTAGGED_ID)) {
      list.push({ id: UNTAGGED_ID, name: 'Untagged', hex: UNTAGGED_HEX });
    }
    return list;
  }, [tags, agg.tagEntries]);

  // Merge workstation log dates into DatePicker indicators
  const mergedDateIndicators = useMemo(() => {
    const map: Record<string, { highlight?: boolean; star?: boolean }> = {
      ...(dateIndicators || {}),
    };
    const logs = state.workstationLogs || {};
    Object.keys(logs).forEach((dKey) => {
      if (logs[dKey] && logs[dKey].length > 0) {
        map[dKey] = { ...(map[dKey] || {}), highlight: true };
      }
    });
    return map;
  }, [dateIndicators, state.workstationLogs]);

  // Date navigator label & step handlers
  const datePickerLabel = useMemo(() => {
    if (range === 'day') {
      return isSameDay(anchorDate, todayDate) ? 'Today' : format(anchorDate, 'MMM dd, yyyy');
    }
    if (range === '7d') {
      return `${format(subDays(anchorDate, 6), 'MMM dd')} – ${format(anchorDate, 'MMM dd')}`;
    }
    if (range === '30d') {
      return `${format(subDays(anchorDate, 29), 'MMM dd')} – ${format(anchorDate, 'MMM dd')}`;
    }
    return 'All Time';
  }, [range, anchorDate, todayDate]);

  const stepDays = range === '30d' ? 30 : range === '7d' ? 7 : 1;

  const commitState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setState((prev) => {
        const next = updater(prev);
        if (syncToCloud) {
          setTimeout(() => syncToCloud(false, next, 'Immediate'), 50);
        }
        return next;
      });
    },
    [setState, syncToCloud]
  );

  // Handlers
  const handleMergeGapChange = useCallback(
    (gap: MergeGapOption) => {
      commitState((prev) => ({ ...prev, timeBreakdownMergeGapMins: gap }));
    },
    [commitState]
  );

  const handleToggleLoc = useCallback(
    (loc: string) => {
      setSelectedLocs((prev) => {
        const all = agg.allKnownLocations;
        // Empty set represents "all selected"
        const current = prev.size === 0 ? new Set(all) : new Set(prev);
        if (current.has(loc)) {
          if (current.size > 1) current.delete(loc);
        } else {
          current.add(loc);
        }
        // Normalize back to empty set when all are selected
        if (all.every((l) => current.has(l))) return new Set();
        return current;
      });
    },
    [agg.allKnownLocations]
  );

  const handleFilterSingleLocation = useCallback(
    (loc: string | null) => {
      if (!loc) {
        setSelectedLocs(new Set());
        return;
      }
      setSelectedLocs((prev) => {
        if (prev.size === 1 && prev.has(loc)) return new Set();
        return new Set([loc]);
      });
    },
    []
  );

  const handleToggleTag = useCallback((tagId: string) => {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(tagId)) next.delete(tagId);
      else next.add(tagId);
      return next;
    });
  }, []);

  const handleChangeSessionLocation = useCallback(
    (sessionId: string, newLoc: string) => {
      if (updateSession) {
        updateSession(sessionId, { location: newLoc });
      } else {
        commitState((prev) => ({
          ...prev,
          history: (prev.history || []).map((s) =>
            s.id === sessionId ? { ...s, location: newLoc } : s
          ),
        }));
      }
      if (selectedLocs.size > 0 && !selectedLocs.has(newLoc)) {
        setSelectedLocs((prev) => new Set([...prev, newLoc]));
      }
    },
    [commitState, selectedLocs, updateSession]
  );

  const handleChangeBlockLocation = useCallback(
    (block: DeskBlock, newLoc: string) => {
      const itemIds = new Set(block.items.map((f) => f.id));
      commitState((prev) => {
        const nextHistory = (prev.history || []).map((s) =>
          itemIds.has(s.id) ? { ...s, location: newLoc } : s
        );
        const allEdits = { ...(prev.timeBreakdownIntervalEdits || {}) };
        if (allEdits[block.dateStr]?.[block.id]) {
          const dayMap = { ...allEdits[block.dateStr] };
          const curEdit = { ...dayMap[block.id] };
          delete curEdit.location;
          if (curEdit.startMin === undefined && curEdit.endMin === undefined) {
            delete dayMap[block.id];
          } else {
            dayMap[block.id] = curEdit;
          }
          if (Object.keys(dayMap).length === 0) delete allEdits[block.dateStr];
          else allEdits[block.dateStr] = dayMap;
        }
        return {
          ...prev,
          history: nextHistory,
          timeBreakdownIntervalEdits: allEdits,
        };
      });
      if (selectedLocs.size > 0 && !selectedLocs.has(newLoc)) {
        setSelectedLocs((prev) => new Set([...prev, newLoc]));
      }
    },
    [commitState, selectedLocs]
  );

  const showMergeToast = useCallback((msg: string) => {
    setMergeToast(msg);
    window.setTimeout(() => {
      setMergeToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const handleLocationRowClick = useCallback(
    (loc: string) => {
      if (Date.now() - dragEndedAtRef.current < 250) return;
      handleFilterSingleLocation(loc);
    },
    [handleFilterSingleLocation]
  );

  const handleLocDragStart = useCallback(
    (e: React.DragEvent<HTMLDivElement>, loc: string) => {
      setDraggingLoc(loc);
      setDragOverLoc(null);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', loc);
    },
    []
  );

  const handleLocDragEnd = useCallback(() => {
    dragEndedAtRef.current = Date.now();
    setDraggingLoc(null);
    setDragOverLoc(null);
  }, []);

  const handleLocDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>, target: string) => {
      if (!draggingLoc || draggingLoc === target) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dragOverLoc !== target) setDragOverLoc(target);
    },
    [draggingLoc, dragOverLoc]
  );

  const handleLocDragLeave = useCallback(
    (e: React.DragEvent<HTMLDivElement>, target: string) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      if (dragOverLoc === target) setDragOverLoc(null);
    },
    [dragOverLoc]
  );

  const handleLocDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>, target: string) => {
      e.preventDefault();
      const source = draggingLoc || e.dataTransfer.getData('text/plain');
      dragEndedAtRef.current = Date.now();
      setDraggingLoc(null);
      setDragOverLoc(null);
      if (!source || source === target) return;
      setPendingLocationMerge({ from: source, to: target });
    },
    [draggingLoc]
  );

  const handleConfirmLocationMerge = useCallback(() => {
    if (!pendingLocationMerge) return;
    const { from, to } = pendingLocationMerge;
    commitState((prev) => mergeWorkstationLocations(prev, from, to).state);
    setSelectedLocs((prev) => {
      if (prev.size === 0 || !prev.has(from)) return prev;
      const next = new Set(prev);
      next.delete(from);
      next.add(to);
      return next;
    });
    setHoveredLoc((cur) => (cur === from ? to : cur));
    setPendingLocationMerge(null);
    showMergeToast(`Merged "${from}" into "${to}"`);
  }, [commitState, pendingLocationMerge, showMergeToast]);

  const pendingMergeImpact = useMemo(
    () =>
      pendingLocationMerge
        ? countWorkstationLocationReferences(state, pendingLocationMerge.from)
        : null,
    [pendingLocationMerge, state]
  );

  const pendingMergeSummary = useMemo(() => {
    if (!pendingMergeImpact) return '';
    const parts: string[] = [];
    if (pendingMergeImpact.sessions > 0) {
      parts.push(
        `${pendingMergeImpact.sessions} focus session${pendingMergeImpact.sessions === 1 ? '' : 's'}`
      );
    }
    if (pendingMergeImpact.intervals > 0) {
      parts.push(
        `${pendingMergeImpact.intervals} check-in interval${pendingMergeImpact.intervals === 1 ? '' : 's'}`
      );
    }
    if (pendingMergeImpact.edits > 0) {
      parts.push(
        `${pendingMergeImpact.edits} interval edit${pendingMergeImpact.edits === 1 ? '' : 's'}`
      );
    }
    if (pendingMergeImpact.activeSession > 0) parts.push('the active check-in');
    if (pendingMergeImpact.lastSession > 0) parts.push('the last used location');
    return parts.join(', ');
  }, [pendingMergeImpact]);

  const handleSaveIntervalModal = useCallback(
    ({
      mode,
      block,
      startMin,
      endMin,
      location,
    }: {
      mode: 'add' | 'edit';
      block: DeskBlock | null;
      startMin: number;
      endMin: number;
      location: string;
    }) => {
      const dayStartHour = getDayStartHour(state.timeSettings);
      const makeDateAtMin = (baseDateStr: string, mins: number) => {
        const d = parseISO(baseDateStr);
        const target = mins < dayStartHour * 60 ? addDays(d, 1) : d;
        target.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
        return target;
      };

      const activeSingleDateStr =
        range === '7d' && focusedWeekDay !== null && agg.dayRows[focusedWeekDay]
          ? agg.dayRows[focusedWeekDay].dateStr
          : anchorDateStr;

      if (mode === 'add') {
        const startDate = makeDateAtMin(activeSingleDateStr, startMin);
        let endDate = makeDateAtMin(activeSingleDateStr, endMin);
        if (endDate <= startDate) endDate = addDays(endDate, 1);
        const durMins = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 60_000));
        saveInterval({
          dateStr: activeSingleDateStr,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          durationMinutes: durMins,
          location,
        });
      } else if (block) {
        if (block.manual) {
          const startDate = makeDateAtMin(block.dateStr, startMin);
          let endDate = makeDateAtMin(block.dateStr, endMin);
          if (endDate <= startDate) endDate = addDays(endDate, 1);
          const durMins = Math.max(
            1,
            Math.round((endDate.getTime() - startDate.getTime()) / 60_000)
          );
          saveInterval({
            dateStr: block.dateStr,
            startTime: startDate.toISOString(),
            endTime: endDate.toISOString(),
            durationMinutes: durMins,
            location,
            note: block.intervalRef?.note,
            editingId: block.id,
          });
          // Sync absorbed sessions whose location matched the previous interval location
          // so renaming a manual interval never splits out ghost auto blocks.
          if (location !== block.loc && block.items.length > 0) {
            const syncIds = new Set(
              block.items
                .filter((f) => !f.session.location?.trim() || f.session.location.trim() === block.loc)
                .map((f) => f.id)
            );
            if (syncIds.size > 0) {
              commitState((prev) => ({
                ...prev,
                history: (prev.history || []).map((s) =>
                  syncIds.has(s.id) ? { ...s, location } : s
                ),
              }));
            }
          }
        } else {
          // Persist auto-block edits: sync location changes directly back to underlying sessions
          // so edits survive mergeGap changes or deleting the first session.
          const itemIds = new Set(block.items.map((f) => f.id));
          const locChanged = location !== block.loc;
          const timeChanged = startMin !== block.autoS || endMin !== block.autoE;
          const targetEditId =
            block.unlocated && block.items[0] ? `auto-${block.items[0].id}` : block.id;

          commitState((prev) => {
            const nextHistory = locChanged
              ? (prev.history || []).map((s) => (itemIds.has(s.id) ? { ...s, location } : s))
              : prev.history;

            const allEdits = { ...(prev.timeBreakdownIntervalEdits || {}) };
            const dayMap = { ...(allEdits[block.dateStr] || {}) };
            if (timeChanged) {
              dayMap[targetEditId] = { startMin, endMin };
              allEdits[block.dateStr] = dayMap;
            } else if (dayMap[targetEditId]) {
              delete dayMap[targetEditId];
              if (Object.keys(dayMap).length === 0) delete allEdits[block.dateStr];
              else allEdits[block.dateStr] = dayMap;
            }
            return {
              ...prev,
              history: nextHistory,
              timeBreakdownIntervalEdits: allEdits,
            };
          });
        }
      }

      // Ensure the saved location isn't hidden by an active subset filter
      if (selectedLocs.size > 0 && !selectedLocs.has(location)) {
        setSelectedLocs((prev) => new Set([...prev, location]));
      }
      setIntervalModal({ open: false, mode: 'add', block: null });
    },
    [agg.dayRows, anchorDateStr, commitState, focusedWeekDay, range, saveInterval, selectedLocs, state.timeSettings]
  );

  const handleResetToAuto = useCallback(
    (block: DeskBlock) => {
      commitState((prev) => {
        const allEdits = { ...(prev.timeBreakdownIntervalEdits || {}) };
        const dayMap = { ...(allEdits[block.dateStr] || {}) };
        delete dayMap[block.id];
        if (Object.keys(dayMap).length === 0) delete allEdits[block.dateStr];
        else allEdits[block.dateStr] = dayMap;
        return { ...prev, timeBreakdownIntervalEdits: allEdits };
      });
      setIntervalModal({ open: false, mode: 'add', block: null });
    },
    [commitState]
  );

  const handleDeleteManual = useCallback(
    (block: DeskBlock) => {
      deleteInterval(block.dateStr, block.id);
      setIntervalModal({ open: false, mode: 'add', block: null });
    },
    [deleteInterval]
  );

  const handleConfirmDeleteInterval = useCallback(() => {
    if (!intervalToDelete) return;
    if (intervalToDelete.manual) {
      deleteInterval(intervalToDelete.dateStr, intervalToDelete.id);
    } else {
      // Auto intervals are derived from focus sessions. Hide the block instead of
      // deleting history, so the sessions still count everywhere else.
      commitState((prev) => {
        const allEdits = { ...(prev.timeBreakdownIntervalEdits || {}) };
        const dayMap = { ...(allEdits[intervalToDelete.dateStr] || {}) };
        dayMap[intervalToDelete.id] = {
          ...(dayMap[intervalToDelete.id] || {}),
          hidden: true,
        };
        allEdits[intervalToDelete.dateStr] = dayMap;
        return { ...prev, timeBreakdownIntervalEdits: allEdits };
      });
    }
    setIntervalToDelete(null);
  }, [commitState, deleteInterval, intervalToDelete]);

  const allDayFocusItems = useMemo(
    () => agg.dayBlocks.flatMap((b) => b.items),
    [agg.dayBlocks]
  );

  const modalTargetDateStr = useMemo(() => {
    if (intervalModal.mode === 'edit' && intervalModal.block) {
      return intervalModal.block.dateStr;
    }
    if (range === '7d' && focusedWeekDay !== null && agg.dayRows[focusedWeekDay]) {
      return agg.dayRows[focusedWeekDay].dateStr;
    }
    return anchorDateStr;
  }, [agg.dayRows, anchorDateStr, focusedWeekDay, intervalModal.block, intervalModal.mode, range]);

  const modalDateLabel = useMemo(() => {
    const parsed = parseISO(modalTargetDateStr);
    return !Number.isNaN(parsed.getTime()) ? format(parsed, 'EEE, MMM dd, yyyy') : datePickerLabel;
  }, [datePickerLabel, modalTargetDateStr]);

  const modalDayFocusItems = useMemo(() => {
    const row = agg.dayRows.find((r) => r.dateStr === modalTargetDateStr);
    if (row) return row.blocks.flatMap((b) => b.items);
    return allDayFocusItems;
  }, [agg.dayRows, allDayFocusItems, modalTargetDateStr]);

  // Auto location fill: learn "this tag usually happens at that place" from history,
  // then fill the visible day's blocks that carry no location at all. Blocks whose
  // tags have never been logged with a location stay untouched (grey band stays).
  const tagLocationHistory = useMemo(
    () => buildTagLocationHistory(state.history || [], dungeons, majorDungeons),
    [state.history, dungeons, majorDungeons]
  );

  const autoLocGuesses = useMemo(
    () => guessUnlocatedBlockLocations(agg.dayBlocks, tagLocationHistory),
    [agg.dayBlocks, tagLocationHistory]
  );

  const handleAutoFillLocations = useCallback(() => {
    const { guesses } = autoLocGuesses;
    if (guesses.length === 0) return;
    const byBlock = new Map(guesses.map((g) => [g.blockId, g.loc]));
    const assign = new Map<string, string>();
    agg.dayBlocks.forEach((b) => {
      const loc = byBlock.get(b.id);
      if (!loc) return;
      b.items.forEach((f) => assign.set(f.id, loc));
    });
    if (assign.size === 0) return;
    commitState((prev) => ({
      ...prev,
      history: (prev.history || []).map((s) =>
        assign.has(s.id) ? { ...s, location: assign.get(s.id) } : s
      ),
    }));
    // A freshly filled location must not be hidden by an active location filter.
    if (selectedLocs.size > 0) {
      const filled = new Set(guesses.map((g) => g.loc));
      setSelectedLocs((prev) => {
        const next = new Set(prev);
        filled.forEach((loc) => next.add(loc));
        return next;
      });
    }
  }, [agg.dayBlocks, autoLocGuesses, commitState, selectedLocs]);

  const barTotal = showIdle ? agg.presence : agg.focus;

  return (
    <section
      id="time-breakdown-section"
      className="bg-slate-900 p-4 sm:p-6 rounded-3xl border border-slate-800 flex flex-col space-y-6 transition-all"
    >
      {/* Header Row (matches Daily / Weekly / Routine / Heatmap cards) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800/50 pb-4">
        <div className="flex items-center gap-2">
          <Clock className="text-indigo-400 shrink-0" size={20} />
          <h3 className="text-lg font-bold text-slate-100 uppercase tracking-widest">
            Time Breakdown
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-between lg:justify-end">
          {/* Range Segmented Control (matches Routine / Heatmap) */}
          <div className="flex bg-slate-800/50 p-1 rounded-lg w-full sm:w-auto overflow-x-auto">
            {RANGE_OPTIONS.map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setRange(val);
                  if (val !== '7d') setFocusedWeekDay(null);
                }}
                className={cn(
                  'flex-1 sm:flex-none px-3 py-1.5 sm:py-1 text-xs font-bold rounded-md transition-all whitespace-nowrap cursor-pointer',
                  range === val
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            {/* Compact Icon Filter Trigger (matches ChartLayerFilterDropdown in Daily / Weekly) */}
            <TimeBreakdownFilterMenu
              range={range}
              dayMode={dayMode}
              onDayModeChange={setDayMode}
              weekMode={weekMode}
              onWeekModeChange={(m) => {
                setWeekMode(m);
                if (m !== 'dial') setFocusedWeekDay(null);
              }}
              showLocRing={showLocRing}
              showTagRing={showTagRing}
              showIdle={showIdle}
              onRingLayersChange={(next) => {
                if (next.showLocRing !== undefined) setShowLocRing(next.showLocRing);
                if (next.showTagRing !== undefined) setShowTagRing(next.showTagRing);
                if (next.showIdle !== undefined) setShowIdle(next.showIdle);
              }}
              allLocations={agg.allKnownLocations}
              selectedLocs={selectedLocs}
              onToggleLoc={handleToggleLoc}
              onResetLocs={() => setSelectedLocs(new Set())}
              onOpenManageLocations={() => setManageLocsOpen(true)}
              customIcons={state.workstationLocationIcons}
              mergeGapMins={mergeGapMins}
              onMergeGapChange={handleMergeGapChange}
              availableTags={availableTags}
              selectedTags={selectedTags}
              onToggleTag={handleToggleTag}
              onResetTags={() => setSelectedTags(new Set())}
            />

            {/* Date Navigator (matches Daily / Weekly / Heatmap) */}
            {range === 'all' ? (
              <div className="flex-1 sm:flex-none flex items-center justify-center bg-slate-800/50 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-400 whitespace-nowrap">
                All Time
              </div>
            ) : (
              <div className="flex-1 sm:flex-none flex items-center justify-center gap-1 bg-slate-800/50 rounded-lg p-0.5 sm:p-1">
                <DatePicker
                  value={anchorDateStr}
                  onChange={(dStr) => {
                    if (!dStr) return;
                    setAnchorDateRaw(parseISO(dStr));
                    setFocusedWeekDay(null);
                  }}
                  maxDate={format(todayDate, 'yyyy-MM-dd')}
                  indicators={mergedDateIndicators}
                  timeSettings={state.timeSettings}
                  className="text-[10px] sm:text-xs font-bold text-slate-300 min-w-[100px] sm:min-w-[116px] text-center hover:text-indigo-400 transition-colors inline-block whitespace-nowrap cursor-pointer"
                  nav={{
                    size: 'sm',
                    onPrev: () => {
                      setAnchorDateRaw((d) => subDays(d, stepDays));
                      setFocusedWeekDay(null);
                    },
                    onNext: () => {
                      setAnchorDateRaw((d) => {
                        const next = addDays(d, stepDays);
                        return next > todayDate ? todayDate : next;
                      });
                      setFocusedWeekDay(null);
                    },
                    nextDisabled: isSameDay(anchorDate, todayDate) || anchorDate > todayDate,
                    onToday: () => {
                      setAnchorDateRaw(todayDate);
                      setFocusedWeekDay(null);
                    },
                  }}
                >
                  {range === 'day' ? (
                    <div className="flex items-center justify-center gap-1.5 px-2 py-0.5 hover:bg-slate-700/60 rounded transition-colors text-slate-100 font-bold">
                      <Calendar size={13} className="text-indigo-400 shrink-0" />
                      <span>{datePickerLabel}</span>
                    </div>
                  ) : (
                    <span className="px-1.5 py-0.5 inline-block">{datePickerLabel}</span>
                  )}
                </DatePicker>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 Overview Cards (matches StatsOverviewCards in Daily / Weekly) */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
        <VitalCard
          label="On Desk"
          colorClass="text-amber-400"
          icon={<Clock size={14} className="w-3 h-3 sm:w-4 sm:h-4 shrink-0 hidden sm:block" />}
          value={<DurationText minutes={agg.presence} digitClassName="font-black" />}
        />
        <VitalCard
          label="Focus"
          colorClass="text-emerald-400"
          icon={<TrendingUp size={14} className="w-3 h-3 sm:w-4 sm:h-4 shrink-0 hidden sm:block" />}
          value={<DurationText minutes={agg.focus} digitClassName="font-black" />}
        />
        <VitalCard
          label="Conversion"
          colorClass="text-indigo-400"
          icon={<ArrowRight size={14} className="w-3 h-3 sm:w-4 sm:h-4 shrink-0 hidden sm:block" />}
          value={
            <>
              {agg.conv}
              <span className="font-medium opacity-70 text-[0.78em] ml-[1px]">%</span>
            </>
          }
        />
        <VitalCard
          label="Distracted"
          colorClass="text-rose-400"
          icon={<Zap size={14} className="w-3 h-3 sm:w-4 sm:h-4 shrink-0 hidden sm:block" />}
          value={
            <>
              {agg.distPerHour.toFixed(1)}
              <span className="text-[8px] sm:text-xs opacity-80 font-mono ml-[1px]">/h</span>
            </>
          }
        />
      </div>

      {/* Main 2-Column Locked-Height Panel (zero layout jitter across ranges & 1/7th extraction) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch lg:h-[508px]">
        {/* Left: Interactive Dual Ring */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center relative lg:h-full">
          <TimeBreakdownRing
            agg={agg}
            range={range}
            dayMode={dayMode}
            weekMode={weekMode}
            showLocRing={showLocRing}
            showTagRing={showTagRing}
            showIdle={showIdle}
            focusedWeekDay={focusedWeekDay}
            hoveredDaySlot={hoveredDaySlot}
            hoveredTagId={hoveredTagId}
            hoveredLoc={hoveredLoc}
            hoveredBlockId={hoveredBlockId}
            selectedLocs={selectedLocs}
            allLocations={agg.allKnownLocations}
            tags={tags}
            customIcons={state.workstationLocationIcons}
            externalPinRequest={externalPinRequest}
            onHoverDaySlot={setHoveredDaySlot}
            onSelectWeekDay={(idx) => setFocusedWeekDay(idx)}
            onJumpToDay={(dateStr) => {
              setAnchorDateRaw(parseISO(dateStr));
              setFocusedWeekDay(null);
              setRange('day');
            }}
            onEditBlock={(blk) => setIntervalModal({ open: true, mode: 'edit', block: blk })}
            onEditSession={onEditSession}
            onOpenDailySessions={onOpenDailySessions}
            onOpenSessionSubset={onOpenSessionSubset}
            onChangeSessionLocation={handleChangeSessionLocation}
            onChangeBlockLocation={handleChangeBlockLocation}
            onFilterSingleLocation={handleFilterSingleLocation}
          />
        </div>

        {/* Right: Plan D By Tag + Contextual Bottom List */}
        <div className="lg:col-span-5 flex flex-col gap-3 min-h-0 lg:h-full">
          {/* Top: By Tag (Plan D: 100% segmented bar + compact single-row list) */}
          <div className="flex flex-col gap-2 min-h-0 lg:flex-1">
            <div className="flex items-center justify-between h-5 shrink-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                By Tag ({agg.tagEntries.length})
              </span>
            </div>

            {/* 100% Full-Width Segmented Share Bar (zero empty gray progress track) */}
            <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-[1.5px] shrink-0 bg-slate-800/50">
              {barTotal > 0 && (
                <>
                  {agg.tagEntries.map((r) => (
                    <div
                      key={r.tagId}
                      title={`${r.name}: ${formatDurationPlain(r.mins)} (${r.pctFocus.toFixed(1)}%)`}
                      onMouseEnter={() => setHoveredTagId(r.tagId)}
                      onMouseLeave={() => setHoveredTagId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setExternalPinRequest({ tagId: r.tagId, nonce: Date.now() });
                      }}
                      className="h-full cursor-pointer transition-all duration-200 first:rounded-l-full last:rounded-r-full hover:brightness-110"
                      style={{
                        width: `${((r.mins / barTotal) * 100).toFixed(3)}%`,
                        backgroundColor: r.hex,
                        opacity: hoveredTagId && hoveredTagId !== r.tagId ? 0.35 : 1,
                      }}
                    />
                  ))}
                  {showIdle && agg.idle > 0 && (
                    <div
                      title={`Idle: ${formatDurationPlain(agg.idle)} (${((agg.idle / agg.presence) * 100).toFixed(1)}% of desk)`}
                      onMouseEnter={() => setHoveredTagId('Idle')}
                      onMouseLeave={() => setHoveredTagId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setExternalPinRequest({ tagId: 'Idle', nonce: Date.now() });
                      }}
                      className="h-full tb-hatch cursor-pointer transition-all duration-200 last:rounded-r-full"
                      style={{
                        width: `${((agg.idle / barTotal) * 100).toFixed(3)}%`,
                        opacity: hoveredTagId && hoveredTagId !== 'Idle' ? 0.35 : 1,
                      }}
                    />
                  )}
                </>
              )}
            </div>

            {/* Compact Single-Line Tag Ranking Rows */}
            <div className="space-y-1.5 max-h-[214px] lg:flex-1 lg:min-h-0 overflow-y-auto pr-1 custom-scrollbar scrollbar-stable">
              {agg.tagEntries.map((r) => (
                <div
                  key={r.tagId}
                  onMouseEnter={() => setHoveredTagId(r.tagId)}
                  onMouseLeave={() => setHoveredTagId(null)}
                  onClick={() => setExternalPinRequest({ tagId: r.tagId, nonce: Date.now() })}
                  className="px-3 py-2 rounded-xl bg-slate-950/40 hover:bg-slate-800/60 border border-slate-800/60 hover:border-slate-700/70 transition-all cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {r.tag ? (
                      <TagBadge tag={r.tag} size="xs" />
                    ) : (
                      <span className="inline-flex items-center gap-1 border border-slate-700/60 bg-slate-800/60 text-slate-300 font-bold leading-none h-5 px-1.5 rounded text-[10px] shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                        <span>Untagged</span>
                      </span>
                    )}
                    <span className="text-[10px] font-mono font-bold text-slate-500 shrink-0">
                      ({r.pctFocus.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 sm:gap-3 text-xs font-mono shrink-0">
                    <span className="flex items-center gap-1 text-slate-400" title="Sessions">
                      <Layers size={11} className="text-amber-400/80" />
                      <span>{r.sessions}</span>
                    </span>
                    <span className="flex items-center gap-1 text-slate-400" title="Distractions/h">
                      <Zap size={11} className="text-rose-400/80" />
                      <span>{r.dph.toFixed(1)}/h</span>
                    </span>
                    <span className="font-bold text-slate-200 min-w-[52px] text-right">
                      <DurationText minutes={r.mins} />
                    </span>
                  </div>
                </div>
              ))}

              {showIdle && agg.idle > 0 && (
                <div
                  onMouseEnter={() => setHoveredTagId('Idle')}
                  onMouseLeave={() => setHoveredTagId(null)}
                  onClick={() => setExternalPinRequest({ tagId: 'Idle', nonce: Date.now() })}
                  className="px-3 py-2 rounded-xl bg-slate-950/30 hover:bg-slate-800/50 border border-dashed border-slate-800/80 transition-all cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <IdleBadge />
                    <span className="text-[10px] font-mono font-bold text-slate-500 shrink-0">
                      ({agg.presence ? ((agg.idle / agg.presence) * 100).toFixed(1) : '0.0'}% of desk)
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono shrink-0">
                    <span className="text-[10px] text-slate-500 hidden sm:inline">
                      on desk, idle
                    </span>
                    <span className="font-bold text-slate-200 min-w-[52px] text-right">
                      <DurationText minutes={agg.idle} />
                    </span>
                  </div>
                </div>
              )}

              {agg.tagEntries.length === 0 && !(showIdle && agg.idle > 0) && (
                <p className="text-xs text-slate-500 italic pr-1 py-6 text-center">
                  No focus sessions in this selection.
                </p>
              )}
            </div>
          </div>

          {/* Bottom Contextual Card: Desk Intervals (Day / focused 7-Day) OR By Location (Multi-Day) */}
          {range === 'day' || (range === '7d' && focusedWeekDay !== null) ? (() => {
            const locatedDayBlocks = agg.dayBlocks.filter((b) => !b.unlocated && Boolean(b.loc));
            return (
            <div className="pt-3 border-t border-slate-800/50 flex flex-col gap-2 shrink-0">
              <div className="flex items-center justify-between gap-2 h-5 shrink-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                  Desk Intervals ({locatedDayBlocks.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIntervalModal({ open: true, mode: 'add', block: null })}
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-400 inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus size={10} />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setManageLocsOpen(true)}
                    title="Manage custom locations"
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-800/50 hover:bg-slate-700 text-slate-400 hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Settings2 size={10} />
                    <span>Locations</span>
                  </button>
                  {autoLocGuesses.guesses.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAutoFillLocations}
                      title="Fill missing locations from each tag's history"
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-400 inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Wand2 size={10} />
                      <span>Auto ({autoLocGuesses.guesses.length})</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2 max-h-[184px] lg:h-[184px] overflow-y-auto pr-1 custom-scrollbar scrollbar-stable">
                {locatedDayBlocks.length === 0 ? (
                  <p className="text-xs text-slate-500 italic pr-1 py-6 text-center">
                    No desk intervals recorded for this day.
                  </p>
                ) : (
                  locatedDayBlocks.map((b, i) => {
                    const badgeTxt = b.isLive
                      ? 'live'
                      : b.manual
                        ? 'manual'
                        : b.edited
                          ? 'edited'
                          : 'auto';
                    const badgeStyle = b.isLive
                      ? { backgroundColor: '#6366f124', color: '#818cf8' }
                      : b.manual
                        ? { backgroundColor: '#14b8a624', color: '#14b8a6' }
                        : b.edited
                          ? { backgroundColor: '#fbbf2424', color: '#f59e0b' }
                          : { backgroundColor: '#6366f124', color: '#818cf8' };
                    // Unique tags inside block (avoid duplicating identical badges excessively)
                    const uniqueTags = Array.from(
                      new Map(b.items.map((f) => [f.tagId, f])).values()
                    );

                    return (
                      <div
                        key={b.id}
                        onMouseEnter={() => setHoveredBlockId(b.id)}
                        onMouseLeave={() => setHoveredBlockId(null)}
                        onClick={() => {
                          if (!b.isLive) {
                            setIntervalModal({ open: true, mode: 'edit', block: b });
                          }
                        }}
                        className="p-2.5 sm:p-3 rounded-xl bg-slate-950/40 hover:bg-slate-800/60 border border-slate-800/60 hover:border-slate-700/70 transition-all flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-slate-800/60 flex items-center justify-center font-mono text-[11px] font-bold text-indigo-400 shrink-0">
                            #{i + 1}
                          </span>
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-mono font-black text-slate-100">
                                {formatMinutesHHMM(b.s)} – {formatMinutesHHMM(b.e)}
                              </span>
                              <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-slate-800/60 text-indigo-400">
                                <DurationText minutes={b.duration} />
                              </span>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-800/60 text-slate-200 inline-flex items-center gap-1">
                                <LocationIcon
                                  locName={b.loc}
                                  customIcons={state.workstationLocationIcons}
                                  size={11}
                                />
                                <span>{b.loc}</span>
                              </span>
                              <span
                                style={badgeStyle}
                                className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full leading-none"
                              >
                                {badgeTxt}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {uniqueTags.length > 0 ? (
                                uniqueTags.map((f) =>
                                  f.tag ? (
                                    <TagBadge key={f.tagId} tag={f.tag} size="xs" />
                                  ) : (
                                    <span
                                      key={f.tagId}
                                      className="inline-flex items-center border border-slate-700/60 bg-slate-800/60 text-slate-400 font-bold h-5 px-1.5 rounded text-[10px]"
                                    >
                                      Untagged
                                    </span>
                                  )
                                )
                              ) : (
                                <IdleBadge />
                              )}
                              <span className="text-[10px] font-mono text-slate-500 ml-0.5">
                                conv {b.conv}%
                                {b.idleMins > 0 ? ` · idle ${formatDurationPlain(b.idleMins)}` : ''}
                              </span>
                            </div>
                          </div>
                        </div>

                        {!b.isLive && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIntervalModal({ open: true, mode: 'edit', block: b });
                              }}
                              title="Edit location & time window"
                              className="p-1.5 rounded-lg bg-slate-800/50 hover:bg-slate-700 text-slate-400 hover:text-indigo-400 cursor-pointer shrink-0 transition-colors"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIntervalToDelete(b);
                              }}
                              title={b.manual ? 'Delete interval' : 'Remove interval from Time Breakdown'}
                              className="p-1.5 rounded-lg bg-slate-800/50 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0 transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            );
          })() : (
            <div className="pt-3 border-t border-slate-800/50 flex flex-col gap-2 shrink-0">
              <div className="flex items-center justify-between gap-2 h-5 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 whitespace-nowrap">
                    By Location ({agg.locList.length})
                  </span>
                  {agg.locList.length > 1 && (
                    <span className="text-[9px] font-mono text-slate-500 truncate hidden sm:inline">
                      Drag onto another to merge
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setManageLocsOpen(true)}
                  title="Manage custom locations"
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-800/50 hover:bg-slate-700 text-slate-400 hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                >
                  <Settings2 size={10} />
                  <span>Manage ({configuredLocations.length})</span>
                </button>
              </div>

              <div className="space-y-2 max-h-[184px] lg:h-[184px] overflow-y-auto pr-1 custom-scrollbar scrollbar-stable">
                {agg.locList.length === 0 ? (
                  <p className="text-xs text-slate-500 italic pr-1 py-6 text-center">
                    No location activity in this range.
                  </p>
                ) : (
                  agg.locList.map((L) => {
                    const canMerge = agg.locList.length > 1;
                    const isDragging = draggingLoc === L.loc;
                    const isDropTarget = Boolean(
                      draggingLoc && draggingLoc !== L.loc && dragOverLoc === L.loc
                    );
                    return (
                      <div
                        key={L.loc}
                        data-location-row={L.loc}
                        draggable={canMerge}
                        onDragStart={(e) => {
                          if (!canMerge) return;
                          handleLocDragStart(e, L.loc);
                        }}
                        onDragEnd={handleLocDragEnd}
                        onDragOver={(e) => handleLocDragOver(e, L.loc)}
                        onDragLeave={(e) => handleLocDragLeave(e, L.loc)}
                        onDrop={(e) => handleLocDrop(e, L.loc)}
                        onMouseEnter={() => setHoveredLoc(L.loc)}
                        onMouseLeave={() => {
                          setHoveredLoc(null);
                          if (dragOverLoc === L.loc) setDragOverLoc(null);
                        }}
                        onClick={() => handleLocationRowClick(L.loc)}
                        className={cn(
                          'group p-2.5 rounded-xl bg-slate-950/40 hover:bg-slate-800/60 border border-slate-800/60 hover:border-slate-700/70 transition-all flex items-center gap-2.5',
                          canMerge ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                          isDragging && 'opacity-40',
                          isDropTarget &&
                            'border-indigo-400/80 bg-indigo-500/10 ring-1 ring-indigo-400/40 hover:bg-indigo-500/15'
                        )}
                      >
                        <span
                          className={cn(
                            'shrink-0 transition-colors',
                            canMerge
                              ? 'text-slate-600 group-hover:text-slate-400 cursor-grab active:cursor-grabbing'
                              : 'text-slate-700 opacity-40'
                          )}
                          title={
                            canMerge ? 'Drag onto another location to merge' : undefined
                          }
                        >
                          <GripVertical size={13} />
                        </span>
                        <span className="w-24 shrink-0 text-xs font-bold text-slate-200 truncate flex items-center gap-1.5">
                          <LocationIcon
                            locName={L.loc}
                            customIcons={state.workstationLocationIcons}
                            size={13}
                          />
                          <span className="truncate">{L.loc}</span>
                        </span>
                        {isDropTarget && (
                          <span className="shrink-0 text-[9px] font-black uppercase tracking-wider text-indigo-300">
                            Merge here
                          </span>
                        )}
                        <div className="flex-1 h-2 rounded-full bg-slate-800/60 overflow-hidden flex min-w-[36px]">
                          <div
                            className="h-full transition-all duration-300"
                            style={{ width: `${L.conv}%`, backgroundColor: L.hex }}
                          />
                          {showIdle && L.conv < 100 && (
                            <div className="h-full tb-hatch" style={{ width: `${100 - L.conv}%` }} />
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
                          <span
                            title="Location conversion"
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-800/60 text-indigo-400"
                          >
                            {L.conv}%
                          </span>
                          <span className="text-slate-200 font-bold min-w-[46px] text-right">
                            <DurationText minutes={L.presence} />
                          </span>
                          <span className="text-[10px] text-slate-500 w-8 text-right hidden xl:inline">
                            ({Math.round(L.share)}%)
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Daily Trend Stacked Bar Chart (7d / 30d only) */}
      <TimeBreakdownTrend
        range={range}
        weekMode={weekMode}
        rows={agg.dayRows}
        tags={tags}
        showIdle={showIdle}
        hoveredTagId={hoveredTagId}
        focusedWeekDay={focusedWeekDay}
        onHoverDaySlot={setHoveredDaySlot}
        onSelectWeekDay={(idx) => setFocusedWeekDay((prev) => (prev === idx ? null : idx))}
        onJumpToDay={(dateStr) => {
          setAnchorDateRaw(parseISO(dateStr));
          setFocusedWeekDay(null);
          setRange('day');
        }}
      />

      {/* Interval Edit / Add Modal */}
      <TimeBreakdownIntervalModal
        isOpen={intervalModal.open}
        mode={intervalModal.mode}
        dateLabel={modalDateLabel}
        dayStartHour={getDayStartHour(state.timeSettings)}
        block={intervalModal.block}
        allDayFocusItems={modalDayFocusItems}
        locations={configuredLocations}
        customIcons={state.workstationLocationIcons}
        onClose={() => setIntervalModal({ open: false, mode: 'add', block: null })}
        onSave={handleSaveIntervalModal}
        onResetToAuto={handleResetToAuto}
        onDeleteManual={handleDeleteManual}
        onEditSession={onEditSession}
        onOpenManageLocations={() => setManageLocsOpen(true)}
      />

      <ConfirmModal
        isOpen={Boolean(intervalToDelete)}
        onClose={() => setIntervalToDelete(null)}
        onConfirm={handleConfirmDeleteInterval}
        title={intervalToDelete?.manual ? 'Delete Desk Interval?' : 'Remove Desk Interval?'}
        message={
          intervalToDelete ? (
            <>
              <span className="font-mono font-bold text-slate-200">
                {formatMinutesHHMM(intervalToDelete.s)} – {formatMinutesHHMM(intervalToDelete.e)}
              </span>
              {' · '}
              {intervalToDelete.loc}
              <br />
              {intervalToDelete.manual
                ? 'This deletes the manual workstation interval. Focus sessions inside it return to the automatic view.'
                : 'This removes the interval from the Time Breakdown. The focus sessions inside stay in your history and other views.'}
            </>
          ) : (
            ''
          )
        }
        confirmText={intervalToDelete?.manual ? 'Delete' : 'Remove'}
        type="danger"
      />

      <ConfirmModal
        isOpen={Boolean(pendingLocationMerge)}
        onClose={() => setPendingLocationMerge(null)}
        onConfirm={handleConfirmLocationMerge}
        title="Merge Locations?"
        confirmText="Merge"
        type="warning"
        message={
          pendingLocationMerge ? (
            <>
              <span className="font-bold text-slate-200">
                {pendingLocationMerge.from} → {pendingLocationMerge.to}
              </span>
              <br />
              {pendingMergeSummary
                ? `Rewrites ${pendingMergeSummary} to "${pendingLocationMerge.to}" and removes "${pendingLocationMerge.from}" from your locations.`
                : `No records reference "${pendingLocationMerge.from}". It will be removed from your locations.`}
            </>
          ) : (
            ''
          )
        }
      />

      {/* Manage Locations Modal */}
      <ManageLocationsModal
        isOpen={manageLocsOpen}
        onClose={() => setManageLocsOpen(false)}
        state={state}
        setState={setState}
        syncToCloud={syncToCloud}
      />

      {mergeToast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-4 right-4 z-[9999] px-3.5 py-2 rounded-xl bg-slate-900 border border-indigo-500/45 text-xs font-bold ld-indigo shadow-2xl pointer-events-none">
            {mergeToast}
          </div>,
          document.body
        )}
    </section>
  );
};

const VitalCard: React.FC<{
  label: string;
  colorClass: string;
  icon: React.ReactNode;
  value: React.ReactNode;
}> = ({ label, colorClass, icon, value }) => (
  <div className="bg-slate-950/40 border border-slate-800/60 rounded-2xl p-1.5 sm:p-3 flex flex-col items-center justify-center text-center min-w-0">
    <span className="text-[8px] sm:text-[9px] font-black text-slate-500 uppercase tracking-wider sm:tracking-widest mb-1 sm:mb-1.5 line-clamp-1 w-full truncate">
      {label}
    </span>
    <div className={cn('flex items-center justify-center gap-1 sm:gap-1.5 h-5 sm:h-7 min-w-0', colorClass)}>
      {icon}
      <span className="text-[10px] sm:text-lg font-black font-mono leading-none truncate">{value}</span>
    </div>
  </div>
);
