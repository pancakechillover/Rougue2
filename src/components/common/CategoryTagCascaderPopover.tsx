import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Plus,
  Search,
  Tag as TagIcon,
  X,
} from 'lucide-react';
import type { LedgerCategory, Tag, TagColor } from '../../types';
import { TAG_COLORS, TAG_COLOR_STYLES } from '../../lib/tags';
import { resolveCategoryFromTag } from '../../lib/ledgerUtils';
import { PopoverPortal } from './PopoverPortal';
import { cn } from '../../lib/utils';

export interface CategoryTagCascaderPanelProps {
  categories: LedgerCategory[];
  tags: Tag[];
  selectedCategoryId: string | null;
  selectedTagId?: string;
  /** Category column to open first when nothing is selected (e.g. the inherited category). */
  initialCategoryId?: string | null;
  onSelect: (next: { categoryId: string | null; tagId?: string }) => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null;
  /** Optional callback fired after committing a leaf selection (Tag / None / Category only / Create). */
  onDone?: () => void;
  /** Render compactly inline inside another popover (e.g. narrow Quick Timer) without floating shadow. */
  embedded?: boolean;
}

export const CategoryTagCascaderPanel: React.FC<CategoryTagCascaderPanelProps> = ({
  categories,
  tags,
  selectedCategoryId,
  selectedTagId,
  initialCategoryId,
  onSelect,
  onCreateTag,
  onDone,
  embedded = false,
}) => {
  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [categories]
  );
  const activeTags = useMemo(() => tags.filter((t) => !t.archived), [tags]);
  const selectedTag = useMemo(
    () => (selectedTagId ? activeTags.find((t) => t.id === selectedTagId) || null : null),
    [activeTags, selectedTagId]
  );

  const [activeCatPanelId, setActiveCatPanelId] = useState<string | null>(
    () =>
      initialCategoryId ||
      selectedCategoryId ||
      selectedTag?.categoryId ||
      (selectedTag ? '__unlinked__' : activeCategories[0]?.id ?? null)
  );
  const [tagSearch, setTagSearch] = useState('');
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<TagColor>('sky');

  const unlinkedTags = useMemo(() => activeTags.filter((t) => !t.categoryId), [activeTags]);

  const tagCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    activeTags.forEach((t) => {
      if (t.categoryId) {
        counts.set(t.categoryId, (counts.get(t.categoryId) || 0) + 1);
      }
    });
    return counts;
  }, [activeTags]);

  const normalizedTagSearch = tagSearch.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    if (!normalizedTagSearch) return activeCategories;
    return activeCategories.filter(
      (c) =>
        c.name.toLowerCase().includes(normalizedTagSearch) ||
        activeTags.some(
          (t) => t.categoryId === c.id && t.name.toLowerCase().includes(normalizedTagSearch)
        )
    );
  }, [activeCategories, activeTags, normalizedTagSearch]);

  const resolvedPanelCatId = useMemo(() => {
    if (activeCatPanelId === '__unlinked__' && unlinkedTags.length > 0) {
      return '__unlinked__';
    }
    if (activeCatPanelId && filteredCategories.some((c) => c.id === activeCatPanelId)) {
      return activeCatPanelId;
    }
    if (filteredCategories.length > 0) {
      return filteredCategories[0].id;
    }
    if (unlinkedTags.length > 0) {
      return '__unlinked__';
    }
    return null;
  }, [activeCatPanelId, filteredCategories, unlinkedTags.length]);

  const panelCategoryObj = useMemo(
    () =>
      resolvedPanelCatId && resolvedPanelCatId !== '__unlinked__'
        ? activeCategories.find((c) => c.id === resolvedPanelCatId) || null
        : null,
    [resolvedPanelCatId, activeCategories]
  );

  const rightPanelTags = useMemo(() => {
    if (normalizedTagSearch) {
      const inPanel = activeTags.filter((t) => {
        const matchesPanel =
          resolvedPanelCatId === '__unlinked__'
            ? !t.categoryId
            : !resolvedPanelCatId || t.categoryId === resolvedPanelCatId;
        return matchesPanel && t.name.toLowerCase().includes(normalizedTagSearch);
      });
      if (inPanel.length > 0) return inPanel;
      return activeTags.filter((t) => t.name.toLowerCase().includes(normalizedTagSearch));
    }
    if (resolvedPanelCatId === '__unlinked__') {
      return unlinkedTags;
    }
    if (resolvedPanelCatId) {
      return activeTags.filter((t) => t.categoryId === resolvedPanelCatId);
    }
    return activeTags;
  }, [activeTags, unlinkedTags, resolvedPanelCatId, normalizedTagSearch]);

  const handlePickCategory = (categoryId: string | null) => {
    const curTag = selectedTagId ? activeTags.find((t) => t.id === selectedTagId) : undefined;
    const shouldClearTag = curTag?.categoryId && categoryId && curTag.categoryId !== categoryId;
    onSelect({
      categoryId,
      tagId: shouldClearTag ? undefined : selectedTagId,
    });
  };

  const handlePickTag = (tagId: string | undefined, explicitCategoryId?: string | null) => {
    const linkedCat = resolveCategoryFromTag(
      tagId,
      activeTags,
      explicitCategoryId !== undefined ? explicitCategoryId : selectedCategoryId
    );
    onSelect({ categoryId: linkedCat, tagId });
    onDone?.();
  };

  const handleConfirmCreateTag = () => {
    const trimmed = newTagName.trim();
    if (!trimmed || !onCreateTag) return;
    const targetCatId = panelCategoryObj?.id || undefined;
    const created = onCreateTag(trimmed, newTagColor, targetCatId);
    if (created) {
      onSelect({
        tagId: created.id,
        categoryId: created.categoryId ?? targetCatId ?? selectedCategoryId,
      });
    }
    setIsCreatingTag(false);
    setNewTagName('');
    onDone?.();
  };

  return (
    <div
      className={cn(
        embedded
          ? 'w-full rounded-xl bg-slate-950/60 border border-slate-800 p-2 space-y-2 overflow-hidden'
          : 'w-[388px] max-w-[calc(100vw-24px)] rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3 space-y-2.5 overflow-hidden'
      )}
    >
      {/* Top Search + Clear Row */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/70 border border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
          <Search size={12.5} className="ld-indigo shrink-0" />
          <input
            type="text"
            value={tagSearch}
            onChange={(e) => setTagSearch(e.target.value)}
            placeholder="Find category or tag..."
            className="w-full min-w-0 bg-transparent text-xs font-medium text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
            autoFocus={!embedded}
          />
          {tagSearch && (
            <button
              type="button"
              onClick={() => setTagSearch('')}
              className="text-slate-400 hover:text-slate-100 cursor-pointer shrink-0"
              aria-label="Clear search"
            >
              <X size={12} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            onSelect({ categoryId: null, tagId: undefined });
            onDone?.();
          }}
          className={cn(
            'px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer shrink-0',
            !selectedCategoryId && !selectedTagId
              ? 'bg-indigo-600 text-white'
              : 'bg-indigo-500/12 ld-indigo hover:bg-indigo-500/20'
          )}
        >
          None
        </button>
      </div>

      {/* Cascading Two-Column Body: Left = Category, Right = Tags */}
      <div
        className={cn(
          'grid grid-rows-[minmax(0,1fr)] gap-0 border-t border-slate-800/80 pt-2 overflow-hidden',
          embedded
            ? 'grid-cols-[114px_minmax(0,1fr)] h-[196px]'
            : 'grid-cols-[148px_minmax(0,1fr)] h-[248px]'
        )}
      >
        {/* Column 1: Categories */}
        <div
          className={cn(
            'flex flex-col min-h-0 h-full border-r border-slate-800/80 overflow-hidden',
            embedded ? 'pr-1.5' : 'pr-2'
          )}
        >
          <div className="px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
            Category
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-0.5 pr-0.5">
            {filteredCategories.map((c) => {
              const st = TAG_COLOR_STYLES[c.color];
              const isPanelOpen = resolvedPanelCatId === c.id;
              const isBoundCat = selectedCategoryId === c.id;
              const tagCount = tagCountByCategory.get(c.id) || 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveCatPanelId(c.id);
                    setIsCreatingTag(false);
                    handlePickCategory(c.id);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-1 px-1.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer',
                    isPanelOpen
                      ? 'bg-indigo-500/15 text-slate-100'
                      : 'hover:bg-slate-800/65 text-slate-200'
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className={cn('w-2 h-2 rounded-full shrink-0', st.dot)} />
                    <span
                      className={cn(
                        'text-xs truncate leading-[1.35]',
                        isPanelOpen || isBoundCat ? 'font-bold text-slate-100' : 'font-medium'
                      )}
                    >
                      {c.name}
                    </span>
                  </span>
                  <span className="flex items-center gap-0.5 shrink-0">
                    {isBoundCat && !isPanelOpen && (
                      <Check size={10.5} className="ld-indigo" strokeWidth={3} />
                    )}
                    {!embedded && tagCount > 0 && (
                      <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                        {tagCount}
                      </span>
                    )}
                    <ChevronRight
                      size={11.5}
                      className={cn(
                        'transition-colors',
                        isPanelOpen ? 'ld-indigo' : 'text-slate-600'
                      )}
                    />
                  </span>
                </button>
              );
            })}

            {unlinkedTags.length > 0 &&
              (!normalizedTagSearch ||
                unlinkedTags.some((t) =>
                  t.name.toLowerCase().includes(normalizedTagSearch)
                )) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCatPanelId('__unlinked__');
                    setIsCreatingTag(false);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-1 px-1.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer mt-1 border-t border-slate-800/60 pt-2',
                    resolvedPanelCatId === '__unlinked__'
                      ? 'bg-indigo-500/15 text-slate-100'
                      : 'hover:bg-slate-800/65 text-slate-400'
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-slate-500 shrink-0" />
                    <span
                      className={cn(
                        'text-xs truncate leading-[1.35]',
                        resolvedPanelCatId === '__unlinked__'
                          ? 'font-bold text-slate-100'
                          : 'font-medium'
                      )}
                    >
                      Other
                    </span>
                  </span>
                  <span className="flex items-center gap-0.5 shrink-0">
                    {!embedded && (
                      <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                        {unlinkedTags.length}
                      </span>
                    )}
                    <ChevronRight
                      size={11.5}
                      className={cn(
                        resolvedPanelCatId === '__unlinked__' ? 'ld-indigo' : 'text-slate-600'
                      )}
                    />
                  </span>
                </button>
              )}

            {filteredCategories.length === 0 && unlinkedTags.length === 0 && (
              <div className="py-4 px-2 text-center text-[11px] text-slate-500">
                No categories
              </div>
            )}
          </div>
        </div>

        {/* Column 2: Tags inside active Category */}
        <div
          className={cn(
            'flex flex-col min-w-0 min-h-0 h-full overflow-hidden',
            embedded ? 'pl-2' : 'pl-2.5'
          )}
        >
          <div className="flex items-center justify-between gap-1.5 px-1 pb-1 shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
              {panelCategoryObj
                ? `${panelCategoryObj.name} · Tag`
                : resolvedPanelCatId === '__unlinked__'
                ? 'Other · Tag'
                : 'Tag'}
            </span>
            {panelCategoryObj && (
              <button
                type="button"
                onClick={() => {
                  onSelect({ categoryId: panelCategoryObj.id, tagId: undefined });
                  onDone?.();
                }}
                className={cn(
                  'text-[10px] font-bold px-1.5 py-0.5 rounded transition-colors cursor-pointer shrink-0',
                  selectedCategoryId === panelCategoryObj.id && !selectedTagId
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
                )}
                title={`Use ${panelCategoryObj.name} without a specific tag`}
              >
                {embedded ? 'Cat only' : 'Category only'}
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-0.5 pr-0.5">
            {rightPanelTags.map((t) => {
              const st = TAG_COLOR_STYLES[t.color];
              const isSel = selectedTagId === t.id;
              const showCatHint =
                normalizedTagSearch &&
                t.categoryId &&
                t.categoryId !== resolvedPanelCatId;
              const hintCat = showCatHint
                ? activeCategories.find((c) => c.id === t.categoryId)
                : null;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (isSel) {
                      onSelect({ categoryId: selectedCategoryId, tagId: undefined });
                    } else {
                      handlePickTag(
                        t.id,
                        t.categoryId ?? (panelCategoryObj ? panelCategoryObj.id : null)
                      );
                    }
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-1.5 px-1.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer',
                    isSel
                      ? 'bg-indigo-500/15 text-slate-100'
                      : 'hover:bg-slate-800/65 text-slate-100'
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={cn(
                        'w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors',
                        isSel
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'border-slate-600/80 bg-transparent'
                      )}
                    >
                      {isSel && <Check size={9.5} strokeWidth={3} />}
                    </span>
                    <TagIcon
                      size={12.5}
                      style={{ color: st.hex, fill: st.hex }}
                      className="shrink-0"
                    />
                    <span
                      className={cn(
                        'text-xs truncate leading-[1.35] text-slate-100',
                        isSel ? 'font-bold' : 'font-medium'
                      )}
                    >
                      {t.name}
                    </span>
                  </span>
                  {hintCat && (
                    <span className="text-[10px] font-medium text-slate-500 shrink-0 truncate max-w-[56px]">
                      {hintCat.name}
                    </span>
                  )}
                </button>
              );
            })}

            {rightPanelTags.length === 0 && (
              <div className="py-5 px-2 text-center text-[11px] text-slate-500">
                {normalizedTagSearch
                  ? 'No matching tags'
                  : panelCategoryObj
                  ? `No tags in ${panelCategoryObj.name}`
                  : 'No tags yet'}
              </div>
            )}
          </div>

          {/* Inline + Create Tag scoped to the selected Category */}
          {onCreateTag && (
            <div className="pt-1.5 mt-1 border-t border-slate-800/80 shrink-0">
              {!isCreatingTag ? (
                <button
                  type="button"
                  onClick={() => {
                    setNewTagName(tagSearch.trim());
                    if (panelCategoryObj) {
                      setNewTagColor(panelCategoryObj.color);
                    }
                    setIsCreatingTag(true);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-700/80 hover:border-indigo-500/60 bg-slate-950/40 hover:bg-slate-800/70 text-[11px] font-bold text-slate-100 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus size={11.5} strokeWidth={2.5} className="shrink-0" />
                  <span className="truncate">
                    {tagSearch.trim()
                      ? `Create "${tagSearch.trim()}"`
                      : embedded
                      ? 'New tag'
                      : panelCategoryObj
                      ? `New ${panelCategoryObj.name} tag`
                      : 'Create tag'}
                  </span>
                </button>
              ) : (
                <div className="space-y-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800">
                  <input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmCreateTag();
                      if (e.key === 'Escape') setIsCreatingTag(false);
                    }}
                    placeholder="New tag name..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 theme-caret"
                    autoFocus
                  />
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {TAG_COLORS.map((col) => {
                      const s = TAG_COLOR_STYLES[col];
                      return (
                        <button
                          key={col}
                          type="button"
                          onClick={() => setNewTagColor(col)}
                          style={{ backgroundColor: s.hex }}
                          className={cn(
                            'w-3.5 h-3.5 rounded-full transition-transform cursor-pointer',
                            newTagColor === col
                              ? 'scale-115 ring-2 ring-offset-1 ring-offset-slate-900 ring-indigo-500'
                              : 'opacity-75 hover:opacity-100'
                          )}
                          aria-label={s.label}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] text-slate-500 truncate">
                      {panelCategoryObj ? `In ${panelCategoryObj.name}` : 'Unlinked'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsCreatingTag(false)}
                        className="px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-400 hover:text-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!newTagName.trim()}
                        onClick={handleConfirmCreateTag}
                        className="px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Create
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface CategoryTagCascaderPopoverProps {
  anchorElement: HTMLElement | null;
  categories: LedgerCategory[];
  tags: Tag[];
  selectedCategoryId: string | null;
  selectedTagId?: string;
  initialCategoryId?: string | null;
  onSelect: (next: { categoryId: string | null; tagId?: string }) => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null;
  onRequestClose: () => void;
  preferPlacement?: 'below' | 'above';
  zIndexClassName?: string;
}

export const CategoryTagCascaderPopover: React.FC<CategoryTagCascaderPopoverProps> = ({
  anchorElement,
  categories,
  tags,
  selectedCategoryId,
  selectedTagId,
  initialCategoryId,
  onSelect,
  onCreateTag,
  onRequestClose,
  preferPlacement = 'below',
  zIndexClassName,
}) => {
  return (
    <PopoverPortal
      anchorElement={anchorElement}
      onRequestClose={onRequestClose}
      preferPlacement={preferPlacement}
      zIndexClassName={zIndexClassName}
      showArrow={false}
    >
      <CategoryTagCascaderPanel
        categories={categories}
        tags={tags}
        selectedCategoryId={selectedCategoryId}
        selectedTagId={selectedTagId}
        initialCategoryId={initialCategoryId}
        onSelect={onSelect}
        onCreateTag={onCreateTag}
        onDone={onRequestClose}
      />
    </PopoverPortal>
  );
};
