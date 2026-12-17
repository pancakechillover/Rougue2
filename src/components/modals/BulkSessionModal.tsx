import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Trash2,
  Clock,
  Target,
  Sparkles,
  CheckCircle2,
  Layers,
  CheckSquare,
  Square,
  Search,
  Copy,
  Check,
  Brain,
  Wind,
  Zap,
  Sliders,
  ChevronDown,
  RotateCcw,
  PencilLine,
  Download,
  Edit2,
  Coins,
  Calendar,
  FileText,
  MapPin,
  Upload,
  ClipboardPaste,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { format, parseISO } from 'date-fns';
import {
  cn,
  getSessionStartTime,
  getSessionEndTime,
  getSessionEffectiveMinutes,
  getSessionSettlementDate,
  getSettlementStart,
} from '../../lib/utils';
import { DEFAULT_WORKSTATION_LOCATIONS } from '../../lib/workstationUtils';
import { LocationIcon } from '../workstation/LocationIcon';
import {
  buildSeriesSchedule,
  shiftSessionByMinutes,
  type BulkCreateEntry,
  type BulkCreatePayload,
  type BulkSeriesMode,
  type BulkCountMode,
} from '../../lib/bulkSessions';
import { buildNotePrefix, formatNoteTime } from '../../lib/sessionJournalSync';
import {
  IMPORT_COLUMN_SPEC,
  IMPORT_FIELDS,
  buildImportEntry,
  buildImportTemplate,
  buildTimeLogTemplate,
  formatImportMinutes,
  formatImportSpan,
  isMapEmpty,
  parseSessionImport,
  type ColumnMap,
  type ImportRow,
} from '../../lib/sessionImport';
import { StudySession, Dungeon, MajorDungeon, TimeSettings, Tag } from '../../types';
import { DatePicker } from '../common/DatePicker';
import { TimePicker } from '../common/TimePicker';
import { SpinnerInput } from '../common/SpinnerInput';
import { resolveMatchingDungeonIds } from '../../lib/recentSessionsFilter';
import { ExpeditionSelect } from '../common/ExpeditionSelect';
import { DurationText } from '../common/DurationText';
import { ConfirmModal } from './ConfirmModal';

interface BulkSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBulkCreate: (data: BulkCreatePayload) => void;
  onBulkDelete: (data: {
    startTime?: string;
    endTime?: string;
    sessionIds?: string[];
  }) => void;
  onBulkUpdate?: (
    sessionIds: string[],
    updates: Partial<StudySession> | ((session: StudySession) => Partial<StudySession>)
  ) => void;
  onEditSession?: (session: StudySession) => void;
  dungeons: Dungeon[];
  majorDungeons?: MajorDungeon[];
  history?: StudySession[];
  timeSettings?: TimeSettings;
  locations?: string[];
  locationIcons?: Record<string, string>;
  tags?: Tag[];
}

type TabType = 'backfill' | 'import' | 'manage';
type BackfillMode = 'single' | 'series';
type PresetType = 'pomo' | 'deep' | 'ultra' | 'custom';
type ManageDatePreset = 'today' | '7days' | '30days' | 'all' | 'custom';
type ShiftUnit = 'minutes' | 'hours' | 'days';

function formatSessionSpan(session: StudySession): string {
  const start = new Date(getSessionStartTime(session));
  const end = new Date(getSessionEndTime(session));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    const fallback = getSessionEndTime(session);
    return fallback ? format(parseISO(fallback), 'MM/dd HH:mm') : '—';
  }
  const sameDay = format(start, 'yyyy-MM-dd') === format(end, 'yyyy-MM-dd');
  return sameDay
    ? `${format(start, 'MM/dd HH:mm')}–${format(end, 'HH:mm')}`
    : `${format(start, 'MM/dd HH:mm')}–${format(end, 'MM/dd HH:mm')}`;
}

export const BulkSessionModal: React.FC<BulkSessionModalProps> = ({
  isOpen,
  onClose,
  onBulkCreate,
  onBulkDelete,
  onBulkUpdate,
  onEditSession,
  dungeons,
  majorDungeons = [],
  history = [],
  timeSettings,
  locations = [...DEFAULT_WORKSTATION_LOCATIONS],
  locationIcons,
  tags = [],
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('backfill');

  // ---- Backfill Tab State ----
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const [backfillMode, setBackfillMode] = useState<BackfillMode>('single');
  const [objectiveId, setObjectiveId] = useState<string>('free_study');
  const [preset, setPreset] = useState<PresetType>('pomo');
  const [focusDuration, setFocusDuration] = useState<number>(25);
  const [restDuration, setRestDuration] = useState<number>(5);
  const [internalDistractions, setInternalDistractions] = useState<number>(0);
  const [externalDistractions, setExternalDistractions] = useState<number>(0);
  const [unavoidableDistractions, setUnavoidableDistractions] = useState<number>(0);
  const [grantRewards, setGrantRewards] = useState<boolean>(false);

  // Single backfill state
  const [singleStartInput, setSingleStartInput] = useState<string>('');
  const [singleEndInput, setSingleEndInput] = useState<string>('');
  const [singleNote, setSingleNote] = useState<string>('');
  const [flashedField, setFlashedField] = useState<'start' | 'end' | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  // Series backfill state
  const [seriesStartDate, setSeriesStartDate] = useState<string>(todayStr);
  const [seriesMultiDay, setSeriesMultiDay] = useState<boolean>(false);
  const [seriesEndDate, setSeriesEndDate] = useState<string>(todayStr);
  const [seriesDailyStart, setSeriesDailyStart] = useState<string>('14:00');
  const [seriesDailyEnd, setSeriesDailyEnd] = useState<string>('16:00');
  const [seriesMode, setSeriesMode] = useState<BulkSeriesMode>('sequential');
  const [seriesCountMode, setSeriesCountMode] = useState<BulkCountMode>('auto');
  const [seriesFixedCount, setSeriesFixedCount] = useState<number>(4);
  const [skippedSlotKeys, setSkippedSlotKeys] = useState<Set<string>>(new Set());

  // ---- Import Tab State ----
  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importDefaultDate, setImportDefaultDate] = useState<string>(todayStr);
  const [importMap, setImportMap] = useState<ColumnMap | null>(null);
  const [importShowMap, setImportShowMap] = useState(false);
  const [importRowOverrides, setImportRowOverrides] = useState<Record<string, Partial<ImportRow>>>({});
  const [importGrantRewards, setImportGrantRewards] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  // ---- Manage Tab State ----
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedIdRef = useRef<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDungeonId, setFilterDungeonId] = useState<string>('all');
  const [manageDatePreset, setManageDatePreset] = useState<ManageDatePreset>('7days');
  const [customStartDate, setCustomStartDate] = useState<string>(todayStr);
  const [customEndDate, setCustomEndDate] = useState<string>(todayStr);
  const [customStartTime, setCustomStartTime] = useState<string>('00:00');
  const [customEndTime, setCustomEndTime] = useState<string>('23:59');

  const [batchActionType, setBatchActionType] = useState<'' | 'reassign' | 'shift' | 'location'>('');
  const [reassignTargetId, setReassignTargetId] = useState<string>('free_study');
  const [backfillLocation, setBackfillLocation] = useState<string>('');
  const [batchLocationTarget, setBatchLocationTarget] = useState<string>('');
  const [shiftDirection, setShiftDirection] = useState<'forward' | 'backward'>('forward');
  const [shiftAmount, setShiftAmount] = useState<number>(1);
  const [shiftUnit, setShiftUnit] = useState<ShiftUnit>('hours');
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Initialize fresh single-session times when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    const start = new Date(now.getTime() - focusDuration * 60_000);
    setSingleEndInput(format(now, "yyyy-MM-dd'T'HH:mm"));
    setSingleStartInput(format(start, "yyyy-MM-dd'T'HH:mm"));
    setSingleNote('');
    setBackfillLocation('');
    setBatchLocationTarget('');
    setInternalDistractions(0);
    setExternalDistractions(0);
    setUnavoidableDistractions(0);
    setFlashedField(null);
    setSkippedSlotKeys(new Set());
    setBatchActionType('');
    setShowDeleteConfirm(false);
    // Reset today's date strings in case app stayed open across midnight
    const freshToday = format(now, 'yyyy-MM-dd');
    setSeriesStartDate(freshToday);
    setSeriesEndDate(freshToday);
    setCustomStartDate(freshToday);
    setCustomEndDate(freshToday);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setFeedbackToast(null), 2600);
  };

  const triggerFlash = (field: 'start' | 'end') => {
    setFlashedField(field);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashedField(null), 900);
  };

  const resolveObjectiveName = (id: string) => {
    if (!id || id === 'free_study') return 'Free Study';
    return (
      dungeons.find((d) => d.id === id)?.name ||
      majorDungeons.find((m) => m.id === id)?.name ||
      'Free Study'
    );
  };

  const applyPreset = (type: PresetType) => {
    setPreset(type);
    if (type === 'pomo') {
      setFocusDuration(25);
      setRestDuration(5);
    } else if (type === 'deep') {
      setFocusDuration(50);
      setRestDuration(10);
    } else if (type === 'ultra') {
      setFocusDuration(90);
      setRestDuration(15);
    }
  };

  // ---- Backfill Computed Values ----
  const isSingleRangeInvalid = Boolean(
    singleStartInput &&
      singleEndInput &&
      !Number.isNaN(new Date(singleStartInput).getTime()) &&
      !Number.isNaN(new Date(singleEndInput).getTime()) &&
      new Date(singleEndInput).getTime() < new Date(singleStartInput).getTime()
  );

  const canCalcSingleFromEnd = Boolean(
    singleEndInput && !Number.isNaN(new Date(singleEndInput).getTime())
  );
  const canCalcSingleFromStart = Boolean(
    singleStartInput && !Number.isNaN(new Date(singleStartInput).getTime())
  );

  const handleAutoSingleStart = () => {
    if (!canCalcSingleFromEnd) return;
    const endMs = new Date(singleEndInput).getTime();
    const mins = Math.max(0, Number(focusDuration) || 0);
    setSingleStartInput(format(new Date(endMs - mins * 60_000), "yyyy-MM-dd'T'HH:mm"));
    triggerFlash('start');
  };

  const handleAutoSingleEnd = () => {
    if (!canCalcSingleFromStart) return;
    const startMs = new Date(singleStartInput).getTime();
    const mins = Math.max(0, Number(focusDuration) || 0);
    setSingleEndInput(format(new Date(startMs + mins * 60_000), "yyyy-MM-dd'T'HH:mm"));
    triggerFlash('end');
  };

  const canCalcSingleFocus =
    backfillMode === 'single' &&
    canCalcSingleFromStart &&
    canCalcSingleFromEnd &&
    !isSingleRangeInvalid;

  const handleAutoSingleFocus = () => {
    if (!canCalcSingleFocus) return;
    const startMs = new Date(singleStartInput).getTime();
    const endMs = new Date(singleEndInput).getTime();
    const spanMins = Math.round((endMs - startMs) / 60_000);
    setFocusDuration(Math.max(1, spanMins));
    setPreset('custom');
  };

  const scheduledSlots = useMemo(() => {
    if (backfillMode !== 'series') return [];
    return buildSeriesSchedule({
      startDate: seriesStartDate,
      endDate: seriesMultiDay ? seriesEndDate : seriesStartDate,
      dailyStart: seriesDailyStart,
      dailyEnd: seriesDailyEnd,
      focusMinutes: focusDuration,
      restMinutes: restDuration,
      mode: seriesMode,
      countMode: seriesCountMode,
      fixedCountPerDay: seriesFixedCount,
    });
  }, [
    backfillMode,
    seriesStartDate,
    seriesMultiDay,
    seriesEndDate,
    seriesDailyStart,
    seriesDailyEnd,
    focusDuration,
    restDuration,
    seriesMode,
    seriesCountMode,
    seriesFixedCount,
  ]);

  // Clear stale skipped keys whenever schedule regenerates
  useEffect(() => {
    setSkippedSlotKeys(new Set());
  }, [
    seriesStartDate,
    seriesMultiDay,
    seriesEndDate,
    seriesDailyStart,
    seriesDailyEnd,
    focusDuration,
    restDuration,
    seriesMode,
    seriesCountMode,
    seriesFixedCount,
  ]);

  const activeSeriesSlots = useMemo(
    () => scheduledSlots.filter((s) => !skippedSlotKeys.has(s.key)),
    [scheduledSlots, skippedSlotKeys]
  );

  const toggleSlotIncluded = (key: string) => {
    setSkippedSlotKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const totalDistractions = internalDistractions + externalDistractions + unavoidableDistractions;
  const focusMinsForRate = Math.max(1, Number(focusDuration) || 25);
  const distractionRate = totalDistractions / focusMinsForRate;
  const formattedDistractionRate =
    distractionRate < 0.1
      ? distractionRate.toFixed(2)
      : distractionRate >= 10
        ? Math.round(distractionRate).toString()
        : distractionRate.toFixed(1);

  const handleResetDistractions = () => {
    setInternalDistractions(0);
    setExternalDistractions(0);
    setUnavoidableDistractions(0);
  };

  const handleExecuteBackfill = () => {
    const distractionsPayload = {
      internal: Number(internalDistractions) || 0,
      external: Number(externalDistractions) || 0,
      unavoidable: Number(unavoidableDistractions) || 0,
    };

    if (backfillMode === 'single') {
      if (isSingleRangeInvalid || !singleStartInput || !singleEndInput) return;
      const startMs = new Date(singleStartInput).getTime();
      const endMs = new Date(singleEndInput).getTime();
      const startIso = new Date(startMs).toISOString();
      const endIso = new Date(endMs).toISOString();
      const spanFocusMins = Math.max(1, Math.round((endMs - startMs) / 60_000));
      const entry: BulkCreateEntry = {
        objectiveId: objectiveId || 'free_study',
        startTime: startIso,
        endTime: endIso,
        focusDuration: spanFocusMins,
        restDuration: Math.max(0, Number(restDuration) || 0),
        distractions: distractionsPayload,
        location: backfillLocation.trim() || undefined,
        note: singleNote.trim() || undefined,
      };
      onBulkCreate({ entries: [entry], grantRewards });
      showToast('Logged 1 session');
      setSingleNote('');
      setBackfillLocation('');
      onClose();
      return;
    }

    if (activeSeriesSlots.length === 0) return;
    const entries: BulkCreateEntry[] = activeSeriesSlots.map((slot) => ({
      objectiveId: objectiveId || 'free_study',
      startTime: slot.startTime,
      endTime: slot.endTime,
      focusDuration: slot.focusDuration,
      restDuration: slot.restDuration,
      distractions: distractionsPayload,
      location: backfillLocation.trim() || undefined,
    }));
    onBulkCreate({ entries, grantRewards });
    onClose();
  };

  // ---- Import Tab Computed Values ----
  const importExistingSpans = useMemo(
    () =>
      history.map((s) => ({
        startIso: getSessionStartTime(s),
        endIso: getSessionEndTime(s),
      })),
    [history]
  );

  const importResult = useMemo(
    () =>
      parseSessionImport(
        importText,
        { defaultDate: importDefaultDate, dungeons, majorDungeons, locations, tags },
        { map: importMap ?? undefined, existing: importExistingSpans }
      ),
    [importText, importDefaultDate, dungeons, majorDungeons, locations, tags, importMap, importExistingSpans]
  );

  // Re-apply per-row tweaks (selection, objective) so they survive a re-parse.
  const importRows = useMemo(
    () => importResult.rows.map((r) => ({ ...r, ...(importRowOverrides[r.key] || {}) })),
    [importResult.rows, importRowOverrides]
  );

  const importSelected = useMemo(() => importRows.filter((r) => r.selected), [importRows]);
  const importTotalMinutes = useMemo(
    () => importSelected.reduce((n, r) => n + r.focusMinutes, 0),
    [importSelected]
  );
  const importConflictCount = useMemo(
    () => importRows.filter((r) => r.conflictsWith).length,
    [importRows]
  );
  const importIssueCount = useMemo(
    () => importRows.filter((r) => r.issues.length > 0 && !r.conflictsWith).length,
    [importRows]
  );

  const updateImportRow = (key: string, patch: Partial<ImportRow>) => {
    setImportRowOverrides((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), ...patch } }));
  };

  const setAllImportRows = (selected: boolean) => {
    const next: Record<string, Partial<ImportRow>> = {};
    importRows.forEach((r) => {
      next[r.key] = { selected: selected && r.issues.length === 0 && !r.conflictsWith };
    });
    setImportRowOverrides(next);
  };

  const handleImportFile = async (file: File) => {
    if (/\.xlsx?$/i.test(file.name)) {
      showToast('Save as CSV first, or copy the cells and paste');
      return;
    }
    const text = await file.text();
    setImportText(text);
    setImportFileName(file.name);
    setImportMap(null);
    setImportRowOverrides({});
  };

  const handleExecuteImport = () => {
    const entries = importSelected.map(buildImportEntry).filter(Boolean) as BulkCreateEntry[];
    if (entries.length === 0) return;
    onBulkCreate({ entries, grantRewards: importGrantRewards });
    showToast(`Imported ${entries.length} session${entries.length > 1 ? 's' : ''}`);
    setImportText('');
    setImportFileName('');
    setImportRowOverrides({});
    onClose();
  };

  // ---- Manage Tab Computed Values ----
  const sortedHistory = useMemo(() => {
    return [...history].sort(
      (a, b) => new Date(getSessionEndTime(b)).getTime() - new Date(getSessionEndTime(a)).getTime()
    );
  }, [history]);

  const filteredSessions = useMemo(() => {
    const now = new Date();
    const todaySettlement = getSessionSettlementDate({ endTime: now.toISOString(), timestamp: now.toISOString() }, timeSettings);
    const customStartMs =
      manageDatePreset === 'custom'
        ? new Date(`${customStartDate}T${customStartTime || '00:00'}:00`).getTime()
        : NaN;
    const customEndMs =
      manageDatePreset === 'custom'
        ? new Date(`${customEndDate}T${customEndTime || '23:59'}:59`).getTime()
        : NaN;

    return sortedHistory.filter((session) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const dName = resolveObjectiveName(session.dungeonId).toLowerCase();
        const noteMatch = (session.note || '').toLowerCase().includes(q);
        if (!dName.includes(q) && !noteMatch) return false;
      }

      // Objective filter (including descendant sub-dungeons of a selected Major / Parent Dungeon)
      if (filterDungeonId !== 'all') {
        const matchedIds = resolveMatchingDungeonIds(filterDungeonId, dungeons);
        const sid = session.dungeonId || 'free_study';
        if (matchedIds && !matchedIds.has(sid)) return false;
      }

      // Date filter
      const endIso = getSessionEndTime(session);
      const endMs = new Date(endIso).getTime();
      if (manageDatePreset === 'today') {
        const sDay = getSessionSettlementDate(session, timeSettings);
        if (sDay !== todaySettlement) return false;
      } else if (manageDatePreset === '7days') {
        const cutoff = getSettlementStart(new Date(now.getTime() - 6 * 86_400_000), timeSettings).getTime();
        if (!Number.isFinite(endMs) || endMs < cutoff) return false;
      } else if (manageDatePreset === '30days') {
        const cutoff = getSettlementStart(new Date(now.getTime() - 29 * 86_400_000), timeSettings).getTime();
        if (!Number.isFinite(endMs) || endMs < cutoff) return false;
      } else if (manageDatePreset === 'custom') {
        if (Number.isFinite(customStartMs) && (!Number.isFinite(endMs) || endMs < customStartMs)) {
          return false;
        }
        if (Number.isFinite(customEndMs) && (!Number.isFinite(endMs) || endMs > customEndMs)) {
          return false;
        }
      }

      return true;
    });
  }, [
    sortedHistory,
    searchQuery,
    filterDungeonId,
    manageDatePreset,
    customStartDate,
    customEndDate,
    customStartTime,
    customEndTime,
    timeSettings,
    dungeons,
    majorDungeons,
  ]);

  // Group filtered sessions by settlement day for crisp scannability
  const groupedDays = useMemo(() => {
    const groups: Array<{ dateKey: string; label: string; sessions: StudySession[]; totalFocus: number }> = [];
    const map = new Map<string, { dateKey: string; label: string; sessions: StudySession[]; totalFocus: number }>();

    filteredSessions.forEach((session) => {
      const dateKey = getSessionSettlementDate(session, timeSettings) || 'Unknown';
      let bucket = map.get(dateKey);
      if (!bucket) {
        let label = dateKey;
        try {
          const parsed = parseISO(dateKey);
          if (!Number.isNaN(parsed.getTime())) {
            label = format(parsed, 'EEE, MMM dd, yyyy');
          }
        } catch {}
        bucket = { dateKey, label, sessions: [], totalFocus: 0 };
        map.set(dateKey, bucket);
        groups.push(bucket);
      }
      bucket.sessions.push(session);
      bucket.totalFocus += getSessionEffectiveMinutes(session);
    });

    return groups;
  }, [filteredSessions, timeSettings]);

  const flatFilteredIds = useMemo(() => filteredSessions.map((s) => s.id), [filteredSessions]);

  const handleRowSelect = (id: string, e: React.MouseEvent) => {
    if (e.shiftKey && lastClickedIdRef.current) {
      const a = flatFilteredIds.indexOf(lastClickedIdRef.current);
      const b = flatFilteredIds.indexOf(id);
      if (a !== -1 && b !== -1) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        const rangeIds = flatFilteredIds.slice(lo, hi + 1);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          rangeIds.forEach((rid) => next.add(rid));
          return next;
        });
        lastClickedIdRef.current = id;
        return;
      }
    }

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastClickedIdRef.current = id;
  };

  const toggleSelectDay = (daySessions: StudySession[]) => {
    const allSelected = daySessions.every((s) => selectedIds.has(s.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      daySessions.forEach((s) => {
        if (allSelected) next.delete(s.id);
        else next.add(s.id);
      });
      return next;
    });
  };

  const allFilteredSelected =
    filteredSessions.length > 0 && filteredSessions.every((s) => selectedIds.has(s.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredSessions.map((s) => s.id)));
    }
  };

  const selectedSessions = useMemo(
    () => sortedHistory.filter((s) => selectedIds.has(s.id)),
    [sortedHistory, selectedIds]
  );

  const selectedStats = useMemo(() => {
    const totalFocus = selectedSessions.reduce(
      (acc, s) => acc + (s.focusDuration ?? s.duration ?? 0),
      0
    );
    const totalEffective = selectedSessions.reduce(
      (acc, s) => acc + getSessionEffectiveMinutes(s),
      0
    );
    return {
      count: selectedSessions.length,
      totalFocus: Math.round(totalFocus),
      totalEffective: Math.round(totalEffective),
    };
  }, [selectedSessions]);

  // ---- Batch Actions ----
  const handleBatchReassign = () => {
    if (selectedIds.size === 0 || !onBulkUpdate) return;
    const count = selectedIds.size;
    onBulkUpdate(Array.from(selectedIds), { dungeonId: reassignTargetId });
    setSelectedIds(new Set());
    setBatchActionType('');
    showToast(`Reassigned ${count} session${count > 1 ? 's' : ''} to ${resolveObjectiveName(reassignTargetId)}`);
  };

  const handleBatchSetLocation = () => {
    if (selectedIds.size === 0 || !onBulkUpdate) return;
    const count = selectedIds.size;
    const nextLoc = batchLocationTarget.trim() || undefined;
    onBulkUpdate(Array.from(selectedIds), { location: nextLoc });
    setSelectedIds(new Set());
    setBatchActionType('');
    showToast(
      nextLoc
        ? `Set location of ${count} session${count > 1 ? 's' : ''} to ${nextLoc}`
        : `Cleared location on ${count} session${count > 1 ? 's' : ''}`
    );
  };

  const shiftDeltaMinutes = useMemo(() => {
    const amount = Math.max(1, Number(shiftAmount) || 1);
    const multiplier = shiftUnit === 'days' ? 1440 : shiftUnit === 'hours' ? 60 : 1;
    return (shiftDirection === 'forward' ? 1 : -1) * amount * multiplier;
  }, [shiftAmount, shiftUnit, shiftDirection]);

  const handleBatchShift = () => {
    if (selectedIds.size === 0 || !onBulkUpdate) return;
    const count = selectedIds.size;
    onBulkUpdate(Array.from(selectedIds), (session) =>
      shiftSessionByMinutes(getSessionStartTime(session), getSessionEndTime(session), shiftDeltaMinutes)
    );
    setBatchActionType('');
    const sign = shiftDirection === 'forward' ? '+' : '−';
    showToast(`Shifted ${count} session${count > 1 ? 's' : ''} by ${sign}${shiftAmount} ${shiftUnit}`);
  };

  const handleConfirmDelete = () => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    onBulkDelete({ sessionIds: Array.from(selectedIds) });
    setSelectedIds(new Set());
    setBatchActionType('');
    setShowDeleteConfirm(false);
    showToast(`Deleted ${count} session${count > 1 ? 's' : ''}`);
  };

  const handleExportCSV = (overrideList?: StudySession[]) => {
    const targetList = overrideList ?? (selectedSessions.length > 0 ? selectedSessions : filteredSessions);
    if (targetList.length === 0) return;
    const headers = [
      'Start Time',
      'End Time',
      'Objective',
      'Location',
      'Focus (min)',
      'Rest (min)',
      'Effective (min)',
      'XP',
      'Gold',
      'Note',
    ];
    const rows = targetList.map((s) => {
      const startIso = getSessionStartTime(s);
      const endIso = getSessionEndTime(s);
      return [
        startIso ? format(parseISO(startIso), 'yyyy-MM-dd HH:mm') : '',
        endIso ? format(parseISO(endIso), 'yyyy-MM-dd HH:mm') : '',
        resolveObjectiveName(s.dungeonId),
        s.location || '',
        s.focusDuration ?? s.duration ?? 0,
        s.restDuration ?? 0,
        getSessionEffectiveMinutes(s),
        s.xpEarned,
        s.coinsEarned,
        s.note || '',
      ];
    });
    const csv =
      '\uFEFF' +
      [
        headers.join(','),
        ...rows.map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(',')),
      ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sessions_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${targetList.length} sessions to CSV`);
  };

  const handleCopyJSON = () => {
    if (selectedSessions.length === 0) return;
    const data = selectedSessions.map((s) => ({
      id: s.id,
      startTime: getSessionStartTime(s),
      endTime: getSessionEndTime(s),
      dungeon: resolveObjectiveName(s.dungeonId),
      focusMinutes: s.focusDuration ?? s.duration,
      restMinutes: s.restDuration ?? 0,
      distractions: s.distractions || { internal: 0, external: 0, unavoidable: 0 },
      note: s.note || '',
      xp: s.xpEarned,
      coins: s.coinsEarned,
    }));
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 1800);
  };

  if (!isOpen) return null;

  // Journal line preview for single backfill
  const singleJournalPreview = (() => {
    if (!singleNote.trim() || !singleStartInput || !singleEndInput || isSingleRangeInvalid) return null;
    const s = formatNoteTime(new Date(singleStartInput));
    const e = formatNoteTime(new Date(singleEndInput));
    const timeStr = s && e && s !== e ? `${s}–${e}` : e || s;
    return `${buildNotePrefix({
      timeStr,
      durationMin: Math.max(1, Number(focusDuration) || 25),
      dungeonName: resolveObjectiveName(objectiveId),
    })}${singleNote.trim()}`;
  })();

  // Shift preview for first selected session
  const shiftPreviewExample = (() => {
    if (selectedSessions.length === 0) return null;
    const sample = selectedSessions[0];
    const before = formatSessionSpan(sample);
    const shifted = shiftSessionByMinutes(
      getSessionStartTime(sample),
      getSessionEndTime(sample),
      shiftDeltaMinutes
    );
    const after = formatSessionSpan({ ...sample, ...shifted });
    return { before, after };
  })();

  const selectedObjectiveName = resolveObjectiveName(objectiveId);
  const filterObjectiveName = filterDungeonId === 'all' ? 'All Objectives' : resolveObjectiveName(filterDungeonId);

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-slate-950/90 backdrop-blur-md m-0 p-0">
        <motion.div
          initial={{ scale: 0.98, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.98, opacity: 0, y: 10 }}
          transition={{ duration: 0.18 }}
          className="bg-slate-900 border-0 rounded-none w-screen h-screen h-[100dvh] shadow-2xl overflow-hidden relative flex flex-col z-10"
        >
          {/* Full-Screen Header (Matches EditSessionModal) */}
          <div className="py-3.5 px-5 sm:px-8 border-b border-slate-800 flex flex-wrap gap-3 justify-between items-center bg-gradient-to-r from-indigo-500/10 to-transparent relative overflow-hidden shrink-0">
            <div className="flex items-center gap-4 min-w-0">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tighter uppercase italic pr-1 flex items-center gap-2.5">
                Bulk Manage <Layers className="text-indigo-400" size={22} />
              </h2>

              {/* Segmented Tab Switcher */}
              <div className="flex p-1 bg-slate-950/80 rounded-xl border border-slate-800 gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('backfill')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5',
                    activeTab === 'backfill'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                      : 'text-slate-400 hover:text-white'
                  )}
                >
                  <Plus size={14} />
                  Backfill
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('import')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5',
                    activeTab === 'import'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                      : 'text-slate-400 hover:text-white'
                  )}
                >
                  <ClipboardPaste size={14} />
                  Import
                  {importRows.length > 0 && (
                    <span className="text-[10px] opacity-70">({importRows.length})</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('manage')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5',
                    activeTab === 'manage'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                      : 'text-slate-400 hover:text-white'
                  )}
                >
                  <Sliders size={14} />
                  Manage ({history.length})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {feedbackToast && (
                <span className="px-3 py-1 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-bold">
                  {feedbackToast}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-2xl bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 hover:text-slate-200 flex items-center justify-center transition-colors"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* ================= TAB 1: BACKFILL ================= */}
          {activeTab === 'backfill' && (
            <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden p-4 sm:p-5 lg:p-6 flex flex-col lg:justify-center">
              <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch lg:h-[580px] lg:max-h-full">
                {/* Left Column: Mode, Objective, Time/Schedule & Duration */}
                <div className="flex flex-col gap-3 min-h-0 lg:h-full">
                  {/* Mode Switcher */}
                  <div className="bg-slate-800/20 rounded-2xl p-1 border border-slate-700/30 grid grid-cols-2 gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBackfillMode('single')}
                      className={cn(
                        'py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all',
                        backfillMode === 'single'
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                          : 'text-slate-400 hover:text-white'
                      )}
                    >
                      Single Session
                    </button>
                    <button
                      type="button"
                      onClick={() => setBackfillMode('series')}
                      className={cn(
                        'py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all',
                        backfillMode === 'series'
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                          : 'text-slate-400 hover:text-white'
                      )}
                    >
                      Batch Series
                    </button>
                  </div>

                  {/* Objective & Time/Schedule Card */}
                  <div className="bg-slate-800/20 rounded-2xl p-4 border border-slate-700/30 space-y-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto custom-scrollbar">
                    {/* Objective */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                          <Target size={14} className="text-indigo-400" />
                          Dungeon Objective
                        </label>
                        {objectiveId !== 'free_study' && (
                          <button
                            type="button"
                            onClick={() => setObjectiveId('free_study')}
                            className="text-xs text-slate-500 hover:text-amber-400 transition-colors font-medium flex items-center gap-1"
                          >
                            <RotateCcw size={12} />
                            Reset
                          </button>
                        )}
                      </div>
                      <ExpeditionSelect
                        dungeons={dungeons}
                        majorDungeons={majorDungeons}
                        selectedId={objectiveId}
                        includeCompleted
                        allowFreeStudy
                        matchTriggerWidth
                        zIndexClassName="z-[9500]"
                        onSelect={(item) => setObjectiveId(item.id)}
                        renderTrigger={({ open, toggle, triggerRef }) => (
                          <button
                            ref={triggerRef}
                            type="button"
                            onClick={toggle}
                            className={cn(
                              'w-full bg-slate-950/70 border rounded-xl py-2 px-3 text-sm text-left flex items-center justify-between transition-all',
                              open
                                ? 'border-indigo-500 ring-2 ring-indigo-500/30 text-white'
                                : 'border-slate-800 text-white hover:border-slate-700'
                            )}
                          >
                            <span className="truncate font-semibold">{selectedObjectiveName}</span>
                            <ChevronDown
                              size={15}
                              className={cn(
                                'text-slate-400 transition-transform duration-200 shrink-0 ml-2',
                                open && 'rotate-180'
                              )}
                            />
                          </button>
                        )}
                      />
                    </div>

                    {/* Single Mode: Start & End Time */}
                    {backfillMode === 'single' && (
                      <>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                              <Clock size={14} className="text-indigo-400" />
                              Start Time
                            </label>
                            <button
                              type="button"
                              onClick={handleAutoSingleStart}
                              disabled={!canCalcSingleFromEnd}
                              title={`Calculate from End Time (−${Math.max(0, Number(focusDuration) || 0)}m Focus)`}
                              className="text-xs text-slate-500 hover:text-indigo-400 transition-colors font-medium flex items-center gap-1 disabled:opacity-40"
                            >
                              <PencilLine size={12} />
                              Auto from End
                            </button>
                          </div>
                          <input
                            type="datetime-local"
                            value={singleStartInput}
                            onChange={(e) => setSingleStartInput(e.target.value)}
                            className={cn(
                              'w-full bg-slate-950/70 border rounded-xl py-2 px-3 text-sm outline-none transition-all font-mono',
                              flashedField === 'start'
                                ? 'text-indigo-400 font-semibold border-indigo-500/60 ring-2 ring-indigo-500/30'
                                : 'text-white border-slate-800 focus:border-indigo-500'
                            )}
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                              <Clock size={14} className="text-emerald-400" />
                              End Time
                            </label>
                            <button
                              type="button"
                              onClick={handleAutoSingleEnd}
                              disabled={!canCalcSingleFromStart}
                              title={`Calculate from Start Time (+${Math.max(0, Number(focusDuration) || 0)}m Focus)`}
                              className="text-xs text-slate-500 hover:text-indigo-400 transition-colors font-medium flex items-center gap-1 disabled:opacity-40"
                            >
                              <PencilLine size={12} />
                              Auto from Start
                            </button>
                          </div>
                          <input
                            type="datetime-local"
                            value={singleEndInput}
                            onChange={(e) => setSingleEndInput(e.target.value)}
                            className={cn(
                              'w-full bg-slate-950/70 border rounded-xl py-2 px-3 text-sm outline-none transition-all font-mono',
                              isSingleRangeInvalid
                                ? 'text-rose-400 font-semibold border-rose-500/70'
                                : flashedField === 'end'
                                  ? 'text-emerald-400 font-semibold border-emerald-500/60 ring-2 ring-emerald-500/30'
                                  : 'text-white border-slate-800 focus:border-emerald-500'
                            )}
                          />
                          {isSingleRangeInvalid && (
                            <p className="text-[11px] text-rose-400 font-medium">
                              End time cannot be earlier than start time.
                            </p>
                          )}
                        </div>
                      </>
                    )}

                    {/* Series Mode: Date Window, From/To, Placement & Count */}
                    {backfillMode === 'series' && (
                      <div className="space-y-3 pt-1 border-t border-slate-800/60">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                            <Calendar size={14} className="text-indigo-400" />
                            Schedule Window
                          </span>
                          <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={seriesMultiDay}
                              onChange={(e) => {
                                setSeriesMultiDay(e.target.checked);
                                if (!e.target.checked) setSeriesEndDate(seriesStartDate);
                              }}
                              className="accent-indigo-500 rounded"
                            />
                            Multi-day
                          </label>
                        </div>

                        <div className={cn('grid gap-2.5', seriesMultiDay ? 'grid-cols-2' : 'grid-cols-1')}>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-400">
                              {seriesMultiDay ? 'Start Date' : 'Date'}
                            </label>
                            <DatePicker
                              value={seriesStartDate}
                              onChange={(val) => {
                                setSeriesStartDate(val);
                                if (!seriesMultiDay || val > seriesEndDate) setSeriesEndDate(val);
                              }}
                              className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                            />
                          </div>
                          {seriesMultiDay && (
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-400">End Date</label>
                              <DatePicker
                                value={seriesEndDate}
                                onChange={setSeriesEndDate}
                                className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                              />
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-400">From</label>
                            <TimePicker
                              value={seriesDailyStart}
                              onChange={setSeriesDailyStart}
                              className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-400">To</label>
                            <TimePicker
                              value={seriesDailyEnd}
                              onChange={setSeriesDailyEnd}
                              className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <span className="text-[11px] font-bold text-slate-400 block">Placement</span>
                            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-950/70 rounded-xl border border-slate-800">
                              <button
                                type="button"
                                onClick={() => setSeriesMode('sequential')}
                                className={cn(
                                  'py-1.5 rounded-lg text-[11px] font-bold transition-all',
                                  seriesMode === 'sequential'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                )}
                              >
                                Sequential
                              </button>
                              <button
                                type="button"
                                onClick={() => setSeriesMode('even')}
                                className={cn(
                                  'py-1.5 rounded-lg text-[11px] font-bold transition-all',
                                  seriesMode === 'even'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                )}
                              >
                                Even
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="text-[11px] font-bold text-slate-400 block">Count</span>
                            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-950/70 rounded-xl border border-slate-800">
                              <button
                                type="button"
                                onClick={() => setSeriesCountMode('auto')}
                                className={cn(
                                  'py-1.5 rounded-lg text-[11px] font-bold transition-all',
                                  seriesCountMode === 'auto'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                )}
                              >
                                Auto Fit
                              </button>
                              <button
                                type="button"
                                onClick={() => setSeriesCountMode('fixed')}
                                className={cn(
                                  'py-1.5 rounded-lg text-[11px] font-bold transition-all',
                                  seriesCountMode === 'fixed'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                )}
                              >
                                Fixed
                              </button>
                            </div>
                          </div>
                        </div>

                        {seriesCountMode === 'fixed' && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-bold text-slate-300">
                              {seriesMultiDay ? 'Sessions per day' : 'Total sessions'}
                            </span>
                            <div className="w-28">
                              <SpinnerInput
                                value={seriesFixedCount}
                                onChange={(val) =>
                                  setSeriesFixedCount(
                                    typeof val === 'number' ? Math.max(1, Math.min(100, val)) : 1
                                  )
                                }
                                className="w-full bg-slate-950/70"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Duration & Distractions Card */}
                  <div className="bg-slate-800/20 rounded-2xl p-4 border border-slate-700/30 space-y-3 shrink-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">Duration Preset</span>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'pomo', label: '25+5m' },
                            { id: 'deep', label: '50+10m' },
                            { id: 'ultra', label: '90+15m' },
                          ] as const
                        ).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => applyPreset(p.id)}
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono border transition-all',
                              preset === p.id
                                ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/50'
                                : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-white'
                            )}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold text-indigo-400">
                            Focus Time (min)
                          </label>
                          {backfillMode === 'single' && (
                            <button
                              type="button"
                              onClick={handleAutoSingleFocus}
                              disabled={!canCalcSingleFocus}
                              title="Calculate as End − Start − Rest"
                              className="text-xs text-slate-500 hover:text-indigo-400 transition-colors font-medium flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <PencilLine size={12} />
                              Auto
                            </button>
                          )}
                        </div>
                        <SpinnerInput
                          value={focusDuration}
                          onChange={(val) => {
                            setFocusDuration(typeof val === 'number' ? Math.max(1, val) : 25);
                            setPreset('custom');
                          }}
                          className="w-full bg-slate-950/70"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-400 block">
                          Rest Time (min)
                        </label>
                        <SpinnerInput
                          value={restDuration}
                          onChange={(val) => {
                            setRestDuration(typeof val === 'number' ? Math.max(0, val) : 0);
                            setPreset('custom');
                          }}
                          className="w-full bg-slate-950/70"
                        />
                      </div>
                    </div>

                    {/* Distractions Counters */}
                    <div className="space-y-2 pt-3 border-t border-slate-800/70">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-300">
                            {backfillMode === 'series' ? 'Distractions (per session)' : 'Distractions'}
                          </span>
                          {totalDistractions > 0 && (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-400 font-bold font-mono">
                              {totalDistractions} ({formattedDistractionRate}/m)
                            </span>
                          )}
                        </div>
                        {totalDistractions > 0 && (
                          <button
                            type="button"
                            onClick={handleResetDistractions}
                            className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors"
                          >
                            <RotateCcw size={12} />
                            Reset
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col items-center gap-1">
                          <div className="flex items-center gap-1 text-[11px] font-bold text-indigo-400">
                            <Brain size={11} />
                            <span>Internal</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInternalDistractions((prev) => Math.max(0, prev - 1))}
                              className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                            >
                              -
                            </button>
                            <span className="text-sm font-mono font-bold text-white w-5 text-center">
                              {internalDistractions}
                            </span>
                            <button
                              type="button"
                              onClick={() => setInternalDistractions((prev) => prev + 1)}
                              className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col items-center gap-1">
                          <div className="flex items-center gap-1 text-[11px] font-bold text-orange-400">
                            <Wind size={11} />
                            <span>External</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setExternalDistractions((prev) => Math.max(0, prev - 1))}
                              className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                            >
                              -
                            </button>
                            <span className="text-sm font-mono font-bold text-white w-5 text-center">
                              {externalDistractions}
                            </span>
                            <button
                              type="button"
                              onClick={() => setExternalDistractions((prev) => prev + 1)}
                              className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col items-center gap-1">
                          <div className="flex items-center gap-1 text-[11px] font-bold text-rose-400">
                            <Zap size={11} />
                            <span>Unavoidable</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setUnavoidableDistractions((prev) => Math.max(0, prev - 1))}
                              className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                            >
                              -
                            </button>
                            <span className="text-sm font-mono font-bold text-white w-5 text-center">
                              {unavoidableDistractions}
                            </span>
                            <button
                              type="button"
                              onClick={() => setUnavoidableDistractions((prev) => prev + 1)}
                              className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Study Note (Single), Live Preview, Rewards Toggle & Submit */}
                <div className="flex flex-col gap-3 min-h-0 lg:h-full">
                  {/* Single Mode Study Note Card (Top of Right Column) */}
                  {backfillMode === 'single' && (
                    <div className="bg-slate-800/20 rounded-2xl p-4 border border-slate-700/30 flex flex-col gap-2 lg:flex-1 lg:min-h-0">
                      <div className="flex items-center justify-between shrink-0">
                        <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                          <FileText size={14} className="text-indigo-400" />
                          Study Note (Optional)
                        </label>
                        <span className="text-[11px] text-slate-500">Synced to daily journal</span>
                      </div>
                      <textarea
                        value={singleNote}
                        onChange={(e) => setSingleNote(e.target.value)}
                        placeholder="What did you work on?"
                        rows={4}
                        className="w-full flex-1 min-h-[96px] bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-sm text-slate-200 focus:border-indigo-500 outline-none resize-none placeholder:text-slate-600 leading-relaxed"
                      />
                    </div>
                  )}

                  {/* Compact Live Preview */}
                  <div
                    className={cn(
                      'bg-slate-800/20 rounded-2xl p-4 border border-slate-700/30 flex flex-col gap-2.5',
                      backfillMode === 'series' ? 'lg:flex-1 lg:min-h-0' : 'shrink-0'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <Sparkles size={14} className="text-indigo-400" />
                        <h3 className="text-xs font-black text-white uppercase tracking-wider">
                          Live Preview
                        </h3>
                      </div>
                      {backfillMode === 'series' && scheduledSlots.length > 0 && (
                        <div className="flex items-center gap-2.5 text-xs">
                          <span className="font-mono text-indigo-400 font-bold">
                            {activeSeriesSlots.length}/{scheduledSlots.length} ·{' '}
                            {activeSeriesSlots.length * focusDuration}m
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSkippedSlotKeys(
                                activeSeriesSlots.length === scheduledSlots.length
                                  ? new Set(scheduledSlots.map((s) => s.key))
                                  : new Set()
                              )
                            }
                            className="text-slate-400 hover:text-indigo-400 font-bold transition-colors"
                          >
                            {activeSeriesSlots.length === scheduledSlots.length ? 'Clear' : 'All'}
                          </button>
                        </div>
                      )}
                    </div>

                    {backfillMode === 'single' ? (
                      <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-sm font-black text-white truncate">
                            {selectedObjectiveName}
                          </span>
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
                            {focusDuration}m focus{restDuration > 0 ? ` + ${restDuration}m rest` : ''}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-slate-300 flex items-center gap-1.5">
                          <Clock size={13} className="text-indigo-400 shrink-0" />
                          {singleStartInput && singleEndInput && !isSingleRangeInvalid
                            ? formatSessionSpan({
                                id: 'preview',
                                dungeonId: objectiveId,
                                duration: focusDuration + restDuration,
                                focusDuration,
                                restDuration,
                                timestamp: new Date(singleEndInput).toISOString(),
                                startTime: new Date(singleStartInput).toISOString(),
                                endTime: new Date(singleEndInput).toISOString(),
                                coinsEarned: 0,
                                xpEarned: 0,
                              })
                            : 'Invalid time range'}
                        </div>
                        {singleJournalPreview && (
                          <p className="text-[11px] font-mono text-slate-400 bg-slate-900/70 rounded-lg px-2.5 py-1.5 break-all border border-slate-800/70">
                            {singleJournalPreview}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
                        {scheduledSlots.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-500">
                            Time window is shorter than {focusDuration}m focus. Adjust range or duration.
                          </div>
                        ) : (
                          scheduledSlots.map((slot, idx) => {
                            const included = !skippedSlotKeys.has(slot.key);
                            return (
                              <div
                                key={slot.key}
                                onClick={() => toggleSlotIncluded(slot.key)}
                                className={cn(
                                  'px-3 py-2 rounded-xl border flex items-center justify-between gap-2.5 cursor-pointer transition-all select-none',
                                  included
                                    ? 'bg-slate-950/60 border-slate-800 hover:border-indigo-500/40'
                                    : 'bg-slate-950/25 border-slate-800/40 opacity-50'
                                )}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={cn(
                                      'w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors',
                                      included
                                        ? 'bg-indigo-600 text-white'
                                        : 'border border-slate-700 text-transparent'
                                    )}
                                  >
                                    <Check size={11} strokeWidth={3} />
                                  </span>
                                  <span className="text-[11px] font-mono text-slate-500 w-6">#{idx + 1}</span>
                                  <span className="text-xs font-mono font-bold text-white shrink-0">
                                    {slot.spanLabel}
                                  </span>
                                  <span className="text-xs text-slate-400 truncate">
                                    {selectedObjectiveName}
                                  </span>
                                </div>
                                <div className="text-xs font-mono shrink-0">
                                  <span className="text-indigo-400"><DurationText minutes={slot.focusDuration} /></span>
                                  {slot.restDuration > 0 && (
                                    <span className="text-slate-500"> +<DurationText minutes={slot.restDuration} /></span>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {/* Optional Location Selector */}
                  <div className="rounded-2xl px-4 py-3 border border-slate-700/30 bg-slate-800/20 space-y-2 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <MapPin size={13} className="text-indigo-400" />
                        Location
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {backfillLocation || 'Unspecified'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBackfillLocation('')}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          !backfillLocation
                            ? 'bg-slate-700/80 text-white'
                            : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        )}
                      >
                        None
                      </button>
                      {locations.map((loc) => {
                        const active = backfillLocation === loc;
                        return (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => setBackfillLocation(active ? '' : loc)}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                              active
                                ? 'bg-indigo-500/20 text-indigo-200'
                                : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                            )}
                          >
                            <LocationIcon locName={loc} customIcons={locationIcons} size={12} />
                            <span>{loc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Rewards Toggle */}
                  <button
                    type="button"
                    onClick={() => setGrantRewards((prev) => !prev)}
                    className={cn(
                      'w-full rounded-2xl px-4 py-3 border text-left flex items-center justify-between gap-3 transition-all shrink-0',
                      grantRewards
                        ? 'bg-indigo-500/10 border-indigo-500/40'
                        : 'bg-slate-800/20 border-slate-700/30 hover:border-slate-700'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Coins
                        size={16}
                        className={cn('shrink-0', grantRewards ? 'text-amber-400' : 'text-slate-500')}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">Grant XP & Gold Rewards</div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {grantRewards
                            ? 'Standard XP & Gold credited (no loot chest popups).'
                            : 'Off — logs time & dungeon progress only.'}
                        </p>
                      </div>
                    </div>
                    <div
                      className={cn(
                        'w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center',
                        grantRewards ? 'bg-indigo-500 justify-end' : 'bg-slate-700 justify-start'
                      )}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow" />
                    </div>
                  </button>

                  {/* Primary Submit Button */}
                  <button
                    type="button"
                    onClick={handleExecuteBackfill}
                    disabled={
                      backfillMode === 'single'
                        ? isSingleRangeInvalid || !singleStartInput || !singleEndInput
                        : activeSeriesSlots.length === 0
                    }
                    className={cn(
                      'w-full py-3.5 rounded-2xl font-black uppercase tracking-widest text-sm transition-all flex items-center justify-center gap-2 shrink-0',
                      (backfillMode === 'single'
                        ? !isSingleRangeInvalid && singleStartInput && singleEndInput
                        : activeSeriesSlots.length > 0)
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    )}
                  >
                    <CheckCircle2 size={18} />
                    {backfillMode === 'single'
                      ? `Log Session (${focusDuration}m)`
                      : `Log ${activeSeriesSlots.length} Session${activeSeriesSlots.length === 1 ? '' : 's'} (${activeSeriesSlots.length * focusDuration}m)`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: IMPORT ================= */}
          {activeTab === 'import' && (
            <div className="flex-1 min-h-0 overflow-hidden p-4 sm:p-5 lg:p-6">
              <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch lg:h-full min-h-0">
                {/* ---------- Left: Source ---------- */}
                <div className="flex flex-col gap-2.5 min-h-0 lg:h-full">
                  <div className="bg-slate-800/20 rounded-2xl border border-slate-700/30 p-3 flex flex-col gap-2 flex-1 min-h-0">
                    <div className="flex items-center justify-between gap-2 shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                        <ClipboardPaste size={12} className="text-indigo-400" />
                        Paste or load a table
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          ref={importFileInputRef}
                          type="file"
                          accept=".csv,.tsv,.txt,.md"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleImportFile(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => importFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-[10px] font-bold text-slate-300 hover:text-white transition-colors"
                        >
                          <Upload size={11} /> File
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportText(
                              buildImportTemplate(importDefaultDate, {
                                objective: majorDungeons[0]?.name,
                                location: locations[0],
                              })
                            );
                            setImportFileName('');
                            setImportMap(null);
                            setImportRowOverrides({});
                          }}
                          title="Session sheet: 日期 / 开始 / 结束 / 时长 / 目标 / 地点 / 标签 / 备注 / 分心"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-[10px] font-bold text-slate-300 hover:text-white transition-colors"
                        >
                          <FileText size={11} /> Sample
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            // Same parser, time-log columns: 事件 → note, 分类 → tags.
                            setImportText(
                              buildTimeLogTemplate(importDefaultDate, { category: tags[0]?.name })
                            );
                            setImportFileName('');
                            setImportMap(null);
                            setImportRowOverrides({});
                          }}
                          title="Time-log sheet: 日期 / 开始 / 结束 / 时长 / 事件 / 分类"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-[10px] font-bold text-slate-300 hover:text-white transition-colors"
                        >
                          <Clock size={11} /> Time log
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportText('');
                            setImportFileName('');
                            setImportMap(null);
                            setImportRowOverrides({});
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-[10px] font-bold text-slate-400 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 size={11} /> Clear
                        </button>
                      </div>
                    </div>

                    <textarea
                      value={importText}
                      onChange={(e) => {
                        setImportText(e.target.value);
                        setImportFileName('');
                        setImportRowOverrides({});
                      }}
                      placeholder={'Paste rows from Excel, a CSV, or a Markdown table.\n\n日期\t开始\t结束\t时长\t目标\t分心\n2026-12-01\t09:00\t09:45\t\tDeep Work\t\n2026-12-01\t10:00\t\t25m\t\tinternal'}
                      spellCheck={false}
                      className="w-full flex-1 min-h-[150px] resize-none bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-[11px] leading-relaxed font-mono text-slate-200 outline-none focus:border-indigo-500 placeholder:text-slate-600"
                    />

                    <div className="flex items-center justify-between gap-2 text-[10px] shrink-0">
                      <span className="text-slate-500 truncate flex items-center gap-1.5">
                        {importText.trim() ? (
                          <>
                            <CheckCircle2 size={11} className="text-indigo-400 shrink-0" />
                            <span className="text-slate-400 font-bold uppercase">{importResult.format}</span>
                            <span>· {importResult.sourceColumns.length} columns · {importRows.length} rows</span>
                            {importFileName && <span className="text-slate-600 truncate">· {importFileName}</span>}
                          </>
                        ) : (
                          <span>Nothing pasted yet</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Column mapping (collapsed by default) */}
                  <div className="bg-slate-800/20 rounded-2xl border border-slate-700/30 p-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setImportShowMap((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-colors"
                    >
                      <span className="flex items-center gap-1.5">
                        <ChevronRight size={12} className={cn('transition-transform', importShowMap && 'rotate-90')} />
                        Column mapping
                      </span>
                      <span className="text-slate-600 normal-case tracking-normal font-medium">
                        {isMapEmpty(importResult.map)
                          ? 'map columns manually'
                          : importResult.hasHeader
                            ? 'auto-detected'
                            : 'set from row order'}
                      </span>
                    </button>
                    {importShowMap && (
                      <div className="grid grid-cols-2 gap-2 mt-2.5">
                        {IMPORT_FIELDS.map((field) => {
                          const idx = importResult.map[field.key];
                          return (
                            <label key={field.key} className="flex flex-col gap-0.5">
                              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                {field.label}
                              </span>
                              <select
                                value={idx === null ? '' : String(idx)}
                                onChange={(e) => {
                                  const next: ColumnMap = {
                                    ...importResult.map,
                                    [field.key]: e.target.value === '' ? null : Number(e.target.value),
                                  };
                                  setImportMap(next);
                                  setImportRowOverrides({});
                                }}
                                className="w-full bg-slate-950/90 border border-slate-800 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 outline-none focus:border-indigo-500"
                              >
                                <option value="">—</option>
                                {importResult.sourceColumns.map((col, i) => (
                                  <option key={i} value={i}>
                                    {col || `Column ${i + 1}`}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    {importShowMap && (
                      <div className="mt-3 pt-2.5 border-t border-slate-800/80">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                          Column reference
                        </div>
                        <div className="space-y-1">
                          {IMPORT_COLUMN_SPEC.map((col) => (
                            <div key={col.label} className="flex items-baseline gap-1.5 text-[9px] leading-tight">
                              <span
                                className={cn(
                                  'w-[60px] shrink-0 font-bold',
                                  col.requirement === 'required' ? 'text-indigo-300' : 'text-slate-400'
                                )}
                              >
                                {col.label}
                              </span>
                              <span className="min-w-0 flex-1 truncate text-slate-500" title={col.aliases}>
                                {col.aliases}
                              </span>
                              <span className="shrink-0 text-slate-600">{col.note || '—'}</span>
                            </div>
                          ))}
                        </div>
                        <p className="mt-1.5 text-[9px] leading-tight text-slate-600">
                          Time-log sheets work as-is: 事件 becomes the note, 分类 becomes tags.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Defaults */}
                  <div className="bg-slate-800/20 rounded-2xl border border-slate-700/30 p-3 flex items-center gap-3 shrink-0">
                    <div className="flex flex-col gap-0.5 shrink-0 w-[124px]">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Default date</span>
                      <DatePicker
                        value={importDefaultDate}
                        onChange={setImportDefaultDate}
                        className="w-full bg-slate-950/90 border-slate-800 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setImportGrantRewards((v) => !v)}
                      className={cn(
                        'flex-1 min-w-0 flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold transition-colors',
                        importGrantRewards
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                      )}
                    >
                      {importGrantRewards ? <CheckSquare size={13} className="shrink-0" /> : <Square size={13} className="shrink-0" />}
                      <span className="truncate">Grant XP &amp; Gold</span>
                    </button>
                  </div>
                </div>

                {/* ---------- Right: Preview ---------- */}
                <div className="flex flex-col gap-2.5 min-h-0 lg:h-full">
                  <div className="bg-slate-800/20 rounded-2xl border border-slate-700/30 flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Preview</span>
                      {importRows.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAllImportRows(true)}
                            className="px-2 py-0.5 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-[10px] font-bold text-slate-300 hover:text-white transition-colors"
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => setAllImportRows(false)}
                            className="px-2 py-0.5 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-[10px] font-bold text-slate-300 hover:text-white transition-colors"
                          >
                            None
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
                      {importRows.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center gap-1.5 text-slate-600 py-10 px-4 text-center">
                          <ClipboardPaste size={22} />
                          {importText.trim() ? (
                            <>
                              <p className="text-[11px] font-bold text-amber-400">Could not read any rows</p>
                              <p className="text-[10px] text-slate-700">
                                Open Column mapping and pick the date and start columns
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="text-[11px] font-bold">Paste a table to see the preview</p>
                              <p className="text-[10px] text-slate-700">Header names are detected automatically</p>
                            </>
                          )}
                        </div>
                      ) : (
                        importRows.map((row) => {
                          const isConflict = !!row.conflictsWith;
                          const hasIssue = row.issues.length > 0;
                          return (
                            <div
                              key={row.key}
                              className={cn(
                                'flex items-center gap-2 px-2 py-1.5 rounded-xl border transition-colors',
                                isConflict
                                  ? 'bg-rose-500/10 border-rose-500/30'
                                  : hasIssue
                                    ? 'bg-amber-500/10 border-amber-500/25'
                                    : row.selected
                                      ? 'bg-slate-800/40 border-slate-700/40'
                                      : 'bg-slate-900/40 border-slate-800/60 opacity-60'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => updateImportRow(row.key, { selected: !row.selected })}
                                className={cn(
                                  'shrink-0 transition-colors',
                                  row.selected ? 'text-indigo-400' : 'text-slate-600 hover:text-slate-400'
                                )}
                                aria-label={row.selected ? 'Skip this row' : 'Include this row'}
                              >
                                {row.selected ? <CheckSquare size={15} /> : <Square size={15} />}
                              </button>

                              <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200 tabular-nums">
                                  <span className="text-slate-400">{row.date || '—'}</span>
                                  <span>{formatImportSpan(row)}</span>
                                  <span className="text-indigo-300">{formatImportMinutes(row.focusMinutes)}</span>
                                </div>
                                {hasIssue ? (
                                  <div className="flex items-center gap-1 text-[10px] min-w-0">
                                    <span
                                      className={cn(
                                        'truncate flex items-center gap-1',
                                        isConflict ? 'text-rose-400' : 'text-amber-400'
                                      )}
                                    >
                                      <AlertTriangle size={9} className="shrink-0" />
                                      {row.issues[0]}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5 text-[9px] min-w-0 flex-wrap">
                                    {row.tagLabels.map((label) => (
                                      <span
                                        key={label}
                                        className="px-1 py-px rounded bg-indigo-500/15 text-indigo-300 font-bold"
                                      >
                                        {label}
                                      </span>
                                    ))}
                                    {row.unmatchedTags.length > 0 && (
                                      <span className="text-amber-400 font-bold" title={row.unmatchedTags.join(', ')}>
                                        +{row.unmatchedTags.length} new tag
                                      </span>
                                    )}
                                    {row.location && <span className="text-slate-500">{row.location}</span>}
                                    {row.distractions.internal + row.distractions.external + row.distractions.unavoidable > 0 && (
                                      <span className="text-rose-400 font-bold tabular-nums">
                                        {row.distractions.internal}/{row.distractions.external}/{row.distractions.unavoidable}
                                      </span>
                                    )}
                                    {row.note && <span className="text-slate-500 truncate">{row.note}</span>}
                                  </div>
                                )}
                              </div>

                              <select
                                value={row.objectiveId}
                                onChange={(e) => updateImportRow(row.key, { objectiveId: e.target.value })}
                                title={row.objectiveLabel}
                                className="shrink-0 max-w-[110px] bg-slate-950/80 border border-slate-800 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 outline-none focus:border-indigo-500"
                              >
                                <option value="free_study">Free Study</option>
                                {majorDungeons.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                                {dungeons.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 px-3 py-2.5 border-t border-slate-800 shrink-0">
                      <div className="text-[11px] font-bold text-slate-400 tabular-nums flex items-center gap-2 flex-wrap">
                        <span>
                          <span className="text-white">{importSelected.length}</span> of {importRows.length} selected
                        </span>
                        <span className="text-indigo-300">{formatImportMinutes(importTotalMinutes)}</span>
                        {importConflictCount > 0 && (
                          <span className="text-rose-400">{importConflictCount} overlap</span>
                        )}
                        {importIssueCount > 0 && (
                          <span className="text-amber-400">{importIssueCount} to fix</span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={importSelected.length === 0}
                        onClick={handleExecuteImport}
                        className={cn(
                          'shrink-0 px-4 py-2 rounded-xl font-black text-xs uppercase tracking-wider transition-colors',
                          importSelected.length > 0
                            ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                            : 'bg-slate-800 text-slate-600 cursor-not-allowed'
                        )}
                      >
                        {importSelected.length > 0
                          ? `Import ${importSelected.length} Session${importSelected.length === 1 ? '' : 's'}`
                          : 'Import Sessions'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 3: MANAGE ================= */}
          {activeTab === 'manage' && (
            <div className="flex-1 min-h-0 flex flex-col p-4 sm:p-6 lg:px-8 space-y-4 overflow-hidden max-w-6xl w-full mx-auto">
              {/* Filter Bar */}
              <div className="bg-slate-800/20 rounded-2xl p-4 border border-slate-700/30 space-y-3 shrink-0">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* Search */}
                  <div className="relative md:col-span-5">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search objectives or notes..."
                      className="w-full bg-slate-950/70 border border-slate-800 rounded-xl py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  {/* Objective Filter via ExpeditionSelect */}
                  <div className="md:col-span-4 flex items-center gap-1.5">
                    <div className="flex-1 min-w-0">
                      <ExpeditionSelect
                        dungeons={dungeons}
                        majorDungeons={majorDungeons}
                        selectedId={filterDungeonId === 'all' ? undefined : filterDungeonId}
                        includeCompleted
                        allowFreeStudy
                        matchTriggerWidth
                        zIndexClassName="z-[9500]"
                        onSelect={(item) => setFilterDungeonId(item.id)}
                        renderTrigger={({ open, toggle, triggerRef }) => (
                          <button
                            ref={triggerRef}
                            type="button"
                            onClick={toggle}
                            className={cn(
                              'w-full bg-slate-950/70 border rounded-xl py-2.5 px-3.5 text-sm text-left flex items-center justify-between transition-all',
                              open
                                ? 'border-indigo-500 ring-2 ring-indigo-500/30 text-white'
                                : 'border-slate-800 text-slate-200 hover:border-slate-700'
                            )}
                          >
                            <span className="truncate font-semibold">{filterObjectiveName}</span>
                            <ChevronDown
                              size={15}
                              className={cn(
                                'text-slate-400 transition-transform shrink-0 ml-2',
                                open && 'rotate-180'
                              )}
                            />
                          </button>
                        )}
                      />
                    </div>
                    {filterDungeonId !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setFilterDungeonId('all')}
                        className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-slate-400 hover:text-white shrink-0"
                        title="Show All Objectives"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  {/* Select All + Export CSV + Count */}
                  <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2">
                    <span className="text-xs text-slate-400 font-mono">
                      {filteredSessions.length}/{history.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleExportCSV(filteredSessions)}
                      disabled={filteredSessions.length === 0}
                      title={
                        filteredSessions.length < history.length
                          ? `Export ${filteredSessions.length} filtered sessions as CSV`
                          : `Export all ${history.length} sessions as CSV`
                      }
                      className="px-2.5 py-2 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-amber-500/50 text-xs font-bold text-slate-300 hover:text-amber-400 flex items-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <Download size={13} />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleSelectAllFiltered}
                      disabled={filteredSessions.length === 0}
                      className="px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500/50 text-xs font-bold text-indigo-400 flex items-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      {allFilteredSelected ? <Square size={14} /> : <CheckSquare size={14} />}
                      {allFilteredSelected ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>
                </div>

                {/* Date Presets */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        { id: 'today', label: 'Today' },
                        { id: '7days', label: '7 Days' },
                        { id: '30days', label: '30 Days' },
                        { id: 'all', label: 'All Time' },
                        { id: 'custom', label: 'Custom Range' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setManageDatePreset(p.id)}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-xs font-bold border transition-all',
                          manageDatePreset === p.id
                            ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/40'
                            : 'bg-slate-950/50 text-slate-400 border-slate-800 hover:text-white'
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    Tip: Shift + click to select a range
                  </span>
                </div>

                {/* Custom Range Pickers (Replaces legacy Range Purge tab) */}
                {manageDatePreset === 'custom' && (
                  <div className="pt-2 border-t border-slate-800/70 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-slate-500">From Date</label>
                      <DatePicker
                        value={customStartDate}
                        onChange={setCustomStartDate}
                        className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-slate-500">From Time</label>
                      <TimePicker
                        value={customStartTime}
                        onChange={setCustomStartTime}
                        className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-slate-500">To Date</label>
                      <DatePicker
                        value={customEndDate}
                        onChange={setCustomEndDate}
                        className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-slate-500">To Time</label>
                      <TimePicker
                        value={customEndTime}
                        onChange={setCustomEndTime}
                        className="w-full bg-slate-950/80 border-slate-800 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Batch Action Bar when >=1 selected */}
              {selectedStats.count > 0 && (
                <div className="p-3.5 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl shrink-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-indigo-400" />
                      <span className="text-sm font-black text-white">
                        {selectedStats.count} Selected
                      </span>
                      <span className="text-xs text-indigo-300 font-mono">
                        ({selectedStats.totalFocus}m focus)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds(new Set());
                          setBatchActionType('');
                        }}
                        className="text-xs text-slate-400 hover:text-white underline ml-1"
                      >
                        Clear
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {onBulkUpdate && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setBatchActionType((prev) => (prev === 'reassign' ? '' : 'reassign'))
                            }
                            className={cn(
                              'px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all',
                              batchActionType === 'reassign'
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : 'bg-slate-900/80 hover:bg-slate-800 text-indigo-300 border-slate-700'
                            )}
                          >
                            <Target size={13} />
                            Reassign
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBatchActionType((prev) => (prev === 'shift' ? '' : 'shift'))
                            }
                            className={cn(
                              'px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all',
                              batchActionType === 'shift'
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : 'bg-slate-900/80 hover:bg-slate-800 text-indigo-300 border-slate-700'
                            )}
                          >
                            <Clock size={13} />
                            Shift Time
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBatchActionType((prev) => (prev === 'location' ? '' : 'location'))
                            }
                            className={cn(
                              'px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all',
                              batchActionType === 'location'
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : 'bg-slate-900/80 hover:bg-slate-800 text-indigo-300 border-slate-700'
                            )}
                          >
                            <MapPin size={13} />
                            Set Location
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleExportCSV(selectedSessions)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all"
                      >
                        <Download size={13} />
                        CSV
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyJSON}
                        className="px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all"
                      >
                        {copiedNotification ? (
                          <Check size={13} className="text-emerald-400" />
                        ) : (
                          <Copy size={13} />
                        )}
                        {copiedNotification ? 'Copied' : 'JSON'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-400 text-xs font-bold flex items-center gap-1.5 transition-all"
                      >
                        <Trash2 size={13} />
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Set Location Drawer */}
                  {batchActionType === 'location' && (
                    <div className="pt-3 border-t border-indigo-500/20 flex flex-wrap items-center gap-2.5">
                      <span className="text-xs text-slate-300 font-bold">Location:</span>
                      <div className="flex flex-wrap items-center gap-1.5 flex-1">
                        <button
                          type="button"
                          onClick={() => setBatchLocationTarget('')}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                            !batchLocationTarget
                              ? 'bg-slate-700 text-white'
                              : 'bg-slate-900/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                          )}
                        >
                          Clear
                        </button>
                        {locations.map((loc) => {
                          const active = batchLocationTarget === loc;
                          return (
                            <button
                              key={loc}
                              type="button"
                              onClick={() => setBatchLocationTarget(loc)}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                                active
                                  ? 'bg-indigo-500/25 text-indigo-200'
                                  : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                              )}
                            >
                              <LocationIcon locName={loc} customIcons={locationIcons} size={12} />
                              <span>{loc}</span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={handleBatchSetLocation}
                        className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                      >
                        Apply ({selectedIds.size})
                      </button>
                    </div>
                  )}

                  {/* Reassign Drawer */}
                  {batchActionType === 'reassign' && (
                    <div className="pt-3 border-t border-indigo-500/20 flex flex-wrap items-center gap-3">
                      <span className="text-xs text-slate-300 font-bold">Move to Objective:</span>
                      <div className="flex-1 min-w-[220px] max-w-md">
                        <ExpeditionSelect
                          dungeons={dungeons}
                          majorDungeons={majorDungeons}
                          selectedId={reassignTargetId}
                          includeCompleted
                          allowFreeStudy
                          matchTriggerWidth
                          zIndexClassName="z-[9500]"
                          onSelect={(item) => setReassignTargetId(item.id)}
                          renderTrigger={({ open, toggle, triggerRef }) => (
                            <button
                              ref={triggerRef}
                              type="button"
                              onClick={toggle}
                              className={cn(
                                'w-full bg-slate-950/80 border rounded-xl py-2 px-3 text-xs text-left flex items-center justify-between transition-all',
                                open ? 'border-indigo-500 text-white' : 'border-slate-700 text-white'
                              )}
                            >
                              <span className="truncate font-semibold">
                                {resolveObjectiveName(reassignTargetId)}
                              </span>
                              <ChevronDown size={14} className="text-slate-400 shrink-0 ml-2" />
                            </button>
                          )}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleBatchReassign}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                      >
                        Apply Reassign
                      </button>
                    </div>
                  )}

                  {/* Shift Time Drawer */}
                  {batchActionType === 'shift' && (
                    <div className="pt-3 border-t border-indigo-500/20 flex flex-wrap items-center gap-3">
                      <span className="text-xs text-slate-300 font-bold">Shift Start & End:</span>
                      <div className="flex bg-slate-950/80 rounded-xl p-0.5 border border-slate-700">
                        <button
                          type="button"
                          onClick={() => setShiftDirection('forward')}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-xs font-bold transition-all',
                            shiftDirection === 'forward'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          )}
                        >
                          + Forward
                        </button>
                        <button
                          type="button"
                          onClick={() => setShiftDirection('backward')}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-xs font-bold transition-all',
                            shiftDirection === 'backward'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          )}
                        >
                          − Backward
                        </button>
                      </div>

                      <div className="w-24">
                        <SpinnerInput
                          value={shiftAmount}
                          onChange={(val) =>
                            setShiftAmount(typeof val === 'number' ? Math.max(1, val) : 1)
                          }
                          className="w-full bg-slate-950/80"
                        />
                      </div>

                      <div className="flex bg-slate-950/80 rounded-xl p-0.5 border border-slate-700">
                        {(['minutes', 'hours', 'days'] as const).map((unit) => (
                          <button
                            key={unit}
                            type="button"
                            onClick={() => setShiftUnit(unit)}
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-xs font-bold capitalize transition-all',
                              shiftUnit === unit
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-400 hover:text-white'
                            )}
                          >
                            {unit}
                          </button>
                        ))}
                      </div>

                      {shiftPreviewExample && (
                        <span className="text-[11px] font-mono text-slate-400">
                          e.g. {shiftPreviewExample.before} →{' '}
                          <span className="text-indigo-300 font-bold">{shiftPreviewExample.after}</span>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={handleBatchShift}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all ml-auto"
                      >
                        Apply Shift
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Grouped Scrollable Session List */}
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-4 pr-1 pb-4">
                {groupedDays.length === 0 ? (
                  <div className="text-center py-16 text-slate-500 text-sm">
                    No sessions match the current filters.
                  </div>
                ) : (
                  groupedDays.map((group) => {
                    const dayAllSelected = group.sessions.every((s) => selectedIds.has(s.id));
                    const daySomeSelected = group.sessions.some((s) => selectedIds.has(s.id));

                    return (
                      <div key={group.dateKey} className="space-y-1.5">
                        {/* Day Group Header */}
                        <div className="flex items-center justify-between px-2 py-1 sticky top-0 bg-slate-900/95 backdrop-blur-sm z-10">
                          <button
                            type="button"
                            onClick={() => toggleSelectDay(group.sessions)}
                            className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-400 hover:text-indigo-400 transition-colors"
                          >
                            <span
                              className={cn(
                                'w-4 h-4 rounded flex items-center justify-center transition-colors',
                                dayAllSelected
                                  ? 'bg-indigo-600 text-white'
                                  : daySomeSelected
                                    ? 'bg-indigo-500/30 border border-indigo-400 text-indigo-300'
                                    : 'border border-slate-700 text-transparent'
                              )}
                            >
                              <Check size={11} strokeWidth={3} />
                            </span>
                            <span>{group.label}</span>
                          </button>
                          <span className="text-[11px] font-mono text-slate-500">
                            {group.sessions.length} session{group.sessions.length > 1 ? 's' : ''} ·{' '}
                            {Math.round(group.totalFocus)}m
                          </span>
                        </div>

                        {/* Day Rows */}
                        <div className="space-y-1.5">
                          {group.sessions.map((session) => {
                            const isSelected = selectedIds.has(session.id);
                            const dungeon = dungeons.find((d) => d.id === session.dungeonId);
                            const major = dungeon?.parentId
                              ? majorDungeons.find((m) => m.id === dungeon.parentId)
                              : null;
                            const dungeonName = resolveObjectiveName(session.dungeonId);
                            const hasDistractions =
                              session.distractions &&
                              (session.distractions.internal > 0 ||
                                session.distractions.external > 0 ||
                                session.distractions.unavoidable > 0);

                            return (
                              <div
                                key={session.id}
                                onClick={(e) => handleRowSelect(session.id, e)}
                                className={cn(
                                  'px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 select-none',
                                  isSelected
                                    ? 'bg-indigo-500/15 border-indigo-500/50'
                                    : 'bg-slate-950/50 border-slate-800/80 hover:border-slate-700'
                                )}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <span
                                    className={cn(
                                      'w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors',
                                      isSelected
                                        ? 'bg-indigo-600 text-white'
                                        : 'border border-slate-700 text-transparent'
                                    )}
                                  >
                                    <Check size={11} strokeWidth={3} />
                                  </span>

                                  <span className="font-mono text-xs font-bold text-slate-400 shrink-0 w-32 sm:w-36">
                                    {formatSessionSpan(session)}
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {major && (
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0 hidden sm:inline">
                                          {major.name} /
                                        </span>
                                      )}
                                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                                        {dungeonName}
                                      </span>
                                    </div>
                                    {session.note && (
                                      <p
                                        className="text-[11px] text-slate-400 italic truncate pr-1.5 mt-0.5"
                                        title={session.note}
                                      >
                                        {session.note}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0">
                                  {hasDistractions && (
                                    <div className="hidden sm:flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800">
                                      {session.distractions?.internal ? (
                                        <span className="text-indigo-400 flex items-center gap-0.5">
                                          <Brain size={10} />
                                          {session.distractions.internal}
                                        </span>
                                      ) : null}
                                      {session.distractions?.external ? (
                                        <span className="text-orange-400 flex items-center gap-0.5">
                                          <Wind size={10} />
                                          {session.distractions.external}
                                        </span>
                                      ) : null}
                                      {session.distractions?.unavoidable ? (
                                        <span className="text-rose-400 flex items-center gap-0.5">
                                          <Zap size={10} />
                                          {session.distractions.unavoidable}
                                        </span>
                                      ) : null}
                                    </div>
                                  )}

                                  <div className="text-xs font-mono text-right">
                                    <span className="text-indigo-400">
                                      <DurationText minutes={session.focusDuration ?? session.duration ?? 0} />
                                    </span>
                                    {(session.restDuration || 0) > 0 && (
                                      <span className="text-slate-500"> +<DurationText minutes={session.restDuration} /></span>
                                    )}
                                  </div>

                                  {onEditSession && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onEditSession(session);
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-indigo-500/20 text-slate-400 hover:text-indigo-400 transition-colors"
                                      title="Edit this session"
                                      aria-label="Edit session"
                                    >
                                      <Edit2 size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Delete Confirmation Modal */}
          <ConfirmModal
            isOpen={showDeleteConfirm}
            onClose={() => setShowDeleteConfirm(false)}
            onConfirm={handleConfirmDelete}
            type="danger"
            title="Delete Selected Sessions?"
            confirmText={`Delete ${selectedStats.count} Session${selectedStats.count === 1 ? '' : 's'}`}
            message={
              <div className="space-y-2">
                <p>
                  Permanently remove{' '}
                  <strong className="text-white">
                    {selectedStats.count} session{selectedStats.count === 1 ? '' : 's'}
                  </strong>{' '}
                  ({selectedStats.totalFocus}m focus)?
                </p>
                <p className="text-xs text-slate-400">
                  Dungeon progress, streaks, and earned XP/Gold from these sessions will be rolled back automatically.
                </p>
              </div>
            }
          />
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
};
