import React, { useRef, useState } from 'react';
import { Tag as TagIcon, ChevronDown, X } from 'lucide-react';
import { Tag, TagColor, LedgerCategory } from '../../types';
import { TAG_COLOR_STYLES, buildTagNodes, type TagNode } from '../../lib/tags';
import { cn } from '../../lib/utils';
import { CategoryTagCascaderPopover } from './CategoryTagCascaderPopover';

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
  categories?: LedgerCategory[];
  selectedTagIds?: string[];
  inheritedTagIds?: string[];
  onChange: (nextTagIds: string[]) => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null | void;
  label?: string;
}

/**
 * Single-tag expedition selector shaped like the Tag Registry: level-1
 * Categories on the left, their level-2 Tags on the right. The task stores
 * one id, which is either a Category id (category-only) or a Tag id.
 */
export const TagPicker: React.FC<TagPickerProps> = ({
  tags = [],
  categories = [],
  selectedTagIds = [],
  inheritedTagIds = [],
  onChange,
  onCreateTag,
  label = 'Category & Tag',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);

  const nodes = React.useMemo(() => buildTagNodes(tags, categories), [tags, categories]);
  const ownId = Array.isArray(selectedTagIds)
    ? selectedTagIds.find((id): id is string => typeof id === 'string' && id.length > 0)
    : undefined;
  const inheritedId = Array.isArray(inheritedTagIds)
    ? inheritedTagIds.find((id): id is string => typeof id === 'string' && id.length > 0)
    : undefined;
  const ownNode = ownId ? nodes.find((n) => n.id === ownId) || null : null;
  const inheritedNode =
    !ownNode && inheritedId ? nodes.find((n) => n.id === inheritedId) || null : null;
  const activeNode = ownNode || inheritedNode;
  const activeStyle = activeNode
    ? TAG_COLOR_STYLES[activeNode.color] || TAG_COLOR_STYLES.indigo
    : null;

  const categoryOf = (node: TagNode | null): TagNode | null => {
    if (!node || node.isCategory || !node.categoryId) return null;
    return nodes.find((n) => n.id === node.categoryId && n.isCategory) || null;
  };

  const nodeLabel = (node: TagNode): string => {
    if (node.isCategory) return node.name;
    const cat = categoryOf(node);
    return cat ? `${cat.name} · ${node.name}` : node.name;
  };

  const selectedCategoryId = ownNode
    ? ownNode.isCategory
      ? ownNode.id
      : ownNode.categoryId ?? null
    : null;
  const selectedTagId = ownNode && !ownNode.isCategory ? ownNode.id : undefined;
  const initialCategoryId = inheritedNode
    ? inheritedNode.isCategory
      ? inheritedNode.id
      : inheritedNode.categoryId ?? '__unlinked__'
    : null;

  const handleSelect = ({ categoryId, tagId }: { categoryId: string | null; tagId?: string }) => {
    const nextId = tagId ?? categoryId ?? null;
    onChange(nextId ? [nextId] : []);
  };

  const handleCreateTag = onCreateTag
    ? (name: string, color: TagColor, categoryId?: string | null): Tag | null => {
        const created = onCreateTag(name, color, categoryId);
        return created && typeof created === 'object' ? created : null;
      }
    : undefined;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <TagIcon size={12} className="text-indigo-400 shrink-0" />
          <span>{label}</span>
        </label>
        {ownNode ? (
          <button
            type="button"
            onClick={() => onChange([])}
            title={
              inheritedId
                ? 'Clear own tag and fall back to the inherited tag'
                : 'Clear tag'
            }
            className="text-[10px] font-bold text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            Clear
          </button>
        ) : inheritedNode ? (
          <span
            className="text-[10px] text-slate-500 truncate max-w-[60%]"
            title={`Inherited from parent: ${nodeLabel(inheritedNode)}`}
          >
            Inherits: {nodeLabel(inheritedNode)}
          </span>
        ) : (
          <span className="text-[10px] text-slate-500">Optional</span>
        )}
      </div>
      <button
        ref={anchorRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={cn(
          'w-full h-[38px] flex items-center justify-between gap-2 px-3.5 rounded-xl border text-left text-xs transition-colors cursor-pointer',
          activeNode && activeStyle
            ? cn('font-semibold', activeStyle.bg, activeStyle.border, activeStyle.text)
            : 'bg-slate-800/90 border-slate-700 text-slate-400 hover:text-slate-200',
          !ownNode && inheritedNode && 'border-dashed opacity-85',
          isOpen && 'border-indigo-500/60'
        )}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span
            className={cn(
              'w-2 h-2 rounded-full shrink-0',
              activeStyle ? activeStyle.dot : 'bg-slate-600'
            )}
          />
          <span className="truncate">{activeNode ? nodeLabel(activeNode) : 'No tag'}</span>
          {!ownNode && inheritedNode && (
            <span className="text-[9px] uppercase font-mono opacity-70 shrink-0">↑ inherited</span>
          )}
        </span>
        <ChevronDown
          size={14}
          className={cn(
            'shrink-0 opacity-70 transition-transform duration-150',
            isOpen && 'rotate-180'
          )}
        />
      </button>
      {isOpen && anchorRef.current && (
        <CategoryTagCascaderPopover
          anchorElement={anchorRef.current}
          categories={categories}
          tags={tags}
          selectedCategoryId={selectedCategoryId}
          selectedTagId={selectedTagId}
          initialCategoryId={ownNode ? null : initialCategoryId}
          onSelect={handleSelect}
          onCreateTag={handleCreateTag}
          onRequestClose={() => setIsOpen(false)}
          zIndexClassName="z-[10000]"
        />
      )}
    </div>
  );
};
