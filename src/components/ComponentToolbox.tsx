import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  X,
} from 'lucide-react';
import { COMPONENT_CATALOG, COMPONENT_GROUPS } from '../data/componentCatalog';
import { CatalogItem } from '../types/rf';
import { IeeeSymbol } from './IeeeSymbols';

interface ComponentToolboxProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onAddComponent: (item: CatalogItem) => void;
}

export const ComponentToolbox: React.FC<ComponentToolboxProps> = ({
  collapsed,
  onToggleCollapse,
  onAddComponent,
}) => {
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of COMPONENT_GROUPS) {
      initial[g] = true;
    }
    return initial;
  });

  const filteredByGroup = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, CatalogItem[]>();
    for (const group of COMPONENT_GROUPS) {
      const items = COMPONENT_CATALOG.filter(
        (item) =>
          item.group === group &&
          (!q ||
            item.label.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            item.defaultName.toLowerCase().includes(q)),
      );
      if (items.length > 0) {
        map.set(group, items);
      }
    }
    return map;
  }, [query]);

  const toggleGroup = (group: string) => {
    setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  if (collapsed) {
    return (
      <aside className="w-9 bg-white dark:bg-[#111622] border-r border-slate-200 dark:border-[#1E293B] flex flex-col items-center py-2.5 shrink-0 select-none">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand Component Toolbox"
          className="p-1.5 rounded text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
        <div
          className="mt-6 text-[11px] font-medium text-slate-500 dark:text-[#64748B] tracking-wide whitespace-nowrap"
          style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
        >
          IEEE/RF symbol
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-72 bg-white dark:bg-[#111622] border-r border-slate-200 dark:border-[#1E293B] flex flex-col shrink-0 select-none overflow-hidden">
      {/* Header + Search Bar */}
      <div className="px-2.5 pt-2 pb-2 border-b border-slate-200 dark:border-[#1E293B] space-y-2 shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-semibold text-slate-900 dark:text-[#E2E8F0] tracking-tight">
            IEEE/RF symbol
          </span>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse Component Toolbox"
            className="p-1 rounded text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search components..."
            className="w-full h-7 pl-7 pr-6 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] focus:border-sky-600 dark:focus:border-[#38BDF8] rounded text-[11.5px] text-slate-900 dark:text-[#E2E8F0] placeholder-slate-400 dark:placeholder-[#64748B] outline-none transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#64748B] hover:text-slate-800 dark:hover:text-white cursor-pointer"
              title="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Accordion Drawers */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-[#1E293B]/80">
        {Array.from(filteredByGroup.entries()).map(([group, items]) => {
          const isOpen = query.trim().length > 0 || openGroups[group];
          return (
            <div key={group}>
              <button
                type="button"
                onClick={() => toggleGroup(group)}
                className="w-full px-2.5 py-1.5 flex items-center justify-between text-left bg-slate-100/80 dark:bg-[#141B29]/70 hover:bg-slate-200/70 dark:hover:bg-[#1A2234] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-slate-800 dark:text-[#CBD5E1]">
                  {isOpen ? (
                    <ChevronDown className="w-3 h-3 text-slate-500 dark:text-[#94A3B8]" />
                  ) : (
                    <ChevronRight className="w-3 h-3 text-slate-500 dark:text-[#94A3B8]" />
                  )}
                  {group}
                </span>
                <span className="text-[10px] font-mono text-slate-500 dark:text-[#64748B]">
                  {items.length}
                </span>
              </button>

              {isOpen && (
                <div className="p-1.5 grid grid-cols-2 gap-1 bg-slate-50/50 dark:bg-[#0E131E]/60">
                  {items.map((item) => (
                    <button
                      key={item.symbolKey}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/rf-symbol',
                          item.symbolKey,
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => onAddComponent(item)}
                      title={`Click or drag to add ${item.label}`}
                      className="group flex items-center gap-1.5 px-1.5 py-1.5 rounded border border-transparent hover:border-slate-300 dark:hover:border-[#2D3748] hover:bg-white dark:hover:bg-[#172032] text-left transition-colors cursor-grab active:cursor-grabbing"
                    >
                      <div className="w-9 h-6 shrink-0 flex items-center justify-center">
                        <IeeeSymbol
                          symbolKey={item.symbolKey}
                          className="w-9 h-6 text-slate-700 dark:text-[#E2E8F0] group-hover:text-slate-950 dark:group-hover:text-white"
                        />
                      </div>
                      <span className="text-[10.5px] leading-tight text-slate-700 dark:text-[#CBD5E1] group-hover:text-slate-950 dark:group-hover:text-white line-clamp-2">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {filteredByGroup.size === 0 && (
          <div className="p-6 text-center text-[11.5px] text-slate-500 dark:text-[#64748B]">
            No components matching &ldquo;{query}&rdquo;
          </div>
        )}
      </div>
    </aside>
  );
};
