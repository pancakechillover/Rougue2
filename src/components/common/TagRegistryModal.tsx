import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Edit2,
  Folder,
  FolderInput,
  FolderOpen,
  GripVertical,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import { Tag, TagColor, LedgerCategory } from '../../types';
import { TAG_COLORS, TAG_COLOR_STYLES } from '../../lib/tags';
import type { TagUsageMap } from '../../lib/tagRegistry';
import { cn } from '../../lib/utils';

const UNCATEGORIZED = '__uncategorized__';

interface TagRegistryModalProps {
  isOpen: boolean;
  onClose: () => void;
  tags: Tag[];
  categories: LedgerCategory[];
  usage?: TagUsageMap;
  onSave: (nextTags: Tag[], nextCategories: LedgerCategory[]) => void;
}

const makeCategoryId = () => `cat_${Math.random().toString(36).slice(2, 9)}`;

const isTagLike = (t: unknown): t is Tag =>
  Boolean(t && typeof t === 'object' && typeof (t as Tag).id === 'string' && typeof (t as Tag).name === 'string');

const isCategoryLike = (c: unknown): c is LedgerCategory =>
  Boolean(c && typeof c === 'object' && typeof (c as LedgerCategory).id === 'string' && typeof (c as LedgerCategory).name === 'string');

const ColorSwatches: React.FC<{
  value: TagColor;
  onChange: (color: TagColor) => void;
}> = ({ value, onChange }) => (
  <div className="flex items-center gap-1.5 flex-wrap">
    {TAG_COLORS.map((color) => {
      const style = TAG_COLOR_STYLES[color] || TAG_COLOR_STYLES.indigo;
      return (
        <button
          key={color}
          type="button"
          onClick={() => onChange(color)}
          className={cn(
            'w-6 h-6 rounded-full flex items-center justify-center border transition-transform',
            style.bg,
            style.border,
            value === color ? 'scale-110 ring-2 ring-white/60' : 'opacity-70 hover:opacity-100'
          )}
          title={style.label}
          aria-label={style.label}
        >
          <span className={cn('w-2.5 h-2.5 rounded-full', style.dot)} />
        </button>
      );
    })}
  </div>
);

const FlagToggle: React.FC<{
  active: boolean;
  onClick: () => void;
  label: string;
}> = ({ active, onClick, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={active}
    onClick={onClick}
    className={cn(
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors',
      active
        ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
        : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-slate-200'
    )}
  >
    <span className={cn(
      'w-3 h-3 rounded flex items-center justify-center border',
      active ? 'bg-indigo-500 border-indigo-400 text-white' : 'border-slate-600'
    )}>
      {active && <Check size={9} />}
    </span>
    {label}
  </button>
);

const IconButton: React.FC<{
  title: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ title, onClick, disabled, danger, children }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    disabled={disabled}
    onClick={onClick}
    className={cn(
      'p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-lg border transition-colors',
      disabled
        ? 'bg-slate-900/30 border-slate-800/60 text-slate-700 cursor-not-allowed'
        : danger
          ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
          : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
    )}
  >
    {children}
  </button>
);

export const TagRegistryModal: React.FC<TagRegistryModalProps> = ({
  isOpen,
  onClose,
  tags,
  categories,
  usage,
  onSave,
}) => {
  const [draftTags, setDraftTags] = useState<Tag[]>([]);
  const [draftCategories, setDraftCategories] = useState<LedgerCategory[]>([]);
  const [selectedBucket, setSelectedBucket] = useState<string>(UNCATEGORIZED);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [addingCategory, setAddingCategory] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState<TagColor>('indigo');
  const [newCatProductive, setNewCatProductive] = useState(false);
  const [newCatSleep, setNewCatSleep] = useState(false);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatColor, setEditCatColor] = useState<TagColor>('indigo');
  const [editCatProductive, setEditCatProductive] = useState(false);
  const [editCatSleep, setEditCatSleep] = useState(false);

  const [addingTag, setAddingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<TagColor>('indigo');

  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagName, setEditTagName] = useState('');
  const [editTagColor, setEditTagColor] = useState<TagColor>('indigo');
  const [editTagCategoryId, setEditTagCategoryId] = useState<string>(UNCATEGORIZED);
  const [editTagKeywords, setEditTagKeywords] = useState('');

  const [movingTagId, setMovingTagId] = useState<string | null>(null);
  const [demotingCatId, setDemotingCatId] = useState<string | null>(null);
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState<string | null>(null);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [draggingTagId, setDraggingTagId] = useState<string | null>(null);
  const [dragOverBucket, setDragOverBucket] = useState<string | null>(null);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const safeCategories = (Array.isArray(categories) ? categories : [])
      .filter(isCategoryLike)
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((c, index) => ({ ...c, order: index }));
    const safeTags = (Array.isArray(tags) ? tags : []).filter(isTagLike).map((t) => ({ ...t }));

    setDraftCategories(safeCategories);
    setDraftTags(safeTags);
    setSelectedBucket(
      safeCategories.find((c) => !c.archived)?.id || safeCategories[0]?.id || UNCATEGORIZED
    );
    setSearch('');
    setError(null);
    setAddingCategory(false);
    setNewCatName('');
    setNewCatColor('indigo');
    setNewCatProductive(false);
    setNewCatSleep(false);
    setEditingCatId(null);
    setAddingTag(false);
    setNewTagName('');
    setNewTagColor('indigo');
    setEditingTagId(null);
    setMovingTagId(null);
    setDemotingCatId(null);
    setConfirmDeleteTagId(null);
    setConfirmDeleteCatId(null);
    setDraggingTagId(null);
    setDragOverBucket(null);
  }, [isOpen, tags, categories]);

  const searchQuery = search.trim().toLowerCase();

  const categoryNameFor = (categoryId?: string): string => {
    if (!categoryId) return 'Uncategorized';
    return draftCategories.find((c) => c.id === categoryId)?.name || 'Uncategorized';
  };

  const isUncategorizedTag = (tag: Tag): boolean =>
    !tag.categoryId || !draftCategories.some((c) => c.id === tag.categoryId);

  const bucketForTag = (tag: Tag): string =>
    isUncategorizedTag(tag) ? UNCATEGORIZED : (tag.categoryId as string);

  const tagMatchesSearch = (tag: Tag): boolean => {
    if (!searchQuery) return true;
    const haystack = [
      tag.name,
      categoryNameFor(tag.categoryId),
      ...(Array.isArray(tag.keywords) ? tag.keywords : []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(searchQuery);
  };

  const categoryMatchesSearch = (category: LedgerCategory): boolean => {
    if (!searchQuery) return true;
    if (category.name.toLowerCase().includes(searchQuery)) return true;
    return draftTags.some((t) => t.categoryId === category.id && tagMatchesSearch(t));
  };

  const visibleCategories = draftCategories.filter(categoryMatchesSearch);

  const visibleTags = useMemo(() => {
    if (searchQuery) return draftTags.filter(tagMatchesSearch);
    if (selectedBucket === UNCATEGORIZED) return draftTags.filter(isUncategorizedTag);
    return draftTags.filter((t) => t.categoryId === selectedBucket);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftTags, draftCategories, selectedBucket, searchQuery]);

  const selectedCategory = draftCategories.find((c) => c.id === selectedBucket) || null;
  const selectedLabel = selectedBucket === UNCATEGORIZED ? 'Uncategorized' : selectedCategory?.name || 'Tags';
  const hasUncategorizedTags = draftTags.some(isUncategorizedTag);

  const nameTaken = (name: string, excludeId?: string): boolean => {
    const lower = name.trim().toLowerCase();
    if (!lower) return false;
    return (
      draftCategories.some((c) => c.id !== excludeId && c.name.trim().toLowerCase() === lower) ||
      draftTags.some((t) => t.id !== excludeId && t.name.trim().toLowerCase() === lower)
    );
  };

  const usageTotal = (id: string): number => {
    const u = usage?.[id];
    if (!u) return 0;
    return (u.expeditions || 0) + (u.agenda || 0) + (u.sessions || 0) + (u.ledger || 0);
  };

  const usageTooltip = (id: string): string => {
    const u = usage?.[id];
    if (!u) return 'No references';
    return `Expeditions: ${u.expeditions} · Agenda: ${u.agenda} · Sessions: ${u.sessions} · Ledger: ${u.ledger}`;
  };

  const normalizeCategories = (list: LedgerCategory[]): LedgerCategory[] =>
    list.map((c, index) => ({ ...c, order: index }));

  const startAddCategory = () => {
    setAddingCategory(true);
    setNewCatName('');
    setNewCatColor(TAG_COLORS[draftCategories.length % TAG_COLORS.length]);
    setNewCatProductive(false);
    setNewCatSleep(false);
    setError(null);
  };

  const handleAddCategory = () => {
    const name = newCatName.trim().replace(/^#+/, '').trim();
    if (!name) {
      setError('Category name is required.');
      return;
    }
    if (nameTaken(name)) {
      setError(`"${name}" already exists in categories or tags.`);
      return;
    }
    const next: LedgerCategory = {
      id: makeCategoryId(),
      name,
      color: newCatColor,
      isSleep: newCatSleep || undefined,
      countsAsProductive: newCatProductive || undefined,
      order: draftCategories.length,
    };
    setDraftCategories((prev) => [...prev, next]);
    setSelectedBucket(next.id);
    setAddingCategory(false);
    setNewCatName('');
    setError(null);
  };

  const startEditCategory = (cat: LedgerCategory) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatColor(cat.color);
    setEditCatProductive(!!cat.countsAsProductive);
    setEditCatSleep(!!cat.isSleep);
    setDemotingCatId(null);
    setConfirmDeleteCatId(null);
    setError(null);
  };

  const handleSaveCategoryEdit = (catId: string) => {
    const name = editCatName.trim().replace(/^#+/, '').trim();
    if (!name) {
      setError('Category name is required.');
      return;
    }
    if (nameTaken(name, catId)) {
      setError(`"${name}" already exists in categories or tags.`);
      return;
    }
    const original = draftCategories.find((c) => c.id === catId);
    if (
      original?.isSleep &&
      !editCatSleep &&
      !draftCategories.some((c) => c.id !== catId && c.isSleep)
    ) {
      setError('At least one Sleep category is required.');
      return;
    }
    setDraftCategories((prev) =>
      prev.map((c) =>
        c.id === catId
          ? {
              ...c,
              name,
              color: editCatColor,
              isSleep: editCatSleep || undefined,
              countsAsProductive: editCatProductive || undefined,
            }
          : c
      )
    );
    setEditingCatId(null);
    setError(null);
  };

  const toggleCategoryArchive = (catId: string) => {
    const cat = draftCategories.find((c) => c.id === catId);
    if (!cat) return;
    if (cat.isSleep && !cat.archived) {
      setError(`Cannot archive "${cat.name}": the Sleep category is required for sleep tracking.`);
      return;
    }
    setError(null);
    setDraftCategories((prev) =>
      prev.map((c) => (c.id === catId ? { ...c, archived: c.archived ? undefined : true } : c))
    );
  };

  const moveCategory = (catId: string, direction: -1 | 1) => {
    setDraftCategories((prev) => {
      const index = prev.findIndex((c) => c.id === catId);
      const swapIndex = index + direction;
      if (index < 0 || swapIndex < 0 || swapIndex >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
      return normalizeCategories(copy);
    });
  };

  const beginDemoteCategory = (cat: LedgerCategory) => {
    if (demotingCatId === cat.id) {
      setDemotingCatId(null);
      return;
    }
    if (cat.isSleep) {
      setError(`Cannot demote "${cat.name}": the Sleep category is required for sleep tracking.`);
      return;
    }
    const children = draftTags.filter((t) => t.categoryId === cat.id);
    if (children.length > 0) {
      setError(
        `Cannot demote "${cat.name}": move or delete its ${children.length} tag${children.length === 1 ? '' : 's'} first.`
      );
      return;
    }
    if (draftCategories.length <= 1) {
      setError('At least one category is required.');
      return;
    }
    setError(null);
    setMovingTagId(null);
    setEditingCatId(null);
    setConfirmDeleteCatId(null);
    setDemotingCatId(cat.id);
  };

  const handleDemoteCategory = (cat: LedgerCategory, targetCategoryId: string) => {
    const target = draftCategories.find((c) => c.id === targetCategoryId);
    if (!target) return;
    const newTag: Tag = {
      id: cat.id,
      name: cat.name,
      color: cat.color,
      categoryId: target.id,
      archived: cat.archived ? true : undefined,
    };
    setDraftCategories((prev) => normalizeCategories(prev.filter((c) => c.id !== cat.id)));
    setDraftTags((prev) => [...prev, newTag]);
    setDemotingCatId(null);
    setSelectedBucket(target.id);
    setError(null);
  };

  const handleDeleteCategory = (catId: string) => {
    if (draftCategories.length <= 1) {
      setError('At least one category is required.');
      setConfirmDeleteCatId(null);
      return;
    }
    const cat = draftCategories.find((c) => c.id === catId);
    if (!cat) return;
    if (cat.isSleep) {
      setError(`Cannot delete "${cat.name}": the Sleep category is required for sleep tracking.`);
      setConfirmDeleteCatId(null);
      return;
    }
    const remaining = normalizeCategories(draftCategories.filter((c) => c.id !== catId));
    const fallback = remaining.find((c) => !c.archived) || remaining[0];
    setDraftTags((prev) =>
      prev.map((t) => (t.categoryId === catId ? { ...t, categoryId: fallback.id } : t))
    );
    setDraftCategories(remaining);
    if (selectedBucket === catId) setSelectedBucket(fallback.id);
    setConfirmDeleteCatId(null);
    setEditingCatId((prev) => (prev === catId ? null : prev));
    setDemotingCatId((prev) => (prev === catId ? null : prev));
    setError(null);
  };

  const startAddTag = () => {
    setAddingTag(true);
    setNewTagName('');
    setNewTagColor(TAG_COLORS[(draftTags.length + 1) % TAG_COLORS.length]);
    setError(null);
  };

  const handleAddTag = () => {
    const name = newTagName.trim().replace(/^#+/, '').trim();
    if (!name) {
      setError('Tag name is required.');
      return;
    }
    if (nameTaken(name)) {
      setError(`"${name}" already exists in categories or tags.`);
      return;
    }
    const validBucketCategory =
      selectedBucket !== UNCATEGORIZED && draftCategories.some((c) => c.id === selectedBucket)
        ? selectedBucket
        : undefined;
    const next: Tag = {
      id: `tag_${Math.random().toString(36).substring(2, 9)}_${Date.now().toString(36).slice(-3)}`,
      name,
      color: newTagColor,
      categoryId: validBucketCategory,
    };
    setDraftTags((prev) => [...prev, next]);
    setAddingTag(false);
    setNewTagName('');
    setError(null);
  };

  const startEditTag = (tag: Tag) => {
    setEditingTagId(tag.id);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
    setEditTagCategoryId(bucketForTag(tag));
    setEditTagKeywords(Array.isArray(tag.keywords) ? tag.keywords.join(', ') : '');
    setMovingTagId(null);
    setConfirmDeleteTagId(null);
    setError(null);
  };

  const handleSaveTagEdit = (tagId: string) => {
    const name = editTagName.trim().replace(/^#+/, '').trim();
    if (!name) {
      setError('Tag name is required.');
      return;
    }
    if (nameTaken(name, tagId)) {
      setError(`"${name}" already exists in categories or tags.`);
      return;
    }
    const targetCategory =
      editTagCategoryId !== UNCATEGORIZED && draftCategories.some((c) => c.id === editTagCategoryId)
        ? editTagCategoryId
        : undefined;
    const keywords = Array.from(
      new Set(
        editTagKeywords
          .split(/[,，\n]/)
          .map((k) => k.trim())
          .filter(Boolean)
      )
    );
    const original = draftTags.find((t) => t.id === tagId);
    setDraftTags((prev) =>
      prev.map((t) =>
        t.id === tagId
          ? {
              ...t,
              name,
              color: editTagColor,
              categoryId: targetCategory,
              keywords: keywords.length > 0 ? keywords : undefined,
            }
          : t
      )
    );
    if (original && bucketForTag(original) !== (targetCategory || UNCATEGORIZED)) {
      setSelectedBucket(targetCategory || UNCATEGORIZED);
    }
    setEditingTagId(null);
    setError(null);
  };

  const toggleTagArchive = (tagId: string) => {
    setDraftTags((prev) =>
      prev.map((t) => (t.id === tagId ? { ...t, archived: t.archived ? undefined : true } : t))
    );
  };

  const handleDeleteTag = (tagId: string) => {
    setDraftTags((prev) => prev.filter((t) => t.id !== tagId));
    setConfirmDeleteTagId(null);
    setEditingTagId((prev) => (prev === tagId ? null : prev));
    setMovingTagId((prev) => (prev === tagId ? null : prev));
    setError(null);
  };

  const handleMoveTag = (tagId: string, targetBucket: string) => {
    const targetCategoryId =
      targetBucket === UNCATEGORIZED ? undefined : targetBucket;
    setDraftTags((prev) =>
      prev.map((t) => (t.id === tagId ? { ...t, categoryId: targetCategoryId } : t))
    );
    setMovingTagId(null);
    setConfirmDeleteTagId(null);
    setError(null);
  };

  const promoteTag = (tag: Tag) => {
    if (draftCategories.some((c) => c.id !== tag.id && c.name.trim().toLowerCase() === tag.name.trim().toLowerCase())) {
      setError(`"${tag.name}" already exists in categories.`);
      return;
    }
    const nextCategory: LedgerCategory = {
      id: tag.id,
      name: tag.name,
      color: tag.color,
      order: draftCategories.length,
      archived: tag.archived ? true : undefined,
    };
    setDraftCategories((prev) => [...prev, nextCategory]);
    setDraftTags((prev) => prev.filter((t) => t.id !== tag.id));
    setSelectedBucket(tag.id);
    setEditingTagId(null);
    setMovingTagId(null);
    setConfirmDeleteTagId(null);
    setError(null);
  };

  const reorderTag = (tagId: string, direction: -1 | 1) => {
    if (searchQuery) return;
    const index = visibleTags.findIndex((t) => t.id === tagId);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= visibleTags.length) return;
    const otherId = visibleTags[swapIndex].id;
    setDraftTags((prev) => {
      const copy = [...prev];
      const a = copy.findIndex((t) => t.id === tagId);
      const b = copy.findIndex((t) => t.id === otherId);
      if (a < 0 || b < 0) return prev;
      [copy[a], copy[b]] = [copy[b], copy[a]];
      return copy;
    });
  };

  const handleDropOnBucket = (bucket: string, tagIdFromTransfer?: string) => {
    const id = draggingTagId || tagIdFromTransfer;
    if (!id || !draftTags.some((t) => t.id === id)) {
      setDraggingTagId(null);
      setDragOverBucket(null);
      return;
    }
    handleMoveTag(id, bucket);
    setDraggingTagId(null);
    setDragOverBucket(null);
  };

  const handleSave = () => {
    if (draftCategories.length === 0) {
      setError('At least one category is required.');
      return;
    }
    const cleanCategories = normalizeCategories(draftCategories).map((c) => ({
      ...c,
      name: c.name.trim(),
    }));
    const cleanTags = draftTags.map((t) => {
      const next: Tag = { ...t, name: t.name.trim() };
      if (!next.categoryId || !draftCategories.some((c) => c.id === next.categoryId)) {
        delete next.categoryId;
      }
      return next;
    });
    onSave(cleanTags, cleanCategories);
    onClose();
  };

  if (!isOpen) return null;

  const fallbackNameForDelete = (catId: string): string => {
    const remaining = draftCategories.filter((c) => c.id !== catId);
    const fallback = remaining.find((c) => !c.archived) || remaining[0];
    return fallback?.name || '';
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="fixed inset-0" onClick={onClose} />
      <div data-registry-modal="true" className="relative z-10 w-full max-w-4xl max-h-[92dvh] md:h-[680px] bg-slate-900 border border-slate-700/70 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-4 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-900/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
              <TagIcon size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-black text-white uppercase tracking-tight italic pr-1">
                Tag Registry
              </h3>
              <p className="text-[11px] text-slate-400 leading-snug">
                Level 1 categories · Level 2 tags. Drag tags onto a category, or use Move, Promote and Demote.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 sm:px-6 pt-3 pb-1 shrink-0">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories and tags..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-800/70 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-500 hover:text-white"
                title="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>
          {error && (
            <div className="mt-2 flex items-start justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-bold text-rose-300">
              <span className="min-w-0">{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="shrink-0 p-0.5 rounded text-rose-300/80 hover:text-white"
                title="Dismiss"
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>

        {/* Dual-column body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[minmax(230px,280px)_1fr] overflow-y-auto md:overflow-hidden">
          {/* Left: categories */}
          <div className="flex flex-col min-h-0 border-b md:border-b-0 md:border-r border-slate-800 max-h-[42vh] md:max-h-none">
            <div className="px-3.5 py-2.5 border-b border-slate-800/70 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                <Folder size={12} className="text-indigo-400" />
                Categories
              </span>
              <button
                type="button"
                onClick={startAddCategory}
                className="flex items-center gap-1 text-[11px] font-bold text-indigo-400 hover:text-indigo-300 transition-colors px-1.5 py-1 rounded-lg hover:bg-indigo-500/10"
              >
                <Plus size={12} />
                New
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
              {addingCategory && (
                <div className="rounded-xl border border-indigo-500/40 bg-slate-800/80 p-2.5 space-y-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCategory();
                      } else if (e.key === 'Escape') {
                        setAddingCategory(false);
                      }
                    }}
                    placeholder="Category name..."
                    autoFocus
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                  <ColorSwatches value={newCatColor} onChange={setNewCatColor} />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FlagToggle
                      active={newCatProductive}
                      onClick={() => {
                        setNewCatProductive((v) => {
                          if (!v) setNewCatSleep(false);
                          return !v;
                        });
                      }}
                      label="Productive"
                    />
                    <FlagToggle
                      active={newCatSleep}
                      onClick={() => {
                        setNewCatSleep((v) => {
                          if (!v) setNewCatProductive(false);
                          return !v;
                        });
                      }}
                      label="Sleep"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddingCategory(false)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      disabled={!newCatName.trim()}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
                    >
                      Add Category
                    </button>
                  </div>
                </div>
              )}

              {visibleCategories.map((cat, catIdx) => {
                const style = TAG_COLOR_STYLES[cat.color] || TAG_COLOR_STYLES.indigo;
                const childCount = draftTags.filter((t) => t.categoryId === cat.id).length;
                const isSelected = selectedBucket === cat.id;
                const isEditing = editingCatId === cat.id;
                const isDemoting = demotingCatId === cat.id;
                const isConfirmingDelete = confirmDeleteCatId === cat.id;
                const isDropOver = dragOverBucket === cat.id;

                return (
                  <div
                    key={cat.id}
                    data-registry-cat-id={cat.id}
                    onClick={() => {
                      if (draggingTagId) return;
                      setSelectedBucket(cat.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggingTagId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverBucket !== cat.id) setDragOverBucket(cat.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnBucket(cat.id, e.dataTransfer.getData('text/plain'));
                    }}
                    className={cn(
                      'rounded-xl border p-2 transition-all cursor-pointer select-none',
                      isSelected
                        ? 'bg-indigo-500/10 border-indigo-500/50'
                        : 'bg-slate-800/40 border-slate-800 hover:border-slate-700',
                      isDropOver && 'ring-2 ring-indigo-400 border-indigo-400 bg-indigo-500/15',
                      cat.archived && 'opacity-70'
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <span className={cn('w-2.5 h-2.5 rounded-full shrink-0 mt-1', style.dot)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-xs font-bold text-slate-100 truncate">{cat.name}</span>
                          {cat.isSleep && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[9px] font-black uppercase text-cyan-300">
                              Sleep
                            </span>
                          )}
                          {cat.countsAsProductive && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-black uppercase text-emerald-300">
                              Productive
                            </span>
                          )}
                          {cat.archived && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-700 border border-slate-600 text-[9px] font-black uppercase text-slate-400">
                              Archived
                            </span>
                          )}
                        </div>
                        <div
                          className="mt-0.5 text-[10px] font-medium text-slate-500 flex flex-wrap items-center gap-1"
                          title={usageTooltip(cat.id)}
                        >
                          <span>{childCount} tag{childCount === 1 ? '' : 's'}</span>
                          <span>·</span>
                          <span>{usageTotal(cat.id)} uses</span>
                        </div>
                      </div>
                    </div>

                    <div
                      className="mt-1.5 flex flex-wrap items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <IconButton title="Move category up" onClick={() => moveCategory(cat.id, -1)} disabled={catIdx === 0 || !!searchQuery}>
                        <ArrowUp size={12} />
                      </IconButton>
                      <IconButton
                        title="Move category down"
                        onClick={() => moveCategory(cat.id, 1)}
                        disabled={catIdx === draftCategories.length - 1 || !!searchQuery}
                      >
                        <ArrowDown size={12} />
                      </IconButton>
                      <IconButton title="Edit category" onClick={() => (isEditing ? setEditingCatId(null) : startEditCategory(cat))}>
                        <Edit2 size={12} />
                      </IconButton>
                      <IconButton title={cat.archived ? 'Restore category' : 'Archive category'} onClick={() => toggleCategoryArchive(cat.id)}>
                        {cat.archived ? <RotateCcw size={12} /> : <Archive size={12} />}
                      </IconButton>
                      <IconButton title="Demote to level-2 tag" onClick={() => beginDemoteCategory(cat)}>
                        <ChevronDown size={13} />
                      </IconButton>
                      <IconButton
                        danger
                        title={isConfirmingDelete ? 'Cancel delete' : 'Delete category'}
                        onClick={() => {
                          if (cat.isSleep) {
                            setError(`Cannot delete "${cat.name}": the Sleep category is required for sleep tracking.`);
                            setConfirmDeleteCatId(null);
                            return;
                          }
                          setConfirmDeleteCatId(isConfirmingDelete ? null : cat.id);
                          setEditingCatId(null);
                          setDemotingCatId(null);
                        }}
                      >
                        <Trash2 size={12} />
                      </IconButton>
                    </div>

                    {isEditing && (
                      <div
                        className="mt-2 pt-2 border-t border-slate-700/60 space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveCategoryEdit(cat.id);
                            } else if (e.key === 'Escape') {
                              setEditingCatId(null);
                            }
                          }}
                          placeholder="Category name"
                          autoFocus
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                        />
                        <ColorSwatches value={editCatColor} onChange={setEditCatColor} />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <FlagToggle
                            active={editCatProductive}
                            onClick={() => {
                              setEditCatProductive((v) => {
                                if (!v) setEditCatSleep(false);
                                return !v;
                              });
                            }}
                            label="Productive"
                          />
                          <FlagToggle
                            active={editCatSleep}
                            onClick={() => {
                              setEditCatSleep((v) => {
                                if (!v) setEditCatProductive(false);
                                return !v;
                              });
                            }}
                            label="Sleep"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveCategoryEdit(cat.id)}
                            disabled={!editCatName.trim()}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}

                    {isDemoting && (
                      <div
                        className="mt-2 pt-2 border-t border-slate-700/60"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                          Demote to tag under...
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {draftCategories
                            .filter((c) => c.id !== cat.id)
                            .map((target) => (
                              <button
                                key={target.id}
                                type="button"
                                onClick={() => handleDemoteCategory(cat, target.id)}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-slate-700 bg-slate-900/70 text-[11px] font-bold text-slate-300 hover:border-indigo-500/60 hover:text-white transition-colors"
                              >
                                <span className={cn('w-2 h-2 rounded-full', (TAG_COLOR_STYLES[target.color] || TAG_COLOR_STYLES.indigo).dot)} />
                                {target.name}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}

                    {isConfirmingDelete && (
                      <div
                        className="mt-2 pt-2 border-t border-slate-700/60"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-[11px] text-rose-300 leading-snug mb-2">
                          Delete category "{cat.name}"? Its {childCount} tag{childCount === 1 ? '' : 's'} will move to "{fallbackNameForDelete(cat.id)}" and references to this category will be cleared.
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCatId(null)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat.id)}
                            disabled={draftCategories.length <= 1}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white transition-colors"
                          >
                            Delete Category
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {visibleCategories.length === 0 && searchQuery && (
                <p className="text-[11px] text-slate-500 italic px-2 py-1.5">No categories match your search.</p>
              )}

              {/* Uncategorized bucket */}
              <div
                data-registry-bucket="uncategorized"
                onClick={() => {
                  if (draggingTagId) return;
                  setSelectedBucket(UNCATEGORIZED);
                }}
                onDragOver={(e) => {
                  if (!draggingTagId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverBucket !== UNCATEGORIZED) setDragOverBucket(UNCATEGORIZED);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnBucket(UNCATEGORIZED, e.dataTransfer.getData('text/plain'));
                }}
                className={cn(
                  'rounded-xl border border-dashed p-2 cursor-pointer select-none transition-all',
                  selectedBucket === UNCATEGORIZED
                    ? 'bg-indigo-500/10 border-indigo-500/50'
                    : 'bg-slate-900/40 border-slate-700 hover:border-slate-600',
                  dragOverBucket === UNCATEGORIZED && 'ring-2 ring-indigo-400 border-indigo-400 bg-indigo-500/15'
                )}
              >
                <div className="flex items-center gap-2">
                  <FolderOpen size={13} className="text-slate-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-300 truncate">Uncategorized</div>
                    <div
                      className="text-[10px] font-medium text-slate-500"
                      title={hasUncategorizedTags ? 'Legacy tags without a valid category' : 'Drop tags here to unlink them from a category'}
                    >
                      {draftTags.filter(isUncategorizedTag).length} tag{draftTags.filter(isUncategorizedTag).length === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: tags */}
          <div
            className="flex flex-col min-h-0"
            onDragOver={(e) => {
              if (!draggingTagId) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dragOverBucket !== selectedBucket) setDragOverBucket(selectedBucket);
            }}
            onDrop={(e) => {
              e.preventDefault();
              handleDropOnBucket(selectedBucket, e.dataTransfer.getData('text/plain'));
            }}
          >
            <div className="px-3.5 py-2.5 border-b border-slate-800/70 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                  <TagIcon size={12} className="text-indigo-400 shrink-0" />
                  <span className="truncate">
                    {searchQuery ? 'Search Results' : `Tags · ${selectedLabel}`}
                  </span>
                </span>
                {searchQuery && (
                  <span className="block text-[10px] font-medium text-slate-500 mt-0.5">
                    {visibleTags.length} matching tag{visibleTags.length === 1 ? '' : 's'} across all categories
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={startAddTag}
                className="flex items-center gap-1 text-[11px] font-bold text-indigo-400 hover:text-indigo-300 transition-colors px-2 py-1 rounded-lg hover:bg-indigo-500/10 shrink-0"
              >
                <Plus size={12} />
                New Tag
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
              {addingTag && (
                <div className="rounded-xl border border-indigo-500/40 bg-slate-800/80 p-2.5 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    New tag in {selectedBucket === UNCATEGORIZED ? 'Uncategorized' : selectedLabel}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        } else if (e.key === 'Escape') {
                          setAddingTag(false);
                        }
                      }}
                      placeholder="Tag name..."
                      autoFocus
                      className="flex-1 min-w-[140px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      disabled={!newTagName.trim()}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
                    >
                      Add Tag
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingTag(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                      title="Cancel"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <ColorSwatches value={newTagColor} onChange={setNewTagColor} />
                </div>
              )}

              {visibleTags.length === 0 && !addingTag && (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 px-3 py-6 text-center">
                  <p className="text-xs font-bold text-slate-400">
                    {searchQuery
                      ? 'No tags match your search.'
                      : selectedBucket === UNCATEGORIZED
                        ? 'No uncategorized tags.'
                        : `No tags in ${selectedLabel} yet.`}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Use "New Tag" to add one, or drag a tag here.
                  </p>
                </div>
              )}

              {visibleTags.map((tag, tagIdx) => {
                const style = TAG_COLOR_STYLES[tag.color] || TAG_COLOR_STYLES.indigo;
                const isEditing = editingTagId === tag.id;
                const isMoving = movingTagId === tag.id;
                const isConfirmingDelete = confirmDeleteTagId === tag.id;
                const canDrag = !isEditing;
                const showCategoryMeta = !!searchQuery || selectedBucket === UNCATEGORIZED;

                return (
                  <div
                    key={tag.id}
                    data-registry-tag-id={tag.id}
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) return;
                      setDraggingTagId(tag.id);
                      e.dataTransfer.setData('text/plain', tag.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => {
                      setDraggingTagId(null);
                      setDragOverBucket(null);
                    }}
                    className={cn(
                      'rounded-xl border p-2.5 bg-slate-800/40 border-slate-800 transition-all',
                      draggingTagId === tag.id && 'opacity-50',
                      tag.archived && 'opacity-70'
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={cn(
                          'mt-0.5 shrink-0 text-slate-600',
                          canDrag ? 'cursor-grab active:cursor-grabbing' : 'opacity-30'
                        )}
                        title={canDrag ? 'Drag to a category' : undefined}
                      >
                        <GripVertical size={14} />
                      </span>
                      <span className={cn('w-2.5 h-2.5 rounded-full shrink-0 mt-1', style.dot)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-100 break-words">{tag.name}</span>
                          {tag.archived && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-700 border border-slate-600 text-[9px] font-black uppercase text-slate-400">
                              Archived
                            </span>
                          )}
                          {showCategoryMeta && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-900/70 border border-slate-700 text-[9px] font-bold text-slate-400">
                              {isUncategorizedTag(tag) ? 'Uncategorized' : categoryNameFor(tag.categoryId)}
                            </span>
                          )}
                        </div>
                        <div
                          className="mt-0.5 text-[10px] font-medium text-slate-500 flex flex-wrap items-center gap-1"
                          title={usageTooltip(tag.id)}
                        >
                          <span>{usageTotal(tag.id)} use{usageTotal(tag.id) === 1 ? '' : 's'}</span>
                          {Array.isArray(tag.keywords) && tag.keywords.length > 0 && (
                            <>
                              <span>·</span>
                              <span>{tag.keywords.length} keyword{tag.keywords.length === 1 ? '' : 's'}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <IconButton
                        title={searchQuery ? 'Clear search to reorder' : 'Move tag up'}
                        onClick={() => reorderTag(tag.id, -1)}
                        disabled={!!searchQuery || tagIdx === 0}
                      >
                        <ArrowUp size={12} />
                      </IconButton>
                      <IconButton
                        title={searchQuery ? 'Clear search to reorder' : 'Move tag down'}
                        onClick={() => reorderTag(tag.id, 1)}
                        disabled={!!searchQuery || tagIdx === visibleTags.length - 1}
                      >
                        <ArrowDown size={12} />
                      </IconButton>
                      <IconButton title="Edit tag" onClick={() => (isEditing ? setEditingTagId(null) : startEditTag(tag))}>
                        <Edit2 size={12} />
                      </IconButton>
                      <IconButton title="Move to another category" onClick={() => setMovingTagId(isMoving ? null : tag.id)}>
                        <FolderInput size={12} />
                      </IconButton>
                      <IconButton title="Promote to level-1 category" onClick={() => promoteTag(tag)}>
                        <Layers size={12} />
                      </IconButton>
                      <IconButton title={tag.archived ? 'Restore tag' : 'Archive tag'} onClick={() => toggleTagArchive(tag.id)}>
                        {tag.archived ? <RotateCcw size={12} /> : <Archive size={12} />}
                      </IconButton>
                      <IconButton
                        danger
                        title={isConfirmingDelete ? 'Cancel delete' : 'Delete tag'}
                        onClick={() => {
                          setConfirmDeleteTagId(isConfirmingDelete ? null : tag.id);
                          setEditingTagId(null);
                          setMovingTagId(null);
                        }}
                      >
                        <Trash2 size={12} />
                      </IconButton>
                    </div>

                    {isMoving && (
                      <div className="mt-2 pt-2 border-t border-slate-700/60">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                          Move to...
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {draftCategories.map((cat) => {
                            const isCurrent = tag.categoryId === cat.id && !isUncategorizedTag(tag);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                disabled={isCurrent}
                                onClick={() => handleMoveTag(tag.id, cat.id)}
                                className={cn(
                                  'inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors',
                                  isCurrent
                                    ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200 cursor-default'
                                    : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-indigo-500/60 hover:text-white'
                                )}
                              >
                                {isCurrent && <Check size={11} />}
                                <span className={cn('w-2 h-2 rounded-full', (TAG_COLOR_STYLES[cat.color] || TAG_COLOR_STYLES.indigo).dot)} />
                                {cat.name}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            disabled={isUncategorizedTag(tag)}
                            onClick={() => handleMoveTag(tag.id, UNCATEGORIZED)}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors',
                              isUncategorizedTag(tag)
                                ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200 cursor-default'
                                : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-indigo-500/60 hover:text-white'
                            )}
                          >
                            {isUncategorizedTag(tag) && <Check size={11} />}
                            Uncategorized
                          </button>
                        </div>
                      </div>
                    )}

                    {isEditing && (
                      <div className="mt-2 pt-2 border-t border-slate-700/60 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editTagName}
                            onChange={(e) => setEditTagName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveTagEdit(tag.id);
                              } else if (e.key === 'Escape') {
                                setEditingTagId(null);
                              }
                            }}
                            placeholder="Tag name"
                            autoFocus
                            className="flex-1 min-w-[160px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                          />
                          <ColorSwatches value={editTagColor} onChange={setEditTagColor} />
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Parent category
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {draftCategories.map((cat) => {
                              const active = editTagCategoryId === cat.id;
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => setEditTagCategoryId(cat.id)}
                                  className={cn(
                                    'inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors',
                                    active
                                      ? 'border-indigo-500/60 bg-indigo-500/20 text-white'
                                      : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                                  )}
                                >
                                  <span className={cn('w-2 h-2 rounded-full', (TAG_COLOR_STYLES[cat.color] || TAG_COLOR_STYLES.indigo).dot)} />
                                  {cat.name}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => setEditTagCategoryId(UNCATEGORIZED)}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors',
                                editTagCategoryId === UNCATEGORIZED
                                  ? 'border-indigo-500/60 bg-indigo-500/20 text-white'
                                  : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                              )}
                            >
                              Uncategorized
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={editTagKeywords}
                          onChange={(e) => setEditTagKeywords(e.target.value)}
                          placeholder="Keywords for Ledger auto-tagging (comma separated)"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingTagId(null)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveTagEdit(tag.id)}
                            disabled={!editTagName.trim()}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}

                    {isConfirmingDelete && (
                      <div className="mt-2 pt-2 border-t border-slate-700/60">
                        <p className="text-[11px] text-rose-300 leading-snug mb-2">
                          Delete tag "{tag.name}"? It will be removed from every task, Agenda item, session and Ledger entry.
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTagId(null)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTag(tag.id)}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                          >
                            Delete Tag
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-800 bg-slate-900/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500 leading-snug">
            Changes to tasks, Agenda, sessions and Ledger apply when you save.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-500/20 transition-colors"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
