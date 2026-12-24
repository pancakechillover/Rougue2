import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, Reorder, useDragControls } from 'motion/react';
import { Dungeon, MajorDungeon, DungeonReward, Tag, TagColor, LedgerCategory } from '../../types';
import { Plus, Target, Sword, CheckCircle2, ChevronRight, Trash2, ChevronDown, Gift, X, Edit2, Coins, Zap, Trophy, Square, CheckSquare, Archive, Search, Calendar, GripVertical, Scroll, RefreshCcw, PauseCircle, PlayCircle, ArrowUp, ArrowDown, ArrowUpToLine, Tags, FolderInput, MapPin } from 'lucide-react';
import { RowActionsMenu } from './RowActionsMenu';
import { cn, formatDuration, getDungeonHierarchyStats, getTierProgressColor, getSessionUnitMinutes, getDungeonTargetMinutes, getNextRoutineResetDate, isDungeonRoutinePaused } from '../../lib/utils';
import { SpinnerInput } from '../common/SpinnerInput';
import { ConfirmModal } from '../modals/ConfirmModal';
import { PresetControl, getAutoLoadedPreset } from '../dashboard/PresetControl';
import { DatePicker } from '../common/DatePicker';
import { TagBadge, TagPicker } from '../common/TagBadge';
import { LocationIcon } from '../workstation/LocationIcon';
import { DEFAULT_WORKSTATION_LOCATIONS, getInheritedDungeonLocation } from '../../lib/workstationUtils';
import { buildTagNodes, getInheritedTagIds, getEffectiveDungeonTagIds, canMoveSubDungeonToParent, generateTagId } from '../../lib/tags';
import { useExpeditionViewPrefs } from '../../hooks/useExpeditionViewPrefs';
import { DurationText } from '../common/DurationText';
import { format } from 'date-fns';

const EXPANDED_MAJORS_KEY = 'expedition_expanded_majors';
const EXPANDED_SUBS_KEY = 'expedition_expanded_subs';

const DraggableItem = ({ item, isEditMode, children, className, handleClassName, _onMove: __onMove, onDragStart }: any) => {
  const controls = useDragControls();
  return (
    <Reorder.Item 
      value={item} 
      dragListener={false} 
      dragControls={controls} 
      className={className}
      layout="position"
      whileDrag={{ 
        scale: 1.02, 
        backgroundColor: "rgba(30, 41, 59, 0.4)",
        boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
        zIndex: 100
      }}
      dragMomentum={false}
      dragElastic={0}
      onDragEnd={() => {
        // Parent/child transfer functionality has been disabled
      }}
    >
      <div className="flex items-start w-full gap-2">
        {isEditMode && (
          <div 
            className={cn("cursor-grab active:cursor-grabbing touch-none select-none p-1.5 flex items-center justify-center shrink-0 text-slate-500 hover:text-white transition-colors z-20 pointer-events-auto mt-1", handleClassName)}
            onPointerDown={(e) => {
              // Unconditionally — with a mouse, the browser's default action on
              // pointerdown is to start a text selection, which is what made
              // dragging feel broken. Touch needs it blocked for a different
              // reason: otherwise the page scrolls instead of dragging.
              e.preventDefault();
              onDragStart?.();
              controls.start(e);
            }}
          >
            <GripVertical size={20} />
          </div>
        )}
        <div className="flex-1 min-w-0">
          {children}
        </div>
      </div>
    </Reorder.Item>
  );
};

interface ParentHierarchyOption {
  id: string;
  name: string;
  parentType: 'Goal' | 'Tier 1' | 'Tier 2';
  resultingTier: 'Tier 1' | 'Tier 2' | 'Tier 3';
  depth: number;
  label: string;
}

const HierarchyParentPicker: React.FC<{
  value: string;
  options: ParentHierarchyOption[];
  onChange: (parentId: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, options, onChange, placeholder = 'Select destination Goal or Tier...', className }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const selectedOption = options.find(o => o.id === value);
  const filteredOptions = search.trim()
    ? options.filter(o => o.name.toLowerCase().includes(search.trim().toLowerCase()))
    : options;

  // The tint carries the level, the glyphs stay neutral. Coloured text at the
  // 300/400 step only reads against a dark background: indigo-300 on a 20%
  // indigo wash is fine in the dark themes and nearly invisible in daylight,
  // where the wash lands on a near-white page. slate-200 is inverted by the
  // theme, so it is the one value that stays legible in both.
  const getBadgeStyle = (depth: number) => {
    if (depth === 0) return 'bg-indigo-500/15 text-slate-200 border-indigo-500/40';
    if (depth === 1) return 'bg-sky-500/15 text-slate-200 border-sky-500/40';
    return 'bg-amber-500/15 text-slate-200 border-amber-500/40';
  };

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => {
          setIsOpen(prev => !prev);
          if (!isOpen) setSearch('');
        }}
        className={cn(
          "w-full bg-slate-800/90 hover:bg-slate-800 border rounded-xl px-3 h-[38px] text-left flex items-center justify-between gap-2 transition-all cursor-pointer",
          isOpen ? "border-indigo-500 ring-1 ring-indigo-500/30" : "border-slate-700 hover:border-slate-600"
        )}
      >
        {selectedOption ? (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className={cn(
              "px-1.5 h-5 inline-flex items-center rounded text-[10px] font-black uppercase border shrink-0",
              getBadgeStyle(selectedOption.depth)
            )}>
              {selectedOption.parentType}
            </span>
            <span className="text-xs font-bold text-white truncate">
              {selectedOption.name || 'Unnamed'}
            </span>
          </div>
        ) : (
          <span className="text-xs text-slate-400 truncate">{placeholder}</span>
        )}
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedOption && (
            <span className="text-[10px] font-bold text-slate-200 bg-indigo-500/15 border border-indigo-500/40 px-1.5 h-5 inline-flex items-center rounded">
              → {selectedOption.resultingTier}
            </span>
          )}
          <ChevronDown size={14} className={cn("text-slate-400 transition-transform duration-200", isOpen && "rotate-180 text-indigo-400")} />
        </div>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute z-50 left-0 right-0 mt-1.5 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
          >
            {options.length > 5 && (
              <div className="p-2 border-b border-slate-800 bg-slate-950/50">
                <div className="relative flex items-center">
                  <Search size={12} className="absolute left-2.5 text-slate-500 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Filter goals or tiers..."
                    autoFocus
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-7 pr-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
            <div className="max-h-56 overflow-y-auto custom-scrollbar p-1.5 space-y-0.5">
              {filteredOptions.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-500 italic pr-1">
                  No matching destination found
                </div>
              ) : (
                filteredOptions.map(opt => {
                  const isSelected = opt.id === value;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChange(opt.id);
                        setIsOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left transition-all cursor-pointer group",
                        opt.depth === 1 && !search.trim() && "pl-6",
                        opt.depth === 2 && !search.trim() && "pl-10",
                        isSelected
                          ? "bg-indigo-500/20 text-white border border-indigo-500/40"
                          : "hover:bg-slate-800/80 text-slate-300 border border-transparent"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {opt.depth > 0 && !search.trim() && (
                          <span className="text-slate-600 font-mono text-xs shrink-0 select-none">└</span>
                        )}
                        <span className={cn(
                          "px-1.5 h-5 inline-flex items-center rounded text-[9px] font-black uppercase border shrink-0",
                          getBadgeStyle(opt.depth)
                        )}>
                          {opt.parentType}
                        </span>
                        <span className={cn(
                          "text-xs truncate",
                          isSelected ? "font-bold text-white" : "font-medium text-slate-200 group-hover:text-white"
                        )}>
                          {opt.name || 'Unnamed'}
                        </span>
                      </div>
                      <span className={cn(
                        "text-[10px] font-bold shrink-0 px-1.5 h-5 inline-flex items-center rounded",
                        isSelected ? "text-slate-200 bg-indigo-500/20" : "text-slate-500 group-hover:text-slate-400"
                      )}>
                        → {opt.resultingTier}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface DungeonManagerProps {
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  tags?: Tag[];
  categories?: LedgerCategory[];
  onUpdateTags?: (tags: Tag[]) => void;
  onOpenTagManager?: () => void;
  currentDungeonId: string | null;
  isAddingMajor: boolean;
  setIsAddingMajor: (val: boolean) => void;
  onSelect: (id: string) => void;
  onCreateMajor: (name: string, description: string, rewards?: DungeonReward[], isRoutine?: boolean, routineType?: 'daily' | 'weekly' | 'monthly', deadline?: string, tags?: string[], defaultLocation?: string) => void;
  onCreateSub: (dungeon: Omit<Dungeon, 'id' | 'totalSessions' | 'completedSessions' | 'status'>) => void;
  onUpdateMajor: (id: string, updates: Partial<MajorDungeon>) => void;
  onUpdateSub: (id: string, updates: Partial<Dungeon>) => void;
  onDeleteMajor: (id: string) => void;
  onDeleteSub: (id: string) => void;
  _onReorderMajor: (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  _onReorderSub: (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onMoveItem: (itemId: string, newParentId: string | null) => void;
  onDragStart?: () => void;
  onFinalizeMajor: (id: string) => void;
  onArchiveMajor: (id: string) => void;
  onForceCompleteSub?: (id: string) => void;
  setMajorDungeons?: React.Dispatch<React.SetStateAction<MajorDungeon[]>>;
  setDungeons?: React.Dispatch<React.SetStateAction<Dungeon[]>>;
  isEditMode?: boolean;
  activeTab: 'active' | 'archive';
  timeSettings?: any;
  defaultOpenEndedDungeon?: boolean;
  locations?: string[];
  locationIcons?: Record<string, string>;
}

export const DungeonManager = React.memo<DungeonManagerProps>(({
  dungeons,
  majorDungeons,
  tags = [],
  categories = [],
  onUpdateTags,
  onOpenTagManager,
  currentDungeonId,
  defaultOpenEndedDungeon,
  isAddingMajor,
  setIsAddingMajor,
  onSelect,
  onCreateMajor,
  onCreateSub,
  onUpdateMajor,
  onUpdateSub,
  onDeleteMajor,
  onDeleteSub,
  _onReorderMajor,
  _onReorderSub,
  onMoveItem,
  onDragStart,
  setMajorDungeons,
  setDungeons,
  onFinalizeMajor,
  onArchiveMajor,
  onForceCompleteSub,
  isEditMode = false,
  activeTab,
  timeSettings,
  locations = [...DEFAULT_WORKSTATION_LOCATIONS],
  locationIcons
}) => {
  const [isAddingSub, setIsAddingSub] = useState<{ parentId: string } | null>(null);
  // Device-local view preferences set from the gear menu on the Expedition page.
  const { hideTags, hideCompleted } = useExpeditionViewPrefs();
  const [editingMajor, setEditingMajor] = useState<MajorDungeon | null>(null);
  const [editingSub, setEditingSub] = useState<Dungeon | null>(null);
  /**
   * Branch state survives leaving the page. A list of goals is useless if
   * coming back from the timer always collapses it back to eight closed rows;
   * the ids are stable, so remembering them is just a string array.
   */
  const readExpanded = (key: string): string[] => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
    } catch {
      return [];
    }
  };
  const [expandedMajors, setExpandedMajors] = useState<string[]>(() =>
    readExpanded(EXPANDED_MAJORS_KEY)
  );
  const [expandedSubDungeons, setExpandedSubDungeons] = useState<string[]>(() =>
    readExpanded(EXPANDED_SUBS_KEY)
  );

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_MAJORS_KEY, JSON.stringify(expandedMajors));
    } catch {
      /* storage disabled */
    }
  }, [expandedMajors]);

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_SUBS_KEY, JSON.stringify(expandedSubDungeons));
    } catch {
      /* storage disabled */
    }
  }, [expandedSubDungeons]);
  const [filterTagIds, setFilterTagIds] = useState<string[]>([]);
  const [filterUntagged, setFilterUntagged] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchActionMode, setBatchActionMode] = useState<'none' | 'tag' | 'move'>('none');
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm?: () => void;
    confirmText?: string;
    type?: 'danger' | 'warning' | 'info';
    isAlert?: boolean;
  }>({ isOpen: false, title: '', message: '' });

  const [archiveSearch, setArchiveSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'week' | 'month'>('all');

  const [newMajor, setNewMajor] = useState({ 
    name: '', 
    description: '', 
    rewards: [] as DungeonReward[],
    isRoutine: false,
    routineType: 'daily' as 'daily' | 'weekly' | 'monthly',
    deadline: undefined as string | undefined,
    tags: [] as string[],
    defaultLocation: undefined as string | undefined
  });
  const [newSub, setNewSub] = useState({
    name: '',
    description: '',
    targetMinutes: 60,
    isOpenEnded: defaultOpenEndedDungeon || false,
    rewardCoins: 0,
    rewardXP: 0,
    rewardText: '',
    rewards: [] as DungeonReward[],
    isLongTerm: false,
    isRoutine: false,
    routineType: 'daily' as 'daily' | 'weekly' | 'monthly',
    deadline: undefined as string | undefined,
    tags: [] as string[],
    defaultLocation: undefined as string | undefined
  });

  React.useEffect(() => {
    if (!isEditMode) {
      setSelectedIds([]);
      setBatchActionMode('none');
    }
  }, [isEditMode]);

  const toggleSelectId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const validTags = React.useMemo(
    () => (Array.isArray(tags) ? tags : []).filter((t): t is Tag => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')),
    [tags]
  );

  const tagNodes = React.useMemo(
    () => buildTagNodes(validTags, categories),
    [validTags, categories]
  );

  React.useEffect(() => {
    const visibleIds = new Set(tagNodes.filter((t) => !t.archived).map((t) => t.id));
    setFilterTagIds((prev) => {
      const next = prev.filter((id) => visibleIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [tagNodes]);

  const findFirstOwnTag = (ids?: string[]) => {
    if (!Array.isArray(ids)) return null;
    for (const id of ids) {
      const node = tagNodes.find((t) => t.id === id);
      if (node) return node;
    }
    return null;
  };

  const handleCreateNewTag = (
    nameOrTag: string | Tag,
    color: TagColor = 'indigo',
    categoryId?: string | null
  ): Tag | null => {
    if (typeof nameOrTag !== 'string') {
      onUpdateTags?.([...validTags, nameOrTag]);
      return nameOrTag;
    }
    const trimmed = nameOrTag.trim().replace(/^#+/, '').trim();
    if (!trimmed) return null;
    const existing = tagNodes.find(
      (t) => t.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing;
    const newTag: Tag = {
      id: generateTagId(),
      name: trimmed,
      color,
      ...(categoryId ? { categoryId } : {}),
    };
    onUpdateTags?.([...validTags, newTag]);
    return newTag;
  };

  React.useEffect(() => {
    const handleExpandMode = (e: CustomEvent<string>) => {
      const targetId = e.detail;
      if (majorDungeons.some(m => m.id === targetId)) {
        setExpandedMajors(prev => prev.includes(targetId) ? prev : [...prev, targetId]);
      } else if (dungeons.some(d => d.id === targetId)) {
        setExpandedSubDungeons(prev => prev.includes(targetId) ? prev : [...prev, targetId]);
      }
    };
    window.addEventListener('expandDungeon', handleExpandMode as EventListener);
    return () => window.removeEventListener('expandDungeon', handleExpandMode as EventListener);
  }, [majorDungeons, dungeons]);

  /**
   * The old version of this effect re-expanded *everything* whenever any id was
   * missing from the open set — which is exactly what a user collapsing a
   * branch looks like. Collapsing never stuck, and nothing could survive a
   * page change. Now only genuinely new ids are opened; an id the user closed
   * stays closed.
   */
  const firstExpansionPassRef = useRef(true);
  const seenDungeonIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (activeTab !== 'active') return;

    const allIds = [...majorDungeons.map((m) => m.id), ...dungeons.map((d) => d.id)];

    if (firstExpansionPassRef.current) {
      firstExpansionPassRef.current = false;
      seenDungeonIdsRef.current = new Set(allIds);

      // A first-ever visit opens the whole list, the way it always started.
      // Once anything has been stored, the stored state wins.
      let hasStoredState = false;
      try {
        hasStoredState =
          localStorage.getItem(EXPANDED_MAJORS_KEY) !== null ||
          localStorage.getItem(EXPANDED_SUBS_KEY) !== null;
      } catch {
        hasStoredState = false;
      }
      if (hasStoredState) return;
      if (majorDungeons.length > 0) setExpandedMajors(majorDungeons.map((m) => m.id));
      if (dungeons.length > 0) setExpandedSubDungeons(dungeons.map((d) => d.id));
      return;
    }

    const fresh = allIds.filter((id) => !seenDungeonIdsRef.current.has(id));
    if (fresh.length === 0) return;
    fresh.forEach((id) => seenDungeonIdsRef.current.add(id));

    const freshMajors = fresh.filter((id) => majorDungeons.some((m) => m.id === id));
    const freshSubs = fresh.filter((id) => dungeons.some((d) => d.id === id));
    if (freshMajors.length > 0) {
      setExpandedMajors((prev) => Array.from(new Set([...prev, ...freshMajors])));
    }
    if (freshSubs.length > 0) {
      setExpandedSubDungeons((prev) => Array.from(new Set([...prev, ...freshSubs])));
    }
  }, [majorDungeons, dungeons, activeTab]);

  React.useEffect(() => {
    if (isAddingMajor && !editingMajor) {
      setNewMajor({ 
        name: '', 
        description: '', 
        rewards: [],
        isRoutine: false,
        routineType: 'daily',
        deadline: undefined,
        tags: [],
        defaultLocation: undefined
      });
    }
  }, [isAddingMajor, editingMajor]);

  React.useEffect(() => {
    if (isAddingMajor) {
      const preset = getAutoLoadedPreset<any>('dungeon_major');
      if (preset) {
        setNewMajor({
          name: '',
          description: preset.description || '',
          rewards: preset.rewards || [],
          isRoutine: preset.isRoutine || false,
          routineType: preset.routineType || 'daily',
          deadline: undefined,
          tags: preset.tags || [],
          defaultLocation: preset.defaultLocation || undefined
        });
        return;
      }

      setNewMajor({
        name: '',
        description: '',
        rewards: [],
        isRoutine: false,
        routineType: 'daily',
        deadline: undefined,
        tags: [],
        defaultLocation: undefined
      });
    }
  }, [isAddingMajor]);

  React.useEffect(() => {
    if (isAddingSub) {
      const preset = getAutoLoadedPreset<any>('dungeon_sub');
      if (preset) {
        setNewSub({
          name: '',
          description: preset.description || '',
          targetMinutes: preset.targetMinutes || preset.totalSessions * (getSessionUnitMinutes()) || 60,
          isOpenEnded: defaultOpenEndedDungeon || false,
          rewardCoins: preset.rewardCoins || 0,
          rewardXP: preset.rewardXP || 0,
          rewardText: preset.rewardText || '',
          rewards: preset.rewards || [],
          isLongTerm: preset.isLongTerm || false,
          isRoutine: preset.isRoutine || false,
          routineType: preset.routineType || 'daily',
          deadline: undefined,
          tags: preset.tags || [],
          defaultLocation: preset.defaultLocation || undefined
        });
        return;
      }
      
      setNewSub({
        name: '',
        description: '',
        targetMinutes: 60,
        isOpenEnded: defaultOpenEndedDungeon || false,
        rewardCoins: 0,
        rewardXP: 0,
        rewardText: '',
        rewards: [],
        isLongTerm: false,
        isRoutine: false,
        routineType: 'daily',
        deadline: undefined,
        tags: [],
        defaultLocation: undefined
      });
    }
  }, [isAddingSub]);

  const addReward = (isMajor: boolean = false) => {
    if (isMajor) {
      if (editingMajor) {
        setEditingMajor({ ...editingMajor, rewards: [...(editingMajor.rewards || []), { type: 'coins', amount: 1 }] });
      } else {
        setNewMajor({ ...newMajor, rewards: [...newMajor.rewards, { type: 'coins', amount: 1 }] });
      }
    } else {
      if (editingSub) {
        setEditingSub({ ...editingSub, rewards: [...(editingSub.rewards || []), { type: 'coins', amount: 1 }] });
      } else {
        setNewSub({ ...newSub, rewards: [...newSub.rewards, { type: 'coins', amount: 1 }] });
      }
    }
  };

  const removeReward = (index: number, isMajor: boolean = false) => {
    if (isMajor) {
      if (editingMajor) {
        setEditingMajor({ ...editingMajor, rewards: editingMajor.rewards?.filter((_, i) => i !== index) });
      } else {
        setNewMajor({ ...newMajor, rewards: newMajor.rewards.filter((_, i) => i !== index) });
      }
    } else {
      if (editingSub) {
        setEditingSub({ ...editingSub, rewards: editingSub.rewards?.filter((_, i) => i !== index) });
      } else {
        setNewSub({ ...newSub, rewards: newSub.rewards.filter((_, i) => i !== index) });
      }
    }
  };

  const updateReward = (index: number, field: keyof DungeonReward, value: any, isMajor: boolean = false) => {
    if (isMajor) {
      if (editingMajor) {
        const updated = [...(editingMajor.rewards || [])];
        updated[index] = { ...updated[index], [field]: value };
        setEditingMajor({ ...editingMajor, rewards: updated });
      } else {
        const updated = [...newMajor.rewards];
        updated[index] = { ...updated[index], [field]: value };
        setNewMajor({ ...newMajor, rewards: updated });
      }
    } else {
      if (editingSub) {
        const updated = [...(editingSub.rewards || [])];
        updated[index] = { ...updated[index], [field]: value };
        setEditingSub({ ...editingSub, rewards: updated });
      } else {
        const updated = [...newSub.rewards];
        updated[index] = { ...updated[index], [field]: value };
        setNewSub({ ...newSub, rewards: updated });
      }
    }
  };

  const toggleMajor = (id: string) => {
    setExpandedMajors(prev => 
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );
  };

  const toggleSubDungeon = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedSubDungeons(prev => 
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const getSubDungeonDepth = (subId: string): number => {
    let current = dungeons.find(d => d.id === subId);
    if (!current) return 0;

    let depth = 1;
    while (current && current.parentId) {
      const parent = dungeons.find(d => d.id === current.parentId);
      if (parent) {
        depth++;
        current = parent;
      } else {
        break; // Root is Major Dungeon
      }
    }
    return depth;
  };

  const renderRewards = (sub: Dungeon | MajorDungeon) => {
    const rewards = sub.rewards || [];
    if (rewards.length === 0) return null;

    return (
      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
        {rewards.slice(0, 3).map((r, i) => (
          <div key={i} className="flex items-center gap-1 px-1.5 h-5 rounded bg-slate-900/50 border border-slate-800 text-[10px] font-bold text-slate-400 shrink-0 max-w-[120px] truncate">
            {r.type === 'coins' && <Coins size={10} className="text-amber-500 min-w-[10px]" />}
            {r.type === 'xp' && <Zap size={10} className="text-indigo-400 min-w-[10px]" />}
            {r.type === 'talentPoint' && <Scroll size={10} className="text-emerald-400 min-w-[10px]" />}
            {r.type === 'item' && <Gift size={10} className="text-pink-400 min-w-[10px]" />}
            {r.type === 'text' && <CheckCircle2 size={10} className="text-cyan-400 min-w-[10px]" />}
            <span className="truncate">
              {r.type === 'item' ? `${r.amount} ${r.itemName || 'Item'}` : 
               r.type === 'text' ? (r.rewardText || 'Reward') : 
               r.amount}
            </span>
          </div>
        ))}
        {rewards.length > 3 && <span className="text-[9px] text-slate-600 font-bold shrink-0">+{rewards.length - 3}</span>}
      </div>
    );
  };

  const renderSubDungeons = (parentId: string, level: number = 1) => {
    // Completed branches disappear when the view asks for it. The reorder
    // handler below still works off the full child list, so hidden rows can
    // never be dropped from the save file by a drag.
    const parentSubs = dungeons.filter(
      d => d.parentId === parentId && !(hideCompleted && d.status === 'completed')
    );
    if (parentSubs.length === 0 && level > 1) return null;

    return (
      <Reorder.Group 
        axis="y" 
        values={parentSubs} 
        onReorder={(newSubs) => {
          if (setDungeons) {
            setDungeons(prev => {
              // 1. Identify all items that belong to THIS parent in the latest state
              const currentSubsInParent = prev.filter(d => d.parentId === parentId);
              const otherDungeons = prev.filter(d => d.parentId !== parentId);
              
              // 2. Identify the intended order based on newSubs (which comes from the group)
              // We only want to reorder items that ARE still in this parent
              const reorderedIds = newSubs.map(s => s.id);
              
              // If we have items in newSubs that aren't in currentSubsInParent, it means they were 
              // just moved IN. If we have items in currentSubsInParent NOT in newSubs, they were 
              // just moved OUT or are being reordered.
              
              // Trust the newSubs order ONLY for items that still belong to this parent in the latest state
              const finalReordered = newSubs
                .map(ns => currentSubsInParent.find(p => p.id === ns.id))
                .filter((d): d is Dungeon => !!d);

              // 3. Keep any items that are in THIS parent but WERE NOT in the reorder list 
              // (e.g. they were just moved in from another parent and Reorder.Group hasn't seen them yet)
              const missingOurs = currentSubsInParent.filter(
                curr => !reorderedIds.includes(curr.id)
              );

              return [...otherDungeons, ...finalReordered, ...missingOurs];
            });
          }
        }}
        data-id={parentId}
        data-drop-target="true"
        className="space-y-1 min-h-[10px] w-full"
      >
        {parentSubs.map((sub, idx) => {
          const hasChildren = dungeons.some(d => d.parentId === sub.id);
          const isExpanded = expandedSubDungeons.includes(sub.id);
          const currentDepth = getSubDungeonDepth(sub.id);
          const timePerRoomRow = getSessionUnitMinutes();
          const stats = getDungeonHierarchyStats(sub.id, dungeons, timePerRoomRow);

          return (
            <DraggableItem 
              key={sub.id} 
              item={sub}
              isEditMode={isEditMode}
              onMove={onMoveItem}
              onDragStart={onDragStart}
              handleClassName="w-6 h-6 p-0 hover:bg-slate-800 rounded-sm mt-[6px]"
              className="space-y-1 relative z-10 w-full"
            >
              <div
                id={`dungeon-${sub.id}`}
                data-id={sub.id}
                data-drop-target="true"
                className={cn(
                  "p-2.5 sm:px-2.5 flex items-center justify-between gap-2.5 transition-colors group/sub rounded-lg relative bg-slate-900/40 select-none",
                  currentDungeonId === sub.id ? "bg-indigo-500/10" : "hover:bg-slate-800/40"
                )}
                onClick={() => {
                  // A task with children is a pure summary node: activating it
                  // would run a timer against a progress bar that only mirrors its
                  // children. Clicking it just toggles the branch open/closed.
                  if (hasChildren) {
                    setExpandedSubDungeons(prev =>
                      prev.includes(sub.id) ? prev.filter(s => s !== sub.id) : [...prev, sub.id]
                    );
                  } else {
                    onSelect(sub.id);
                  }
                }}
              >
                <div 
                  className="min-w-0 flex-1 flex items-center gap-1.5"
                  style={{ paddingLeft: `${(level - 1) * 18}px` }}
                >
                  <div className="flex items-center shrink-0 gap-1">
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={(e) => toggleSelectId(sub.id, e)}
                        className={cn(
                          "p-0.5 rounded transition-colors shrink-0",
                          selectedIds.includes(sub.id) ? "text-indigo-400" : "text-slate-600 hover:text-slate-300"
                        )}
                        title={selectedIds.includes(sub.id) ? "Deselect task" : "Select task for batch action"}
                      >
                        {selectedIds.includes(sub.id) ? <CheckSquare size={14} /> : <Square size={14} />}
                      </button>
                    )}
                    {level > 1 && (
                      <span className="text-slate-600/80 font-mono text-[11px] select-none shrink-0 -ml-1 mr-0.5">└</span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500 w-4 text-center">{idx + 1}.</span>
                    {hasChildren && (
                      <button 
                        onClick={(e) => toggleSubDungeon(sub.id, e)}
                        className="p-0.5 hover:bg-slate-800 rounded transition-colors text-slate-600 hover:text-indigo-400"
                      >
                        {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      </button>
                    )}
                  </div>
                  
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className={cn(
                        "font-bold text-[13px] sm:text-xs transition-all max-w-full truncate",
                        sub.status === 'completed' ? "text-slate-500 line-through font-medium" : currentDungeonId === sub.id ? "text-indigo-400" : "text-slate-200"
                      )}>
                        {sub.name || <span className="italic pr-1 opacity-50">Unnamed Task</span>}
                      </span>
                      
                      {sub.deadline && sub.status !== 'completed' && (
                        <div className={cn("flex items-center gap-1 shrink-0 px-1.5 h-5 rounded border text-[10px] font-black uppercase shadow-sm",
                          sub.deadline < format(new Date(), 'yyyy-MM-dd') ? "border-rose-500/30 bg-rose-500/10 text-rose-400" : "border-amber-500/30 bg-amber-500/10 text-amber-400"
                        )}>
                          <Calendar size={10} />
                          <span>{sub.deadline}</span>
                        </div>
                      )}
                      
                      {sub.isRoutine && (() => {
                        const selfPaused = !!sub.isRoutinePaused;
                        const effectivelyPaused = isDungeonRoutinePaused(sub.id, dungeons, majorDungeons);
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateSub(sub.id, { isRoutinePaused: !selfPaused });
                            }}
                            className={cn(
                              "flex items-center gap-1 px-1.5 h-5 rounded border text-[9px] font-black uppercase shadow-sm shrink-0 transition-colors cursor-pointer",
                              effectivelyPaused
                                ? "border-amber-500/35 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                                : "border-indigo-500/30 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20"
                            )}
                            title={
                              selfPaused
                                ? "Routine paused — hidden from Agenda & Records (click to resume)"
                                : effectivelyPaused
                                  ? "Paused via parent routine"
                                  : "Active routine — click to pause"
                            }
                          >
                            {effectivelyPaused ? <PauseCircle size={9} /> : <RefreshCcw size={8} />}
                            <span>{effectivelyPaused ? `Paused · ${sub.routineType}` : sub.routineType}</span>
                            {!effectivelyPaused && sub.lastRoutineReset && (
                              <span className="opacity-75 font-normal ml-0.5 border-l border-indigo-500/30 pl-1 py-[1px]">
                                {(() => {
                                  const next = getNextRoutineResetDate(sub, timeSettings);
                                  return next ? `${next.getMonth() + 1}/${next.getDate()}` : '';
                                })()}
                              </span>
                            )}
                          </button>
                        );
                      })()}

                      {(() => {
                        // Only this task's own tag. Legacy tasks may still
                        // carry several ids, but single-tag semantics display
                        // only the first resolvable one (inherited tags are
                        // not repeated down the branch).
                        if (hideTags) return null;
                        const ownTag = findFirstOwnTag(sub.tags);
                        if (!ownTag) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1">
                            <TagBadge key={ownTag.id} tag={ownTag} size="xs" />
                          </div>
                        );
                      })()}

                      {renderRewards(sub)}
                    </div>
                    {sub.description && (
                      <div className="text-[11px] text-slate-400 italic truncate font-medium mt-0.5 max-w-full pr-1">{sub.description}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 md:gap-3 shrink-0">
                  <div className="hidden sm:flex items-center gap-2 opacity-85">
                    {(() => {
                      const formatTime = (mins: number) => <DurationText minutes={mins} />;

                      if (stats.isOpenEnded) {
                        return (
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums flex items-center justify-start w-[5.9rem] font-mono whitespace-nowrap overflow-hidden text-ellipsis mr-auto">
                            <DurationText minutes={stats.completedMinutes} /> focused
                          </span>
                        );
                      }

                      const isParent = stats.hasChildren;
                      const isCompleted = sub.status === 'completed' || stats.isAllCompleted;

                      return (
                        <>
                          <div 
                            className={cn(
                              "h-1.5 w-16 rounded-full overflow-hidden border shrink-0 flex",
                              isCompleted
                                ? "bg-slate-900/90 border-emerald-500/30"
                                : isParent ? "bg-slate-900/90 border-slate-800/80" : "bg-slate-900 border-slate-800/50"
                            )}
                            title={
                              stats.tierSegments.length > 0
                                ? `Total: ${formatDuration(stats.completedMinutes)} (${stats.tierSegments.map(s => `${s.label}: ${formatDuration(s.minutes)}`).join(', ')})`
                                : undefined
                            }
                          >
                            {stats.tierSegments.map((seg, idx) => (
                              <div 
                                key={idx}
                                className={cn(
                                  "h-full transition-all duration-300",
                                  getTierProgressColor(seg.level, isCompleted, 'indigo')
                                )}
                                style={{ width: `${seg.percent}%` }}
                              />
                            ))}
                          </div>
                          <span className={cn(
                            "text-[10px] tabular-nums flex items-center justify-start w-[5.9rem] font-mono",
                            isCompleted ? "font-bold text-emerald-400" : isParent ? "font-semibold text-slate-300" : "font-bold text-slate-300"
                          )}>
                            {formatTime(stats.completedMinutes)}
                            <span className={cn("text-[9px] mx-0.5", isCompleted ? "opacity-60 text-emerald-400" : "opacity-50")}>/</span>
                            {formatTime(stats.targetMinutes)}
                          </span>
                        </>
                      );
                    })()}
                  </div>

                  <div className="flex items-center justify-end shrink-0 gap-1">
                    <RowActionsMenu
                      actions={[
                        {
                          key: 'edit',
                          label: 'Edit',
                          icon: Edit2,
                          onClick: () => setEditingSub(sub),
                        },
                        {
                          key: 'pause-routine',
                          label: sub.isRoutinePaused ? 'Resume routine' : 'Pause routine',
                          icon: sub.isRoutinePaused ? PlayCircle : PauseCircle,
                          hidden: !sub.isRoutine,
                          onClick: () => onUpdateSub(sub.id, { isRoutinePaused: !sub.isRoutinePaused }),
                        },
                        {
                          key: 'add',
                          label: 'Add sub-task',
                          icon: Plus,
                          hidden: currentDepth >= 3,
                          onClick: () => setIsAddingSub({ parentId: sub.id }),
                        },
                        {
                          key: 'top',
                          label: 'Move to top',
                          icon: ArrowUpToLine,
                          hidden: idx === 0,
                          separatorBefore: true,
                          onClick: () => { onDragStart?.(); _onReorderSub(sub.id, 'top'); },
                        },
                        {
                          key: 'up',
                          label: 'Move up',
                          icon: ArrowUp,
                          hidden: idx === 0,
                          onClick: () => { onDragStart?.(); _onReorderSub(sub.id, 'up'); },
                        },
                        {
                          key: 'down',
                          label: 'Move down',
                          icon: ArrowDown,
                          hidden: idx >= parentSubs.length - 1,
                          onClick: () => { onDragStart?.(); _onReorderSub(sub.id, 'down'); },
                        },
                        {
                          key: 'delete',
                          label: 'Delete',
                          icon: Trash2,
                          danger: true,
                          separatorBefore: true,
                          onClick: () => setModalConfig({
                            isOpen: true,
                            title: `Delete ${getSubDungeonDepth(sub.id) > 1 ? 'Tier' : 'Sub-Dungeon'}`,
                            message: `Are you sure you want to delete "${sub.name}"? This action cannot be undone.`,
                            confirmText: 'Delete',
                            type: 'danger',
                            onConfirm: () => onDeleteSub(sub.id),
                          }),
                        },
                      ]}
                    />


                    <div className="shrink-0 flex items-center justify-center w-6 h-6">
                      <div className={currentDungeonId === sub.id ? "text-indigo-500" : "text-slate-800"}>
                        {hasChildren ? (
                          // A parent task has no independent progress to complete —
                          // its "done" state is derived entirely from its children.
                          stats.isAllCompleted ? (
                            <CheckSquare size={16} className="text-emerald-500" />
                          ) : null
                        ) : sub.status === 'completed' ? (
                          <CheckSquare size={16} className="text-emerald-500" />
                        ) : (
                          <button 
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              if (sub.isOpenEnded) {
                                setModalConfig({
                                  isOpen: true,
                                  title: "Complete Task",
                                  message: `Are you sure you have finished "${sub.name}"? This will complete the task and grant rewards based on your progress.`,
                                  confirmText: "Complete",
                                  type: "info",
                                  onConfirm: () => onForceCompleteSub?.(sub.id)
                                });
                              } else {
                                setModalConfig({
                                  isOpen: true,
                                  title: "Force Complete Task",
                                  message: `Are you sure you want to magically force complete "${sub.name}"? This will grant the remaining rewards immediately without completing the required time.`,
                                  confirmText: "Force Complete",
                                  type: "warning",
                                  onConfirm: () => onForceCompleteSub?.(sub.id)
                                });
                              }
                            }}
                            className="hover:text-amber-400 transition-colors flex items-center justify-center p-0.5 rounded cursor-pointer"
                            title={sub.isOpenEnded ? "Complete Task" : "Force Complete Task"}
                          >
                            <Square size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {isExpanded && renderSubDungeons(sub.id, level + 1)}
            </DraggableItem>
          );
        })}
      </Reorder.Group>
    );
  };


  const filteredMajors = React.useMemo(() => {
    if (activeTab === 'active') {
      const activeList = majorDungeons.filter(
        m => m.status !== 'archived' && !(hideCompleted && m.status === 'completed')
      );
      if (filterTagIds.length === 0 && !filterUntagged) return activeList;
      const belongsToMajor = (d: Dungeon, majorId: string): boolean => {
        let curr: Dungeon | undefined = d;
        const visited = new Set<string>();
        while (curr?.parentId && !visited.has(curr.id)) {
          visited.add(curr.id);
          if (curr.parentId === majorId) return true;
          curr = dungeons.find(p => p.id === curr?.parentId);
        }
        return false;
      };
      return activeList.filter(m => {
        const ownTagIds = getEffectiveDungeonTagIds(m.id, dungeons, majorDungeons);
        if (filterTagIds.length > 0) {
          if (ownTagIds.some(id => filterTagIds.includes(id))) return true;
          const descendantMatch = dungeons.some(d => {
            if (!belongsToMajor(d, m.id)) return false;
            const eff = getEffectiveDungeonTagIds(d.id, dungeons, majorDungeons);
            return eff.some(id => filterTagIds.includes(id));
          });
          if (descendantMatch) return true;
        }
        if (filterUntagged) {
          const ownEff = getEffectiveDungeonTagIds(m.id, dungeons, majorDungeons);
          if (ownEff.length === 0) return true;
          return dungeons.some(d => {
            if (!belongsToMajor(d, m.id)) return false;
            return getEffectiveDungeonTagIds(d.id, dungeons, majorDungeons).length === 0;
          });
        }
        return false;
      });
    }
    const filtered = majorDungeons.filter(m => m.status === 'archived');
    
    return filtered.filter(m => {
      const matchesSearch = m.name.toLowerCase().includes(archiveSearch.toLowerCase()) || 
                           m.description.toLowerCase().includes(archiveSearch.toLowerCase());
      
      if (dateFilter === 'all') return matchesSearch;
      
      if (!m.completedAt) return false;
      const completedDate = new Date(m.completedAt);
      const now = new Date();
      const diffDays = (now.getTime() - completedDate.getTime()) / (1000 * 3600 * 24);
      
      if (dateFilter === 'week') return matchesSearch && diffDays <= 7;
      if (dateFilter === 'month') return matchesSearch && diffDays <= 30;
      
      return matchesSearch;
    });
  }, [majorDungeons, dungeons, activeTab, archiveSearch, dateFilter, filterTagIds, filterUntagged, hideCompleted]);

  const validParentOptionsForSub = React.useMemo<ParentHierarchyOption[]>(() => {
    const activeMajors = majorDungeons.filter(m => m.status !== 'archived' && !m.isFinalized);
    const options: ParentHierarchyOption[] = [];

    for (const major of activeMajors) {
      options.push({
        id: major.id,
        name: major.name,
        parentType: 'Goal',
        resultingTier: 'Tier 1',
        label: `[Expedition Goal] ${major.name} (→ Tier 1)`,
        depth: 0
      });

      const tier1Subs = dungeons.filter(d => d.parentId === major.id);
      for (const t1 of tier1Subs) {
        if (editingSub && !canMoveSubDungeonToParent(editingSub.id, t1.id, dungeons, majorDungeons).valid) continue;
        options.push({
          id: t1.id,
          name: t1.name,
          parentType: 'Tier 1',
          resultingTier: 'Tier 2',
          label: `  └ [Tier 1] ${t1.name} (→ Tier 2)`,
          depth: 1
        });

        const tier2Subs = dungeons.filter(d => d.parentId === t1.id);
        for (const t2 of tier2Subs) {
          if (editingSub && !canMoveSubDungeonToParent(editingSub.id, t2.id, dungeons, majorDungeons).valid) continue;
          options.push({
            id: t2.id,
            name: t2.name,
            parentType: 'Tier 2',
            resultingTier: 'Tier 3',
            label: `    └ [Tier 2] ${t2.name} (→ Tier 3)`,
            depth: 2
          });
        }
      }
    }
    return options;
  }, [majorDungeons, dungeons, editingSub]);

  return (
    <div className="space-y-4">
      {(editingMajor || editingSub || isAddingMajor || isAddingSub) && createPortal(
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm isolate"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-slate-900 border border-indigo-500/30 rounded-3xl p-5 sm:p-6 max-w-2xl w-full shadow-2xl space-y-4 overflow-y-auto max-h-[90vh] custom-scrollbar"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
                <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight italic pr-1">
                  {isAddingMajor ? 'CREATE EXPEDITION GOAL' : isAddingSub ? `CREATE TIER ${getSubDungeonDepth(isAddingSub.parentId) + 1}` : `EDIT ${editingMajor ? 'DUNGEON GOAL' : 'TIER ' + getSubDungeonDepth(editingSub?.id || '')}`}
                </h3>
                <div className="flex items-center gap-2.5">
                  {(isAddingMajor || isAddingSub) && (
                    <PresetControl
                      type={isAddingMajor ? 'dungeon_major' : 'dungeon_sub'}
                      currentData={isAddingMajor ? newMajor : newSub}
                      _defaultData={(isAddingMajor ? {
                        name: '',
                        description: '',
                        rewards: [],
                        isRoutine: false,
                        routineType: 'daily'
                      } : {
                        name: '',
                        description: '',
                        targetMinutes: 250,
                        rewardCoins: 0,
                        rewardXP: 0,
                        rewardText: '',
                        rewards: [],
                        isLongTerm: false,
                        isRoutine: false,
                        routineType: 'daily'
                      }) as any}
                      onLoad={(data) => {
                        if (isAddingMajor) setNewMajor(prev => ({ ...prev, ...data }));
                        else setNewSub(prev => ({ ...prev, ...data }));
                      }}
                    />
                  )}
                  <button
                    onClick={() => { setEditingMajor(null); setEditingSub(null); setIsAddingMajor(false); setIsAddingSub(null); }}
                    className="p-1.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {/* Row 1: Name + Parent Hierarchy (Sub) or Deadline (Major) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Sword size={12} className="text-indigo-400 shrink-0" />
                      <span>{isAddingMajor || editingMajor ? 'Goal Name' : 'Tier Name'}</span>
                    </label>
                    <input
                      type="text"
                      value={isAddingMajor ? newMajor.name : isAddingSub ? newSub.name : (editingMajor ? editingMajor.name : editingSub?.name || '')}
                      onChange={e => {
                        if (isAddingMajor) setNewMajor({ ...newMajor, name: e.target.value });
                        else if (isAddingSub) setNewSub({ ...newSub, name: e.target.value });
                        else if (editingMajor) setEditingMajor({ ...editingMajor, name: e.target.value });
                        else if (editingSub) setEditingSub({ ...editingSub, name: e.target.value });
                      }}
                      className="w-full bg-slate-800/90 border border-slate-700 rounded-xl px-3.5 h-[38px] text-white text-sm focus:outline-none focus:border-indigo-500"
                      placeholder={isAddingMajor || editingMajor ? "e.g. Master Calculus" : "e.g. Chapter 1 Exercises"}
                    />
                  </div>

                  {(editingSub || isAddingSub) ? (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <FolderInput size={12} className="text-indigo-400 shrink-0" />
                        <span>Parent Goal / Tier</span>
                      </label>
                      <HierarchyParentPicker
                        value={isAddingSub ? isAddingSub.parentId : (editingSub?.parentId || '')}
                        options={validParentOptionsForSub}
                        onChange={(targetParentId) => {
                          if (!targetParentId) return;
                          if (isAddingSub) {
                            setIsAddingSub({ parentId: targetParentId });
                          } else if (editingSub) {
                            setEditingSub({ ...editingSub, parentId: targetParentId });
                          }
                        }}
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex justify-between items-center">
                        <span className="flex items-center gap-1.5">
                          <Calendar size={12} className="text-indigo-400 shrink-0" />
                          <span>Deadline <span className="text-slate-600 font-normal lowercase">(optional)</span></span>
                        </span>
                        {Boolean(isAddingMajor ? newMajor.deadline : editingMajor?.deadline) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              if (isAddingMajor) setNewMajor({ ...newMajor, deadline: undefined });
                              else if (editingMajor) setEditingMajor({ ...editingMajor, deadline: undefined });
                            }}
                            className="text-[10px] underline text-slate-500 hover:text-slate-300"
                          >
                            Clear
                          </button>
                        )}
                      </label>
                      <DatePicker
                        value={isAddingMajor ? newMajor.deadline || '' : editingMajor?.deadline || ''}
                        onChange={(val) => {
                          if (isAddingMajor) setNewMajor({ ...newMajor, deadline: val });
                          else if (editingMajor) setEditingMajor({ ...editingMajor, deadline: val });
                        }}
                        className="bg-slate-800/90 border-slate-700 rounded-xl px-3.5 h-[38px] text-xs"
                      />
                    </div>
                  )}
                </div>

                {/* Row 2: Description + Deadline (for Sub-Tiers) */}
                <div className={cn("grid grid-cols-1 gap-3.5", (editingSub || isAddingSub) && "sm:grid-cols-2")}>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Edit2 size={12} className="text-indigo-400 shrink-0" />
                      <span>Note / Description <span className="text-slate-600 font-normal lowercase">(optional)</span></span>
                    </label>
                    <input
                      type="text"
                      value={isAddingMajor ? newMajor.description : isAddingSub ? newSub.description : (editingMajor ? editingMajor.description : editingSub?.description || '') || ''}
                      onChange={e => {
                        if (isAddingMajor) setNewMajor({ ...newMajor, description: e.target.value });
                        else if (isAddingSub) setNewSub({ ...newSub, description: e.target.value });
                        else if (editingMajor) setEditingMajor({ ...editingMajor, description: e.target.value });
                        else if (editingSub) setEditingSub({ ...editingSub, description: e.target.value });
                      }}
                      className="w-full bg-slate-800/90 border border-slate-700 rounded-xl px-3.5 h-[38px] text-white text-xs focus:outline-none focus:border-indigo-500"
                      placeholder="Add a brief description or note..."
                    />
                  </div>

                  {(editingSub || isAddingSub) && (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex justify-between items-center">
                        <span className="flex items-center gap-1.5">
                          <Calendar size={12} className="text-indigo-400 shrink-0" />
                          <span>Deadline <span className="text-slate-600 font-normal lowercase">(optional)</span></span>
                        </span>
                        {Boolean(isAddingSub ? newSub.deadline : editingSub?.deadline) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              if (isAddingSub) setNewSub({ ...newSub, deadline: undefined });
                              else if (editingSub) setEditingSub({ ...editingSub, deadline: undefined });
                            }}
                            className="text-[10px] underline text-slate-500 hover:text-slate-300"
                          >
                            Clear
                          </button>
                        )}
                      </label>
                      <DatePicker
                        value={isAddingSub ? newSub.deadline || '' : editingSub?.deadline || ''}
                        onChange={(val) => {
                          if (isAddingSub) setNewSub({ ...newSub, deadline: val });
                          else if (editingSub) setEditingSub({ ...editingSub, deadline: val });
                        }}
                        className="bg-slate-800/90 border-slate-700 rounded-xl px-3.5 h-[38px] text-xs"
                      />
                    </div>
                  )}
                </div>

                {/* Row 3: Target Time & Repeat Cycle */}
                <div className={cn("grid grid-cols-1 gap-3.5", (editingSub || isAddingSub) && "sm:grid-cols-2")}>
                  {(editingSub || isAddingSub) && (() => {
                    const isOpenEnded = isAddingSub ? !!newSub.isOpenEnded : !!editingSub?.isOpenEnded;
                    const hasChildren = editingSub ? dungeons.some(d => d.parentId === editingSub.id) : false;
                    const timePerRoom = getSessionUnitMinutes();
                    const hierStats = (hasChildren && editingSub) ? getDungeonHierarchyStats(editingSub.id, dungeons, timePerRoom) : null;

                    return (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                            <Target size={12} className="text-indigo-400 shrink-0" />
                            <span>Target Time</span>
                          </label>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="bg-slate-800/90 p-1 rounded-xl border border-slate-700 flex items-center shrink-0 h-[38px]">
                            <button
                              type="button"
                              onClick={() => {
                                if (isAddingSub) setNewSub({ ...newSub, isOpenEnded: false });
                                else if (editingSub) setEditingSub({ ...editingSub, isOpenEnded: false });
                              }}
                              className={cn(
                                "px-2.5 h-full rounded-lg text-xs font-bold transition-all cursor-pointer",
                                !isOpenEnded ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                              )}
                            >
                              Timed
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isAddingSub) setNewSub({ ...newSub, isOpenEnded: true });
                                else if (editingSub) setEditingSub({ ...editingSub, isOpenEnded: true });
                              }}
                              className={cn(
                                "px-2.5 h-full rounded-lg text-xs font-bold transition-all cursor-pointer",
                                isOpenEnded ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                              )}
                            >
                              ∞ Endless
                            </button>
                          </div>

                          {!isOpenEnded ? (
                            hasChildren && hierStats ? (
                              <div className="flex-1 min-w-0 bg-slate-800/60 border border-slate-700/60 rounded-xl px-3 h-[38px] flex items-center justify-between">
                                <span className="font-mono text-xs text-white"><DurationText minutes={hierStats.targetMinutes} /></span>
                                <span className="text-[10px] text-indigo-400 italic pr-1 truncate ml-1">From children</span>
                              </div>
                            ) : (
                              <div className="flex-1 min-w-0 flex items-center gap-1.5">
                                {(() => {
                                  const raw = isAddingSub
                                    ? (newSub.targetMinutes ?? 0)
                                    : (editingSub ? (typeof editingSub.targetMinutes === 'number' ? editingSub.targetMinutes : getDungeonTargetMinutes(editingSub, timePerRoom)) : 0);
                                  const h = Math.floor(raw / 60);
                                  const m = raw % 60;
                                  const commit = (nextH: number, nextM: number) => {
                                    const total = Math.max(1, Math.round(nextH * 60 + nextM));
                                    if (isAddingSub) setNewSub({ ...newSub, targetMinutes: total });
                                    else if (editingSub) setEditingSub({ ...editingSub, targetMinutes: total });
                                  };
                                  return (
                                    <>
                                      <div className="flex-1 min-w-0">
                                        <SpinnerInput
                                          min={0}
                                          step={1}
                                          value={h}
                                          onChange={(v) => commit(typeof v === 'number' ? Math.max(0, v) : 0, m)}
                                          className="text-sm focus:border-indigo-500 h-[38px]"
                                        />
                                      </div>
                                      <span className="text-sm font-bold text-indigo-400 shrink-0">h</span>
                                      <div className="flex-1 min-w-0">
                                        <SpinnerInput
                                          min={0}
                                          max={59}
                                          step={5}
                                          value={m}
                                          onChange={(v) => commit(h, typeof v === 'number' ? Math.min(59, Math.max(0, v)) : 0)}
                                          className="text-sm focus:border-indigo-500 h-[38px]"
                                        />
                                      </div>
                                      <span className="text-sm font-bold text-indigo-400 shrink-0">m</span>
                                    </>
                                  );
                                })()}
                              </div>
                            )
                          ) : (
                            <div className="flex-1 min-w-0 bg-slate-800/40 border border-slate-800 rounded-xl px-3 h-[38px] flex items-center">
                              <span className="text-[11px] text-slate-400 italic pr-1 truncate">Track time freely</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Repeat Cycle */}
                  {(() => {
                    const isRoutine = isAddingMajor ? newMajor.isRoutine : isAddingSub ? newSub.isRoutine : editingMajor ? editingMajor.isRoutine : !!editingSub?.isRoutine;
                    const routineType = (isAddingMajor ? newMajor.routineType : isAddingSub ? newSub.routineType : editingMajor ? editingMajor.routineType : editingSub?.routineType) || 'daily';
                    const isPaused = editingMajor ? !!editingMajor.isRoutinePaused : editingSub ? !!editingSub.isRoutinePaused : false;
                    const canPause = Boolean(isRoutine && (editingMajor || editingSub));

                    const setCycle = (nextRoutine: boolean, nextType?: 'daily' | 'weekly' | 'monthly') => {
                      const typeToUse = nextType || routineType;
                      if (isAddingMajor) setNewMajor({ ...newMajor, isRoutine: nextRoutine, routineType: typeToUse });
                      else if (isAddingSub) setNewSub({ ...newSub, isRoutine: nextRoutine, routineType: typeToUse });
                      else if (editingMajor) setEditingMajor({ ...editingMajor, isRoutine: nextRoutine, routineType: typeToUse, isRoutinePaused: nextRoutine ? editingMajor.isRoutinePaused : false });
                      else if (editingSub) setEditingSub({ ...editingSub, isRoutine: nextRoutine, routineType: typeToUse, isRoutinePaused: nextRoutine ? editingSub.isRoutinePaused : false });
                    };

                    const togglePaused = () => {
                      if (editingMajor) setEditingMajor({ ...editingMajor, isRoutinePaused: !isPaused });
                      else if (editingSub) setEditingSub({ ...editingSub, isRoutinePaused: !isPaused });
                    };

                    return (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                            <RefreshCcw size={12} className="text-indigo-400 shrink-0" />
                            <span>Repeat Cycle</span>
                          </label>
                          {canPause ? (
                            <button
                              type="button"
                              onClick={togglePaused}
                              className={cn(
                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors cursor-pointer",
                                isPaused
                                  ? "border-amber-500/40 bg-amber-500/15 text-amber-400 hover:bg-amber-500/25"
                                  : "border-slate-700 bg-slate-800/80 text-slate-300 hover:text-amber-400 hover:border-amber-500/40"
                              )}
                              title="Paused routines are hidden from Agenda and Records"
                            >
                              {isPaused ? <PlayCircle size={11} /> : <PauseCircle size={11} />}
                              <span>{isPaused ? 'Paused (Resume)' : 'Pause Routine'}</span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-500">
                              {isRoutine ? `Resets ${routineType}` : 'One-time goal'}
                            </span>
                          )}
                        </div>
                        <div className="bg-slate-800/90 p-1 rounded-xl border border-slate-700 grid grid-cols-4 gap-1 h-[38px]">
                          <button
                            type="button"
                            onClick={() => setCycle(false)}
                            className={cn(
                              "rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                              !isRoutine ? "bg-slate-700 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                            )}
                          >
                            Once
                          </button>
                          {(['daily', 'weekly', 'monthly'] as const).map(t => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setCycle(true, t)}
                              className={cn(
                                "rounded-lg text-[11px] font-bold capitalize transition-all cursor-pointer",
                                isRoutine && routineType === t
                                  ? "bg-indigo-600 text-white shadow-sm"
                                  : "text-slate-400 hover:text-slate-200"
                              )}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Row 4: Tags */}
                <div className="pt-1">
                  <TagPicker
                    label="Category & Tag"
                    tags={validTags}
                    categories={categories}
                    selectedTagIds={
                      isAddingMajor ? (newMajor.tags || []) :
                      isAddingSub ? (newSub.tags || []) :
                      editingMajor ? (editingMajor.tags || []) :
                      (editingSub?.tags || [])
                    }
                    inheritedTagIds={
                      isAddingSub ? getInheritedTagIds(isAddingSub.parentId, dungeons, majorDungeons) :
                      editingSub ? getInheritedTagIds(editingSub.parentId, dungeons, majorDungeons) :
                      []
                    }
                    onChange={(nextTagIds) => {
                      if (isAddingMajor) setNewMajor({ ...newMajor, tags: nextTagIds });
                      else if (isAddingSub) setNewSub({ ...newSub, tags: nextTagIds });
                      else if (editingMajor) setEditingMajor({ ...editingMajor, tags: nextTagIds });
                      else if (editingSub) setEditingSub({ ...editingSub, tags: nextTagIds });
                    }}
                    onCreateTag={handleCreateNewTag}
                  />
                </div>

                {/* Row 4.5: Default Location Binding (auto-starts check-in on timer start) */}
                {(() => {
                  const selectedLoc = isAddingMajor
                    ? newMajor.defaultLocation
                    : isAddingSub
                    ? newSub.defaultLocation
                    : editingMajor
                    ? editingMajor.defaultLocation
                    : editingSub?.defaultLocation;
                  const inheritedLoc = isAddingSub
                    ? getInheritedDungeonLocation(isAddingSub.parentId, dungeons, majorDungeons)
                    : editingSub
                    ? getInheritedDungeonLocation(editingSub.parentId, dungeons, majorDungeons)
                    : undefined;
                  const setLoc = (nextLoc: string | undefined) => {
                    if (isAddingMajor) setNewMajor({ ...newMajor, defaultLocation: nextLoc });
                    else if (isAddingSub) setNewSub({ ...newSub, defaultLocation: nextLoc });
                    else if (editingMajor) setEditingMajor({ ...editingMajor, defaultLocation: nextLoc });
                    else if (editingSub) setEditingSub({ ...editingSub, defaultLocation: nextLoc });
                  };
                  const locationOptions =
                    selectedLoc && !locations.includes(selectedLoc)
                      ? [selectedLoc, ...locations]
                      : locations;

                  return (
                    <div className="pt-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                          <MapPin size={12} className="text-indigo-400" />
                          Default Location
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {selectedLoc
                            ? 'Auto check-in on start'
                            : inheritedLoc
                            ? `Inherits: ${inheritedLoc}`
                            : 'Optional'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLoc(undefined)}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                            !selectedLoc
                              ? 'bg-slate-700/80 border-slate-600/80 text-white'
                              : 'bg-slate-800/40 border-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                          )}
                        >
                          {inheritedLoc ? `Inherit (${inheritedLoc})` : 'None'}
                        </button>
                        {locationOptions.map((loc) => {
                          const active = selectedLoc === loc;
                          return (
                            <button
                              key={loc}
                              type="button"
                              onClick={() => setLoc(active ? undefined : loc)}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                                active
                                  ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200 shadow-sm'
                                  : 'bg-slate-800/40 border-transparent text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                              )}
                            >
                              <LocationIcon locName={loc} customIcons={locationIcons} size={12} />
                              <span>{loc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Row 5: Finalization Check & Completion Rewards */}
                <div className="space-y-3 pt-1">
                  {editingMajor && !editingMajor.isFinalized && editingMajor.status !== 'completed' && dungeons.some(d => d.parentId === editingMajor.id) && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 text-amber-400">
                          <Target size={14} />
                          <span className="text-xs font-bold uppercase tracking-wider">Finalization Check</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">
                          Lock tiers & rewards to enable Major Goal completion bonus.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onFinalizeMajor(editingMajor.id);
                          setEditingMajor(null);
                        }}
                        className="px-3.5 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded-xl text-xs font-bold uppercase transition-all border border-amber-500/30 shrink-0"
                      >
                        Finalize
                      </button>
                    </div>
                  )}

                  {(() => {
                    const isMajorModal = !!isAddingMajor || !!editingMajor;
                    const isRewardLocked = editingMajor 
                      ? (editingMajor.isFinalized || editingMajor.status === 'completed')
                      : editingSub
                      ? (editingSub.status === 'completed' || majorDungeons.find(m => m.id === editingSub.parentId)?.isFinalized)
                      : isAddingSub
                      ? (majorDungeons.find(m => m.id === isAddingSub.parentId)?.isFinalized)
                      : false;

                    const rewardList = isAddingMajor ? newMajor.rewards : isAddingSub ? newSub.rewards : (editingMajor?.rewards || editingSub?.rewards || []);

                    return (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                            <Trophy size={12} className="text-indigo-400 shrink-0" />
                            <span>Completion Rewards {isRewardLocked && <span className="text-amber-500 text-[10px] lowercase italic pr-1">(Locked)</span>}</span>
                          </h5>
                          {!isRewardLocked && (
                            <button
                              type="button"
                              onClick={() => addReward(isMajorModal)}
                              className="text-xs font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                            >
                              <Plus size={14} /> Add Reward
                            </button>
                          )}
                        </div>

                        <div className="space-y-3">
                          {rewardList.map((reward, idx) => (
                            <div key={idx} className="bg-slate-800/50 p-3 rounded-xl border border-slate-700 space-y-3">
                              <div className="flex items-center gap-2">
                                <select
                                  disabled={isRewardLocked}
                                  value={reward.type}
                                  onChange={e => updateReward(idx, 'type', e.target.value as any, isMajorModal)}
                                  className={cn(
                                    "flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500",
                                    isRewardLocked ? "text-slate-500 cursor-not-allowed opacity-70" : "text-white"
                                  )}
                                >
                                  <option value="coins">Coins</option>
                                  <option value="xp">XP</option>
                                  <option value="talentPoint">Talent Scrolls</option>
                                  <option value="item">Item</option>
                                  <option value="text">Custom Text</option>
                                </select>
                                {reward.type !== 'text' && (
                                  <div className="w-24 shrink-0">
                                    <SpinnerInput
                                      disabled={isRewardLocked}
                                      value={reward.amount === undefined || reward.amount === null ? '' : reward.amount}
                                      onChange={(val) => {
                                        updateReward(idx, 'amount', typeof val === 'number' ? val : ('' as any), isMajorModal);
                                      }}
                                      className={cn(
                                        "text-xs py-1.5 px-3",
                                        isRewardLocked ? "text-slate-500 cursor-not-allowed opacity-70" : "text-white"
                                      )}
                                      placeholder="Amount"
                                    />
                                  </div>
                                )}
                                {!isRewardLocked && (
                                  <button type="button" onClick={() => removeReward(idx, isMajorModal)} className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg">
                                    <X size={16} />
                                  </button>
                                )}
                              </div>
                              {reward.type === 'item' && (
                                <div className="grid grid-cols-2 gap-2">
                                  <select
                                    disabled={isRewardLocked}
                                    value={reward.itemType || 'double_xp'}
                                    onChange={e => updateReward(idx, 'itemType', e.target.value as any, isMajorModal)}
                                    className={cn(
                                      "bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500",
                                      isRewardLocked ? "text-slate-500 cursor-not-allowed opacity-70" : "text-white"
                                    )}
                                  >
                                    <option value="death_defying_medal">Death Defying Medal</option>
                                    <option value="double_xp">2x XP Potion</option>
                                  </select>
                                  <input
                                    type="text"
                                    disabled={isRewardLocked}
                                    placeholder="Item Name..."
                                    value={reward.itemName || ''}
                                    onChange={e => updateReward(idx, 'itemName', e.target.value, isMajorModal)}
                                    className={cn(
                                      "bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500",
                                      isRewardLocked ? "text-slate-500 cursor-not-allowed opacity-70" : "text-white"
                                    )}
                                  />
                                </div>
                              )}
                              {reward.type === 'text' && (
                                <input
                                  type="text"
                                  disabled={isRewardLocked}
                                  placeholder="Enter custom reward message..."
                                  value={reward.rewardText || ''}
                                  onChange={e => updateReward(idx, 'rewardText', e.target.value, isMajorModal)}
                                  className={cn(
                                    "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500",
                                    isRewardLocked ? "text-slate-500 cursor-not-allowed opacity-70" : "text-white"
                                  )}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-center justify-end pt-4 border-t border-slate-800">
                <div className="flex space-x-3">
                  <button onClick={() => { setEditingMajor(null); setEditingSub(null); setIsAddingMajor(false); setIsAddingSub(null); }} className="px-4 py-2 text-slate-400 font-bold hover:text-white transition-colors">Cancel</button>
                  <button 
                    onClick={() => {
                    const validateRewards = (rewards: DungeonReward[]) => {
                      for (const r of rewards) {
                        if (r.type !== 'item' && r.type !== 'text') {
                          if (r.amount === '' as any || isNaN(r.amount as number) || (r.amount as number) < 0) {
                            return false;
                          }
                        }
                      }
                      return true;
                    };

                    if (isAddingSub || editingSub) {
                      const isOpenEnded = isAddingSub ? !!newSub.isOpenEnded : !!editingSub?.isOpenEnded;
                      // A tier that owns children derives its target from them and never
                      // renders the hours/minutes inputs, so the raw field stays undefined
                      // on legacy saves. Validating it would reject every such save.
                      const hasChildren = editingSub ? dungeons.some(d => d.parentId === editingSub.id) : false;
                      if (!isOpenEnded && !hasChildren) {
                        const timePerRoom = getSessionUnitMinutes();
                        const rawTarget = isAddingSub ? newSub.targetMinutes : editingSub?.targetMinutes;
                        // Mirror the value the inputs display: fall back to the legacy
                        // totalSessions-derived target instead of reading the raw field.
                        const resolvedTarget = typeof rawTarget === 'number' && !isNaN(rawTarget)
                          ? rawTarget
                          : editingSub
                            ? getDungeonTargetMinutes(editingSub, timePerRoom)
                            : 0;
                        if (resolvedTarget <= 0) {
                          setModalConfig({
                            isOpen: true,
                            title: "Invalid Input",
                            message: "Please enter a valid number of minutes for the target.",
                            confirmText: "Got it",
                            type: "warning",
                            isAlert: true
                          });
                          return;
                        }
                      }
                      const rewards = isAddingSub ? newSub.rewards : editingSub?.rewards;
                      if (rewards && !validateRewards(rewards)) {
                        setModalConfig({
                          isOpen: true,
                          title: "Invalid Rewards",
                          message: "Please enter a valid reward amount for all rewards.",
                          confirmText: "Got it",
                          type: "warning",
                          isAlert: true
                        });
                        return;
                      }
                    }

                    if (isAddingMajor || editingMajor) {
                      const rewards = isAddingMajor ? newMajor.rewards : editingMajor?.rewards;
                      if (rewards && !validateRewards(rewards)) {
                        setModalConfig({
                          isOpen: true,
                          title: "Invalid Rewards",
                          message: "Please enter a valid reward amount for all rewards.",
                          confirmText: "Got it",
                          type: "warning",
                          isAlert: true
                        });
                        return;
                      }
                    }

                    if (isAddingMajor) {
                      onCreateMajor(newMajor.name, newMajor.description, newMajor.rewards, newMajor.isRoutine, newMajor.routineType, newMajor.deadline, newMajor.tags, newMajor.defaultLocation);
                      setIsAddingMajor(false);
                    } else if (isAddingSub) {
                      onCreateSub({ ...newSub, parentId: isAddingSub.parentId, tags: newSub.tags, defaultLocation: newSub.defaultLocation });
                      setIsAddingSub(null);
                    } else if (editingMajor) {
                      onUpdateMajor(editingMajor.id, { 
                        name: editingMajor.name, 
                        description: editingMajor.description, 
                        rewards: editingMajor.rewards,
                        isRoutine: editingMajor.isRoutine,
                        routineType: editingMajor.routineType,
                        isRoutinePaused: editingMajor.isRoutine ? editingMajor.isRoutinePaused : false,
                        deadline: editingMajor.deadline,
                        tags: editingMajor.tags,
                        defaultLocation: editingMajor.defaultLocation
                      });
                      setEditingMajor(null);
                    } else if (editingSub) {
                      const origSub = dungeons.find(d => d.id === editingSub.id);
                      if (origSub && editingSub.parentId && origSub.parentId !== editingSub.parentId) {
                        // Say WHY instead of swallowing the move: the picker no longer
                        // offers illegal targets, but a stale modal (target deleted or
                        // moved meanwhile) can still end up here.
                        const check = canMoveSubDungeonToParent(
                          editingSub.id,
                          editingSub.parentId,
                          dungeons,
                          majorDungeons
                        );
                        if (!check.valid) {
                          setModalConfig({
                            isOpen: true,
                            title: "Cannot Move",
                            message: check.reason || "That destination is not allowed.",
                            confirmText: "Got it",
                            type: "warning",
                            isAlert: true
                          });
                          return;
                        }
                        onMoveItem(editingSub.id, editingSub.parentId);
                      }
                      onUpdateSub(editingSub.id, { 
                        name: editingSub.name, 
                        description: editingSub.description, 
                        targetMinutes: editingSub.targetMinutes, 
                        isOpenEnded: editingSub.isOpenEnded,
                        rewards: editingSub.rewards,
                        isRoutine: editingSub.isRoutine,
                        routineType: editingSub.routineType,
                        isRoutinePaused: editingSub.isRoutine ? editingSub.isRoutinePaused : false,
                        deadline: editingSub.deadline,
                        tags: editingSub.tags,
                        defaultLocation: editingSub.defaultLocation,
                        parentId: editingSub.parentId
                      });
                      setEditingSub(null);
                    }
                  }}
                  className="px-8 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-500 transition-colors"
                >
                  {isAddingMajor ? 'CREATE EXPEDITION GOAL' : isAddingSub ? 'CREATE TIER' : 'SAVE CHANGES'}
                </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>,
        document.body
      )}

      {/* Tag Filter Bar — the filter itself is pointless once tags are hidden */}
      {activeTab === 'active' && !hideTags && (tagNodes.filter(t => !t.archived).length > 0 || isEditMode || filterUntagged) && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/40 border border-slate-800/60 rounded-2xl px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 mr-1 flex items-center gap-1">
              <Tags size={12} className="text-indigo-400" />
              Filter:
            </span>
            <button
              type="button"
              onClick={() => { setFilterTagIds([]); setFilterUntagged(false); }}
              className={cn(
                "h-[26px] px-2.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border flex items-center shrink-0",
                filterTagIds.length === 0 && !filterUntagged
                  ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
                  : "bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200"
              )}
            >
              All
            </button>
            {tagNodes.filter(t => !t.archived).map(tag => (
              <TagBadge
                key={tag.id}
                tag={tag}
                size="sm"
                selected={filterTagIds.includes(tag.id)}
                onClick={() => setFilterTagIds(prev => prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id])}
              />
            ))}
            <button
              type="button"
              onClick={() => setFilterUntagged(v => !v)}
              title="Tasks with no tag (own or inherited)"
              className={cn(
                "h-[26px] px-2.5 rounded-lg text-[10px] font-bold transition-all border flex items-center gap-1 shrink-0",
                filterUntagged
                  ? "bg-indigo-500/25 text-white border-indigo-500 shadow-sm"
                  : "bg-slate-900/60 text-slate-400 border-slate-800 border-dashed hover:text-slate-200"
              )}
            >
              Untagged
            </button>
          </div>
          {onOpenTagManager && (
            <button
              type="button"
              onClick={onOpenTagManager}
              className="h-[26px] flex items-center text-[10px] font-bold uppercase tracking-wider text-indigo-400 hover:text-indigo-300 px-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 transition-all shrink-0"
            >
              Manage Tags
            </button>
          )}
        </div>
      )}

      {/* Multi-Select Batch Operations Bar */}
      {isEditMode && selectedIds.length > 0 && (
        <div className="sticky top-2 z-40 bg-slate-900/95 backdrop-blur-md border border-indigo-500/40 rounded-2xl p-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-bold border border-indigo-500/30">
              {selectedIds.length} Selected
            </span>
            <button
              type="button"
              onClick={() => { setSelectedIds([]); setBatchActionMode('none'); }}
              className="text-xs font-bold text-slate-400 hover:text-white px-2 py-1"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBatchActionMode(prev => prev === 'tag' ? 'none' : 'tag')}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all",
                batchActionMode === 'tag'
                  ? "bg-indigo-600 text-white border-indigo-500"
                  : "bg-slate-800 text-slate-200 border-slate-700 hover:border-indigo-500/50"
              )}
            >
              <Tags size={13} />
              Batch Tag
            </button>

            {selectedIds.some(id => dungeons.some(d => d.id === id)) && (
              <button
                type="button"
                onClick={() => setBatchActionMode(prev => prev === 'move' ? 'none' : 'move')}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all",
                  batchActionMode === 'move'
                    ? "bg-indigo-600 text-white border-indigo-500"
                    : "bg-slate-800 text-slate-200 border-slate-700 hover:border-indigo-500/50"
                )}
              >
                <FolderInput size={13} />
                Move Selected Tiers
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setModalConfig({
                  isOpen: true,
                  title: "Batch Delete Tasks",
                  message: `Are you sure you want to delete ${selectedIds.length} selected item(s)? This cannot be undone.`,
                  confirmText: "Delete All",
                  type: "danger",
                  onConfirm: () => {
                    onDragStart?.();
                    selectedIds.forEach(id => {
                      if (majorDungeons.some(m => m.id === id)) {
                        onDeleteMajor(id);
                      } else if (dungeons.some(d => d.id === id)) {
                        onDeleteSub(id);
                      }
                    });
                    setSelectedIds([]);
                    setBatchActionMode('none');
                  }
                });
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20 transition-all"
            >
              <Trash2 size={13} />
              Delete ({selectedIds.length})
            </button>
          </div>

          {batchActionMode === 'tag' && (
            <div className="w-full pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mr-1">
                Toggle Tag on Selected:
              </span>
              <button
                type="button"
                onClick={() => {
                  selectedIds.forEach(id => {
                    const m = majorDungeons.find(maj => maj.id === id);
                    if (m) {
                      onUpdateMajor(m.id, { tags: [] });
                      return;
                    }
                    const s = dungeons.find(sub => sub.id === id);
                    if (s) onUpdateSub(s.id, { tags: [] });
                  });
                }}
                className="h-[26px] px-2.5 rounded-lg text-[10px] font-bold border border-slate-700 bg-slate-900/60 text-slate-300 hover:text-white hover:border-slate-600 flex items-center gap-1 transition-colors"
                title="Remove all tags from selected items"
              >
                <X size={11} />
                Clear Tag
              </button>
              {tagNodes.filter(t => !t.archived).map(tag => {
                const allHaveTag = selectedIds.every(id => {
                  const m = majorDungeons.find(maj => maj.id === id);
                  if (m) return m.tags?.includes(tag.id);
                  const s = dungeons.find(sub => sub.id === id);
                  return s ? s.tags?.includes(tag.id) : false;
                });
                return (
                  <TagBadge
                    key={tag.id}
                    tag={tag}
                    size="sm"
                    selected={allHaveTag}
                    onClick={() => {
                      selectedIds.forEach(id => {
                        const m = majorDungeons.find(maj => maj.id === id);
                        if (m) {
                          // One tag per dungeon: the batch toggle replaces rather than appends.
                          onUpdateMajor(m.id, { tags: allHaveTag ? [] : [tag.id] });
                          return;
                        }
                        const s = dungeons.find(sub => sub.id === id);
                        if (s) {
                          onUpdateSub(s.id, { tags: allHaveTag ? [] : [tag.id] });
                        }
                      });
                    }}
                  />
                );
              })}
              {tagNodes.filter(t => !t.archived).length === 0 && (
                <span className="text-xs text-slate-500 italic pr-1">No tags available. Create one in Manage Tags first.</span>
              )}
            </div>
          )}

          {batchActionMode === 'move' && (
            <div className="w-full pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2.5">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 shrink-0">
                Target Parent for Selected Tiers:
              </span>
              <HierarchyParentPicker
                value=""
                options={validParentOptionsForSub}
                placeholder="Select destination Goal or Tier..."
                className="flex-1 min-w-[240px] max-w-md"
                onChange={(targetParentId) => {
                  if (!targetParentId || !setDungeons) return;
                  onDragStart?.();
                  setDungeons(prev => prev.map(d => {
                    if (!selectedIds.includes(d.id)) return d;
                    if (!canMoveSubDungeonToParent(d.id, targetParentId, prev, majorDungeons).valid) return d;
                    return { ...d, parentId: targetParentId };
                  }));
                  setBatchActionMode('none');
                  setSelectedIds([]);
                }}
              />
            </div>
          )}
        </div>
      )}

      <div className="space-y-4">
        {activeTab === 'active' ? (
          filteredMajors.length === 0 && dungeons.filter(d => !d.parentId).length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 bg-slate-900/30 rounded-[3rem] border border-slate-800 border-dashed">
            <div className="w-24 h-24 bg-slate-900 rounded-full flex items-center justify-center mb-6 text-slate-700 border border-slate-800">
              <Sword size={48} />
            </div>
            <h3 className="text-2xl font-bold text-white mb-2 italic pr-1 tracking-tight">No Dungeons Found</h3>
            <p className="text-slate-500 text-center max-w-xs text-sm font-medium">Your journey is just beginning. Create your first dungeon goal to start tracking your progress!</p>
          </div>
          ) : filteredMajors.length === 0 && hideCompleted ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 bg-slate-900/30 rounded-[3rem] border border-slate-800 border-dashed text-center">
            <div className="w-16 h-16 bg-slate-900 rounded-full flex items-center justify-center mb-4 text-slate-700 border border-slate-800">
              <CheckCircle2 size={28} />
            </div>
            <h3 className="text-xl font-bold text-white mb-2 tracking-tight">Everything is done</h3>
            <p className="text-slate-500 max-w-xs text-sm font-medium">
              Completed tasks are hidden by your view settings. Turn off &ldquo;Hide completed tasks&rdquo; to see them again.
            </p>
          </div>
        ) : (
          <>
            <Reorder.Group 
              axis="y" 
              values={filteredMajors} 
              onReorder={(newMajors) => {
                if (setMajorDungeons) {
                  setMajorDungeons(prev => {
                    const currentMajorsInPrev = prev.filter(m => m.status !== 'archived');
                    const archiveMajors = prev.filter(m => m.status === 'archived');
                    
                    const reorderedIds = newMajors.map(m => m.id);
                    
                    const finalReordered = newMajors.map(nm => {
                      return currentMajorsInPrev.find(p => p.id === nm.id);
                    }).filter((m): m is MajorDungeon => !!m);

                    const missingOurs = currentMajorsInPrev.filter(
                      curr => !reorderedIds.includes(curr.id)
                    );

                    return [...finalReordered, ...archiveMajors, ...missingOurs];
                  });
                }
              }}
              data-id="root"
              data-drop-target="true"
              className="space-y-1 bg-slate-900/10 rounded-2xl border border-slate-800/30 p-1 min-h-[100px]"
            >
            {filteredMajors.map((major, majorIdx) => (
            <DraggableItem 
              key={major.id} 
              item={major} 
              isEditMode={isEditMode}
              onMove={onMoveItem}
              onDragStart={onDragStart}
              handleClassName="w-6 h-6 p-0 hover:bg-slate-800 rounded-sm mt-[14px]"
              className="group transition-colors relative"
            >
              <div 
                data-id={major.id}
                data-drop-target="true"
                className={cn(
                  "p-3.5 flex items-center justify-between gap-2 cursor-pointer rounded-xl transition-colors",
                  expandedMajors.includes(major.id) ? "bg-slate-800/20 shadow-inner" : "hover:bg-slate-800/10"
                )}
                onClick={() => toggleMajor(major.id)}
              >
                <div className="flex items-center space-x-3 min-w-0 flex-1">
                  {isEditMode && (
                    <button
                      type="button"
                      onClick={(e) => toggleSelectId(major.id, e)}
                      className={cn(
                        "p-0.5 rounded transition-colors shrink-0",
                        selectedIds.includes(major.id) ? "text-indigo-400" : "text-slate-600 hover:text-slate-300"
                      )}
                      title={selectedIds.includes(major.id) ? "Deselect goal" : "Select goal for batch action"}
                    >
                      {selectedIds.includes(major.id) ? <CheckSquare size={15} /> : <Square size={15} />}
                    </button>
                  )}
                  <div className="shrink-0 flex items-center justify-center w-6 h-6 border-b-2 border-slate-700/50">
                    {major.status === 'completed' ? <CheckCircle2 size={16} className="text-emerald-500" /> : <Sword size={16} className="text-slate-500" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={cn(
                        "text-sm font-bold truncate max-w-full",
                        major.status === 'completed' ? "text-slate-500 line-through opacity-50" : "text-white"
                      )}>{major.name}</h3>
                      {major.deadline && major.status !== 'completed' && (
                        <div className={cn("flex items-center gap-1 px-1.5 h-5 rounded border text-[10px] font-black uppercase shadow-sm shrink-0", 
                          major.deadline < format(new Date(), 'yyyy-MM-dd') ? "border-rose-500/30 bg-rose-500/10 text-rose-400" : "border-indigo-500/30 bg-indigo-500/10 text-indigo-400"
                        )}>
                          <Calendar size={10} />
                          <span>{major.deadline}</span>
                        </div>
                      )}
                      {!hideTags && (() => {
                        const majorTag = findFirstOwnTag(major.tags);
                        if (!majorTag) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1">
                            <TagBadge key={majorTag.id} tag={majorTag} size="xs" />
                          </div>
                        );
                      })()}
                      {major.description && (
                         <p className="text-xs text-slate-400 font-medium italic mt-0.5 line-clamp-1 w-full pr-1">{major.description}</p>
                      )}
                      
                      {major.isRoutine && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateMajor(major.id, { isRoutinePaused: !major.isRoutinePaused });
                          }}
                          className={cn(
                            "flex items-center gap-1 px-1.5 h-5 rounded border text-[10px] font-black uppercase shadow-sm transition-colors cursor-pointer",
                            major.isRoutinePaused
                              ? "border-amber-500/35 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                              : "border-indigo-500/30 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20"
                          )}
                          title={
                            major.isRoutinePaused
                              ? "Routine paused — hidden from Agenda & Records (click to resume)"
                              : "Active routine — click to pause"
                          }
                        >
                          {major.isRoutinePaused ? <PauseCircle size={10} /> : <RefreshCcw size={10} />}
                          <span>{major.isRoutinePaused ? `Paused · ${major.routineType}` : major.routineType}</span>
                          {!major.isRoutinePaused && major.lastRoutineReset && (
                            <span className="opacity-75 font-normal ml-0.5 border-l border-indigo-500/30 pl-1">
                              Resets {(() => {
                                const next = getNextRoutineResetDate(major, timeSettings);
                                return next ? `${next.getMonth() + 1}/${next.getDate()}` : '';
                              })()}
                            </span>
                          )}
                        </button>
                      )}

                      {renderRewards(major)}
                      {(() => {
                        const majorSubs = dungeons.filter(d => d.parentId === major.id);
                        const isReadyToFinalize = majorSubs.length > 0 && 
                                               majorSubs.every(s => s.status === 'completed') && 
                                               !major.isFinalized && 
                                               major.status !== 'completed';
                        
                        if (isReadyToFinalize) {
                          return (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onFinalizeMajor(major.id);
                              }}
                              className="text-[8px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 px-2 py-0.5 rounded uppercase tracking-widest shrink-0 transition-colors flex items-center gap-1 shadow-sm border border-amber-400/50"
                            >
                              <Target size={10} />
                              Ready for Finalization
                            </button>
                          );
                        }
                        return null;
                      })()}
                      {major.isFinalized && !major.status && (
                        <span className="text-[7px] font-bold bg-amber-500 text-slate-950 px-1 rounded uppercase tracking-tighter shrink-0">
                          Finalized
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-2 md:gap-3 shrink-0">
                  <div className="hidden sm:flex items-center gap-2 opacity-85">
                    {(() => {
                      const timePerRoom = getSessionUnitMinutes();
                      const stats = getDungeonHierarchyStats(major.id, dungeons, timePerRoom);

                      if (!stats.hasChildren) return null;

                      const formatTime = (mins: number) => <DurationText minutes={mins} />;

                      if (stats.isOpenEnded) {
                        return (
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums flex items-center justify-start w-[5.9rem] font-mono whitespace-nowrap overflow-hidden text-ellipsis mr-auto">
                            <DurationText minutes={stats.completedMinutes} /> focused
                          </span>
                        );
                      }

                      const isCompleted = major.status === 'completed' || stats.isAllCompleted;

                      return (
                        <>
                          <div 
                            className={cn(
                              "h-1.5 w-16 bg-slate-900/90 rounded-full overflow-hidden border shrink-0 flex",
                              isCompleted ? "border-emerald-500/30" : "border-amber-500/25"
                            )}
                            title={
                              stats.tierSegments.length > 0
                                ? `Total: ${formatDuration(stats.completedMinutes)} (${stats.tierSegments.map(s => `${s.label}: ${formatDuration(s.minutes)}`).join(', ')})`
                                : undefined
                            }
                          >
                            {stats.tierSegments.map((seg, idx) => (
                              <div 
                                key={idx}
                                className={cn(
                                  "h-full transition-all duration-300",
                                  getTierProgressColor(seg.level, isCompleted, 'amber')
                                )}
                                style={{ width: `${seg.percent}%` }}
                              />
                            ))}
                          </div>
                          <span className={cn(
                            "text-[10px] tabular-nums flex items-center justify-start w-[5.9rem] font-mono",
                            isCompleted ? "font-bold text-emerald-400" : "font-semibold text-amber-400"
                          )}>
                            {formatTime(stats.completedMinutes)}
                            <span className={cn("text-[9px] mx-0.5", isCompleted ? "opacity-60 text-emerald-400" : "opacity-60 text-amber-500/80")}>/</span>
                            {formatTime(stats.targetMinutes)}
                          </span>
                        </>
                      );
                    })()}
                  </div>
                  
                  <div className="flex items-center justify-end shrink-0 gap-1">
                    <RowActionsMenu
                      actions={[
                        {
                          key: 'edit',
                          label: 'Edit',
                          icon: Edit2,
                          onClick: () => setEditingMajor(major),
                        },
                        {
                          key: 'pause-routine',
                          label: major.isRoutinePaused ? 'Resume routine' : 'Pause routine',
                          icon: major.isRoutinePaused ? PlayCircle : PauseCircle,
                          hidden: !major.isRoutine,
                          onClick: () => onUpdateMajor(major.id, { isRoutinePaused: !major.isRoutinePaused }),
                        },
                        {
                          key: 'top',
                          label: 'Move to top',
                          icon: ArrowUpToLine,
                          hidden: majorIdx === 0,
                          separatorBefore: true,
                          onClick: () => { onDragStart?.(); _onReorderMajor(major.id, 'top'); },
                        },
                        {
                          key: 'up',
                          label: 'Move up',
                          icon: ArrowUp,
                          hidden: majorIdx === 0,
                          onClick: () => { onDragStart?.(); _onReorderMajor(major.id, 'up'); },
                        },
                        {
                          key: 'down',
                          label: 'Move down',
                          icon: ArrowDown,
                          hidden: majorIdx >= filteredMajors.length - 1,
                          onClick: () => { onDragStart?.(); _onReorderMajor(major.id, 'down'); },
                        },
                        {
                          key: 'delete',
                          label: 'Delete',
                          icon: Trash2,
                          danger: true,
                          hidden: !!major.isFinalized,
                          separatorBefore: true,
                          onClick: () => setModalConfig({
                            isOpen: true,
                            title: 'Delete Dungeon Goal',
                            message: `Are you sure you want to delete "${major.name}"? This action cannot be undone.`,
                            confirmText: 'Delete',
                            type: 'danger',
                            onConfirm: () => onDeleteMajor(major.id),
                          }),
                        },
                      ]}
                    />


                    {major.status === 'completed' && (
                      <button
                        onClick={(e) => { e.stopPropagation(); onArchiveMajor(major.id); }}
                        className="p-1.5 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 rounded-md transition-all"
                      >
                        <Archive size={14} />
                      </button>
                    )}
                    
                    <div className="shrink-0 flex items-center justify-center w-6 h-6 text-slate-700 group-hover:text-indigo-400/50 transition-colors">
                      <ChevronDown size={14} className={cn("transition-transform duration-300", expandedMajors.includes(major.id) ? "rotate-180" : "")} />
                    </div>
                  </div>
                </div>
              </div>

              <AnimatePresence>
                {expandedMajors.includes(major.id) && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="bg-slate-950/20 px-1.5 sm:px-1.5 pb-2.5 pt-1 space-y-1 rounded-b-xl"
                  >
                    {renderSubDungeons(major.id)}
                    
                        {major.status !== 'completed' && !major.isFinalized && (
                          <button 
                            onClick={() => setIsAddingSub({ parentId: major.id })}
                            className="w-full py-2 flex items-center justify-center gap-1 text-slate-500 hover:text-indigo-400 hover:bg-indigo-500/5 rounded-xl transition-all border border-dashed border-slate-800/50 mt-1"
                          >
                            <Plus size={14} />
                            <span className="text-[10px] font-bold uppercase tracking-wider">CREATE TIER 1</span>
                          </button>
                        )}
                  </motion.div>
                )}
              </AnimatePresence>
            </DraggableItem>
            ))}
            </Reorder.Group>
            
            {/* Add Major Dungeon Button at Bottom */}
            <button 
              onClick={() => setIsAddingMajor(true)}
              className="w-full py-4 mt-2 flex flex-col items-center justify-center gap-2 bg-slate-900/30 hover:bg-indigo-500/5 text-slate-500 hover:text-indigo-400 rounded-3xl border border-dashed border-slate-800/50 transition-all hover:border-indigo-500/30 group"
            >
              <div className="w-10 h-10 rounded-full bg-slate-900 flex items-center justify-center border border-slate-800 group-hover:border-indigo-500/30 transition-all">
                <Plus size={20} />
              </div>
              <span className="text-xs font-bold uppercase tracking-[0.2em]">CREATE EXPEDITION GOAL</span>
            </button>
          </>
        )) : (
          <div className="space-y-6">
            {/* Archive Toolbar */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input 
                  type="text"
                  placeholder="Search archived dungeons..."
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm text-white focus:border-indigo-500 outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0">
                  <button
                    onClick={() => setDateFilter('all')}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all",
                      dateFilter === 'all' ? "bg-slate-800 text-white" : "text-slate-500 hover:text-slate-400"
                    )}
                  >All Time</button>
                  <button
                    onClick={() => setDateFilter('week')}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all",
                      dateFilter === 'week' ? "bg-slate-800 text-white" : "text-slate-500 hover:text-slate-400"
                    )}
                  >Last 7d</button>
                  <button
                    onClick={() => setDateFilter('month')}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all",
                      dateFilter === 'month' ? "bg-slate-800 text-white" : "text-slate-500 hover:text-slate-400"
                    )}
                  >Last 30d</button>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800">
                      <th className="px-4 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        <div className="flex items-center gap-2">
                          <Archive size={14} className="text-slate-600" />
                          <span>Dungeon Goal</span>
                        </div>
                      </th>
                      <th className="px-4 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        <div className="flex items-center gap-2">
                          <Calendar size={14} className="text-slate-600" />
                          <span>Completion Date</span>
                        </div>
                      </th>
                      <th className="px-4 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        <div className="flex items-center gap-2">
                          <Trophy size={14} className="text-slate-600" />
                          <span>Rewards</span>
                        </div>
                      </th>
                      <th className="px-4 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {filteredMajors.sort((a,b) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime()).map(major => {
                      const associatedSubDungeons = dungeons.filter(d => d.parentId === major.id);
                      return (
                        <tr key={major.id} className="group hover:bg-slate-800/10 transition-colors">
                          <td className="px-4 py-3">
                            <div className="min-w-0">
                                <p className="font-bold text-slate-200 text-sm tracking-tight">{major.name}</p>
                                {associatedSubDungeons.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1 opacity-60">
                                    {associatedSubDungeons.map(sub => (
                                      <span key={sub.id} className="text-[9px] text-slate-500 font-medium">
                                        • {sub.name}
                                      </span>
                                    ))}
                                  </div>
                                )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
                              {major.completedAt ? new Date(major.completedAt).toLocaleDateString() : '—'}
                            </span>
                          </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {major.rewards?.map((r, i) => (
                              <div key={i} className="text-[10px] font-bold text-slate-500 uppercase tracking-tighter tabular-nums whitespace-nowrap">
                                {r.type === 'text' ? r.rewardText : 
                                 r.type === 'talentPoint' ? `${r.amount} PT` :
                                 `${r.amount} ${r.type === 'item' ? (r.itemName || 'Item') : r.type}`}
                                {i < (major.rewards?.length || 0) - 1 ? ',' : ''}
                              </div>
                            ))}
                            {(!major.rewards || major.rewards.length === 0) && (
                              <span className="text-[10px] text-slate-700 italic pr-1">—</span>
                            )}
                          </div>
                        </td>
                          <td className="px-4 py-3 text-right">
                            <button 
                              onClick={() => onUpdateMajor(major.id, { status: 'completed' })}
                              className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 uppercase tracking-wider transition-colors"
                            >
                              Unarchive
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredMajors.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-6 py-20 text-center">
                          <div className="flex flex-col items-center gap-3">
                            <div className="p-4 bg-slate-800/50 rounded-full text-slate-600">
                              <Archive size={32} />
                            </div>
                            <p className="text-slate-500 italic pr-1 text-sm">No archived dungeons found.</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
            </div>
          </div>
        )}
      </div>
      <ConfirmModal 
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig({ ...modalConfig, isOpen: false })}
        onConfirm={modalConfig.onConfirm}
        title={modalConfig.title}
        message={modalConfig.message}
        confirmText={modalConfig.confirmText}
        type={modalConfig.type}
        isAlert={modalConfig.isAlert}
      />
    </div>
  );
});
