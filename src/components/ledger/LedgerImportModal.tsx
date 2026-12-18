import React, { useState, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Upload, ClipboardPaste, Check, AlertTriangle, FileSpreadsheet, ArrowRight, Calendar } from 'lucide-react';
import type { Dungeon, LedgerCategory, LedgerEntry, MajorDungeon, StudySession, Tag, TimeSettings } from '../../types';
import {
  buildDefaultCategoryImportMap,
  parseLyubishevTextFile,
  parseLyubishevXlsxBuffer,
  type ExcelImportPreview,
} from '../../lib/ledgerExcelImport';
import {
  bridgeNonConflictingLegacySessions,
  formatIsoToHHMM,
  formatMinutesCompact,
  getEntryDurationMinutes,
  getSettlementDayStartHour,
  mergeImportedLedgerEntries,
} from '../../lib/ledgerUtils';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import { DatePicker } from '../common/DatePicker';
import { PopoverPortal } from '../common/PopoverPortal';
import { cn } from '../../lib/utils';

interface LedgerImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDate: string;
  categories: LedgerCategory[];
  tags: Tag[];
  existingEntries: LedgerEntry[];
  legacyHistory: StudySession[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  timeSettings?: TimeSettings;
  onConfirmImport: (nextEntries: LedgerEntry[], summaryMsg: string) => void;
}

export const LedgerImportModal: React.FC<LedgerImportModalProps> = ({
  isOpen,
  onClose,
  defaultDate,
  categories,
  tags,
  existingEntries,
  legacyHistory,
  dungeons,
  majorDungeons,
  timeSettings,
  onConfirmImport,
}) => {
  const [mode, setMode] = useState<'excel' | 'paste'>('excel');
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [fileName, setFileName] = useState('');
  const [excelPreview, setExcelPreview] = useState<ExcelImportPreview | null>(null);
  const [catOverrides, setCatOverrides] = useState<Record<string, string | null>>({});
  const [remapMenu, setRemapMenu] = useState<{ rawCat: string; anchor: HTMLElement } | null>(null);
  const [bridgeLegacy, setBridgeLegacy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pasteDate, setPasteDate] = useState(defaultDate);
  const [pasteText, setPasteText] = useState('');

  const dayStartHour = getSettlementDayStartHour(timeSettings);

  React.useEffect(() => {
    if (isOpen) {
      setPasteDate(defaultDate);
      setErrorMsg(null);
      setRemapMenu(null);
    }
  }, [isOpen, defaultDate]);

  const pastedEntries = useMemo(() => {
    if (mode !== 'paste' || !pasteText.trim()) return [];
    return parseLyubishevTextFile(pasteText, pasteDate, categories, tags, dayStartHour);
  }, [mode, pasteText, pasteDate, categories, tags, dayStartHour]);

  const activeImportedEntries = mode === 'excel' ? excelPreview?.entries || [] : pastedEntries;

  const conflictSummary = useMemo(() => {
    if (activeImportedEntries.length === 0) return null;
    const importedDates = new Set(activeImportedEntries.map((e) => e.settlementDate));
    const existingOverlapCount = existingEntries.filter((e) => importedDates.has(e.settlementDate)).length;
    const legacyBridgePreview = bridgeNonConflictingLegacySessions(
      legacyHistory,
      mergeImportedLedgerEntries(existingEntries, activeImportedEntries).merged,
      dungeons,
      majorDungeons,
      categories,
      tags,
      timeSettings
    );
    return {
      dateCount: importedDates.size,
      existingOverlapCount,
      legacyBridgedCount: legacyBridgePreview.bridged.length,
      legacySkippedCount: legacyBridgePreview.skippedConflictCount,
    };
  }, [activeImportedEntries, existingEntries, legacyHistory, dungeons, majorDungeons, categories, tags, timeSettings]);

  if (!isOpen) return null;

  const handleFileChange = async (file: File) => {
    setErrorMsg(null);
    setFileName(file.name);
    try {
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        const buf = await file.arrayBuffer();
        setRawBuffer(buf);
        const preview = await parseLyubishevXlsxBuffer(buf, categories, tags, undefined, dayStartHour);
        const defaultMap = buildDefaultCategoryImportMap(preview.rawCategories, categories);
        setCatOverrides(defaultMap);
        setExcelPreview(preview);
      } else {
        const text = await file.text();
        setMode('paste');
        setPasteText(text);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to parse workbook.');
      setExcelPreview(null);
    }
  };

  const handleRemapCategory = async (rawCat: string, targetCatId: string | null) => {
    setRemapMenu(null);
    const nextOverrides = { ...catOverrides, [rawCat]: targetCatId };
    setCatOverrides(nextOverrides);
    if (!rawBuffer) return;
    try {
      const updated = await parseLyubishevXlsxBuffer(rawBuffer, categories, tags, nextOverrides, dayStartHour);
      setExcelPreview(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to remap categories.');
    }
  };

  const handleCommit = () => {
    if (activeImportedEntries.length === 0) return;
    const { merged, replacedDates, importedCount } = mergeImportedLedgerEntries(
      existingEntries,
      activeImportedEntries
    );
    let finalEntries = merged;
    let extraNote = '';
    if (bridgeLegacy && legacyHistory.length > 0) {
      const { bridged } = bridgeNonConflictingLegacySessions(
        legacyHistory,
        merged,
        dungeons,
        majorDungeons,
        categories,
        tags,
        timeSettings
      );
      if (bridged.length > 0) {
        finalEntries = [...merged, ...bridged].sort(
          (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
        );
        extraNote = ` + ${bridged.length} non-conflicting legacy sessions`;
      }
    }
    onConfirmImport(
      finalEntries,
      `Imported ${importedCount} entries across ${replacedDates.length} day(s)${extraNote}.`
    );
    onClose();
  };

  const catObjById = (id: string | null) =>
    id ? categories.find((c) => c.id === id) || null : null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-3xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-100 truncate">Import Ledger / Quick Paste</h2>
            <p className="text-xs text-slate-400">
              Load your .xlsx Lyubishev workbook or paste shorthand timestamps. Imported ledger overrides conflicting dates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 shrink-0 cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="flex gap-2 px-5 pt-3 border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => setMode('excel')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer',
              mode === 'excel'
                ? 'border-indigo-500 ld-indigo'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            )}
          >
            <FileSpreadsheet size={14} />
            Excel (.xlsx) / CSV
          </button>
          <button
            type="button"
            onClick={() => setMode('paste')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer',
              mode === 'paste'
                ? 'border-indigo-500 ld-indigo'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            )}
          >
            <ClipboardPaste size={14} />
            Shorthand Paste
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {errorMsg && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-950/60 border border-rose-500/45 text-xs font-semibold ld-rose">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'excel' ? (
            <>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-700 hover:border-indigo-500 bg-slate-950/40 cursor-pointer transition-colors"
              >
                <Upload size={22} className="ld-indigo" />
                <div className="text-xs font-bold text-slate-100">
                  {fileName ? `Loaded: ${fileName}` : 'Choose your Lyubishev .xlsx workbook (e.g. v9.xlsx)'}
                </div>
                <div className="text-[11px] text-slate-400">
                  Reads dates, timestamps, events, categories, notes, and outputs directly in-browser.
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileChange(f);
                  }}
                />
              </div>

              {excelPreview && excelPreview.rawCategories.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-slate-950/50 border border-slate-800 space-y-2.5">
                  <div className="text-xs font-bold text-slate-200">
                    Category Mapping ({excelPreview.sheetName})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {excelPreview.rawCategories.map((raw) => {
                      const mappedCat = catObjById(catOverrides[raw] ?? null);
                      const mappedSt = mappedCat ? TAG_COLOR_STYLES[mappedCat.color] : null;
                      return (
                        <div key={raw} className="flex items-center gap-2 text-xs">
                          <span className="px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 font-semibold truncate max-w-[115px]">
                            {raw}
                          </span>
                          <ArrowRight size={12} className="text-slate-500 shrink-0" />
                          <button
                            type="button"
                            onClick={(e) =>
                              setRemapMenu(
                                remapMenu?.rawCat === raw
                                  ? null
                                  : { rawCat: raw, anchor: e.currentTarget }
                              )
                            }
                            className={cn(
                              'flex-1 flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer truncate',
                              mappedSt
                                ? cn(mappedSt.bg, mappedSt.border, mappedSt.text)
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            )}
                          >
                            <span className={cn('w-2 h-2 rounded-full shrink-0', mappedSt ? mappedSt.dot : 'bg-slate-500')} />
                            <span className="truncate">{mappedCat ? mappedCat.name : 'Uncategorized'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-bold text-slate-300">Default Date</span>
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl px-2 py-1">
                  <DatePicker
                    value={pasteDate}
                    onChange={(dStr) => dStr && setPasteDate(dStr)}
                    timeSettings={timeSettings}
                    className="text-xs font-bold text-slate-100 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 px-1.5 py-0.5 font-mono">
                      <Calendar size={12} className="ld-indigo" />
                      <span>{pasteDate}</span>
                    </div>
                  </DatePicker>
                </div>
                <span className="text-[11px] text-slate-400">
                  Supports inline ("1018 Phone 1200 Laundry 1300 Lunch"), line-by-line, or Excel TSV paste.
                </span>
              </div>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={5}
                placeholder={'1018 Phone scrolling 1100 Thesis 1230 Lunch\n13:30 Reading\n14:30'}
                className="w-full rounded-2xl bg-slate-950/70 border border-slate-800 p-3.5 text-xs text-slate-100 font-mono placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {/* Conflict Policy & Bridge Option */}
          {conflictSummary && (
            <div className="p-3.5 rounded-2xl bg-slate-950/55 border border-indigo-500/35 space-y-2 text-xs">
              <div className="font-bold ld-indigo">
                Ready: {activeImportedEntries.length} entries across {conflictSummary.dateCount} day(s)
              </div>
              <p className="text-slate-300 leading-relaxed">
                Conflict rule: Imported ledger entries take precedence on all {conflictSummary.dateCount} covered day(s)
                {conflictSummary.existingOverlapCount > 0
                  ? ` (${conflictSummary.existingOverlapCount} existing ledger rows on those dates will be replaced).`
                  : '.'}{' '}
                Your existing StudySession history, coins, and XP remain untouched.
              </p>
              {legacyHistory.length > 0 && (
                <label className="flex items-center gap-2 pt-1 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bridgeLegacy}
                    onChange={(e) => setBridgeLegacy(e.target.checked)}
                    className="rounded border-slate-600 text-indigo-500"
                  />
                  <span>
                    Also bridge {conflictSummary.legacyBridgedCount} non-conflicting legacy focus session(s) from earlier dates
                    {conflictSummary.legacySkippedCount > 0
                      ? ` (${conflictSummary.legacySkippedCount} overlapping sessions skipped)`
                      : ''}
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Preview Table */}
          {activeImportedEntries.length > 0 && (
            <div className="rounded-2xl border border-slate-800 overflow-hidden bg-slate-950/40">
              <div className="px-3.5 py-2 bg-slate-800/50 text-[11px] font-bold text-slate-300 flex justify-between">
                <span>Preview (first 40 of {activeImportedEntries.length})</span>
                <span>Auto-chained durations</span>
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 text-xs custom-scrollbar">
                {activeImportedEntries.slice(0, 40).map((e) => {
                  const cObj = catObjById(e.categoryId);
                  const st = cObj ? TAG_COLOR_STYLES[cObj.color] : null;
                  return (
                    <div
                      key={e.id}
                      className="grid grid-cols-[84px_54px_56px_1fr_96px] gap-2 px-3.5 py-2 items-center"
                    >
                      <span className="text-slate-400 tabular-nums font-mono text-[11px]">
                        {e.settlementDate}
                      </span>
                      <span className="text-slate-200 font-mono font-bold tabular-nums">
                        {formatIsoToHHMM(e.startedAt)}
                      </span>
                      <span className="text-slate-400 tabular-nums text-right">
                        {e.endedAt ? formatMinutesCompact(getEntryDurationMinutes(e)) : 'open'}
                      </span>
                      <span className="text-slate-100 font-semibold truncate">{e.event}</span>
                      <span className={cn('truncate text-right font-bold text-[11px]', st ? st.text : 'text-slate-400')}>
                        {cObj ? cObj.name : 'Uncategorized'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-800 bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCommit}
            disabled={activeImportedEntries.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Check size={14} />
            Import {activeImportedEntries.length > 0 ? `(${activeImportedEntries.length})` : ''}
          </button>
        </div>
      </div>

      {/* Category Remap Popover */}
      {remapMenu && (
        <PopoverPortal
          anchorElement={remapMenu.anchor}
          onRequestClose={() => setRemapMenu(null)}
          preferPlacement="below"
          showArrow={false}
          zIndexClassName="z-[150]"
        >
          <div className="w-48 p-2 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl space-y-1">
            <button
              type="button"
              onClick={() => handleRemapCategory(remapMenu.rawCat, null)}
              className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              Uncategorized
            </button>
            {categories.map((c) => {
              const st = TAG_COLOR_STYLES[c.color];
              const isSel = catOverrides[remapMenu.rawCat] === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleRemapCategory(remapMenu.rawCat, c.id)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer',
                    isSel ? 'bg-indigo-600 text-white' : 'text-slate-200 hover:bg-slate-800'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className={cn('w-2 h-2 rounded-full', st.dot)} />
                    {c.name}
                  </span>
                  {isSel && <Check size={12} />}
                </button>
              );
            })}
          </div>
        </PopoverPortal>
      )}
    </div>,
    document.body
  );
};
