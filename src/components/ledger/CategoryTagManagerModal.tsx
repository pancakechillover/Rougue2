import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, ArrowUp, ArrowDown, Tag as TagIcon, Layers, Check } from 'lucide-react';
import type { LedgerCategory, Tag, TagColor } from '../../types';
import { TAG_COLORS, TAG_COLOR_STYLES, generateTagId } from '../../lib/tags';
import { generateLedgerId } from '../../lib/ledgerUtils';
import { PopoverPortal } from '../common/PopoverPortal';
import { cn } from '../../lib/utils';

interface CategoryTagManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: LedgerCategory[];
  tags: Tag[];
  onSave: (nextCategories: LedgerCategory[], nextTags: Tag[]) => void;
}

export const CategoryTagManagerModal: React.FC<CategoryTagManagerModalProps> = ({
  isOpen,
  onClose,
  categories,
  tags,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<'categories' | 'tags'>('categories');
  const [draftCats, setDraftCats] = useState<LedgerCategory[]>(() =>
    [...categories].sort((a, b) => a.order - b.order)
  );
  const [draftTags, setDraftTags] = useState<Tag[]>(() => [...tags]);

  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState<TagColor>('indigo');

  const [newTagName, setNewTagName] = useState('');
  const [newTagCatId, setNewTagCatId] = useState<string>(categories[0]?.id || '');
  const [newTagKeywords, setNewTagKeywords] = useState('');

  // Custom Popover anchors instead of native <select>
  const [colorPickerCat, setColorPickerCat] = useState<{ catId: string; anchor: HTMLElement } | null>(null);
  const [tagCatPicker, setTagCatPicker] = useState<{ tagId: string; anchor: HTMLElement } | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    setDraftCats([...categories].sort((a, b) => a.order - b.order));
    setDraftTags([...tags]);
    setNewTagCatId(categories[0]?.id || '');
    setColorPickerCat(null);
    setTagCatPicker(null);
  }, [isOpen, categories, tags]);

  if (!isOpen) return null;

  const handleAddCategory = () => {
    const name = newCatName.trim();
    if (!name) return;
    const next: LedgerCategory = {
      id: generateLedgerId('cat'),
      name,
      color: newCatColor,
      order: draftCats.length,
    };
    setDraftCats([...draftCats, next]);
    setNewCatName('');
  };

  const handleMoveCategory = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftCats.length) return;
    const copy = [...draftCats];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setDraftCats(copy.map((c, i) => ({ ...c, order: i })));
  };

  const handleDeleteCategory = (catId: string) => {
    setDraftCats(draftCats.filter((c) => c.id !== catId).map((c, i) => ({ ...c, order: i })));
    setDraftTags(draftTags.map((t) => (t.categoryId === catId ? { ...t, categoryId: undefined } : t)));
  };

  const handleAddTag = () => {
    const name = newTagName.trim();
    if (!name) return;
    const parentCat = draftCats.find((c) => c.id === newTagCatId);
    const kws = newTagKeywords
      .split(/[,，]/)
      .map((k) => k.trim())
      .filter(Boolean);
    const next: Tag = {
      id: generateTagId(),
      name,
      color: parentCat?.color || 'sky',
      categoryId: newTagCatId || undefined,
      keywords: kws.length > 0 ? kws : undefined,
    };
    setDraftTags([...draftTags, next]);
    setNewTagName('');
    setNewTagKeywords('');
  };

  const handleSaveAll = () => {
    onSave(
      draftCats.map((c, i) => ({ ...c, order: i })),
      draftTags
    );
    onClose();
  };

  const editingTagObj = tagCatPicker
    ? draftTags.find((t) => t.id === tagCatPicker.tagId) || null
    : null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-100 truncate">Categories & Tags</h2>
            <p className="text-xs text-slate-400">
              Customize categories freely and link tags to categories for two-way auto-fill.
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

        {/* Tabs */}
        <div className="flex gap-2 px-5 pt-3 border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer',
              activeTab === 'categories'
                ? 'border-indigo-500 ld-indigo'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            )}
          >
            <Layers size={14} />
            Categories ({draftCats.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tags')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer',
              activeTab === 'tags'
                ? 'border-indigo-500 ld-indigo'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            )}
          >
            <TagIcon size={14} />
            Linked Tags ({draftTags.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {activeTab === 'categories' ? (
            <>
              <div className="space-y-2">
                {draftCats.map((cat, idx) => {
                  const style = TAG_COLOR_STYLES[cat.color] || TAG_COLOR_STYLES.indigo;
                  const childCount = draftTags.filter((t) => t.categoryId === cat.id).length;
                  return (
                    <div
                      key={cat.id}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-2xl bg-slate-950/50 border border-slate-800"
                    >
                      <button
                        type="button"
                        onClick={(e) =>
                          setColorPickerCat(
                            colorPickerCat?.catId === cat.id
                              ? null
                              : { catId: cat.id, anchor: e.currentTarget }
                          )
                        }
                        className={cn(
                          'w-7 h-7 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-105',
                          style.bg,
                          style.border
                        )}
                        title="Pick color"
                      >
                        <span className={cn('w-3 h-3 rounded-full', style.dot)} />
                      </button>

                      <input
                        type="text"
                        value={cat.name}
                        onChange={(e) =>
                          setDraftCats(
                            draftCats.map((c) => (c.id === cat.id ? { ...c, name: e.target.value } : c))
                          )
                        }
                        className="flex-1 min-w-[110px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-100 focus:outline-none focus:border-indigo-500"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setDraftCats(
                            draftCats.map((c) =>
                              c.id === cat.id
                                ? { ...c, countsAsProductive: !c.countsAsProductive, isSleep: false }
                                : c
                            )
                          )
                        }
                        className={cn(
                          'px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer',
                          cat.countsAsProductive
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-100'
                        )}
                        title="Count toward Productive share KPI"
                      >
                        Productive
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setDraftCats(
                            draftCats.map((c) =>
                              c.id === cat.id
                                ? { ...c, isSleep: !c.isSleep, countsAsProductive: false }
                                : c
                            )
                          )
                        }
                        className={cn(
                          'px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer',
                          cat.isSleep
                            ? 'bg-sky-600 border-sky-500 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-100'
                        )}
                        title="Exclude from Awake Time denominator"
                      >
                        Sleep
                      </button>

                      <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap tabular-nums">
                        {childCount} tags
                      </span>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveCategory(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                          aria-label="Move up"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveCategory(idx, 1)}
                          disabled={idx === draftCats.length - 1}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                          aria-label="Move down"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.id)}
                          disabled={draftCats.length <= 1}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 disabled:opacity-30 cursor-pointer"
                          aria-label="Delete category"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add Category Row with Swatch Dots */}
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
                    placeholder="New category name..."
                    className="flex-1 min-w-[140px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus size={14} />
                    Add Category
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                    Color:
                  </span>
                  {TAG_COLORS.map((col) => {
                    const s = TAG_COLOR_STYLES[col];
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setNewCatColor(col)}
                        className={cn(
                          'w-5 h-5 rounded-full flex items-center justify-center border transition-transform cursor-pointer',
                          s.bg,
                          s.border,
                          newCatColor === col ? 'scale-110 ring-2 ring-indigo-500' : 'opacity-70 hover:opacity-100'
                        )}
                        title={s.label}
                      >
                        <span className={cn('w-2.5 h-2.5 rounded-full', s.dot)} />
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                {draftTags.map((tag) => {
                  const style = TAG_COLOR_STYLES[tag.color] || TAG_COLOR_STYLES.sky;
                  const parentCat = draftCats.find((c) => c.id === tag.categoryId);
                  const catSt = parentCat ? TAG_COLOR_STYLES[parentCat.color] : null;
                  return (
                    <div
                      key={tag.id}
                      className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-slate-950/50 border border-slate-800"
                    >
                      <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', style.dot)} />
                      <input
                        type="text"
                        value={tag.name}
                        onChange={(e) =>
                          setDraftTags(
                            draftTags.map((t) => (t.id === tag.id ? { ...t, name: e.target.value } : t))
                          )
                        }
                        className="w-32 sm:w-36 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-100 focus:outline-none focus:border-indigo-500"
                      />

                      <button
                        type="button"
                        onClick={(e) =>
                          setTagCatPicker(
                            tagCatPicker?.tagId === tag.id
                              ? null
                              : { tagId: tag.id, anchor: e.currentTarget }
                          )
                        }
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer',
                          catSt
                            ? cn(catSt.bg, catSt.border, catSt.text)
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        )}
                      >
                        <span className={cn('w-1.5 h-1.5 rounded-full', catSt ? catSt.dot : 'bg-slate-500')} />
                        <span>{parentCat ? parentCat.name : 'No Category'}</span>
                      </button>

                      <input
                        type="text"
                        value={(tag.keywords || []).join(', ')}
                        onChange={(e) => {
                          const kws = e.target.value
                            .split(/[,，]/)
                            .map((k) => k.trim())
                            .filter(Boolean);
                          setDraftTags(
                            draftTags.map((t) =>
                              t.id === tag.id ? { ...t, keywords: kws.length ? kws : undefined } : t
                            )
                          );
                        }}
                        placeholder="Auto-match keywords (comma separated)"
                        className="flex-1 min-w-[140px] bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setDraftTags(draftTags.filter((t) => t.id !== tag.id))}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 shrink-0 cursor-pointer"
                        aria-label="Delete tag"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Add Tag Row */}
              <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                    placeholder="New tag name..."
                    className="w-36 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={newTagKeywords}
                    onChange={(e) => setNewTagKeywords(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                    placeholder="Keywords (optional)"
                    className="flex-1 min-w-[130px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus size={14} />
                    Add Tag
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                    Parent:
                  </span>
                  {draftCats.map((c) => {
                    const st = TAG_COLOR_STYLES[c.color];
                    const isSel = newTagCatId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewTagCatId(isSel ? '' : c.id)}
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border cursor-pointer',
                          isSel
                            ? st.activeBg
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        )}
                      >
                        <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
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
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Check size={14} />
            Save Changes
          </button>
        </div>
      </div>

      {/* Category Color Swatch Popover */}
      {colorPickerCat && (
        <PopoverPortal
          anchorElement={colorPickerCat.anchor}
          onRequestClose={() => setColorPickerCat(null)}
          preferPlacement="below"
          showArrow={false}
          zIndexClassName="z-[150]"
        >
          <div className="p-2.5 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex items-center gap-1.5">
            {TAG_COLORS.map((col) => {
              const s = TAG_COLOR_STYLES[col];
              const cur = draftCats.find((c) => c.id === colorPickerCat.catId)?.color === col;
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    setDraftCats(
                      draftCats.map((c) => (c.id === colorPickerCat.catId ? { ...c, color: col } : c))
                    );
                    setColorPickerCat(null);
                  }}
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center border cursor-pointer transition-transform',
                    s.bg,
                    s.border,
                    cur ? 'scale-110 ring-2 ring-indigo-500' : 'hover:scale-105'
                  )}
                  title={s.label}
                >
                  <span className={cn('w-3 h-3 rounded-full', s.dot)} />
                </button>
              );
            })}
          </div>
        </PopoverPortal>
      )}

      {/* Tag Parent Category Popover */}
      {tagCatPicker && editingTagObj && (
        <PopoverPortal
          anchorElement={tagCatPicker.anchor}
          onRequestClose={() => setTagCatPicker(null)}
          preferPlacement="below"
          showArrow={false}
          zIndexClassName="z-[150]"
        >
          <div className="w-52 p-2 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl space-y-1">
            <button
              type="button"
              onClick={() => {
                setDraftTags(
                  draftTags.map((t) =>
                    t.id === editingTagObj.id ? { ...t, categoryId: undefined } : t
                  )
                );
                setTagCatPicker(null);
              }}
              className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              No Category
            </button>
            {draftCats.map((c) => {
              const st = TAG_COLOR_STYLES[c.color];
              const isSel = editingTagObj.categoryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setDraftTags(
                      draftTags.map((t) =>
                        t.id === editingTagObj.id
                          ? { ...t, categoryId: c.id, color: c.color }
                          : t
                      )
                    );
                    setTagCatPicker(null);
                  }}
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
