import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format, isValid, parseISO } from 'date-fns';
import {
  ArrowRight,
  Brain,
  Clock,
  Edit3,
  Filter,
  LayoutTemplate,
  RotateCcw,
  TrendingUp,
  Wind,
  Zap,
} from 'lucide-react';
import type { StudySession, Tag } from '../../../types';
import { cn } from '../../../lib/utils';
import { TAG_COLOR_STYLES } from '../../../lib/tags';
import {
  DeskBlock,
  describeStrokeArc,
  formatDurationPlain,
  formatMinutesHHMM,
  polar,
  roundedAnnularSector,
  TimeBreakdownAggregation,
  TimeBreakdownFocusItem,
  TimeBreakdownRange,
  UNTAGGED_HEX,
  UNTAGGED_ID,
} from '../../../lib/timeBreakdownUtils';
import { LocationIcon, resolveLocationHex } from '../../workstation/LocationIcon';
import { DurationText } from '../../common/DurationText';
import { STATS_POPOVER_TITLE_CLASS } from './SharedPopoverContent';
import type { SessionSubsetFilter } from '../DailySessionsModal';

const CX = 150;
const CY = 150;
const SANS_STACK = `"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

// Unified ring geometry across Day (24h Clock), 7 Days (7-Day Dial), and 30d / All Time (Share Ring)
// Both bands of a dual ring share one width (16) so the pair reads as a single unit;
// the 8px gap between them is what separates the layers, not the stroke weight.
const DUAL_OUT_R0 = 92;
const DUAL_OUT_R1 = 108; // mid = 100, width = 16
const DUAL_IN_R0 = 68;
const DUAL_IN_R1 = 84; // mid = 76, width = 16
const SINGLE_R0 = 76;
const SINGLE_R1 = 106; // mid = 91, width = 30

export interface RingSliceDef {
  id: string;
  kind: 'arc' | 'sector';
  ring: 'outer' | 'inner';
  parentId?: string;
  blockId?: string;
  dayIdx?: number;
  loc?: string;
  tagId?: string;
  childTags?: Set<string>;
  // Geometry
  startDeg: number;
  endDeg: number;
  midDeg: number;
  initS?: number;
  initE?: number;
  cornerR?: number;
  // For 'sector'
  baseR0?: number;
  baseR1?: number;
  expR0?: number;
  expR1?: number;
  // For 'arc'
  r?: number;
  baseW?: number;
  expW?: number;
  // Appearance
  fill?: string;
  stroke?: string;
  accentColor: string;
  glowColor: string;
  // Center Hub
  hubLabel: string;
  hubValue: string;
  hubSub: string;
  // Popover data payload
  popover:
    | { type: 'day-block'; block: DeskBlock }
    | { type: 'day-focus'; item: TimeBreakdownFocusItem; block: DeskBlock }
    | {
        type: 'wday-loc';
        dayIdx: number;
        dayShort: string;
        dateStr: string;
        loc: string;
        presence: number;
        focus: number;
        idle: number;
        conv: number;
      }
    | {
        type: 'wday-tag';
        dayIdx: number;
        dayShort: string;
        dateStr: string;
        loc?: string;
        tagId: string;
        tagName: string;
        tagHex: string;
        mins: number;
        pctOfDay: number;
        dayFocus: number;
        dayConv: number;
        weekTotal?: number;
        isIdle: boolean;
      }
    | {
        type: 'share-loc';
        loc: string;
        presence: number;
        focus: number;
        idle: number;
        conv: number;
        share: number;
      }
    | {
        type: 'share-tag';
        loc?: string;
        tagId: string;
        tagName: string;
        tagHex: string;
        mins: number;
        pctFocus: number;
        pctLoc?: number;
        pctDesk: number;
        sessions: number;
        avgSession: number;
        dph: number;
        distractions: number;
        distInternal: number;
        distExternal: number;
        distUnavoidable: number;
        isIdle: boolean;
      };
}

interface AnimEntry {
  cR0: number;
  cR1: number;
  tR0: number;
  tR1: number;
  cW: number;
  tW: number;
  cS: number;
  cE: number;
  tS: number;
  tE: number;
}

interface TimeBreakdownRingProps {
  agg: TimeBreakdownAggregation;
  range: TimeBreakdownRange;
  dayMode: 'clock' | 'share';
  weekMode: 'dial' | 'share';
  showLocRing: boolean;
  showTagRing: boolean;
  showIdle: boolean;
  focusedWeekDay: number | null;
  hoveredDaySlot: number | null;
  hoveredTagId: string | null;
  hoveredLoc: string | null;
  hoveredBlockId: string | null;
  selectedLocs: Set<string>;
  allLocations: string[];
  tags: Tag[];
  customIcons?: Record<string, string>;
  externalPinRequest?: { tagId?: string; nonce: number } | null;
  onHoverDaySlot: (idx: number | null) => void;
  onSelectWeekDay: (idx: number | null) => void;
  /** Jump straight into the Day view of one date in the week dial. */
  onJumpToDay?: (dateStr: string) => void;
  onEditBlock: (block: DeskBlock) => void;
  onEditSession?: (session: StudySession) => void;
  onOpenDailySessions?: (dateStr: string) => void;
  onOpenSessionSubset?: (filter: SessionSubsetFilter) => void;
  onChangeSessionLocation: (sessionId: string, newLoc: string) => void;
  onChangeBlockLocation?: (block: DeskBlock, newLoc: string) => void;
  onFilterSingleLocation: (loc: string | null) => void;
}

export const TimeBreakdownRing: React.FC<TimeBreakdownRingProps> = ({
  agg,
  range,
  dayMode,
  weekMode,
  showLocRing,
  showTagRing,
  showIdle,
  focusedWeekDay,
  hoveredDaySlot,
  hoveredTagId,
  hoveredLoc,
  hoveredBlockId,
  selectedLocs,
  allLocations,
  tags,
  customIcons,
  externalPinRequest,
  onHoverDaySlot,
  onSelectWeekDay,
  onJumpToDay,
  onEditBlock,
  onEditSession,
  onOpenDailySessions,
  onOpenSessionSubset,
  onChangeSessionLocation,
  onChangeBlockLocation,
  onFilterSingleLocation,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const pathRefs = useRef<Map<string, SVGPathElement>>(new Map());
  const animRef = useRef<Map<string, AnimEntry>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastExtractedRef = useRef<number | null>(null);

  const [hoveredSliceId, setHoveredSliceId] = useState<string | null>(null);
  const [pinnedSliceId, setPinnedSliceId] = useState<string | null>(null);
  const [popStyle, setPopStyle] = useState<React.CSSProperties | null>(null);

  const hoverOpenTimer = useRef<number | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);
  const pointerInPopoverRef = useRef(false);

  // A location layer with nothing to show would paint an empty ring and, worse,
  // take the tag ring down with it (the tag slices only exist inside the location
  // loop). When the range carries no location at all, fall back to tags-only.
  const hasAnyLoc =
    range === '7d'
      ? agg.dayRows.some((d) => d.locs.some((L) => (showIdle ? L.presence : L.focus) > 0))
      : agg.locList.some((L) => (showIdle ? L.presence : L.focus) > 0);
  const showLoc = showLocRing && hasAnyLoc;
  const showTag = showTagRing;
  const bothRings = showLoc && showTag;

  const isDayClock = range === 'day' && dayMode === 'clock';
  const isWeekDial = range === '7d' && weekMode === 'dial';

  // Helper to resolve tag display metadata
  const getTagInfo = useCallback(
    (tagId: string) => {
      if (tagId === 'Idle') return { name: 'Idle', hex: '#94a3b8' };
      if (tagId === UNTAGGED_ID) return { name: 'Untagged', hex: UNTAGGED_HEX };
      const t = tags.find((x) => x.id === tagId);
      if (!t) return { name: 'Untagged', hex: UNTAGGED_HEX };
      return { name: t.name, hex: (TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.indigo).hex };
    },
    [tags]
  );

  // Build declarative slice definitions
  const { slices, weekDialMeta } = useMemo(() => {
    const list: RingSliceDef[] = [];
    let dialMeta: {
      dayRows: typeof agg.dayRows;
      extractedIdx: number | null;
      maxDayVal: number;
      OUT_R0: number;
      OUT_R1: number;
      IN_R0: number;
      IN_R1: number;
      DAY_STEP: number;
    } | null = null;

    const UNIFIED_OUT_R0 = bothRings ? DUAL_OUT_R0 : SINGLE_R0;
    const UNIFIED_OUT_R1 = bothRings ? DUAL_OUT_R1 : SINGLE_R1;
    const UNIFIED_IN_R0 = bothRings ? DUAL_IN_R0 : SINGLE_R0;
    const UNIFIED_IN_R1 = bothRings ? DUAL_IN_R1 : SINGLE_R1;

    if (isDayClock) {
      const OUT_R = (UNIFIED_OUT_R0 + UNIFIED_OUT_R1) / 2;
      const OUT_W = UNIFIED_OUT_R1 - UNIFIED_OUT_R0;
      const IN_R = (UNIFIED_IN_R0 + UNIFIED_IN_R1) / 2;
      const IN_W = UNIFIED_IN_R1 - UNIFIED_IN_R0;

      const blocks = agg.dayBlocks;
      for (const blk of blocks) {
        const isUnlocated = Boolean(blk.unlocated || !blk.loc);
        const locHex = !isUnlocated ? resolveLocationHex(blk.loc, customIcons) : '#64748b';
        const sDeg = (blk.s / 1440) * 360;
        const spanDeg = Math.max(2.5, ((blk.sortE - blk.sortS) / 1440) * 360);
        const eDeg = sDeg + spanDeg;
        const pid = `pres-${blk.id}`;

        if (showLoc && !isUnlocated) {
          list.push({
            id: pid,
            kind: 'arc',
            ring: 'outer',
            blockId: blk.id,
            loc: blk.loc,
            childTags: new Set(blk.items.map((f) => f.tagId)),
            startDeg: sDeg,
            endDeg: eDeg,
            midDeg: sDeg + spanDeg / 2,
            r: OUT_R,
            baseW: OUT_W,
            expW: OUT_W + 6,
            stroke: locHex,
            accentColor: locHex,
            glowColor: `${locHex}77`,
            hubLabel: blk.loc,
            hubValue: formatDurationPlain(blk.duration),
            hubSub: `${formatMinutesHHMM(blk.s)}–${formatMinutesHHMM(blk.e)} · ${blk.conv}%`,
            popover: { type: 'day-block', block: blk },
          });
        }

        if (showTag) {
          for (const f of blk.items) {
            const fsDeg = (f.s / 1440) * 360;
            const fSpanDeg = Math.max(2.2, ((f.sortE - f.sortS) / 1440) * 360);
            const feDeg = fsDeg + fSpanDeg;
            list.push({
              id: `foc-${f.id}`,
              kind: 'arc',
              ring: 'inner',
              parentId: showLoc && !isUnlocated ? pid : undefined,
              blockId: blk.id,
              loc: isUnlocated ? undefined : blk.loc,
              tagId: f.tagId,
              startDeg: fsDeg,
              endDeg: feDeg,
              midDeg: fsDeg + fSpanDeg / 2,
              r: IN_R,
              baseW: IN_W,
              expW: IN_W + 7,
              stroke: f.tagHex,
              accentColor: f.tagHex,
              glowColor: `${f.tagHex}77`,
              hubLabel: f.tagName,
              hubValue: formatDurationPlain(f.focusMins),
              hubSub: isUnlocated
                ? `${formatMinutesHHMM(f.s)}–${formatMinutesHHMM(f.e)}`
                : `${formatMinutesHHMM(f.s)}–${formatMinutesHHMM(f.e)} · ${blk.loc}`,
              popover: { type: 'day-focus', item: f, block: blk },
            });
          }
        }
      }
    } else if (isWeekDial) {
      const OUT_R0 = UNIFIED_OUT_R0;
      const OUT_R1 = UNIFIED_OUT_R1;
      const IN_R0 = UNIFIED_IN_R0;
      const IN_R1 = UNIFIED_IN_R1;
      const DAY_STEP = 360 / 7;
      const SLOT_PAD = 3.2;
      const SLOT_SPAN = DAY_STEP - SLOT_PAD * 2;
      const SEG_GAP = 1.2;

      const dayRows = agg.dayRows;
      const dayVals = dayRows.map((d) => (showIdle ? d.presence : d.focus));
      const maxDayVal = Math.max(60, ...dayVals);
      const extractedIdx =
        focusedWeekDay !== null && dayRows[focusedWeekDay] ? focusedWeekDay : null;

      dialMeta = {
        dayRows,
        extractedIdx,
        maxDayVal,
        OUT_R0,
        OUT_R1,
        IN_R0,
        IN_R1,
        DAY_STEP,
      };

      const mountDayArcs = (
        dr: (typeof dayRows)[number],
        rangeStart: number,
        rangeSpan: number,
        segGap: number,
        cornerR: number,
        initStart: number,
        initSpan: number
      ) => {
        const drVal = showIdle ? dr.presence : dr.focus;
        if (drVal <= 0) return;
        const initRatio = initSpan / Math.max(1, rangeSpan);
        // A week can mix located and unlocated days; a day without locations keeps
        // its tag ring instead of vanishing. The test is "do locations explain the
        // WHOLE day", not "does any location exist": a day whose only location is an
        // empty desk interval (presence, zero focus) must not be handed to the
        // location loop, which would then draw nothing and hide every tag.
        const locCovered = dr.locs.reduce((a, L) => a + (showIdle ? L.presence : L.focus), 0);
        const dayHasLoc = showLoc && dr.locs.length > 0 && locCovered >= drVal - 0.5;

        if (dayHasLoc) {
          let cur = rangeStart;
          let initCur = initStart;
          dr.locs.forEach((L, lIdx) => {
            const lVal = showIdle ? L.presence : L.focus;
            if (lVal <= 0) return;
            const frac = lVal / drVal;
            const span = frac * rangeSpan;
            const iSpan = frac * initSpan;
            const padL = dr.locs.length === 1 && rangeSpan >= 359 ? 0 : lIdx === 0 ? 0 : segGap / 2;
            const padR =
              dr.locs.length === 1 && rangeSpan >= 359
                ? 0
                : lIdx === dr.locs.length - 1
                  ? 0
                  : segGap / 2;
            const sDeg = cur + padL;
            const eDeg = cur + span - padR;
            const cS = initCur + padL * initRatio;
            const cE = initCur + iSpan - padR * initRatio;
            cur += span;
            initCur += iSpan;
            if (eDeg - sDeg < 0.7) return;

            const oid = `wday-${dr.idx}-loc-${L.loc}`;
            const childTags = new Set(Object.keys(L.tags));
            if (L.idle > 0) childTags.add('Idle');

            list.push({
              id: oid,
              kind: 'sector',
              ring: 'outer',
              dayIdx: dr.idx,
              loc: L.loc,
              childTags,
              startDeg: sDeg,
              endDeg: eDeg,
              midDeg: (sDeg + eDeg) / 2,
              initS: cS,
              initE: cE,
              cornerR,
              baseR0: OUT_R0,
              baseR1: OUT_R1,
              expR0: OUT_R0 - 1.5,
              expR1: OUT_R1 + 6,
              fill: L.hex,
              accentColor: L.hex,
              glowColor: `${L.hex}66`,
              hubLabel: `${dr.short} · ${L.loc}`,
              hubValue: `${L.conv}%`,
              hubSub: `${formatDurationPlain(L.focus)} / ${formatDurationPlain(L.presence)}`,
              popover: {
                type: 'wday-loc',
                dayIdx: dr.idx,
                dayShort: dr.short,
                dateStr: dr.dateStr,
                loc: L.loc,
                presence: L.presence,
                focus: L.focus,
                idle: L.idle,
                conv: L.conv,
              },
            });
          });
        }

        if (showTag) {
          if (dayHasLoc) {
            let locCur = rangeStart;
            let locInitCur = initStart;
            dr.locs.forEach((L, lIdx) => {
              const lVal = showIdle ? L.presence : L.focus;
              if (lVal <= 0) return;
              const locFrac = lVal / drVal;
              const locSpan = locFrac * rangeSpan;
              const locInitSpan = locFrac * initSpan;
              const lPadL =
                dr.locs.length === 1 && rangeSpan >= 359 ? 0 : lIdx === 0 ? 0 : segGap / 2;
              const lPadR =
                dr.locs.length === 1 && rangeSpan >= 359
                  ? 0
                  : lIdx === dr.locs.length - 1
                    ? 0
                    : segGap / 2;
              const ls = locCur + lPadL;
              const le = locCur + locSpan - lPadR;
              const lis = locInitCur + lPadL * initRatio;
              const lie = locInitCur + locInitSpan - lPadR * initRatio;
              locCur += locSpan;
              locInitCur += locInitSpan;

              const children: Array<{
                isIdle: boolean;
                tagId: string;
                tagName: string;
                mins: number;
                fill: string;
                accent: string;
                glow: string;
              }> = Object.entries(L.tags)
                .sort((a, b) => b[1] - a[1])
                .map(([tId, mins]) => {
                  const info = getTagInfo(tId);
                  return {
                    isIdle: false,
                    tagId: tId,
                    tagName: info.name,
                    mins,
                    fill: info.hex,
                    accent: info.hex,
                    glow: `${info.hex}66`,
                  };
                });
              if (showIdle && L.idle > 0) {
                children.push({
                  isIdle: true,
                  tagId: 'Idle',
                  tagName: 'Idle',
                  mins: L.idle,
                  fill: 'url(#tbHatchPattern)',
                  accent: '#94a3b8',
                  glow: 'rgba(148,163,184,0.45)',
                });
              }

              const innerSubGap = extractedIdx !== null ? 1.8 : 0.9;
              let subCur = ls;
              let subInitCur = lis;
              children.forEach((ch, cIdx) => {
                const frac = ch.mins / lVal;
                const span = frac * (le - ls);
                const iSpan = frac * (lie - lis);
                const padL =
                  children.length === 1 && le - ls >= 359 ? 0 : cIdx === 0 ? 0 : innerSubGap / 2;
                const padR =
                  children.length === 1 && le - ls >= 359
                    ? 0
                    : cIdx === children.length - 1
                      ? 0
                      : innerSubGap / 2;
                const sDeg = subCur + padL;
                const eDeg = subCur + span - padR;
                const cS = subInitCur + padL * initRatio;
                const cE = subInitCur + iSpan - padR * initRatio;
                subCur += span;
                subInitCur += iSpan;
                if (eDeg - sDeg < 0.6) return;

                const pctOfDay = dr.presence ? (ch.mins / dr.presence) * 100 : 0;
                const weekRow = agg.tagEntries.find((r) => r.tagId === ch.tagId);
                list.push({
                  id: `wday-${dr.idx}-loc-${L.loc}-tag-${ch.tagId}`,
                  kind: 'sector',
                  ring: 'inner',
                  parentId: `wday-${dr.idx}-loc-${L.loc}`,
                  dayIdx: dr.idx,
                  loc: L.loc,
                  tagId: ch.tagId,
                  startDeg: sDeg,
                  endDeg: eDeg,
                  midDeg: (sDeg + eDeg) / 2,
                  initS: cS,
                  initE: cE,
                  cornerR,
                  baseR0: IN_R0,
                  baseR1: IN_R1,
                  expR0: IN_R0 - 4,
                  expR1: IN_R1 + 4.5,
                  fill: ch.fill,
                  accentColor: ch.accent,
                  glowColor: ch.glow,
                  hubLabel: `${ch.tagName} · ${L.loc}`,
                  hubValue: formatDurationPlain(ch.mins),
                  hubSub: `${dr.short} · ${pctOfDay.toFixed(0)}% of day`,
                  popover: {
                    type: 'wday-tag',
                    dayIdx: dr.idx,
                    dayShort: dr.short,
                    dateStr: dr.dateStr,
                    loc: L.loc,
                    tagId: ch.tagId,
                    tagName: ch.tagName,
                    tagHex: ch.accent,
                    mins: ch.mins,
                    pctOfDay,
                    dayFocus: dr.focus,
                    dayConv: dr.conv,
                    weekTotal: weekRow?.mins,
                    isIdle: ch.isIdle,
                  },
                });
              });
            });
          } else {
            const children: Array<{
              isIdle: boolean;
              tagId: string;
              tagName: string;
              mins: number;
              fill: string;
              accent: string;
              glow: string;
            }> = Object.entries(dr.tags)
              .sort((a, b) => b[1] - a[1])
              .map(([tId, mins]) => {
                const info = getTagInfo(tId);
                return {
                  isIdle: false,
                  tagId: tId,
                  tagName: info.name,
                  mins,
                  fill: info.hex,
                  accent: info.hex,
                  glow: `${info.hex}66`,
                };
              });
            if (showIdle && dr.idle > 0) {
              children.push({
                isIdle: true,
                tagId: 'Idle',
                tagName: 'Idle',
                mins: dr.idle,
                fill: 'url(#tbHatchPattern)',
                accent: '#94a3b8',
                glow: 'rgba(148,163,184,0.45)',
              });
            }

            let iCur = rangeStart;
            let iInitCur = initStart;
            children.forEach((ch, cIdx) => {
              const frac = ch.mins / drVal;
              const span = frac * rangeSpan;
              const iSpan = frac * initSpan;
              const padL =
                children.length === 1 && rangeSpan >= 359 ? 0 : cIdx === 0 ? 0 : segGap / 2;
              const padR =
                children.length === 1 && rangeSpan >= 359
                  ? 0
                  : cIdx === children.length - 1
                    ? 0
                    : segGap / 2;
              const sDeg = iCur + padL;
              const eDeg = iCur + span - padR;
              const cS = iInitCur + padL * initRatio;
              const cE = iInitCur + iSpan - padR * initRatio;
              iCur += span;
              iInitCur += iSpan;
              if (eDeg - sDeg < 0.7) return;

              const pctOfDay = dr.presence ? (ch.mins / dr.presence) * 100 : 0;
              const weekRow = agg.tagEntries.find((r) => r.tagId === ch.tagId);
              list.push({
                id: `wday-${dr.idx}-tag-${ch.tagId}`,
                kind: 'sector',
                ring: 'inner',
                dayIdx: dr.idx,
                tagId: ch.tagId,
                startDeg: sDeg,
                endDeg: eDeg,
                midDeg: (sDeg + eDeg) / 2,
                initS: cS,
                initE: cE,
                cornerR,
                baseR0: IN_R0,
                baseR1: IN_R1,
                expR0: IN_R0 - 4,
                expR1: IN_R1 + (bothRings ? 4.5 : 6.5),
                fill: ch.fill,
                accentColor: ch.accent,
                glowColor: ch.glow,
                hubLabel: `${dr.short} · ${ch.tagName}`,
                hubValue: formatDurationPlain(ch.mins),
                hubSub: ch.isIdle
                  ? `${pctOfDay.toFixed(0)}% of day desk`
                  : `${pctOfDay.toFixed(0)}% of day · conv ${dr.conv}%`,
                popover: {
                  type: 'wday-tag',
                  dayIdx: dr.idx,
                  dayShort: dr.short,
                  dateStr: dr.dateStr,
                  tagId: ch.tagId,
                  tagName: ch.tagName,
                  tagHex: ch.accent,
                  mins: ch.mins,
                  pctOfDay,
                  dayFocus: dr.focus,
                  dayConv: dr.conv,
                  weekTotal: weekRow?.mins,
                  isIdle: ch.isIdle,
                },
              });
            });
          }
        }
      };

      if (extractedIdx !== null) {
        const dr = dayRows[extractedIdx];
        const drVal = showIdle ? dr.presence : dr.focus;
        const wedgeStart = dr.idx * DAY_STEP + SLOT_PAD;
        const wedgeSpan = Math.max(6, (drVal / maxDayVal) * SLOT_SPAN);
        const animateUnfurl = lastExtractedRef.current !== extractedIdx;
        const fullGap = dr.locs.length > 1 ? 3.2 : 0;
        mountDayArcs(
          dr,
          fullGap / 2,
          360 - fullGap,
          2.8,
          5.5,
          animateUnfurl ? wedgeStart : fullGap / 2,
          animateUnfurl ? wedgeSpan : 360 - fullGap
        );
      } else {
        dayRows.forEach((dr) => {
          const drVal = showIdle ? dr.presence : dr.focus;
          const slotStart = dr.idx * DAY_STEP + SLOT_PAD;
          const fillSpan = Math.max(6, (drVal / maxDayVal) * SLOT_SPAN);
          const animateFold = lastExtractedRef.current === dr.idx;
          mountDayArcs(
            dr,
            slotStart,
            fillSpan,
            SEG_GAP,
            4.5,
            animateFold ? 0 : slotStart,
            animateFold ? 360 : fillSpan
          );
        });
      }
    } else {
      // Proportional Share Ring / Sunburst (identical outer/inner diameter to Day & 7-Day modes)
      const OUT_R0 = UNIFIED_OUT_R0;
      const OUT_R1 = UNIFIED_OUT_R1;
      const IN_R0 = UNIFIED_IN_R0;
      const IN_R1 = UNIFIED_IN_R1;
      const LOC_GAP = agg.locList.length > 1 ? 3.2 : 0;
      const SUB_GAP = 1.8;

      if (!showLoc && showTag) {
        // Unified Tag-Only Ring
        const items: Array<{
          isIdle: boolean;
          tagId: string;
          tagName: string;
          mins: number;
          fill: string;
          accent: string;
          glow: string;
          sessions: number;
          avgSession: number;
          pctFocus: number;
          dph: number;
          distractions: number;
          distInternal: number;
          distExternal: number;
          distUnavoidable: number;
        }> = agg.tagEntries.map((r) => ({
          isIdle: false,
          tagId: r.tagId,
          tagName: r.name,
          mins: r.mins,
          fill: r.hex,
          accent: r.hex,
          glow: `${r.hex}66`,
          sessions: r.sessions,
          avgSession: r.avgSession,
          pctFocus: r.pctFocus,
          dph: r.dph,
          distractions: r.distractions,
          distInternal: r.distInternal,
          distExternal: r.distExternal,
          distUnavoidable: r.distUnavoidable,
        }));
        if (showIdle && agg.idle > 0) {
          items.push({
            isIdle: true,
            tagId: 'Idle',
            tagName: 'Idle',
            mins: agg.idle,
            fill: 'url(#tbHatchPattern)',
            accent: '#94a3b8',
            glow: 'rgba(148,163,184,0.45)',
            sessions: 0,
            avgSession: 0,
            pctFocus: 0,
            dph: 0,
            distractions: 0,
            distInternal: 0,
            distExternal: 0,
            distUnavoidable: 0,
          });
        }
        const total = items.reduce((a, b) => a + b.mins, 0);
        const gap = items.length > 1 ? 2.4 : 0;
        let cursor = 0;
        items.forEach((it) => {
          if (total <= 0) return;
          const span = (it.mins / total) * 360;
          const sDeg = cursor + gap / 2;
          const eDeg = cursor + span - gap / 2;
          cursor += span;
          if (eDeg - sDeg < 0.8) return;
          const pctDesk = agg.presence ? (it.mins / agg.presence) * 100 : 0;
          list.push({
            id: `tagonly-${it.tagId}`,
            kind: 'sector',
            ring: 'inner',
            tagId: it.tagId,
            startDeg: sDeg,
            endDeg: eDeg,
            midDeg: (sDeg + eDeg) / 2,
            cornerR: 6,
            baseR0: IN_R0,
            baseR1: IN_R1,
            expR0: IN_R0 - 3,
            expR1: IN_R1 + 7,
            fill: it.fill,
            accentColor: it.accent,
            glowColor: it.glow,
            hubLabel: it.tagName,
            hubValue: it.isIdle ? `${pctDesk.toFixed(0)}%` : formatDurationPlain(it.mins),
            hubSub: it.isIdle
              ? `${formatDurationPlain(it.mins)} unused`
              : `${it.pctFocus.toFixed(1)}% of focus`,
            popover: {
              type: 'share-tag',
              tagId: it.tagId,
              tagName: it.tagName,
              tagHex: it.accent,
              mins: it.mins,
              pctFocus: it.pctFocus,
              pctDesk,
              sessions: it.sessions,
              avgSession: it.avgSession,
              dph: it.dph,
              distractions: it.distractions,
              distInternal: it.distInternal,
              distExternal: it.distExternal,
              distUnavoidable: it.distUnavoidable,
              isIdle: it.isIdle,
            },
          });
        });
      } else {
        const denom = !showTag || showIdle ? agg.presence : agg.focus;
        if (denom > 0) {
          let cursor = 0;
          agg.locList.forEach((L) => {
            const locVal = !showTag || showIdle ? L.presence : L.focus;
            if (locVal <= 0) return;
            const rawSpan = (locVal / denom) * 360;
            const sDeg = cursor + LOC_GAP / 2;
            const eDeg = cursor + rawSpan - LOC_GAP / 2;
            cursor += rawSpan;
            if (eDeg - sDeg < 0.8) return;

            const locId = `loc-${L.loc}`;
            const childTags = new Set(Object.keys(L.tags));
            if (L.idle > 0) childTags.add('Idle');

            list.push({
              id: locId,
              kind: 'sector',
              ring: 'outer',
              loc: L.loc,
              childTags,
              startDeg: sDeg,
              endDeg: eDeg,
              midDeg: (sDeg + eDeg) / 2,
              cornerR: 5.5,
              baseR0: OUT_R0,
              baseR1: OUT_R1,
              expR0: OUT_R0 - 1.5,
              expR1: OUT_R1 + 7,
              fill: L.hex,
              accentColor: L.hex,
              glowColor: `${L.hex}66`,
              hubLabel: L.loc,
              hubValue: `${L.conv}%`,
              hubSub: `${formatDurationPlain(L.focus)} / ${formatDurationPlain(L.presence)}`,
              popover: {
                type: 'share-loc',
                loc: L.loc,
                presence: L.presence,
                focus: L.focus,
                idle: L.idle,
                conv: L.conv,
                share: L.share,
              },
            });

            if (showTag) {
              const children: Array<{
                isIdle: boolean;
                tagId: string;
                tagName: string;
                mins: number;
                fill: string;
                accent: string;
                glow: string;
              }> = Object.entries(L.tags)
                .sort((a, b) => b[1] - a[1])
                .map(([tId, mins]) => {
                  const info = getTagInfo(tId);
                  return {
                    isIdle: false,
                    tagId: tId,
                    tagName: info.name,
                    mins,
                    fill: info.hex,
                    accent: info.hex,
                    glow: `${info.hex}66`,
                  };
                });
              if (showIdle && L.idle > 0) {
                children.push({
                  isIdle: true,
                  tagId: 'Idle',
                  tagName: 'Idle',
                  mins: L.idle,
                  fill: 'url(#tbHatchPattern)',
                  accent: '#94a3b8',
                  glow: 'rgba(148,163,184,0.45)',
                });
              }

              const innerSpanAvail = eDeg - sDeg;
              let subCursor = sDeg;
              children.forEach((ch, idx) => {
                const frac = ch.mins / locVal;
                const span = frac * innerSpanAvail;
                const padL = idx === 0 ? 0 : SUB_GAP / 2;
                const padR = idx === children.length - 1 ? 0 : SUB_GAP / 2;
                const is = subCursor + padL;
                const ie = subCursor + span - padR;
                subCursor += span;
                if (ie - is < 0.8) return;

                const pctOfLoc = L.presence ? (ch.mins / L.presence) * 100 : 0;
                const pctOfFocus = agg.focus ? (ch.mins / agg.focus) * 100 : 0;
                const pctDesk = agg.presence ? (ch.mins / agg.presence) * 100 : 0;
                const tagRow = agg.tagEntries.find((r) => r.tagId === ch.tagId);

                list.push({
                  id: `${locId}-${ch.tagId}`,
                  kind: 'sector',
                  ring: 'inner',
                  parentId: locId,
                  loc: L.loc,
                  tagId: ch.tagId,
                  startDeg: is,
                  endDeg: ie,
                  midDeg: (is + ie) / 2,
                  cornerR: 5,
                  baseR0: IN_R0,
                  baseR1: IN_R1,
                  expR0: IN_R0 - 4,
                  expR1: IN_R1 + 5,
                  fill: ch.fill,
                  accentColor: ch.accent,
                  glowColor: ch.glow,
                  hubLabel: ch.isIdle ? `Idle · ${L.loc}` : ch.tagName,
                  hubValue: ch.isIdle ? `${pctOfLoc.toFixed(0)}%` : formatDurationPlain(ch.mins),
                  hubSub: ch.isIdle
                    ? `${formatDurationPlain(ch.mins)} unused`
                    : `${pctOfFocus.toFixed(1)}% focus · ${L.loc}`,
                  popover: {
                    type: 'share-tag',
                    loc: L.loc,
                    tagId: ch.tagId,
                    tagName: ch.tagName,
                    tagHex: ch.accent,
                    mins: ch.mins,
                    pctFocus: pctOfFocus,
                    pctLoc: pctOfLoc,
                    pctDesk,
                    sessions: tagRow?.sessions || 1,
                    avgSession: tagRow?.avgSession || ch.mins,
                    dph: tagRow?.dph || 0,
                    distractions: tagRow?.distractions || 0,
                    distInternal: tagRow?.distInternal || 0,
                    distExternal: tagRow?.distExternal || 0,
                    distUnavoidable: tagRow?.distUnavoidable || 0,
                    isIdle: ch.isIdle,
                  },
                });
              });
            }
          });
        }
      }
    }

    return { slices: list, weekDialMeta: dialMeta };
  }, [
    agg,
    bothRings,
    customIcons,
    focusedWeekDay,
    getTagInfo,
    isDayClock,
    isWeekDial,
    showIdle,
    showLoc,
    showTag,
  ]);

  useEffect(() => {
    lastExtractedRef.current = focusedWeekDay;
  }, [focusedWeekDay]);

  const sliceMap = useMemo(() => {
    const m = new Map<string, RingSliceDef>();
    slices.forEach((s) => m.set(s.id, s));
    return m;
  }, [slices]);

  // Clear pinned/hovered slice on mode, range, or day-extraction transitions
  useEffect(() => {
    setPinnedSliceId(null);
    setHoveredSliceId(null);
  }, [range, dayMode, weekMode, focusedWeekDay]);

  // Clear pinned/hovered slice if it no longer exists after filter/range change
  useEffect(() => {
    if (pinnedSliceId && !sliceMap.has(pinnedSliceId)) setPinnedSliceId(null);
    if (hoveredSliceId && !sliceMap.has(hoveredSliceId)) setHoveredSliceId(null);
  }, [sliceMap, pinnedSliceId, hoveredSliceId]);

  // Handle external pin request (clicking a tag row or composition bar segment on the right)
  useEffect(() => {
    if (!externalPinRequest?.tagId) return;
    const match = slices.find((s) => s.tagId === externalPinRequest.tagId);
    if (match) {
      setPinnedSliceId((prev) => (prev === match.id ? null : match.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPinRequest?.nonce]);

  const activeSliceId = pinnedSliceId || hoveredSliceId;
  const activeSlice = activeSliceId ? sliceMap.get(activeSliceId) || null : null;

  // Compute highlight / dim state for each slice and run 60fps SVG morph animation
  useEffect(() => {
    const nextAnim = new Map<string, AnimEntry>();

    for (const s of slices) {
      const prev = animRef.current.get(s.id);
      const primary = activeSlice;

      let active = false;
      let related = false;

      if (primary) {
        if (s.id === primary.id) active = true;
        else if (primary.ring === 'inner' && s.id === primary.parentId) related = true;
        else if (primary.ring === 'outer' && s.parentId === primary.id) related = true;
        else if (primary.tagId && s.tagId === primary.tagId) related = true;
      } else if (hoveredTagId) {
        if (s.tagId === hoveredTagId) active = true;
        else if (s.childTags && s.childTags.has(hoveredTagId)) related = true;
      } else if (hoveredLoc) {
        if (s.loc === hoveredLoc) active = true;
      } else if (hoveredBlockId) {
        if (s.blockId === hoveredBlockId) active = true;
      } else if (hoveredDaySlot !== null && isWeekDial && focusedWeekDay === null) {
        if (s.dayIdx === hoveredDaySlot) active = true;
      }

      const anyFilter = Boolean(
        primary ||
          hoveredTagId ||
          hoveredLoc ||
          hoveredBlockId ||
          (hoveredDaySlot !== null && isWeekDial && focusedWeekDay === null)
      );
      const dimmed = anyFilter && !active && !related;

      const el = pathRefs.current.get(s.id);
      if (el) {
        el.style.opacity = dimmed ? '0.24' : related ? '0.94' : '1';
      }

      const baseR0 = s.baseR0 ?? 0;
      const baseR1 = s.baseR1 ?? 0;
      const expR0 = s.expR0 ?? baseR0;
      const expR1 = s.expR1 ?? baseR1;
      const baseW = s.baseW ?? 12;
      const expW = s.expW ?? baseW;

      const tR0 = active ? expR0 : related ? baseR0 - 1 : baseR0;
      const tR1 = active ? expR1 : related ? baseR1 + 2 : baseR1;
      const tW = active ? expW : related ? baseW + 2.5 : baseW;

      const startS = prev ? prev.cS : s.initS ?? s.startDeg;
      const startE = prev ? prev.cE : s.initE ?? s.endDeg;

      nextAnim.set(s.id, {
        cR0: prev ? prev.cR0 : baseR0,
        cR1: prev ? prev.cR1 : baseR1,
        tR0,
        tR1,
        cW: prev ? prev.cW : baseW,
        tW,
        cS: startS,
        cE: startE,
        tS: s.startDeg,
        tE: s.endDeg,
      });
    }

    animRef.current = nextAnim;

    const tick = () => {
      let moving = false;
      for (const s of slices) {
        const a = animRef.current.get(s.id);
        const el = pathRefs.current.get(s.id);
        if (!a || !el) continue;

        if (s.kind === 'sector') {
          const d0 = a.tR0 - a.cR0;
          const d1 = a.tR1 - a.cR1;
          const dS = a.tS - a.cS;
          const dE = a.tE - a.cE;
          if (
            Math.abs(d0) > 0.04 ||
            Math.abs(d1) > 0.04 ||
            Math.abs(dS) > 0.08 ||
            Math.abs(dE) > 0.08
          ) {
            a.cR0 += d0 * 0.24;
            a.cR1 += d1 * 0.24;
            a.cS += dS * 0.2;
            a.cE += dE * 0.2;
            moving = true;
          } else {
            a.cR0 = a.tR0;
            a.cR1 = a.tR1;
            a.cS = a.tS;
            a.cE = a.tE;
          }
          el.setAttribute(
            'd',
            roundedAnnularSector(CX, CY, a.cR0, a.cR1, a.cS, a.cE, s.cornerR ?? 5)
          );
        } else {
          const dw = a.tW - a.cW;
          if (Math.abs(dw) > 0.04) {
            a.cW += dw * 0.26;
            moving = true;
          } else {
            a.cW = a.tW;
          }
          el.setAttribute('stroke-width', a.cW.toFixed(2));
        }
      }
      if (moving) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    slices,
    activeSlice,
    hoveredTagId,
    hoveredLoc,
    hoveredBlockId,
    hoveredDaySlot,
    isWeekDial,
    focusedWeekDay,
  ]);

  // Strictly-outward fixed popover positioning (never covers ring center hub!)
  const computePopoverPos = useCallback(() => {
    if (!activeSlice || !stageRef.current) {
      setPopStyle(null);
      return;
    }
    const rect = stageRef.current.getBoundingClientRect();
    const scale = rect.width / 300;
    const rad = ((activeSlice.midDeg - 90) * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const ringOuterR = 116;

    const cxPx = rect.left + rect.width / 2;
    const cyPx = rect.top + rect.height / 2;
    const outerEdgePx = ringOuterR * scale;
    const gap = 14;
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = Math.min(230, vw - margin * 2);
    const popH = popoverRef.current?.offsetHeight || 210;

    const rAnchor =
      activeSlice.kind === 'arc'
        ? activeSlice.r ?? 90
        : ((activeSlice.baseR0 ?? 72) + (activeSlice.baseR1 ?? 104)) / 2;
    const sliceX = cxPx + ux * rAnchor * scale;
    const sliceY = cyPx + uy * rAnchor * scale;

    const clampX = (x: number) => Math.max(margin, Math.min(x, vw - popW - margin));
    const clampY = (y: number) => Math.max(margin, Math.min(y, vh - popH - margin));

    const candidates = [
      {
        side: 'right',
        left: cxPx + outerEdgePx + gap,
        top: clampY(sliceY - popH / 2),
        fit: cxPx + outerEdgePx + gap + popW <= vw - margin,
        score: ux,
      },
      {
        side: 'left',
        left: cxPx - outerEdgePx - gap - popW,
        top: clampY(sliceY - popH / 2),
        fit: cxPx - outerEdgePx - gap - popW >= margin,
        score: -ux,
      },
      {
        side: 'below',
        left: clampX(sliceX - popW / 2),
        top: cyPx + outerEdgePx + gap,
        fit: cyPx + outerEdgePx + gap + popH <= vh - margin,
        score: uy,
      },
      {
        side: 'above',
        left: clampX(sliceX - popW / 2),
        top: cyPx - outerEdgePx - gap - popH,
        fit: cyPx - outerEdgePx - gap - popH >= margin,
        score: -uy,
      },
    ];

    const fitting = candidates.filter((c) => c.fit);
    const best = (fitting.length ? fitting : candidates).sort((a, b) => b.score - a.score)[0];
    setPopStyle({
      position: 'fixed',
      left: `${Math.round(clampX(best.left))}px`,
      top: `${Math.round(clampY(best.top))}px`,
      width: `${popW}px`,
    });
  }, [activeSlice, isDayClock, isWeekDial]);

  useEffect(() => {
    if (!activeSlice) {
      setPopStyle(null);
      return;
    }
    computePopoverPos();
    const rafId = requestAnimationFrame(computePopoverPos);
    window.addEventListener('scroll', computePopoverPos, true);
    window.addEventListener('resize', computePopoverPos);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', computePopoverPos, true);
      window.removeEventListener('resize', computePopoverPos);
    };
  }, [activeSlice, computePopoverPos]);

  // Dismiss pinned popover on global click or Escape
  useEffect(() => {
    if (!pinnedSliceId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (stageRef.current?.contains(target)) return;
      setPinnedSliceId(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPinnedSliceId(null);
    };
    document.addEventListener('click', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('click', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [pinnedSliceId]);

  const clearTimers = useCallback(() => {
    if (hoverOpenTimer.current !== null) {
      window.clearTimeout(hoverOpenTimer.current);
      hoverOpenTimer.current = null;
    }
    if (hoverCloseTimer.current !== null) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const handleSliceEnter = (id: string) => {
    if (pinnedSliceId) return;
    clearTimers();
    hoverOpenTimer.current = window.setTimeout(() => {
      setHoveredSliceId(id);
    }, 65);
  };

  const handleSliceLeave = () => {
    if (pinnedSliceId) return;
    clearTimers();
    hoverCloseTimer.current = window.setTimeout(() => {
      if (!pointerInPopoverRef.current) {
        setHoveredSliceId(null);
      }
    }, 260);
  };

  const handleSliceClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    clearTimers();
    if (pinnedSliceId === id) {
      setPinnedSliceId(null);
    } else {
      setPinnedSliceId(id);
      setHoveredSliceId(null);
    }
  };

  // Center Hub metrics
  const hub = useMemo(() => {
    if (activeSlice) {
      return {
        label: activeSlice.hubLabel,
        value: activeSlice.hubValue,
        sub: activeSlice.hubSub,
        color: activeSlice.accentColor,
      };
    }
    if (hoveredTagId) {
      if (hoveredTagId === 'Idle') {
        const pct = agg.presence ? ((agg.idle / agg.presence) * 100).toFixed(0) : '0';
        return {
          label: 'Idle',
          value: `${pct}%`,
          sub: `${formatDurationPlain(agg.idle)} on desk`,
          color: undefined,
        };
      }
      const row = agg.tagEntries.find((r) => r.tagId === hoveredTagId);
      if (row) {
        return {
          label: row.name,
          value: formatDurationPlain(row.mins),
          sub: `${row.pctFocus.toFixed(1)}% of focus`,
          color: row.hex,
        };
      }
    }
    if (hoveredLoc) {
      const L = agg.locList.find((x) => x.loc === hoveredLoc);
      if (L) {
        return {
          label: L.loc,
          value: `${L.conv}%`,
          sub: `${formatDurationPlain(L.focus)} / ${formatDurationPlain(L.presence)}`,
          color: L.hex,
        };
      }
    }
    if (hoveredBlockId && isDayClock) {
      const blk = agg.dayBlocks.find((b) => b.id === hoveredBlockId);
      if (blk) {
        return {
          label: blk.loc,
          value: formatDurationPlain(blk.duration),
          sub: `${formatMinutesHHMM(blk.s)}–${formatMinutesHHMM(blk.e)}`,
          color: resolveLocationHex(blk.loc, customIcons),
        };
      }
    }
    if (isWeekDial && focusedWeekDay !== null && agg.dayRows[focusedWeekDay]) {
      const dr = agg.dayRows[focusedWeekDay];
      return {
        label: `${dr.short} · ${dr.dateStr.slice(5)}`,
        value: `${dr.conv}%`,
        sub: `${formatDurationPlain(dr.focus)} / ${formatDurationPlain(dr.presence)}`,
        color: undefined,
      };
    }
    if (showLoc && showTag) {
      return {
        label: 'Conversion',
        value: `${agg.conv}%`,
        sub: `${formatDurationPlain(agg.focus)} / ${formatDurationPlain(agg.presence)}`,
        color: undefined,
      };
    }
    if (showLoc) {
      return {
        label: 'On Desk',
        value: formatDurationPlain(agg.presence),
        sub: `${agg.locList.length} location${agg.locList.length === 1 ? '' : 's'}`,
        color: undefined,
      };
    }
    return {
      label: 'Focus Time',
      value: formatDurationPlain(agg.focus),
      sub: `${agg.tagEntries.length} tag${agg.tagEntries.length === 1 ? '' : 's'}`,
      color: undefined,
    };
  }, [
    activeSlice,
    agg,
    customIcons,
    focusedWeekDay,
    hoveredBlockId,
    hoveredLoc,
    hoveredTagId,
    isDayClock,
    isWeekDial,
    showLoc,
    showTag,
  ]);

  // Pin Beacon coordinates
  const pinBeacon = useMemo(() => {
    if (!pinnedSliceId) return null;
    const s = sliceMap.get(pinnedSliceId);
    if (!s) return null;
    const r = s.kind === 'arc' ? s.r ?? 90 : (s.expR1 ?? 112) + 4;
    const pt = polar(CX, CY, r, s.midDeg);
    return { x: pt.x, y: pt.y, color: s.accentColor };
  }, [pinnedSliceId, sliceMap]);

  const isFilteredToSingleLoc = selectedLocs.size === 1 && allLocations.length > 1;

  return (
    <div className="w-full flex flex-col items-center justify-center relative lg:h-full">
      <div
        ref={stageRef}
        onClick={() => {
          if (pinnedSliceId) setPinnedSliceId(null);
        }}
        className="relative w-full max-w-[380px] sm:max-w-[440px] lg:max-w-[470px] aspect-square flex items-center justify-center select-none"
      >
        <svg viewBox="0 0 300 300" className="w-full h-full overflow-visible">
          <defs>
            <pattern
              id="tbHatchPattern"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect
                width="6"
                height="6"
                fill="color-mix(in srgb, var(--color-slate-500, #64748b) 10%, transparent)"
              />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="color-mix(in srgb, var(--color-slate-500, #64748b) 55%, transparent)"
                strokeWidth="2.4"
              />
            </pattern>
          </defs>

          {/* Background Tracks & Chrome */}
          {isDayClock && (
            <>
              <circle
                cx={CX}
                cy={CY}
                r="117"
                fill="none"
                stroke="color-mix(in srgb, var(--color-slate-700, #334155) 45%, transparent)"
                strokeDasharray="2 5"
                strokeWidth="1"
              />
              {showLoc && (
                <circle
                  cx={CX}
                  cy={CY}
                  r={((bothRings ? DUAL_OUT_R0 : SINGLE_R0) + (bothRings ? DUAL_OUT_R1 : SINGLE_R1)) / 2}
                  fill="none"
                  stroke="color-mix(in srgb, var(--color-slate-800, #1e293b) 55%, transparent)"
                  strokeWidth={(bothRings ? DUAL_OUT_R1 : SINGLE_R1) - (bothRings ? DUAL_OUT_R0 : SINGLE_R0)}
                />
              )}
              {showTag && (
                <circle
                  cx={CX}
                  cy={CY}
                  r={((bothRings ? DUAL_IN_R0 : SINGLE_R0) + (bothRings ? DUAL_IN_R1 : SINGLE_R1)) / 2}
                  fill="none"
                  stroke="color-mix(in srgb, var(--color-slate-800, #1e293b) 45%, transparent)"
                  strokeWidth={(bothRings ? DUAL_IN_R1 : SINGLE_R1) - (bothRings ? DUAL_IN_R0 : SINGLE_R0)}
                />
              )}
              {Array.from({ length: 12 }, (_, h) => {
                const a = (h / 12) * 360;
                const major = h % 3 === 0;
                const p1 = polar(CX, CY, major ? 114 : 116, a);
                const p2 = polar(CX, CY, 120, a);
                return (
                  <line
                    key={h}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={
                      major
                        ? 'var(--color-slate-400, #94a3b8)'
                        : 'color-mix(in srgb, var(--color-slate-600, #475569) 55%, transparent)'
                    }
                    strokeWidth={major ? 1.5 : 1}
                  />
                );
              })}
              {(
                [
                  [0, '00'],
                  [90, '06'],
                  [180, '12'],
                  [270, '18'],
                ] as const
              ).map(([deg, label]) => {
                const p = polar(CX, CY, 132, deg);
                return (
                  <text
                    key={label}
                    x={p.x}
                    y={p.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{
                      fill: 'var(--color-slate-400, #94a3b8)',
                      fontSize: '10px',
                      fontWeight: 700,
                      fontFamily: 'var(--font-mono, monospace)',
                    }}
                  >
                    {label}
                  </text>
                );
              })}
            </>
          )}

          {isWeekDial && weekDialMeta && (
            <>
              {showLoc && (
                <circle
                  cx={CX}
                  cy={CY}
                  r={(weekDialMeta.OUT_R0 + weekDialMeta.OUT_R1) / 2}
                  fill="none"
                  stroke="color-mix(in srgb, var(--color-slate-800, #1e293b) 42%, transparent)"
                  strokeWidth={weekDialMeta.OUT_R1 - weekDialMeta.OUT_R0}
                />
              )}
              {showTag && (
                <circle
                  cx={CX}
                  cy={CY}
                  r={(weekDialMeta.IN_R0 + weekDialMeta.IN_R1) / 2}
                  fill="none"
                  stroke="color-mix(in srgb, var(--color-slate-800, #1e293b) 38%, transparent)"
                  strokeWidth={weekDialMeta.IN_R1 - weekDialMeta.IN_R0}
                />
              )}
              {weekDialMeta.extractedIdx === null &&
                weekDialMeta.dayRows.map((dr) => {
                  const p1 = polar(CX, CY, weekDialMeta.IN_R0 - 3, dr.idx * weekDialMeta.DAY_STEP);
                  const p2 = polar(CX, CY, weekDialMeta.OUT_R1 + 5, dr.idx * weekDialMeta.DAY_STEP);
                  return (
                    <line
                      key={`spoke-${dr.idx}`}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke="color-mix(in srgb, var(--color-slate-700, #334155) 50%, transparent)"
                      strokeWidth="1"
                      strokeDasharray="2 3"
                    />
                  );
                })}
            </>
          )}

          {!isDayClock && !isWeekDial && (
            <>
              {showLoc && (
                <circle
                  cx={CX}
                  cy={CY}
                  r={((bothRings ? DUAL_OUT_R0 : SINGLE_R0) + (bothRings ? DUAL_OUT_R1 : SINGLE_R1)) / 2}
                  fill="none"
                  stroke="color-mix(in srgb, var(--color-slate-800, #1e293b) 45%, transparent)"
                  strokeWidth={(bothRings ? DUAL_OUT_R1 : SINGLE_R1) - (bothRings ? DUAL_OUT_R0 : SINGLE_R0)}
                />
              )}
              {showTag && (
                <circle
                  cx={CX}
                  cy={CY}
                  r={((bothRings ? DUAL_IN_R0 : SINGLE_R0) + (bothRings ? DUAL_IN_R1 : SINGLE_R1)) / 2}
                  fill="none"
                  stroke="color-mix(in srgb, var(--color-slate-800, #1e293b) 45%, transparent)"
                  strokeWidth={(bothRings ? DUAL_IN_R1 : SINGLE_R1) - (bothRings ? DUAL_IN_R0 : SINGLE_R0)}
                />
              )}
            </>
          )}

          {/* Interactive Data Slices */}
          <g>
            {slices.map((s) => {
              const initD =
                s.kind === 'arc'
                  ? describeStrokeArc(CX, CY, s.r ?? 90, s.startDeg, s.endDeg)
                  : roundedAnnularSector(
                      CX,
                      CY,
                      s.baseR0 ?? 72,
                      s.baseR1 ?? 104,
                      s.initS ?? s.startDeg,
                      s.initE ?? s.endDeg,
                      s.cornerR ?? 5
                    );
              return (
                <path
                  key={s.id}
                  ref={(node) => {
                    if (node) pathRefs.current.set(s.id, node);
                    else pathRefs.current.delete(s.id);
                  }}
                  d={initD}
                  fill={s.kind === 'arc' ? 'none' : s.fill}
                  fillRule={s.kind === 'sector' ? 'evenodd' : undefined}
                  stroke={s.kind === 'arc' ? s.stroke : undefined}
                  strokeWidth={s.kind === 'arc' ? s.baseW : undefined}
                  strokeLinecap={s.kind === 'arc' ? 'round' : undefined}
                  style={{
                    cursor: 'pointer',
                    transition: 'opacity 180ms ease',
                  }}
                  onMouseEnter={() => handleSliceEnter(s.id)}
                  onMouseLeave={handleSliceLeave}
                  onClick={(e) => handleSliceClick(e, s.id)}
                />
              );
            })}
          </g>

          {/* 7-Day Dial Perimeter Weekday Pills (explicit pure sans-serif font stack!) */}
          {isWeekDial &&
            weekDialMeta &&
            weekDialMeta.dayRows.map((dr) => {
              const midDeg = (dr.idx + 0.5) * weekDialMeta.DAY_STEP;
              const rad = ((midDeg - 90) * Math.PI) / 180;
              const ux = Math.cos(rad);
              const uy = Math.sin(rad);
              const pillW = 34;
              const pillH = 18;
              const clearR = weekDialMeta.OUT_R1 + 10;
              const dist = clearR + Math.abs(ux) * (pillW / 2) + Math.abs(uy) * (pillH / 2);
              const lp = polar(CX, CY, dist, midDeg);
              const isFocused = weekDialMeta.extractedIdx === dr.idx;
              const hasData = (showIdle ? dr.presence : dr.focus) > 0;
              return (
                <g
                  key={`pill-${dr.idx}`}
                  style={{ cursor: hasData || isFocused ? 'pointer' : 'default' }}
                  onMouseEnter={() => {
                    if (focusedWeekDay === null && hasData) onHoverDaySlot(dr.idx);
                  }}
                  onMouseLeave={() => {
                    if (focusedWeekDay === null) onHoverDaySlot(null);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!hasData && !isFocused) return;
                    setPinnedSliceId(null);
                    setHoveredSliceId(null);
                    onHoverDaySlot(null);
                    onSelectWeekDay(focusedWeekDay === dr.idx ? null : dr.idx);
                  }}
                >
                  <rect
                    x={(lp.x - pillW / 2).toFixed(1)}
                    y={(lp.y - pillH / 2).toFixed(1)}
                    width={pillW}
                    height={pillH}
                    rx="9"
                    fill={
                      isFocused
                        ? 'var(--color-indigo-600, #4f46e5)'
                        : 'color-mix(in srgb, var(--color-slate-800, #1e293b) 72%, transparent)'
                    }
                    stroke={
                      isFocused
                        ? 'var(--color-indigo-400, #818cf8)'
                        : 'color-mix(in srgb, var(--color-slate-700, #334155) 70%, transparent)'
                    }
                    strokeWidth="1"
                  />
                  <text
                    x={lp.x.toFixed(1)}
                    y={lp.y.toFixed(1)}
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{
                      fill: isFocused
                        ? '#ffffff'
                        : hasData
                          ? 'var(--color-slate-200, #e2e8f0)'
                          : 'var(--color-slate-500, #64748b)',
                      fontSize: '9.5px',
                      fontWeight: 700,
                      fontFamily: SANS_STACK,
                      letterSpacing: '0.02em',
                    }}
                  >
                    {dr.short}
                  </text>
                </g>
              );
            })}

          {/* Pin Beacon */}
          {pinBeacon && (
            <g className="pointer-events-none">
              <circle
                cx={pinBeacon.x}
                cy={pinBeacon.y}
                r="3.2"
                fill={pinBeacon.color}
                stroke="var(--color-slate-900, #0f172a)"
                strokeWidth="1.5"
              />
            </g>
          )}
        </svg>

        {/* Center Hub */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-16">
          <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400 truncate max-w-[152px]">
            {hub.label}
          </span>
          <span
            className="text-3xl sm:text-[34px] font-black font-mono leading-tight tracking-tight text-slate-100 mt-0.5 transition-colors"
            style={{ color: hub.color }}
          >
            {hub.value}
          </span>
          <span className="text-xs font-mono font-semibold text-slate-400 mt-0.5 truncate max-w-[164px]">
            {hub.sub}
          </span>
        </div>
      </div>

      {/* Outward-Only Floating Popover (Portal) */}
      {activeSlice &&
        popStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={popStyle}
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={() => {
              pointerInPopoverRef.current = true;
              clearTimers();
            }}
            onMouseLeave={() => {
              pointerInPopoverRef.current = false;
              if (!pinnedSliceId) handleSliceLeave();
            }}
            className="shared-popover-content animate-popover-enter fixed z-[9980] rounded-xl border border-slate-700/50 bg-slate-900/95 backdrop-blur-md text-slate-100 shadow-xl shadow-indigo-500/10 p-3.5 sm:p-4 text-left box-border"
          >
            {renderPopoverContent({
              slice: activeSlice,
              agg,
              range,
              allLocations,
              customIcons,
              focusedWeekDay,
              isFilteredToSingleLoc,
              onEditBlock: (blk) => {
                pointerInPopoverRef.current = false;
                clearTimers();
                setPinnedSliceId(null);
                setHoveredSliceId(null);
                onEditBlock(blk);
              },
              onEditSession: onEditSession
                ? (session) => {
                    pointerInPopoverRef.current = false;
                    clearTimers();
                    setPinnedSliceId(null);
                    setHoveredSliceId(null);
                    onEditSession(session);
                  }
                : undefined,
              onOpenDailySessions: onOpenDailySessions
                ? (dateStr) => {
                    pointerInPopoverRef.current = false;
                    clearTimers();
                    setPinnedSliceId(null);
                    setHoveredSliceId(null);
                    onOpenDailySessions(dateStr);
                  }
                : undefined,
              onOpenSessionSubset: onOpenSessionSubset
                ? (filter) => {
                    pointerInPopoverRef.current = false;
                    clearTimers();
                    setPinnedSliceId(null);
                    setHoveredSliceId(null);
                    onOpenSessionSubset(filter);
                  }
                : undefined,
              onChangeSessionLocation: (sessionId, newLoc) => {
                pointerInPopoverRef.current = false;
                clearTimers();
                onChangeSessionLocation(sessionId, newLoc);
                setPinnedSliceId(null);
                setHoveredSliceId(null);
              },
              onChangeBlockLocation: onChangeBlockLocation
                ? (blk, newLoc) => {
                    pointerInPopoverRef.current = false;
                    clearTimers();
                    onChangeBlockLocation(blk, newLoc);
                    setPinnedSliceId(null);
                    setHoveredSliceId(null);
                  }
                : undefined,
              onSelectWeekDay: (idx) => {
                pointerInPopoverRef.current = false;
                clearTimers();
                setPinnedSliceId(null);
                setHoveredSliceId(null);
                onSelectWeekDay(idx);
              },
              onJumpToDay: onJumpToDay
                ? (dateStr) => {
                    pointerInPopoverRef.current = false;
                    clearTimers();
                    setPinnedSliceId(null);
                    setHoveredSliceId(null);
                    onJumpToDay(dateStr);
                  }
                : undefined,
              onFilterSingleLocation: (loc) => {
                pointerInPopoverRef.current = false;
                clearTimers();
                setPinnedSliceId(null);
                setHoveredSliceId(null);
                onFilterSingleLocation(loc);
              },
            })}
          </div>,
          document.body
        )}
    </div>
  );
};

function formatReadableDate(dateStr: string): string {
  const d = parseISO(dateStr);
  return isValid(d) ? format(d, 'EEE, MMM d, yyyy') : dateStr;
}

const POPOVER_ACTION_BTN_CLASS =
  'w-full text-indigo-400 hover:text-indigo-300 font-medium text-xs text-center transition-colors hover:bg-slate-800/30 rounded px-2 py-1 flex items-center justify-center gap-1.5 cursor-pointer';

const POPOVER_EDIT_BTN_CLASS =
  'w-full text-indigo-400 hover:text-indigo-300 bg-indigo-500/12 hover:bg-indigo-500/22 border border-indigo-500/25 font-semibold text-xs text-center transition-colors rounded-lg px-2 py-1.5 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap';

const POPOVER_EDIT_COMPACT_BTN_CLASS =
  'w-full text-indigo-400 hover:text-indigo-300 bg-indigo-500/12 hover:bg-indigo-500/22 border border-indigo-500/25 font-semibold text-[11px] text-center transition-colors rounded-lg px-1.5 py-1.5 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap';

export const PopoverDistractionBlock: React.FC<{
  count: number;
  hourlyRate: string;
  internal?: number;
  external?: number;
  unavoidable?: number;
}> = ({ count, hourlyRate, internal = 0, external = 0, unavoidable = 0 }) => (
  <div className="border-t border-slate-800/50 my-1.5 pt-1.5 space-y-1.5">
    <div className="flex justify-between items-center gap-4 text-xs">
      <span className="text-rose-400 font-medium">Distracted</span>
      <span className="text-rose-300 font-bold font-mono shrink-0">
        {count}{' '}
        <span className="text-[10px] text-slate-400 font-normal font-sans">({hourlyRate}/h)</span>
      </span>
    </div>
    {(internal > 0 || external > 0 || unavoidable > 0) && (
      <div className="flex items-center gap-1 text-[10px] pt-0.5">
        {internal > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 flex items-center gap-1 font-medium">
            <Brain size={10} className="shrink-0 text-indigo-400" />
            <span>{internal}</span>
          </span>
        )}
        {external > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 flex items-center gap-1 font-medium">
            <Wind size={10} className="shrink-0 text-orange-400" />
            <span>{external}</span>
          </span>
        )}
        {unavoidable > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 flex items-center gap-1 font-medium">
            <Zap size={10} className="shrink-0 text-red-500" />
            <span>{unavoidable}</span>
          </span>
        )}
      </div>
    )}
  </div>
);

function renderPopoverContent({
  slice,
  agg,
  range,
  allLocations,
  customIcons,
  focusedWeekDay,
  isFilteredToSingleLoc,
  onEditBlock,
  onEditSession,
  onOpenDailySessions,
  onOpenSessionSubset,
  onChangeSessionLocation,
  onChangeBlockLocation,
  onSelectWeekDay,
  onJumpToDay,
  onFilterSingleLocation,
}: {
  slice: RingSliceDef;
  agg: TimeBreakdownAggregation;
  range: TimeBreakdownRange;
  allLocations: string[];
  customIcons?: Record<string, string>;
  focusedWeekDay: number | null;
  isFilteredToSingleLoc: boolean;
  onEditBlock: (blk: DeskBlock) => void;
  onEditSession?: (session: StudySession) => void;
  onOpenDailySessions?: (dateStr: string) => void;
  onOpenSessionSubset?: (filter: SessionSubsetFilter) => void;
  onChangeSessionLocation: (sessionId: string, newLoc: string) => void;
  onChangeBlockLocation?: (blk: DeskBlock, newLoc: string) => void;
  onSelectWeekDay: (idx: number | null) => void;
  onJumpToDay?: (dateStr: string) => void;
  onFilterSingleLocation: (loc: string | null) => void;
}) {
  const p = slice.popover;

  if (p.type === 'day-block') {
    const blk = p.block;
    const badgeTxt = blk.isLive
      ? 'live'
      : blk.manual
        ? 'manual'
        : blk.edited
          ? 'edited'
          : 'auto';
    const singleSession = blk.items.length === 1 ? blk.items[0].session : null;

    return (
      <>
        <div className={cn(STATS_POPOVER_TITLE_CLASS, 'flex items-center justify-between gap-2')}>
          <span className="flex items-center gap-1.5 min-w-0">
            <LocationIcon locName={blk.loc} customIcons={customIcons} size={13} />
            <span className="truncate">{blk.loc}</span>
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 shrink-0">
            {badgeTxt}
          </span>
        </div>

        <div className="space-y-1.5 text-xs text-slate-300">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Window</span>
            <span className="text-slate-200 font-mono">
              {formatMinutesHHMM(blk.s)}–{formatMinutesHHMM(blk.e)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-amber-400">
              <Clock size={11} />
              On Desk
            </span>
            <span className="text-slate-50 font-bold">
              <DurationText minutes={blk.duration} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-emerald-400">
              <TrendingUp size={11} />
              Focus
            </span>
            <span className="text-slate-200">
              <DurationText minutes={blk.focusMins} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Idle</span>
            <span className="text-slate-200">
              <DurationText minutes={blk.idleMins} />
            </span>
          </div>
          <div className="border-t border-slate-800/50 my-1.5 pt-1.5 flex justify-between gap-4">
            <span className="text-indigo-400 font-medium">Conversion</span>
            <span className="text-slate-50 font-bold font-mono">{blk.conv}%</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Sessions</span>
            <span className="text-slate-200 font-mono">{blk.items.length}</span>
          </div>
        </div>

        {(!blk.isLive || (singleSession && onEditSession)) && (
          <div className="mt-3 pt-2 border-t border-slate-800/50">
            {!blk.isLive && singleSession && onEditSession ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onEditBlock(blk)}
                  className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                >
                  <Edit3 size={11} />
                  <span>Edit Interval</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditSession(singleSession)}
                  className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                >
                  <Edit3 size={11} />
                  <span>Edit Session</span>
                </button>
              </div>
            ) : !blk.isLive ? (
              <button
                type="button"
                onClick={() => onEditBlock(blk)}
                className={POPOVER_EDIT_BTN_CLASS}
              >
                <Edit3 size={12} />
                <span>Edit Interval</span>
              </button>
            ) : singleSession && onEditSession ? (
              <button
                type="button"
                onClick={() => onEditSession(singleSession)}
                className={POPOVER_EDIT_BTN_CLASS}
              >
                <Edit3 size={12} />
                <span>Edit Session</span>
              </button>
            ) : null}
          </div>
        )}
      </>
    );
  }

  if (p.type === 'day-focus') {
    const f = p.item;
    const curLoc = f.session.location?.trim() || (p.block.unlocated ? '' : p.block.loc);
    const displayLocs =
      curLoc && !allLocations.includes(curLoc) ? [curLoc, ...allLocations] : allLocations;
    const canApplyToBlock = Boolean(
      onChangeBlockLocation && !p.block.unlocated && !p.block.manual && p.block.items.length > 1
    );
    const hourlyRate =
      f.focusMins > 0
        ? (Math.round((f.distractions / (f.focusMins / 60)) * 10) / 10).toFixed(1)
        : String(f.distractions);
    const canEditInterval = !p.block.isLive;

    return (
      <>
        <div className={cn(STATS_POPOVER_TITLE_CLASS, 'flex items-center gap-1.5')}>
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: f.tagHex }}
          />
          <span className="truncate">{f.questName}</span>
        </div>

        <div className="space-y-1.5 text-xs text-slate-300">
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-slate-500">
              <Clock size={11} className="text-indigo-400" />
              Focus
            </span>
            <span className="text-slate-50 font-bold">
              <DurationText minutes={f.focusMins} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Window</span>
            <span className="text-slate-200 font-mono">
              {formatMinutesHHMM(f.s)}–{formatMinutesHHMM(f.e)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Tag</span>
            <span className="text-slate-200 font-medium truncate">{f.tagName}</span>
          </div>

          {f.distractions > 0 && (
            <PopoverDistractionBlock
              count={f.distractions}
              hourlyRate={hourlyRate}
              internal={f.distInternal}
              external={f.distExternal}
              unavoidable={f.distUnavoidable}
            />
          )}

          {f.note && (
            <p className="text-[11px] text-slate-400 italic pr-1 line-clamp-2 pt-1.5 border-t border-slate-800/50">
              “{f.note}”
            </p>
          )}
        </div>

        {/* Soft borderless adaptive-width flex-wrap location switcher pills */}
        <div className="mt-2.5 pt-2 border-t border-slate-800/50 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-medium text-slate-500">
              {curLoc ? 'Location' : 'Assign Location'}
            </span>
            {canApplyToBlock && (
              <span className="text-[10px] text-slate-500">
                Block: {p.block.items.length} sessions
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {displayLocs.map((loc) => {
              const active = loc === curLoc;
              return (
                <button
                  key={loc}
                  type="button"
                  onClick={() => onChangeSessionLocation(f.id, loc)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-indigo-500/20 text-slate-50 font-semibold'
                      : 'bg-slate-800/40 hover:bg-slate-800/75 text-slate-300 hover:text-slate-100 font-medium'
                  )}
                >
                  <LocationIcon locName={loc} customIcons={customIcons} size={11} />
                  <span>{loc}</span>
                </button>
              );
            })}
          </div>
          {canApplyToBlock && onChangeBlockLocation && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {displayLocs
                .filter((loc) => loc !== p.block.loc)
                .map((loc) => (
                  <button
                    key={`blk-${loc}`}
                    type="button"
                    onClick={() => onChangeBlockLocation(p.block, loc)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium text-indigo-300/90 bg-indigo-500/10 hover:bg-indigo-500/20 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Move all {p.block.items.length} → {loc}</span>
                  </button>
                ))}
            </div>
          )}
        </div>

        {(onEditSession || canEditInterval) && (
          <div className="mt-2.5 pt-2 border-t border-slate-800/50">
            {onEditSession && canEditInterval ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onEditSession(f.session)}
                  className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                >
                  <Edit3 size={11} />
                  <span>Edit Session</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditBlock(p.block)}
                  className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                >
                  <Edit3 size={11} />
                  <span>Edit Interval</span>
                </button>
              </div>
            ) : onEditSession ? (
              <button
                type="button"
                onClick={() => onEditSession(f.session)}
                className={POPOVER_EDIT_BTN_CLASS}
              >
                <Edit3 size={12} />
                <span>Edit Session</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEditBlock(p.block)}
                className={POPOVER_EDIT_BTN_CLASS}
              >
                <Edit3 size={12} />
                <span>Edit Interval</span>
              </button>
            )}
          </div>
        )}
      </>
    );
  }

  if (p.type === 'wday-loc') {
    const isExtracted = focusedWeekDay !== null;
    const dayBlocks = agg.dayRows[p.dayIdx]?.blocks || [];
    const locBlocks = dayBlocks.filter((b) => !b.isLive && !b.unlocated && b.loc === p.loc);
    const locItems = locBlocks.flatMap((b) => b.items);
    const singleSession = locItems.length === 1 ? locItems[0].session : null;

    return (
      <>
        <div className={cn(STATS_POPOVER_TITLE_CLASS, 'flex items-center gap-1.5')}>
          <LocationIcon locName={p.loc} customIcons={customIcons} size={13} />
          <span className="truncate">{p.loc}</span>
        </div>

        <div className="space-y-1.5 text-xs text-slate-300">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Date</span>
            <span className="text-slate-200">{formatReadableDate(p.dateStr)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-amber-400">
              <Clock size={11} />
              On Desk
            </span>
            <span className="text-slate-50 font-bold">
              <DurationText minutes={p.presence} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-emerald-400">
              <TrendingUp size={11} />
              Focus
            </span>
            <span className="text-slate-200">
              <DurationText minutes={p.focus} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Idle</span>
            <span className="text-slate-200">
              <DurationText minutes={p.idle} />
            </span>
          </div>
          <div className="border-t border-slate-800/50 my-1.5 pt-1.5 flex justify-between gap-4">
            <span className="text-indigo-400 font-medium">Conversion</span>
            <span className="text-slate-50 font-bold font-mono">{p.conv}%</span>
          </div>
        </div>

        <div className="mt-3 pt-2 border-t border-slate-800/50 space-y-1.5">
          {locBlocks.length === 1 ? (
            singleSession && onEditSession ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onEditBlock(locBlocks[0])}
                  className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                >
                  <Edit3 size={11} />
                  <span>Edit Interval</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditSession(singleSession)}
                  className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                >
                  <Edit3 size={11} />
                  <span>Edit Session</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onEditBlock(locBlocks[0])}
                className={POPOVER_EDIT_BTN_CLASS}
              >
                <Edit3 size={12} />
                <span>Edit Interval</span>
              </button>
            )
          ) : locBlocks.length > 1 ? (
            <div className="space-y-1 max-h-28 overflow-y-auto custom-scrollbar pr-0.5">
              {locBlocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onEditBlock(b)}
                  className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                >
                  <Edit3 size={11} />
                  <span className="font-mono">
                    Edit {formatMinutesHHMM(b.s)}–{formatMinutesHHMM(b.e)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {!isExtracted ? (
            <button
              type="button"
              onClick={() => onSelectWeekDay(p.dayIdx)}
              className={POPOVER_ACTION_BTN_CLASS}
            >
              <span>Extract {p.dayShort} (1/7) →</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (onJumpToDay ? onJumpToDay(p.dateStr) : onSelectWeekDay(null))}
              className={POPOVER_ACTION_BTN_CLASS}
            >
              <ArrowRight size={12} />
              <span>Return to Day</span>
            </button>
          )}
        </div>
      </>
    );
  }

  if (p.type === 'wday-tag') {
    const isExtracted = focusedWeekDay !== null;
    const dayBlocks = agg.dayRows[p.dayIdx]?.blocks || [];
    const scopeBlocks = p.loc
      ? dayBlocks.filter((b) => !b.unlocated && b.loc === p.loc)
      : dayBlocks;
    const idleBlocks = p.isIdle
      ? scopeBlocks.filter((b) => !b.isLive && !b.unlocated && b.idleMins > 0)
      : [];
    const tagItems = !p.isIdle
      ? scopeBlocks.flatMap((b) => b.items.filter((f) => f.tagId === p.tagId))
      : [];
    const tagBlocks = !p.isIdle
      ? scopeBlocks.filter(
          (b) => !b.isLive && !b.unlocated && b.items.some((f) => f.tagId === p.tagId)
        )
      : [];
    const subsetTitle = p.loc ? `${p.tagName} @ ${p.loc}` : p.tagName;
    const subsetSubtitle = `${formatReadableDate(p.dateStr)} · ${tagItems.length} ${
      tagItems.length === 1 ? 'session' : 'sessions'
    }`;

    return (
      <>
        <div className={cn(STATS_POPOVER_TITLE_CLASS, 'flex items-center gap-1.5')}>
          {p.isIdle ? (
            <IdleBadge />
          ) : (
            <>
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: p.tagHex }}
              />
              <span className="truncate">{p.tagName}</span>
            </>
          )}
          {p.loc && (
            <span className="text-xs font-normal text-slate-400 truncate">@ {p.loc}</span>
          )}
        </div>

        <div className="space-y-1.5 text-xs text-slate-300">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Date</span>
            <span className="text-slate-200">{formatReadableDate(p.dateStr)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-slate-500">
              <Clock size={11} className="text-indigo-400" />
              Time
            </span>
            <span className="text-slate-50 font-bold">
              <DurationText minutes={p.mins} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Share of Day</span>
            <span className="text-slate-200 font-mono">{p.pctOfDay.toFixed(1)}%</span>
          </div>
          {!isExtracted && p.weekTotal !== undefined && !p.isIdle && (
            <div className="border-t border-slate-800/50 my-1.5 pt-1.5 flex justify-between gap-4">
              <span className="text-slate-500">7-Day Total</span>
              <span className="text-slate-50 font-bold">
                <DurationText minutes={p.weekTotal} />
              </span>
            </div>
          )}
        </div>

        {!p.isIdle && tagItems.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-800/50 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Sessions ({tagItems.length})
            </div>
            <div className="space-y-1 max-h-24 overflow-y-auto custom-scrollbar pr-0.5">
              {tagItems.slice(0, 3).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    if (onEditSession) onEditSession(f.session);
                    else if (onOpenSessionSubset) {
                      onOpenSessionSubset({
                        sessionIds: tagItems.map((it) => it.id),
                        title: subsetTitle,
                        subtitle: subsetSubtitle,
                      });
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-md bg-slate-800/40 hover:bg-slate-800/75 text-left transition-colors cursor-pointer group"
                >
                  <span className="text-slate-200 font-medium truncate group-hover:text-indigo-400">
                    {f.questName}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0 flex items-center gap-1">
                    {formatMinutesHHMM(f.s)}–{formatMinutesHHMM(f.e)}
                    {onEditSession && <Edit3 size={10} className="text-indigo-400/80" />}
                  </span>
                </button>
              ))}
              {tagItems.length > 3 && (
                <div className="text-[10px] text-slate-500 text-center">
                  +{tagItems.length - 3} more
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-2.5 pt-2 border-t border-slate-800/50 space-y-1.5">
          {p.isIdle ? (
            idleBlocks.length === 1 ? (
              <button
                type="button"
                onClick={() => onEditBlock(idleBlocks[0])}
                className={POPOVER_EDIT_BTN_CLASS}
              >
                <Edit3 size={12} />
                <span>Edit Interval</span>
              </button>
            ) : idleBlocks.length > 1 ? (
              <div className="space-y-1 max-h-28 overflow-y-auto custom-scrollbar pr-0.5">
                {idleBlocks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onEditBlock(b)}
                    className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                  >
                    <Edit3 size={11} />
                    <span className="font-mono">
                      Edit {formatMinutesHHMM(b.s)}–{formatMinutesHHMM(b.e)}
                    </span>
                  </button>
                ))}
              </div>
            ) : null
          ) : (
            <>
              {tagItems.length > 0 && (onOpenSessionSubset || onOpenDailySessions) && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenSessionSubset) {
                      onOpenSessionSubset({
                        sessionIds: tagItems.map((it) => it.id),
                        title: subsetTitle,
                        subtitle: subsetSubtitle,
                      });
                    } else if (onOpenDailySessions) {
                      onOpenDailySessions(p.dateStr);
                    }
                  }}
                  className={POPOVER_EDIT_BTN_CLASS}
                >
                  <LayoutTemplate size={12} />
                  <span>View All Sessions ({tagItems.length})</span>
                </button>
              )}
              {tagBlocks.length === 1 && (
                <button
                  type="button"
                  onClick={() => onEditBlock(tagBlocks[0])}
                  className={POPOVER_ACTION_BTN_CLASS}
                >
                  <Edit3 size={12} />
                  <span>Edit Interval</span>
                </button>
              )}
            </>
          )}

          {!isExtracted ? (
            <button
              type="button"
              onClick={() => onSelectWeekDay(p.dayIdx)}
              className={POPOVER_ACTION_BTN_CLASS}
            >
              <span>Extract {p.dayShort} (1/7) →</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (onJumpToDay ? onJumpToDay(p.dateStr) : onSelectWeekDay(null))}
              className={POPOVER_ACTION_BTN_CLASS}
            >
              <ArrowRight size={12} />
              <span>Return to Day</span>
            </button>
          )}
        </div>
      </>
    );
  }

  if (p.type === 'share-loc') {
    const matchingBlocks = agg.dayRows
      .flatMap((d) => d.blocks)
      .filter((b) => !b.isLive && !b.unlocated && b.loc === p.loc);
    const canShowMultiBlocks = range === 'day' && matchingBlocks.length > 1;
    const hasEditAction = matchingBlocks.length === 1 || canShowMultiBlocks;

    return (
      <>
        <div className={cn(STATS_POPOVER_TITLE_CLASS, 'flex items-center gap-1.5')}>
          <LocationIcon locName={p.loc} customIcons={customIcons} size={14} />
          <span className="truncate">{p.loc}</span>
        </div>

        <div className="space-y-1.5 text-xs text-slate-300">
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-amber-400">
              <Clock size={11} />
              On Desk
            </span>
            <span className="text-slate-50 font-bold">
              <DurationText minutes={p.presence} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1 text-emerald-400">
              <TrendingUp size={11} />
              Focus
            </span>
            <span className="text-slate-200">
              <DurationText minutes={p.focus} />
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Idle</span>
            <span className="text-slate-200">
              <DurationText minutes={p.idle} />
            </span>
          </div>
          <div className="border-t border-slate-800/50 my-1.5 pt-1.5 flex justify-between gap-4">
            <span className="text-indigo-400 font-medium">Conversion</span>
            <span className="text-slate-50 font-bold font-mono">{p.conv}%</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Desk Share</span>
            <span className="text-slate-200 font-mono">{p.share.toFixed(1)}%</span>
          </div>
        </div>

        {(hasEditAction || allLocations.length > 1) && (
          <div className="mt-3 pt-2 border-t border-slate-800/50 space-y-1.5">
            {matchingBlocks.length === 1 ? (
              <button
                type="button"
                onClick={() => onEditBlock(matchingBlocks[0])}
                className={POPOVER_EDIT_BTN_CLASS}
              >
                <Edit3 size={12} />
                <span>Edit Interval</span>
              </button>
            ) : canShowMultiBlocks ? (
              <div className="space-y-1 max-h-28 overflow-y-auto custom-scrollbar pr-0.5">
                {matchingBlocks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onEditBlock(b)}
                    className={POPOVER_EDIT_COMPACT_BTN_CLASS}
                  >
                    <Edit3 size={11} />
                    <span className="font-mono">
                      Edit {formatMinutesHHMM(b.s)}–{formatMinutesHHMM(b.e)}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            {allLocations.length > 1 &&
              (!isFilteredToSingleLoc ? (
                <button
                  type="button"
                  onClick={() => onFilterSingleLocation(p.loc)}
                  className={POPOVER_ACTION_BTN_CLASS}
                >
                  <Filter size={12} />
                  <span className="truncate">Focus on {p.loc}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onFilterSingleLocation(null)}
                  className={POPOVER_ACTION_BTN_CLASS}
                >
                  <RotateCcw size={12} />
                  <span>Show all locations</span>
                </button>
              ))}
          </div>
        )}
      </>
    );
  }

  // share-tag
  if (p.isIdle) {
    const idleBlocks = agg.dayRows
      .flatMap((d) => d.blocks)
      .filter(
        (b) =>
          !b.isLive &&
          !b.unlocated &&
          b.idleMins > 0 &&
          (p.loc ? b.loc === p.loc : true)
      );

    return (
      <>
        <div className={cn(STATS_POPOVER_TITLE_CLASS, 'flex items-center gap-1.5')}>
          <IdleBadge />
          {p.loc && <span className="text-xs font-normal text-slate-400 truncate">@ {p.loc}</span>}
        </div>
        <div className="space-y-1.5 text-xs text-slate-300">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Idle Time</span>
            <span className="text-slate-50 font-bold">
              <DurationText minutes={p.mins} />
            </span>
          </div>
          {p.pctLoc !== undefined && p.loc && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Of {p.loc}</span>
              <span className="text-slate-200 font-mono">{p.pctLoc.toFixed(1)}%</span>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Of On Desk</span>
            <span className="text-slate-200 font-mono">{p.pctDesk.toFixed(1)}%</span>
          </div>
        </div>
        {idleBlocks.length === 1 && (
          <div className="mt-3 pt-2 border-t border-slate-800/50">
            <button
              type="button"
              onClick={() => onEditBlock(idleBlocks[0])}
              className={POPOVER_EDIT_BTN_CLASS}
            >
              <Edit3 size={12} />
              <span>Edit Interval</span>
            </button>
          </div>
        )}
      </>
    );
  }

  const shareTagItems = agg.dayRows
    .flatMap((d) => d.blocks)
    .filter((b) => (p.loc ? !b.unlocated && b.loc === p.loc : true))
    .flatMap((b) => b.items.filter((f) => f.tagId === p.tagId));
  const shareSubsetTitle = p.loc ? `${p.tagName} @ ${p.loc}` : p.tagName;
  const shareRangeLabel =
    range === 'day' && agg.dayRows[0]
      ? formatReadableDate(agg.dayRows[0].dateStr)
      : range === '7d'
        ? '7 Days'
        : range === '30d'
          ? '30 Days'
          : 'All Time';
  const shareSubsetSubtitle = `${shareRangeLabel} · ${shareTagItems.length} ${
    shareTagItems.length === 1 ? 'session' : 'sessions'
  }`;

  return (
    <>
      <div className={cn(STATS_POPOVER_TITLE_CLASS, 'flex items-center gap-1.5')}>
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: p.tagHex }}
        />
        <span className="truncate">{p.tagName}</span>
        {p.loc && <span className="text-xs font-normal text-slate-400 truncate">@ {p.loc}</span>}
      </div>

      <div className="space-y-1.5 text-xs text-slate-300">
        <div className="flex justify-between gap-4">
          <span className="flex items-center gap-1 text-slate-500">
            <Clock size={11} className="text-indigo-400" />
            Study Time
          </span>
          <span className="text-slate-50 font-bold">
            <DurationText minutes={p.mins} />
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Focus Share</span>
          <span className="text-slate-200 font-mono">{p.pctFocus.toFixed(1)}%</span>
        </div>
        {p.pctLoc !== undefined && p.loc && (
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">In {p.loc}</span>
            <span className="text-slate-200 font-mono">{p.pctLoc.toFixed(1)}%</span>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Sessions</span>
          <span className="text-slate-200 font-mono">{p.sessions}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Avg / Session</span>
          <span className="text-slate-200">
            <DurationText minutes={p.avgSession} />
          </span>
        </div>

        {p.distractions > 0 && (
          <PopoverDistractionBlock
            count={p.distractions}
            hourlyRate={p.dph.toFixed(1)}
            internal={p.distInternal}
            external={p.distExternal}
            unavoidable={p.distUnavoidable}
          />
        )}
      </div>

      {shareTagItems.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-800/50 space-y-1">
          <div className="space-y-1 max-h-24 overflow-y-auto custom-scrollbar pr-0.5">
            {shareTagItems.slice(0, 3).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  if (onEditSession) onEditSession(f.session);
                  else if (onOpenSessionSubset) {
                    onOpenSessionSubset({
                      sessionIds: shareTagItems.map((it) => it.id),
                      title: shareSubsetTitle,
                      subtitle: shareSubsetSubtitle,
                    });
                  }
                }}
                className="w-full flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-md bg-slate-800/40 hover:bg-slate-800/75 text-left transition-colors cursor-pointer group"
              >
                <span className="text-slate-200 font-medium truncate group-hover:text-indigo-400">
                  {f.questName}
                </span>
                <span className="font-mono text-[10px] text-slate-400 shrink-0 flex items-center gap-1">
                  {formatMinutesHHMM(f.s)}–{formatMinutesHHMM(f.e)}
                  {onEditSession && <Edit3 size={10} className="text-indigo-400/80" />}
                </span>
              </button>
            ))}
            {shareTagItems.length > 3 && (
              <div className="text-[10px] text-slate-500 text-center">
                +{shareTagItems.length - 3} more
              </div>
            )}
          </div>
        </div>
      )}

      {shareTagItems.length > 0 && onOpenSessionSubset && (
        <div className="mt-2.5 pt-2 border-t border-slate-800/50">
          <button
            type="button"
            onClick={() =>
              onOpenSessionSubset({
                sessionIds: shareTagItems.map((it) => it.id),
                title: shareSubsetTitle,
                subtitle: shareSubsetSubtitle,
              })
            }
            className={POPOVER_EDIT_BTN_CLASS}
          >
            <LayoutTemplate size={12} />
            <span>View All Sessions ({shareTagItems.length})</span>
          </button>
        </div>
      )}
    </>
  );
}

export const IdleBadge: React.FC = () => (
  <span className="inline-flex items-center gap-1 border border-dashed border-slate-600/80 bg-slate-800/50 text-slate-400 font-bold leading-none h-5 px-1.5 rounded text-[10px] shrink-0 select-none">
    <span className="w-2 h-2 rounded-sm tb-hatch shrink-0" />
    <span>Idle</span>
  </span>
);
