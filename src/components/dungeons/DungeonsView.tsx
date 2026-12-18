import React from 'react';
import { motion } from 'motion/react';
import {
  Sword, 
  Plus, 
  CheckSquare,
  Undo2,
  Archive,
  FileText,
  Tags,
  SlidersHorizontal
} from 'lucide-react';
import { PageHeader } from '../common/PageHeader';
import { DungeonManager } from './DungeonManager';
import { AppState, Dungeon, MajorDungeon, DungeonReward, Tag, LedgerCategory } from '../../types';
import { cn } from '../../lib/utils';
import { exportExpeditionsToMarkdown, importExpeditionsFromMarkdown } from '../../lib/expeditionMarkdown';
import { ImportExportModal } from './ImportExportModal';
import { TagRegistryModal } from '../common/TagRegistryModal';
import { computeTagUsage, createTagRegistryMigrator } from '../../lib/tagRegistry';
import { getActiveLedgerCategories } from '../../lib/ledgerUtils';
import { getWorkstationLocations } from '../../lib/workstationUtils';
import { setExpeditionViewPrefs, useExpeditionViewPrefs } from '../../hooks/useExpeditionViewPrefs';
import { useTimerStore } from '../../hooks/useTimerStore';

interface DungeonsViewProps {
  state: AppState;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  isDungeonEditMode: boolean;
  setIsDungeonEditMode: (mode: boolean) => void;
  isAddingMajor: boolean;
  setIsAddingMajor: (adding: boolean) => void;
  isArchiveView: boolean;
  setIsArchiveView: (view: boolean) => void;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  handleCreateMajor: (name: string, description: string, rewards?: DungeonReward[], isRoutine?: boolean, routineType?: 'daily' | 'weekly' | 'monthly', deadline?: string, tags?: string[], defaultLocation?: string) => void;
  handleCreateSub: (dungeon: Omit<Dungeon, 'id' | 'totalSessions' | 'completedSessions' | 'status'>) => void;
  handleUpdateMajor: (id: string, updates: Partial<MajorDungeon>) => void;
  handleUpdateSub: (id: string, updates: Partial<Dungeon>) => void;
  handleDeleteMajor: (id: string) => void;
  handleDeleteSub: (id: string) => void;
  reorderMajorDungeon: (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  reorderSubDungeon: (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onMoveDungeonItem: (itemId: string, newParentId: string | null) => void;
  onDragStart: () => void;
  undoDungeonDrag: () => void;
  canUndoDrag: boolean;
  setMajorDungeons: React.Dispatch<React.SetStateAction<MajorDungeon[]>>;
  setDungeons: React.Dispatch<React.SetStateAction<Dungeon[]>>;
  finalizeMajorDungeon: (id: string) => void;
  archiveMajorDungeon: (id: string) => void;
  forceCompleteSubDungeon: (id: string) => void;
}

export const DungeonsView: React.FC<DungeonsViewProps> = ({
  state,
  dungeons,
  majorDungeons,
  isDungeonEditMode,
  setIsDungeonEditMode,
  isAddingMajor,
  setIsAddingMajor,
  isArchiveView,
  setIsArchiveView,
  setState,
  handleCreateMajor,
  handleCreateSub,
  handleUpdateMajor,
  handleUpdateSub,
  handleDeleteMajor,
  handleDeleteSub,
  reorderMajorDungeon,
  reorderSubDungeon,
  onMoveDungeonItem,
  onDragStart,
  undoDungeonDrag,
  canUndoDrag,
  setMajorDungeons,
  setDungeons,
  finalizeMajorDungeon,
  archiveMajorDungeon,
  forceCompleteSubDungeon,
}) => {
  const [isImportExportOpen, setIsImportExportOpen] = React.useState(false);
  const [isTagManagerOpen, setIsTagManagerOpen] = React.useState(false);
  const [isViewSettingsOpen, setIsViewSettingsOpen] = React.useState(false);
  const viewSettingsRef = React.useRef<HTMLDivElement>(null);
  const viewPrefs = useExpeditionViewPrefs();

  React.useEffect(() => {
    if (!isViewSettingsOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (!viewSettingsRef.current) return;
      if (!viewSettingsRef.current.contains(e.target as Node)) setIsViewSettingsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside, true);
    document.addEventListener('touchstart', handleOutside, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside, true);
      document.removeEventListener('touchstart', handleOutside, true);
    };
  }, [isViewSettingsOpen]);

  const handleUpdateTags = React.useCallback((tags: Tag[]) => {
    const clean = (Array.isArray(tags) ? tags : []).filter(
      (t): t is Tag => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')
    );
    setState(prev => ({ ...prev, tags: clean }));
  }, [setState]);

  const ledgerCategories = React.useMemo(
    () => getActiveLedgerCategories({ ledgerCategories: state.ledgerCategories }),
    [state.ledgerCategories]
  );

  const tagUsage = React.useMemo(
    () => computeTagUsage({
      majorDungeons,
      dungeons,
      todayTodos: state.todayTodos,
      history: state.history,
      ledgerEntries: state.ledgerEntries,
      ledgerFavorites: state.ledgerFavorites,
    }),
    [majorDungeons, dungeons, state.todayTodos, state.history, state.ledgerEntries, state.ledgerFavorites]
  );

  const handleSaveTagRegistry = React.useCallback((nextTags: Tag[], nextCategories: LedgerCategory[]) => {
    const prevTags = (state.tags || []).filter(
      (t): t is Tag => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')
    );
    const migrator = createTagRegistryMigrator({
      prevTags,
      prevCategories: ledgerCategories,
      nextTags,
      nextCategories,
    });

    // Migrate whatever is in state at save time so entries, sessions or tasks
    // created while the modal was open are preserved instead of overwritten
    // by the snapshot captured when the modal opened.
    setMajorDungeons((prev) => migrator.migrateMajorDungeons(prev));
    setDungeons((prev) => migrator.migrateDungeons(prev));
    setState((prev) => ({
      ...prev,
      tags: nextTags,
      ledgerCategories: nextCategories,
      todayTodos: migrator.migrateTodayTodos(prev.todayTodos || []),
      history: migrator.migrateHistory(prev.history || []),
      ledgerEntries: migrator.migrateLedgerEntries(prev.ledgerEntries || []),
      ledgerFavorites: migrator.migrateLedgerFavorites(prev.ledgerFavorites || []),
    }));

    const store = useTimerStore.getState();
    const sw = store.stopwatch;
    const migratedStopwatch = migrator.migrateStopwatch({
      categoryId: sw.categoryId ?? null,
      tagId: sw.tagId,
    });
    if (
      migratedStopwatch.categoryId !== (sw.categoryId ?? null) ||
      migratedStopwatch.tagId !== sw.tagId
    ) {
      store.patchStopwatch({
        categoryId: migratedStopwatch.categoryId,
        tagId: migratedStopwatch.tagId,
      });
    }
  }, [state.tags, ledgerCategories, setMajorDungeons, setDungeons, setState]);

  const handleImportExpeditions = (mdText: string) => {
    const { majors: importedMajors, subs: importedSubs, updatedTags } = importExpeditionsFromMarkdown(mdText, state.tags || [], ledgerCategories);
    
    setMajorDungeons(prev => [...prev, ...importedMajors]);
    setDungeons(prev => [...prev, ...importedSubs]);
    setState(prev => ({ ...prev, tags: updatedTags }));
  };

  const archivedCount = React.useMemo(
    () => majorDungeons.filter((m) => m.status === 'archived').length,
    [majorDungeons]
  );

  const exportText = React.useMemo(() => {
    return exportExpeditionsToMarkdown(majorDungeons, dungeons, state.tags || [], ledgerCategories);
  }, [majorDungeons, dungeons, state.tags, ledgerCategories, isImportExportOpen]);

  // One spacing value for the whole page: PageHeader carries its own mb-8,
  // which stacked on top of the section gap and left 43px above the filter
  // bar while every block below it sat on 24px.
  return (
    <motion.div
      key="dungeons"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="w-full p-4 sm:p-6 lg:p-8 flex flex-col gap-6"
    >
      <PageHeader 
        className="mb-0"

        title="Expedition"
        description="Manage your study goals"
        icon={Sword}
      >
        <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 mt-1 -mx-2 px-2 py-2 bg-slate-950/95 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            {(
              <button
                onClick={undoDungeonDrag}
                disabled={!canUndoDrag}
                className={cn(
                  "flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl transition-all shadow-lg shrink-0",
                  canUndoDrag
                    ? "bg-indigo-600 text-white hover:bg-indigo-500 shadow-indigo-500/20"
                    : "bg-slate-800 text-slate-600 cursor-not-allowed opacity-50"
                )}
                title="Undo Last Operation"
              >
                <Undo2 size={16} className="sm:w-[18px] sm:h-[18px]" />
              </button>
            )}

            <button
              onClick={() => setIsDungeonEditMode(!isDungeonEditMode)}
              className={cn(
                "flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl transition-all shadow-lg shrink-0",
                isDungeonEditMode 
                  ? "bg-indigo-600 text-white shadow-indigo-500/20" 
                  : "bg-slate-800 text-slate-400 hover:text-white"
              )}
              title={isDungeonEditMode ? "Done selecting" : "Select tasks for batch actions"}
            >
              <CheckSquare size={16} className="sm:w-[18px] sm:h-[18px]" />
            </button>

            {(
              <button
                onClick={() => setIsAddingMajor(true)}
                className="flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all shadow-lg shadow-indigo-500/20 shrink-0"
                title="CREATE EXPEDITION GOAL"
              >
                <Plus size={18} />
              </button>
            )}

            {(
              <button
                onClick={() => setIsTagManagerOpen(true)}
                className="flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl transition-all bg-slate-800 border-slate-700 text-slate-400 hover:text-white shadow-lg border shrink-0"
                title="Manage Tags"
              >
                <Tags size={18} />
              </button>
            )}
            
            {(
              <button
                onClick={() => setIsArchiveView(!isArchiveView)}
                className={cn(
                  "relative flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl transition-all shadow-lg border shrink-0",
                  isArchiveView
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                )}
                title={isArchiveView ? `Back to active (${archivedCount} archived)` : `View archive (${archivedCount})`}
              >
                <Archive size={18} />
              </button>
            )}

            {(
              <button
                onClick={() => setIsImportExportOpen(true)}
                className="flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl transition-all bg-slate-800 border-slate-700 text-slate-400 hover:text-white shadow-lg border shrink-0"
                title="Import/Export Expeditions"
              >
                <FileText size={18} />
              </button>
            )}

            {(
              <div className="relative shrink-0" ref={viewSettingsRef}>
                <button
                  onClick={() => setIsViewSettingsOpen(v => !v)}
                  className={cn(
                    "flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl transition-all shadow-lg border shrink-0",
                    isViewSettingsOpen
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                  )}
                  title="Expedition View Settings"
                >
                  <SlidersHorizontal size={18} />
                </button>

                {isViewSettingsOpen && (
                  <div className="absolute right-0 top-full mt-2 z-50 w-[248px] max-w-[calc(100vw-24px)] rounded-2xl border border-slate-700/80 bg-slate-900 p-1.5 shadow-2xl animate-popover-enter">
                    <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
                      View
                    </p>
                    {([
                      {
                        key: 'hideTags' as const,
                        label: 'Hide tags',
                        hint: 'Also hidden in the Agenda',
                      },
                      {
                        key: 'hideCompleted' as const,
                        label: 'Hide completed tasks',
                        hint: 'Finished tasks leave the list',
                      },
                    ]).map((row) => {
                      const on = viewPrefs[row.key];
                      return (
                        <button
                          key={row.key}
                          type="button"
                          role="switch"
                          aria-checked={on}
                          onClick={() => setExpeditionViewPrefs({ [row.key]: !on })}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-colors hover:bg-slate-800/60"
                        >
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-slate-200">{row.label}</span>
                            <span className="block text-[10px] font-medium text-slate-500 leading-tight">
                              {row.hint}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'relative w-8 h-[18px] rounded-full transition-colors shrink-0',
                              on ? 'bg-indigo-500' : 'bg-slate-700'
                            )}
                          >
                            <span
                              className={cn(
                                'absolute top-[2px] left-[2px] w-3.5 h-3.5 rounded-full bg-white shadow transition-transform',
                                on ? 'translate-x-[14px]' : 'translate-x-0'
                              )}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      </PageHeader>

      <DungeonManager 
          dungeons={dungeons}
          majorDungeons={majorDungeons}
          tags={state.tags || []}
          categories={ledgerCategories}
          onUpdateTags={handleUpdateTags}
          onOpenTagManager={() => setIsTagManagerOpen(true)}
          currentDungeonId={state.currentDungeonId}
          defaultOpenEndedDungeon={state.defaultOpenEndedDungeon}
          isAddingMajor={isAddingMajor}
          setIsAddingMajor={setIsAddingMajor}
          isEditMode={isDungeonEditMode}
          activeTab={isArchiveView ? 'archive' : 'active'}
          onSelect={(id) => setState(prev => ({ ...prev, currentDungeonId: prev.currentDungeonId === id ? null : id }))}
          onCreateMajor={handleCreateMajor}
          onCreateSub={handleCreateSub}
          onUpdateMajor={handleUpdateMajor}
          onUpdateSub={handleUpdateSub}
          onDeleteMajor={handleDeleteMajor}
          onDeleteSub={handleDeleteSub}
          _onReorderMajor={reorderMajorDungeon}
          _onReorderSub={reorderSubDungeon}
          onMoveItem={onMoveDungeonItem}
          onDragStart={onDragStart}
          setMajorDungeons={setMajorDungeons}
          setDungeons={setDungeons}
          onFinalizeMajor={finalizeMajorDungeon}
          onArchiveMajor={archiveMajorDungeon}
          onForceCompleteSub={forceCompleteSubDungeon}
          timeSettings={state.timeSettings}
          locations={getWorkstationLocations(state)}
          locationIcons={state.workstationLocationIcons}
      />

      <ImportExportModal 
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        onImport={handleImportExpeditions}
        exportData={exportText}
      />

      <TagRegistryModal
        isOpen={isTagManagerOpen}
        onClose={() => setIsTagManagerOpen(false)}
        tags={state.tags || []}
        categories={ledgerCategories}
        usage={tagUsage}
        onSave={handleSaveTagRegistry}
      />
    </motion.div>
  );
};
