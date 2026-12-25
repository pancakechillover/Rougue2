import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  FolderInput,
  FolderOpen,
  GripVertical,
  Layers,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { Tag, TagColor, LedgerCategory } from '../../types';
import { TAG_COLORS, TAG_COLOR_STYLES } from '../../lib/tags';
import type { TagUsageMap } from '../../lib/tagRegistry';
import { PopoverPortal } from './PopoverPortal';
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

interface RowActionMenuState {
  kind: 'category' | 'tag';
  id: string;
  anchor: HTMLElement;
}

const makeCategoryId = () => `cat_${Math.random().toString(36).slice(2, 9)}`;

const isTagLike = (t: unknown): t is Tag =>
  Boolean(
    t &&
      typeof t === 'object' &&
      typeof (t as Tag).id === 'string' &&
      typeof (t as Tag).name === 'string'
  );

const isCategoryLike = (c: unknown): c is LedgerCategory =>
  Boolean(
    c &&
      typeof c === 'object' &&
      typeof (c as LedgerCategory).id === 'string' &&
      typeof (c as LedgerCategory).name === 'string'
  );

const ColorSwatches: React.FC<{
  value: TagColor;
  onChange: (color: TagColor) => void;
}> = ({ value, onChange }) => (
  <div className="flex items-center gap-1.5 flex-wrap">
    {TAG_COLORS.map((color) => {
      const style = TAG_COLOR_STYLES[color] || TAG_COLOR_STYLES.indigo;
      const active = value === color;
      return (
        <button
          key={color}
          type="button"
          onClick={() => onChange(color)}
          style={{ backgroundColor: style.hex }}
          className={cn(
            'w-4 h-4 rounded-full transition-transform cursor-pointer',
            active
              ? 'scale-110 ring-2 ring-offset-2 ring-offset-slate-900 ring-indigo-500'
              : 'opacity-70 hover:opacity-100'
          )}
          title={style.label}
          aria-label={style.label}
        />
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
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer',
      active
        ? 'bg-indigo-500/12 border-indigo-500/40 ld-indigo'
        : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-700'
    )}
  >
    <span
      className={cn(
        'w-3 h-3 rounded flex items-center justify-center border transition-colors',
        active ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-600'
      )}
    >
      {active && <Check size={8.5} strokeWidth={3} />}
    </span>
    {label}
  </button>
);

const MenuItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}> = ({ icon, label, onClick, disabled, danger }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={cn(
      'w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer',
      disabled
        ? 'opacity-35 cursor-not-allowed text-slate-500'
        : danger
          ? 'ld-rose hover:bg-rose-500/10'
          : 'text-slate-200 hover:text-slate-100 hover:bg-slate-800/70'
    )}
  >
    <span className="shrink-0 opacity-80">{icon}</span>
    <span className="truncate">{label}</span>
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
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const [selectedBucket, setSelectedBucket] = useState<string>(UNCATEGORIZED);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showArchivedCats, setShowArchivedCats] = useState(false);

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
  const [openMenu, setOpenMenu] = useState<RowActionMenuState | null>(null);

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
    setInitialSnapshot(JSON.stringify({ categories: safeCategories, tags: safeTags }));
    setSelectedBucket(
      safeCategories.find((c) => !c.archived)?.id || safeCategories[0]?.id || UNCATEGORIZED
    );
    setSearch('');
    setError(null);
    setShowArchivedCats(false);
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
    setOpenMenu(null);
  }, [isOpen, tags, categories]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openMenu) {
        setOpenMenu(null);
        return;
      }
      if (
        addingCategory ||
        editingCatId ||
        demotingCatId ||
        confirmDeleteCatId ||
        addingTag ||
        editingTagId ||
        movingTagId ||
        confirmDeleteTagId
      ) {
        setAddingCategory(false);
        setEditingCatId(null);
        setDemotingCatId(null);
        setConfirmDeleteCatId(null);
        setAddingTag(false);
        setEditingTagId(null);
        setMovingTagId(null);
        setConfirmDeleteTagId(null);
        return;
      }
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [
    isOpen,
    openMenu,
    addingCategory,
    editingCatId,
    demotingCatId,
    confirmDeleteCatId,
    addingTag,
    editingTagId,
    movingTagId,
    confirmDeleteTagId,
    onClose,
  ]);

  const hasChanges = useMemo(
    () =>
      Boolean(initialSnapshot) &&
      JSON.stringify({ categories: draftCategories, tags: draftTags }) !== initialSnapshot,
    [draftCategories, draftTags, initialSnapshot]
  );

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
  const activeVisibleCategories = visibleCategories.filter((c) => !c.archived);
  const archivedVisibleCategories = visibleCategories.filter((c) => c.archived);

  const visibleTags = useMemo(() => {
    if (searchQuery) return draftTags.filter(tagMatchesSearch);
    if (selectedBucket === UNCATEGORIZED) return draftTags.filter(isUncategorizedTag);
    return draftTags.filter((t) => t.categoryId === selectedBucket);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftTags, draftCategories, selectedBucket, searchQuery]);

  const selectedCategory = draftCategories.find((c) => c.id === selectedBucket) || null;
  const selectedLabel =
    selectedBucket === UNCATEGORIZED ? 'Uncategorized' : selectedCategory?.name || 'Tags';
  const uncategorizedCount = draftTags.filter(isUncategorizedTag).length;
  const activeCategoryCount = draftCategories.filter((c) => !c.archived).length;
  const activeTagCount = draftTags.filter((t) => !t.archived).length;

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
    setOpenMenu(null);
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
    setOpenMenu(null);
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
    if (!cat.archived) {
      setShowArchivedCats(true);
    }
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
    setOpenMenu(null);
    setAddingTag(true);
    setNewTagName('');
    setNewTagColor(selectedCategory?.color || TAG_COLORS[(draftTags.length + 1) % TAG_COLORS.length]);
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
    setOpenMenu(null);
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
    const targetCategoryId = targetBucket === UNCATEGORIZED ? undefined : targetBucket;
    setDraftTags((prev) =>
      prev.map((t) => (t.id === tagId ? { ...t, categoryId: targetCategoryId } : t))
    );
    setMovingTagId(null);
    setConfirmDeleteTagId(null);
    setError(null);
  };

  const promoteTag = (tag: Tag) => {
    if (
      draftCategories.some(
        (c) => c.id !== tag.id && c.name.trim().toLowerCase() === tag.name.trim().toLowerCase()
      )
    ) {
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

  const renderCategoryRow = (cat: LedgerCategory) => {
    const style = TAG_COLOR_STYLES[cat.color] || TAG_COLOR_STYLES.indigo;
    const childCount = draftTags.filter((t) => t.categoryId === cat.id).length;
    const isSelected = selectedBucket === cat.id;
    const isEditing = editingCatId === cat.id;
    const isDemoting = demotingCatId === cat.id;
    const isConfirmingDelete = confirmDeleteCatId === cat.id;
    const isDropOver = dragOverBucket === cat.id;
    const isMenuOpen = openMenu?.kind === 'category' && openMenu.id === cat.id;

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
        onDragLeave={() => {
          if (dragOverBucket === cat.id) setDragOverBucket(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          handleDropOnBucket(cat.id, e.dataTransfer.getData('text/plain'));
        }}
        className={cn(
          'group border-l-2 transition-colors select-none',
          isDropOver
            ? 'border-l-indigo-500 bg-indigo-500/15'
            : isSelected
              ? 'border-l-indigo-500 bg-indigo-500/10'
              : 'border-l-transparent hover:bg-slate-800/45',
          cat.archived && 'opacity-70'
        )}
      >
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', style.dot)} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={cn(
                    'text-[13px] truncate leading-snug',
                    isSelected ? 'font-semibold text-slate-100' : 'font-medium text-slate-200'
                  )}
                >
                  {cat.name}
                </span>
                {cat.isSleep && (
                  <span title="Sleep category" className="ld-sky shrink-0">
                    <Moon size={11} />
                  </span>
                )}
                {cat.countsAsProductive && (
                  <span title="Counts as productive" className="ld-emerald shrink-0">
                    <Zap size={11} />
                  </span>
                )}
                {cat.archived && (
                  <span className="text-[10.5px] font-medium text-slate-500 italic shrink-0">
                    Archived
                  </span>
                )}
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="text-[11px] font-medium text-slate-500 tabular-nums pr-1"
              title={`${childCount} tag${childCount === 1 ? '' : 's'} · ${usageTooltip(cat.id)}`}
            >
              {childCount}
            </span>
            <button
              type="button"
              onClick={() => (isEditing ? setEditingCatId(null) : startEditCategory(cat))}
              title="Edit category"
              aria-label={`Edit ${cat.name}`}
              className={cn(
                'w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                isEditing
                  ? 'bg-indigo-500/15 ld-indigo'
                  : 'text-slate-500 hover:text-slate-100 hover:bg-slate-800/80'
              )}
            >
              <Pencil size={12} />
            </button>
            <button
              type="button"
              onClick={(e) =>
                setOpenMenu(
                  isMenuOpen ? null : { kind: 'category', id: cat.id, anchor: e.currentTarget }
                )
              }
              title="More actions"
              aria-label={`More actions for ${cat.name}`}
              aria-expanded={isMenuOpen}
              className={cn(
                'w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                isMenuOpen
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-500 hover:text-slate-100 hover:bg-slate-800/80'
              )}
            >
              <MoreHorizontal size={13.5} />
            </button>
          </div>
        </div>

        {isEditing && (
          <div
            className="px-3.5 pb-3 pt-2.5 border-t border-slate-800/70 bg-slate-950/45 space-y-2.5"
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
                  e.stopPropagation();
                  setEditingCatId(null);
                }
              }}
              placeholder="Category name"
              autoFocus
              className="w-full h-8 bg-slate-900 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 theme-caret"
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
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSaveCategoryEdit(cat.id)}
                disabled={!editCatName.trim()}
                className="h-7 px-3 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        )}

        {isDemoting && (
          <div
            className="px-3.5 pb-3 pt-2.5 border-t border-slate-800/70 bg-slate-950/45 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-400">
                Demote to tag under
              </span>
              <button
                type="button"
                onClick={() => setDemotingCatId(null)}
                className="text-slate-500 hover:text-slate-100 p-0.5 rounded cursor-pointer"
                aria-label="Cancel demote"
              >
                <X size={12} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {draftCategories
                .filter((c) => c.id !== cat.id)
                .map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => handleDemoteCategory(cat, target.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-800 bg-slate-900 text-[11px] font-medium text-slate-200 hover:border-indigo-500/60 hover:text-slate-100 transition-colors cursor-pointer"
                  >
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full',
                        (TAG_COLOR_STYLES[target.color] || TAG_COLOR_STYLES.indigo).dot
                      )}
                    />
                    {target.name}
                  </button>
                ))}
            </div>
          </div>
        )}

        {isConfirmingDelete && (
          <div
            className="px-3.5 pb-3 pt-2.5 border-t border-slate-800/70 bg-rose-500/[0.06] space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[11px] ld-rose leading-relaxed">
              Delete "{cat.name}"? Its {childCount} tag{childCount === 1 ? '' : 's'} will move to "
              {fallbackNameForDelete(cat.id)}" and category references will be cleared.
            </p>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteCatId(null)}
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCategory(cat.id)}
                disabled={draftCategories.length <= 1}
                className="h-7 px-3 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const menuCat =
    openMenu?.kind === 'category'
      ? draftCategories.find((c) => c.id === openMenu.id) || null
      : null;
  const menuCatIdx = menuCat ? draftCategories.findIndex((c) => c.id === menuCat.id) : -1;

  const menuTag =
    openMenu?.kind === 'tag' ? draftTags.find((t) => t.id === openMenu.id) || null : null;
  const menuTagVisibleIdx = menuTag ? visibleTags.findIndex((t) => t.id === menuTag.id) : -1;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-sm">
      <div className="fixed inset-0" onClick={onClose} />
      <div
        data-registry-modal="true"
        role="dialog"
        aria-modal="true"
        aria-label="Tag Registry"
        className="relative z-10 w-full max-w-[780px] max-h-[88dvh] md:h-[620px] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800 shrink-0">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h3 className="text-[15px] font-bold text-slate-100 tracking-tight truncate">
              Tag Registry
            </h3>
            <span className="hidden sm:inline text-xs font-medium text-slate-500 tabular-nums shrink-0">
              {activeCategoryCount} categories · {activeTagCount} tags
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-40 sm:w-56 h-8 flex items-center gap-2 px-2.5 rounded-lg bg-slate-950/65 border border-slate-800 focus-within:border-indigo-500 transition-colors">
              <Search size={13} className="text-slate-500 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                aria-label="Search categories and tags"
                className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-slate-500 hover:text-slate-100 cursor-pointer shrink-0 transition-colors"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
              title="Close"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Inline error strip */}
        {error && (
          <div className="px-5 py-2 border-b border-rose-500/20 bg-rose-500/10 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-medium ld-rose min-w-0">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="shrink-0 p-0.5 rounded ld-rose hover:bg-rose-500/15 cursor-pointer"
              title="Dismiss"
              aria-label="Dismiss error"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Dual-column master-detail body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[268px_minmax(0,1fr)] overflow-y-auto md:overflow-hidden">
          {/* Left pane: Categories */}
          <div className="flex flex-col min-h-0 border-b md:border-b-0 md:border-r border-slate-800 max-h-[40vh] md:max-h-none">
            <div className="px-4 h-10 border-b border-slate-800/70 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Categories
              </span>
              <button
                type="button"
                onClick={startAddCategory}
                className="inline-flex items-center gap-1 text-xs font-semibold ld-indigo hover:bg-indigo-500/10 px-2 py-1 rounded-md transition-colors cursor-pointer"
              >
                <Plus size={12.5} strokeWidth={2.25} />
                New
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              {addingCategory && (
                <div className="px-3.5 py-3 border-b border-slate-800 bg-slate-950/50 space-y-2.5">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCategory();
                      } else if (e.key === 'Escape') {
                        e.stopPropagation();
                        setAddingCategory(false);
                      }
                    }}
                    placeholder="Category name..."
                    autoFocus
                    className="w-full h-8 bg-slate-900 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 theme-caret"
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
                      className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      disabled={!newCatName.trim()}
                      className="h-7 px-3 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-800/50">
                {activeVisibleCategories.map(renderCategoryRow)}
              </div>

              {visibleCategories.length === 0 && searchQuery && (
                <p className="text-xs text-slate-500 px-4 py-5 text-center">
                  No matching categories
                </p>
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
                onDragLeave={() => {
                  if (dragOverBucket === UNCATEGORIZED) setDragOverBucket(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnBucket(UNCATEGORIZED, e.dataTransfer.getData('text/plain'));
                }}
                className={cn(
                  'border-t border-slate-800/80 border-l-2 px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none transition-colors',
                  dragOverBucket === UNCATEGORIZED
                    ? 'border-l-indigo-500 bg-indigo-500/15'
                    : selectedBucket === UNCATEGORIZED
                      ? 'border-l-indigo-500 bg-indigo-500/10'
                      : 'border-l-transparent hover:bg-slate-800/45'
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FolderOpen size={13.5} className="text-slate-500 shrink-0" />
                  <span
                    className={cn(
                      'text-[13px] truncate',
                      selectedBucket === UNCATEGORIZED
                        ? 'font-semibold text-slate-100'
                        : 'font-medium text-slate-400'
                    )}
                  >
                    Uncategorized
                  </span>
                </div>
                <span
                  className="text-[11px] font-medium text-slate-500 tabular-nums pr-1"
                  title={
                    uncategorizedCount > 0
                      ? 'Tags without a parent category'
                      : 'Drop tags here to unlink from a category'
                  }
                >
                  {uncategorizedCount}
                </span>
              </div>

              {/* Collapsible Archived Categories */}
              {archivedVisibleCategories.length > 0 && (
                <div className="border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setShowArchivedCats((v) => !v)}
                    className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {showArchivedCats || searchQuery ? (
                        <ChevronDown size={12} />
                      ) : (
                        <ChevronRight size={12} />
                      )}
                      Archived ({archivedVisibleCategories.length})
                    </span>
                  </button>
                  {(showArchivedCats || Boolean(searchQuery)) && (
                    <div className="divide-y divide-slate-800/50">
                      {archivedVisibleCategories.map(renderCategoryRow)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right pane: Tags */}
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
            <div className="px-4 h-10 border-b border-slate-800/70 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {!searchQuery && selectedCategory && (
                  <span
                    className={cn(
                      'w-2 h-2 rounded-full shrink-0',
                      (TAG_COLOR_STYLES[selectedCategory.color] || TAG_COLOR_STYLES.indigo).dot
                    )}
                  />
                )}
                <span className="text-xs font-semibold text-slate-200 truncate">
                  {searchQuery ? 'Search Results' : selectedLabel}
                </span>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
                  {visibleTags.length}
                </span>
              </div>
              <button
                type="button"
                onClick={startAddTag}
                className="inline-flex items-center gap-1 text-xs font-semibold ld-indigo hover:bg-indigo-500/10 px-2 py-1 rounded-md transition-colors cursor-pointer shrink-0"
              >
                <Plus size={12.5} strokeWidth={2.25} />
                New Tag
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              {addingTag && (
                <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/50 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        } else if (e.key === 'Escape') {
                          e.stopPropagation();
                          setAddingTag(false);
                        }
                      }}
                      placeholder={`New tag in ${selectedBucket === UNCATEGORIZED ? 'Uncategorized' : selectedLabel}...`}
                      autoFocus
                      className="flex-1 min-w-0 h-8 bg-slate-900 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 theme-caret"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      disabled={!newTagName.trim()}
                      className="h-8 px-3 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingTag(false)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                      title="Cancel"
                      aria-label="Cancel adding tag"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <ColorSwatches value={newTagColor} onChange={setNewTagColor} />
                </div>
              )}

              {visibleTags.length === 0 && !addingTag && (
                <div className="px-6 py-12 text-center">
                  <p className="text-xs font-semibold text-slate-400">
                    {searchQuery
                      ? 'No matching tags'
                      : selectedBucket === UNCATEGORIZED
                        ? 'No uncategorized tags'
                        : `No tags in ${selectedLabel}`}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {searchQuery
                      ? 'Try a different keyword or category name.'
                      : 'Click New Tag above, or drag a tag onto any category.'}
                  </p>
                </div>
              )}

              <div className="divide-y divide-slate-800/50">
                {visibleTags.map((tag) => {
                  const style = TAG_COLOR_STYLES[tag.color] || TAG_COLOR_STYLES.indigo;
                  const isEditing = editingTagId === tag.id;
                  const isMoving = movingTagId === tag.id;
                  const isConfirmingDelete = confirmDeleteTagId === tag.id;
                  const canDrag = !isEditing;
                  const showCategoryMeta = !!searchQuery || selectedBucket === UNCATEGORIZED;
                  const uses = usageTotal(tag.id);
                  const isMenuOpen = openMenu?.kind === 'tag' && openMenu.id === tag.id;

                  return (
                    <div
                      key={tag.id}
                      data-registry-tag-id={tag.id}
                      draggable={canDrag}
                      onDragStart={(e) => {
                        if (!canDrag) return;
                        setOpenMenu(null);
                        setDraggingTagId(tag.id);
                        e.dataTransfer.setData('text/plain', tag.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingTagId(null);
                        setDragOverBucket(null);
                      }}
                      className={cn(
                        'group transition-colors',
                        draggingTagId === tag.id ? 'opacity-40' : 'hover:bg-slate-800/35',
                        tag.archived && 'opacity-70'
                      )}
                    >
                      <div className="px-4 py-2.5 flex items-center gap-2.5">
                        <span
                          className={cn(
                            'shrink-0 text-slate-600 transition-colors',
                            canDrag
                              ? 'cursor-grab active:cursor-grabbing group-hover:text-slate-400'
                              : 'opacity-25'
                          )}
                          title={canDrag ? 'Drag onto a category' : undefined}
                        >
                          <GripVertical size={13.5} />
                        </span>
                        <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', style.dot)} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-1.5 min-w-0">
                            <span className="text-[13px] font-semibold text-slate-100 truncate leading-snug">
                              {tag.name}
                            </span>
                            {showCategoryMeta && (
                              <span className="text-[11px] font-medium text-slate-500 truncate shrink-0">
                                ·{' '}
                                {isUncategorizedTag(tag)
                                  ? 'Uncategorized'
                                  : categoryNameFor(tag.categoryId)}
                              </span>
                            )}
                            {tag.archived && (
                              <span className="text-[10.5px] font-medium text-slate-500 italic shrink-0">
                                Archived
                              </span>
                            )}
                          </div>
                          {Array.isArray(tag.keywords) && tag.keywords.length > 0 && (
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {tag.keywords.join(', ')}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {uses > 0 && (
                            <span
                              className="text-[11px] font-medium text-slate-500 tabular-nums pr-1"
                              title={usageTooltip(tag.id)}
                            >
                              {uses}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingTagId(null) : startEditTag(tag))}
                            title="Edit tag"
                            aria-label={`Edit ${tag.name}`}
                            className={cn(
                              'w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                              isEditing
                                ? 'bg-indigo-500/15 ld-indigo'
                                : 'text-slate-500 hover:text-slate-100 hover:bg-slate-800/80'
                            )}
                          >
                            <Pencil size={12.5} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) =>
                              setOpenMenu(
                                isMenuOpen
                                  ? null
                                  : { kind: 'tag', id: tag.id, anchor: e.currentTarget }
                              )
                            }
                            title="More actions"
                            aria-label={`More actions for ${tag.name}`}
                            aria-expanded={isMenuOpen}
                            className={cn(
                              'w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                              isMenuOpen
                                ? 'bg-slate-800 text-slate-100'
                                : 'text-slate-500 hover:text-slate-100 hover:bg-slate-800/80'
                            )}
                          >
                            <MoreHorizontal size={14} />
                          </button>
                        </div>
                      </div>

                      {isMoving && (
                        <div className="px-4 pb-3 pt-2.5 border-t border-slate-800/70 bg-slate-950/45 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-400">
                              Move "{tag.name}" to
                            </span>
                            <button
                              type="button"
                              onClick={() => setMovingTagId(null)}
                              className="text-slate-500 hover:text-slate-100 p-0.5 rounded cursor-pointer"
                              aria-label="Cancel move"
                            >
                              <X size={12} />
                            </button>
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
                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors',
                                    isCurrent
                                      ? 'border-indigo-500/40 bg-indigo-500/12 ld-indigo cursor-default'
                                      : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-indigo-500/60 hover:text-slate-100 cursor-pointer'
                                  )}
                                >
                                  {isCurrent && <Check size={11} />}
                                  <span
                                    className={cn(
                                      'w-2 h-2 rounded-full',
                                      (TAG_COLOR_STYLES[cat.color] || TAG_COLOR_STYLES.indigo).dot
                                    )}
                                  />
                                  {cat.name}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              disabled={isUncategorizedTag(tag)}
                              onClick={() => handleMoveTag(tag.id, UNCATEGORIZED)}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors',
                                isUncategorizedTag(tag)
                                  ? 'border-indigo-500/40 bg-indigo-500/12 ld-indigo cursor-default'
                                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-indigo-500/60 hover:text-slate-100 cursor-pointer'
                              )}
                            >
                              {isUncategorizedTag(tag) && <Check size={11} />}
                              Uncategorized
                            </button>
                          </div>
                        </div>
                      )}

                      {isEditing && (
                        <div className="px-4 pb-3 pt-2.5 border-t border-slate-800/70 bg-slate-950/45 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <input
                              type="text"
                              value={editTagName}
                              onChange={(e) => setEditTagName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveTagEdit(tag.id);
                                } else if (e.key === 'Escape') {
                                  e.stopPropagation();
                                  setEditingTagId(null);
                                }
                              }}
                              placeholder="Tag name"
                              autoFocus
                              className="flex-1 min-w-[160px] h-8 bg-slate-900 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 theme-caret"
                            />
                            <ColorSwatches value={editTagColor} onChange={setEditTagColor} />
                          </div>
                          <div>
                            <div className="text-[10.5px] font-semibold text-slate-500 mb-1.5">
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
                                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer',
                                      active
                                        ? 'border-indigo-500/40 bg-indigo-500/12 ld-indigo font-semibold'
                                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-100 hover:border-slate-700'
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'w-2 h-2 rounded-full',
                                        (TAG_COLOR_STYLES[cat.color] || TAG_COLOR_STYLES.indigo).dot
                                      )}
                                    />
                                    {cat.name}
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() => setEditTagCategoryId(UNCATEGORIZED)}
                                className={cn(
                                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer',
                                  editTagCategoryId === UNCATEGORIZED
                                    ? 'border-indigo-500/40 bg-indigo-500/12 ld-indigo font-semibold'
                                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-100 hover:border-slate-700'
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
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveTagEdit(tag.id);
                              } else if (e.key === 'Escape') {
                                e.stopPropagation();
                                setEditingTagId(null);
                              }
                            }}
                            placeholder="Auto-tag keywords (comma separated)..."
                            className="w-full h-8 bg-slate-900 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 theme-caret"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingTagId(null)}
                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveTagEdit(tag.id)}
                              disabled={!editTagName.trim()}
                              className="h-7 px-3 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}

                      {isConfirmingDelete && (
                        <div className="px-4 pb-3 pt-2.5 border-t border-slate-800/70 bg-rose-500/[0.06] space-y-2">
                          <p className="text-[11px] ld-rose leading-relaxed">
                            Delete tag "{tag.name}"? It will be removed from all tasks, Agenda
                            items, sessions, and Ledger entries.
                          </p>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTagId(null)}
                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTag(tag.id)}
                              className="h-7 px-3 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
                            >
                              Delete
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
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            {hasChanges && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                Unsaved changes
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-8 px-4 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>

      {/* Row Overflow Menu (PopoverPortal) */}
      {openMenu && (menuCat || menuTag) && (
        <PopoverPortal
          anchorElement={openMenu.anchor}
          onRequestClose={() => setOpenMenu(null)}
          preferPlacement="below"
          zIndexClassName="z-[10040]"
          showArrow={false}
        >
          <div
            data-floating-picker="true"
            className="w-44 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl py-1 overflow-hidden"
          >
            {menuCat && (
              <>
                <MenuItem
                  icon={<ArrowUp size={13} />}
                  label="Move Up"
                  disabled={menuCatIdx <= 0 || Boolean(searchQuery)}
                  onClick={() => {
                    moveCategory(menuCat.id, -1);
                    setOpenMenu(null);
                  }}
                />
                <MenuItem
                  icon={<ArrowDown size={13} />}
                  label="Move Down"
                  disabled={menuCatIdx < 0 || menuCatIdx >= draftCategories.length - 1 || Boolean(searchQuery)}
                  onClick={() => {
                    moveCategory(menuCat.id, 1);
                    setOpenMenu(null);
                  }}
                />
                <div className="my-1 border-t border-slate-800/80" />
                <MenuItem
                  icon={<ChevronDown size={13} />}
                  label="Demote to Tag"
                  onClick={() => {
                    setOpenMenu(null);
                    beginDemoteCategory(menuCat);
                  }}
                />
                <MenuItem
                  icon={menuCat.archived ? <RotateCcw size={13} /> : <Archive size={13} />}
                  label={menuCat.archived ? 'Restore' : 'Archive'}
                  onClick={() => {
                    setOpenMenu(null);
                    toggleCategoryArchive(menuCat.id);
                  }}
                />
                <div className="my-1 border-t border-slate-800/80" />
                <MenuItem
                  icon={<Trash2 size={13} />}
                  label="Delete Category"
                  danger
                  onClick={() => {
                    setOpenMenu(null);
                    if (menuCat.isSleep) {
                      setError(
                        `Cannot delete "${menuCat.name}": the Sleep category is required for sleep tracking.`
                      );
                      setConfirmDeleteCatId(null);
                      return;
                    }
                    setConfirmDeleteCatId(menuCat.id);
                    setEditingCatId(null);
                    setDemotingCatId(null);
                  }}
                />
              </>
            )}

            {menuTag && (
              <>
                <MenuItem
                  icon={<ArrowUp size={13} />}
                  label="Move Up"
                  disabled={menuTagVisibleIdx <= 0 || Boolean(searchQuery)}
                  onClick={() => {
                    reorderTag(menuTag.id, -1);
                    setOpenMenu(null);
                  }}
                />
                <MenuItem
                  icon={<ArrowDown size={13} />}
                  label="Move Down"
                  disabled={
                    menuTagVisibleIdx < 0 ||
                    menuTagVisibleIdx >= visibleTags.length - 1 ||
                    Boolean(searchQuery)
                  }
                  onClick={() => {
                    reorderTag(menuTag.id, 1);
                    setOpenMenu(null);
                  }}
                />
                <div className="my-1 border-t border-slate-800/80" />
                <MenuItem
                  icon={<FolderInput size={13} />}
                  label="Move to Category..."
                  onClick={() => {
                    setOpenMenu(null);
                    setMovingTagId(movingTagId === menuTag.id ? null : menuTag.id);
                    setEditingTagId(null);
                    setConfirmDeleteTagId(null);
                  }}
                />
                <MenuItem
                  icon={<Layers size={13} />}
                  label="Promote to Category"
                  onClick={() => {
                    setOpenMenu(null);
                    promoteTag(menuTag);
                  }}
                />
                <MenuItem
                  icon={menuTag.archived ? <RotateCcw size={13} /> : <Archive size={13} />}
                  label={menuTag.archived ? 'Restore' : 'Archive'}
                  onClick={() => {
                    setOpenMenu(null);
                    toggleTagArchive(menuTag.id);
                  }}
                />
                <div className="my-1 border-t border-slate-800/80" />
                <MenuItem
                  icon={<Trash2 size={13} />}
                  label="Delete Tag"
                  danger
                  onClick={() => {
                    setOpenMenu(null);
                    setConfirmDeleteTagId(menuTag.id);
                    setEditingTagId(null);
                    setMovingTagId(null);
                  }}
                />
              </>
            )}
          </div>
        </PopoverPortal>
      )}
    </div>,
    document.body
  );
};
