import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Heart, Minus } from 'lucide-react';

export function flattenCategoryNodes(nodes = [], map = new Map()) {
  (nodes || []).forEach((node) => {
    const id = Number(node.id);
    map.set(id, node);
    if (Array.isArray(node.children) && node.children.length > 0) {
      flattenCategoryNodes(node.children, map);
    }
  });
  return map;
}

export function getDescendantIds(node) {
  const ids = [Number(node.id)];
  (node.children || []).forEach((child) => {
    ids.push(...getDescendantIds(child));
  });
  return ids;
}

function getAllLeafOrSelfIds(node) {
  if (!node.children || node.children.length === 0) return [Number(node.id)];
  return node.children.flatMap(getAllLeafOrSelfIds);
}

function getSelectionState(node, selectedSet) {
  const selfSelected = selectedSet.has(Number(node.id));
  if (!node.children || node.children.length === 0) {
    return { checked: selfSelected, indeterminate: false };
  }
  const descendantIds = getDescendantIds(node).slice(1);
  const selectedDescCount = descendantIds.filter((id) => selectedSet.has(id)).length;
  if (selfSelected && selectedDescCount === descendantIds.length) {
    return { checked: true, indeterminate: false };
  }
  if (selfSelected || selectedDescCount > 0) {
    return { checked: false, indeterminate: true };
  }
  return { checked: false, indeterminate: false };
}

function CategoryTreeNode({
  node,
  level = 1,
  selectedSet,
  expandedSet,
  onToggleExpand,
  onToggleSelect,
}) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const isExpanded = expandedSet.has(Number(node.id));
  const { checked, indeterminate } = getSelectionState(node, selectedSet);
  const directSelected = selectedSet.has(Number(node.id));

  const indentStyle = level > 1 ? { paddingLeft: `${(level - 1) * 14}px` } : undefined;

  return (
    <div className="space-y-1">
      <div style={indentStyle} className={level > 1 ? 'border-l-2 border-sky-100 ml-2 pl-2' : ''}>
        <div
          className={`group flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-sm transition-colors ${
            directSelected || checked
              ? 'bg-[#0878DF] text-white shadow-xs'
              : indeterminate
                ? 'bg-[#EAF6FF] text-[#0878DF]'
                : 'text-slate-700 hover:bg-sky-50'
          }`}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={indeterminate ? 'mixed' : checked || directSelected}
            aria-label={node.name}
            onClick={() => onToggleSelect(node)}
            className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
          >
            <span
              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                directSelected || checked
                  ? 'bg-white border-white text-[#0878DF]'
                  : indeterminate
                    ? 'bg-[#0878DF] border-[#0878DF] text-white'
                    : 'bg-white border-sky-300 text-transparent group-hover:border-[#0878DF]'
              }`}
            >
              {directSelected || checked ? (
                <Check className="w-3 h-3 stroke-[3]" />
              ) : indeterminate ? (
                <Minus className="w-3 h-3 stroke-[3]" />
              ) : null}
            </span>
            <span className={`truncate ${level === 1 ? 'font-semibold' : 'font-medium text-[13px]'}`}>
              {node.name}
            </span>
          </button>

          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(Number(node.id));
              }}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? `Thu gọn ${node.name}` : `Mở rộng ${node.name}`}
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                directSelected || checked
                  ? 'hover:bg-white/20 text-white'
                  : 'hover:bg-sky-100 text-slate-500'
              }`}
            >
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {hasChildren && (
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden space-y-1">
            {isExpanded &&
              node.children.map((child) => (
                <CategoryTreeNode
                  key={child.id}
                  node={child}
                  level={level + 1}
                  selectedSet={selectedSet}
                  expandedSet={expandedSet}
                  onToggleExpand={onToggleExpand}
                  onToggleSelect={onToggleSelect}
                />
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function CategoryTreeFilter({
  categories = [],
  selectedIds = [],
  favoritesOnly = false,
  isCustomer = false,
  favoriteCount = 0,
  onChange,
  onSelectFavorites,
}) {
  const [expandedIds, setExpandedIds] = useState([]);

  const selectedSet = useMemo(() => new Set(selectedIds.map(Number)), [selectedIds]);

  // Tự mở nhánh cha nếu URL đang có sẵn danh mục con được chọn khi mới mở trang
  useEffect(() => {
    if (selectedIds.length === 0 || categories.length === 0) return;
    const byId = flattenCategoryNodes(categories);
    const ancestorsToOpen = [];
    selectedIds.forEach((id) => {
      let cur = byId.get(Number(id));
      while (cur?.parentId) {
        ancestorsToOpen.push(Number(cur.parentId));
        cur = byId.get(Number(cur.parentId));
      }
    });
    if (ancestorsToOpen.length > 0) {
      setExpandedIds((prev) => Array.from(new Set([...prev, ...ancestorsToOpen])));
    }
  }, [categories]); // eslint-disable-line react-hooks/exhaustive-deps

  const expandedSet = useMemo(() => new Set(expandedIds), [expandedIds]);

  const handleToggleExpand = (id) => {
    setExpandedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleToggleSelect = (node) => {
    const next = new Set(selectedSet);
    const allIds = getDescendantIds(node);
    const { checked } = getSelectionState(node, next);

    if (checked || (next.has(Number(node.id)) && (!node.children || node.children.length === 0))) {
      allIds.forEach((id) => next.delete(id));
    } else {
      allIds.forEach((id) => next.add(id));
    }

    // Đồng bộ ngược lên các node cha: nếu tất cả con của cha đều được chọn -> cha cũng được đánh dấu, nếu không -> bỏ đánh dấu cha
    const byId = flattenCategoryNodes(categories);
    let parentId = node.parentId ? Number(node.parentId) : null;
    while (parentId) {
      const parentNode = byId.get(parentId);
      if (!parentNode) break;
      const kids = parentNode.children || [];
      const allKidsSelected = kids.length > 0 && kids.every((k) => {
        const subIds = getAllLeafOrSelfIds(k);
        return subIds.every((sid) => next.has(sid)) && next.has(Number(k.id));
      });
      if (allKidsSelected) {
        next.add(parentId);
      } else {
        next.delete(parentId);
      }
      parentId = parentNode.parentId ? Number(parentNode.parentId) : null;
    }

    onChange(Array.from(next));
  };

  const isAllSelected = !favoritesOnly && selectedIds.length === 0;

  return (
    <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
      <button
        type="button"
        onClick={() => onChange([])}
        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-sm font-semibold transition-colors cursor-pointer ${
          isAllSelected
            ? 'bg-[#0878DF] text-white shadow-xs'
            : 'bg-sky-50/50 text-slate-700 hover:bg-sky-50 hover:text-[#0878DF]'
        }`}
      >
        <span>Tất cả món ăn</span>
      </button>

      {isCustomer && (
        <button
          type="button"
          onClick={onSelectFavorites}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-sm font-semibold transition-colors cursor-pointer ${
            favoritesOnly
              ? 'bg-[#F97316] text-white shadow-xs'
              : 'bg-orange-50/70 text-[#EA580C] hover:bg-orange-100/70'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Heart
              className="w-3.5 h-3.5"
              fill={favoritesOnly || favoriteCount > 0 ? 'currentColor' : 'none'}
            />
            <span>Yêu thích</span>
          </span>
          {favoriteCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                favoritesOnly ? 'bg-white/25 text-white' : 'bg-white text-[#EA580C]'
              }`}
            >
              {favoriteCount}
            </span>
          )}
        </button>
      )}

      <div className="space-y-1 pt-1">
        {categories.map((cat) => (
          <CategoryTreeNode
            key={cat.id}
            node={cat}
            level={1}
            selectedSet={selectedSet}
            expandedSet={expandedSet}
            onToggleExpand={handleToggleExpand}
            onToggleSelect={handleToggleSelect}
          />
        ))}
      </div>
    </div>
  );
}
