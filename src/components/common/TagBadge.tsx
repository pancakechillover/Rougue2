import React, { useState } from 'react';
import { Tag as TagIcon, Plus, X } from 'lucide-react';
import { Tag, TagColor } from '../../types';
import { TAG_COLORS, TAG_COLOR_STYLES } from '../../lib/tags';
import { cn } from '../../lib/utils';

interface TagBadgeProps {
  tag: Tag;
  size?: 'xs' | 'sm';
  isInherited?: boolean;
  inherited?: boolean;
  onRemove?: (e: React.MouseEvent) => void;
  onClick?: (e: React.MouseEvent) => void;
  active?: boolean;
  selected?: boolean;
  className?: string;
}

export const TagBadge: React.FC<TagBadgeProps> = ({
  tag,
  size = 'xs',
  isInherited,
  inherited,
  onRemove,
  onClick,
  active,
  selected,
  className,
}) => {
  const style = TAG_COLOR_STYLES[tag.color] || TAG_COLOR_STYLES.indigo;
  const effectiveInherited = isInherited ?? inherited ?? false;
  const isActive = active ?? selected ?? false;

  return (
    <span
      onClick={onClick}
      title={effectiveInherited ? `#${tag.name} (Inherited from parent)` : `#${tag.name}`}
      className={cn(
        'inline-flex items-center gap-1 border font-bold leading-none transition-all shrink-0 select-none',
        size === 'xs' ? 'h-5 px-1.5 rounded text-[10px]' : 'h-[26px] px-2.5 rounded-lg text-xs',
        isActive ? style.activeBg : cn(style.bg, style.text, style.border),
        effectiveInherited && 'opacity-75 border-dashed',
        onClick && 'cursor-pointer hover:opacity-90',
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', style.dot)} />
      <span className="inline-block max-w-[120px] truncate leading-normal align-middle px-0.5">
        {tag.name}
      </span>
      {effectiveInherited && (
        <span className="text-[8px] uppercase opacity-70 font-mono ml-0.5 leading-none">↑</span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(e);
          }}
          className="ml-0.5 p-0.5 rounded hover:bg-black/20 text-current opacity-70 hover:opacity-100 transition-opacity"
          title="Remove tag"
        >
          <X size={10} />
        </button>
      )}
    </span>
  );
};

interface TagPickerProps {
  tags?: Tag[];
  allTags?: Tag[];
  selectedTagIds?: string[];
  inheritedTagIds?: string[];
  onChange: (nextTagIds: string[]) => void;
  onCreateTag?: (name: string, color: TagColor) => Tag | void;
  onOpenManageModal?: () => void;
  label?: string;
  compact?: boolean;
  /**
   * One tag at a time. Picking a tag replaces the previous choice instead of
   * adding to it, and picking the current one clears it.
   *
   * Tag Breakdown credits a session's full duration to every tag it carries, so
   * a session with three tags counted three times: the card's own total and the
   * donut could never agree, and each tag's share was divided by the inflated
   * sum. One session, one tag keeps them honest.
   */
  single?: boolean;
}

export const TagPicker: React.FC<TagPickerProps> = ({
  tags,
  allTags,
  selectedTagIds = [],
  inheritedTagIds = [],
  onChange,
  onCreateTag,
  onOpenManageModal,
  label = 'Tags',
  compact = false,
  single = false,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<TagColor>(TAG_COLORS[0]);

  const rawTags = Array.isArray(tags) ? tags : Array.isArray(allTags) ? allTags : [];
  const resolvedTags = rawTags.filter(
    (t): t is Tag => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')
  );
  const safeSelectedIds = Array.isArray(selectedTagIds) ? selectedTagIds.filter((id): id is string => typeof id === 'string') : [];
  const safeInheritedIds = Array.isArray(inheritedTagIds) ? inheritedTagIds.filter((id): id is string => typeof id === 'string') : [];
  const effectiveSelectedIds = single ? safeSelectedIds.slice(0, 1) : safeSelectedIds;

  const activeTags = resolvedTags.filter(
    (t) => !t.archived || effectiveSelectedIds.includes(t.id) || safeInheritedIds.includes(t.id)
  );

  // A leaf/task carries at most one own tag, and its own tag overrides any
  // inherited one. Picking the inherited tag explicitly pins it as own;
  // picking it again clears the override back to inheriting.
  const toggleTag = (tagId: string) => {
    if (single) {
      onChange(effectiveSelectedIds[0] === tagId ? [] : [tagId]);
      return;
    }
    if (safeSelectedIds.includes(tagId)) {
      onChange(safeSelectedIds.filter((id) => id !== tagId));
    } else {
      onChange([...safeSelectedIds, tagId]);
    }
  };

  const handleQuickCreate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newName.trim().replace(/^#+/, '').trim();
    if (!trimmed) return;

    const existing = resolvedTags.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!effectiveSelectedIds.includes(existing.id)) {
        onChange(single ? [existing.id] : [...safeSelectedIds, existing.id]);
      }
      setNewName('');
      setIsAdding(false);
      return;
    }

    if (onCreateTag) {
      const created = onCreateTag(trimmed, newColor);
      if (created && typeof created === 'object' && created.id) {
        onChange(single ? [created.id] : [...safeSelectedIds, created.id]);
      }
      setNewName('');
      setNewColor(TAG_COLORS[(resolvedTags.length + 1) % TAG_COLORS.length]);
      setIsAdding(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <TagIcon size={12} className="text-indigo-400 shrink-0" />
          <span>{label}</span>
        </label>
        <div className="flex items-center gap-2">
          {onCreateTag && !isAdding && (
            <button
              type="button"
              onClick={() => {
                setNewColor(TAG_COLORS[resolvedTags.length % TAG_COLORS.length]);
                setIsAdding(true);
              }}
              className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors"
            >
              <Plus size={12} />
              <span>New Tag</span>
            </button>
          )}
          {onOpenManageModal && (
            <button
              type="button"
              onClick={onOpenManageModal}
              className="text-[11px] font-bold text-slate-400 hover:text-white transition-colors"
            >
              Manage
            </button>
          )}
        </div>
      </div>

      {/* Quick Create Bar */}
      {isAdding && (
        <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickCreate();
                } else if (e.key === 'Escape') {
                  setIsAdding(false);
                }
              }}
              placeholder="Tag name (e.g. Math, Coding)..."
              autoFocus
              className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={() => handleQuickCreate()}
              disabled={!newName.trim()}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg text-xs font-bold transition-all shrink-0"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg"
            >
              <X size={14} />
            </button>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Color:</span>
            {TAG_COLORS.map((c) => {
              const s = TAG_COLOR_STYLES[c];
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  className={cn(
                    'w-5 h-5 rounded-full flex items-center justify-center border transition-transform',
                    s.bg,
                    s.border,
                    newColor === c ? 'scale-110 ring-2 ring-white/60' : 'opacity-70 hover:opacity-100'
                  )}
                  title={s.label}
                >
                  <span className={cn('w-2.5 h-2.5 rounded-full', s.dot)} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selectable Tag Chips */}
      {activeTags.length === 0 ? (
        <div className={cn(
          'text-xs text-slate-500 italic pr-1 py-2 px-3 rounded-xl border border-dashed border-slate-800 bg-slate-900/30',
          compact && 'py-1.5'
        )}>
          No tags created yet. Click "New Tag" to create one.
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {activeTags.map((tag) => {
            const isSelected = effectiveSelectedIds.includes(tag.id);
            const isInherited = !effectiveSelectedIds.length && !isSelected && safeInheritedIds.includes(tag.id);
            const style = TAG_COLOR_STYLES[tag.color] || TAG_COLOR_STYLES.indigo;
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => toggleTag(tag.id)}
                title={
                  isInherited
                    ? "Inherited from parent — click to mirror as this task's own tag (or pick another to override)"
                    : isSelected && safeInheritedIds.includes(tag.id)
                      ? 'Own tag — click to clear and fall back to the inherited tag'
                      : undefined
                }
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1 min-h-[28px] rounded-lg border text-xs font-bold leading-normal transition-all select-none cursor-pointer',
                  isSelected
                    ? style.activeBg
                    : isInherited
                      ? cn(style.activeBg, 'border-dashed', 'opacity-80')
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                )}
              >
                <span className={cn('w-2 h-2 rounded-full shrink-0', style.dot)} />
                <span className="inline-block max-w-[130px] truncate leading-normal align-middle px-0.5 py-0.5">
                  {tag.name}
                </span>
                {isInherited && <span className="text-[8px] uppercase opacity-70 font-mono leading-none">↑</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
