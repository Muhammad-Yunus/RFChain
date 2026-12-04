import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Moon, Sun } from 'lucide-react';
import { PresetDefinition, ToolMode } from '../types/rf';

interface TopMenuBarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  presets: PresetDefinition[];
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  onNewSchematic: () => void;
  onImportJson: () => void;
  onExportJson: () => void;
  onExportPdf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onDeleteSelected: () => void;
  onToggleBypassSelected: () => void;
  hasSelected: boolean;
  onToggleToolbox: () => void;
  onToggleInspector: () => void;
  showTelemetryTags: boolean;
  onToggleTelemetryTags: () => void;
  onZoomIn: () => void;
  onZoomReset: () => void;
  onZoomOut: () => void;
  onRunCascade: () => void;
  onOpenSystemConfig: () => void;
  onSetToolMode: (mode: ToolMode) => void;
  onSpawnInstrumentWindow: (type: 'oscilloscope' | 'spectrum') => void;
  onAutoRoute: () => void;
  onOpenHelp: () => void;
  onOpenWarnings: () => void;
  warningCount: number;
}

type MenuKey =
  | 'File'
  | 'Edit'
  | 'View'
  | 'Simulate'
  | 'Tools'
  | 'Presets'
  | 'Help'
  | null;

export const TopMenuBar: React.FC<TopMenuBarProps> = ({
  theme,
  onToggleTheme,
  presets,
  activePresetId,
  onSelectPreset,
  onNewSchematic,
  onImportJson,
  onExportJson,
  onExportPdf,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onDeleteSelected,
  onToggleBypassSelected,
  hasSelected,
  onToggleToolbox,
  onToggleInspector,
  showTelemetryTags,
  onToggleTelemetryTags,
  onZoomIn,
  onZoomReset,
  onZoomOut,
  onRunCascade,
  onOpenSystemConfig,
  onSetToolMode,
  onSpawnInstrumentWindow,
  onAutoRoute,
  onOpenHelp,
  onOpenWarnings,
  warningCount,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const menuItems: MenuKey[] = [
    'File',
    'Edit',
    'View',
    'Simulate',
    'Tools',
    'Presets',
    'Help',
  ];

  const closeAndRun = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  return (
    <header
      ref={barRef}
      className="h-8 bg-[#F8FAFC] dark:bg-[#0B0F17] border-b border-slate-200 dark:border-[#1E293B] px-2.5 flex items-center justify-between select-none shrink-0 z-40"
    >
      <div className="flex items-center gap-1">
        {/* CAD Brand Emblem */}
        <div
          className="w-5 h-5 rounded bg-sky-600 dark:bg-[#1E3A8A] border border-sky-700/30 dark:border-[#38BDF8]/40 flex items-center justify-center mr-2 shrink-0"
          title="RF Link & Receiver Cascade Analyzer"
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            className="w-3.5 h-3.5 text-white dark:text-[#38BDF8]"
          >
            <path
              d="M2 10C4 5 6 5 8 10C10 15 12 15 14 10C15.5 6.5 17 6.5 18 10"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Menu Buttons */}
        <nav className="flex items-center gap-0.5">
          {menuItems.map((item) => {
            const isOpen = openMenu === item;
            return (
              <div key={item} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(isOpen ? null : item)}
                  onMouseEnter={() => {
                    if (openMenu !== null) setOpenMenu(item);
                  }}
                  className={`px-2.5 py-1 text-[12px] leading-none rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isOpen
                      ? 'bg-slate-200 dark:bg-[#1E293B] text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-200/70 dark:hover:bg-[#1E293B]/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item}
                </button>

                {isOpen && (
                  <div className="absolute left-0 top-full mt-1 min-w-[235px] bg-white dark:bg-[#111622] border border-slate-200 dark:border-[#2D3748] rounded shadow-xl py-1 z-50">
                    {item === 'File' && (
                      <>
                        <MenuRow
                          label="New Blank Chain"
                          onClick={() => closeAndRun(onNewSchematic)}
                        />
                        <div className="my-1 border-t border-slate-200 dark:border-[#1E293B]" />
                        <MenuRow
                          label="Import Schematic JSON..."
                          onClick={() => closeAndRun(onImportJson)}
                        />
                        <MenuRow
                          label="Export Schematic JSON..."
                          onClick={() => closeAndRun(onExportJson)}
                        />
                        <MenuRow
                          label="Export PDF Report..."
                          shortcut="Ctrl+P"
                          onClick={() => closeAndRun(onExportPdf)}
                        />
                      </>
                    )}

                    {item === 'Edit' && (
                      <>
                        <MenuRow
                          label="Undo"
                          shortcut="Ctrl+Z"
                          disabled={!canUndo}
                          onClick={() => closeAndRun(onUndo)}
                        />
                        <MenuRow
                          label="Redo"
                          shortcut="Ctrl+Y"
                          disabled={!canRedo}
                          onClick={() => closeAndRun(onRedo)}
                        />
                        <div className="my-1 border-t border-slate-200 dark:border-[#1E293B]" />
                        <MenuRow
                          label="Toggle Bypass Stage"
                          shortcut="B"
                          disabled={!hasSelected}
                          onClick={() => closeAndRun(onToggleBypassSelected)}
                        />
                        <MenuRow
                          label="Delete Selected Stage"
                          shortcut="Del"
                          disabled={!hasSelected}
                          onClick={() => closeAndRun(onDeleteSelected)}
                        />
                      </>
                    )}

                    {item === 'View' && (
                      <>
                        <MenuRow
                          label={
                            theme === 'light'
                              ? 'Switch to Dark Theme'
                              : 'Switch to Light Theme'
                          }
                          onClick={() => closeAndRun(onToggleTheme)}
                        />
                        <div className="my-1 border-t border-slate-200 dark:border-[#1E293B]" />
                        <MenuRow
                          label="Toggle Component Toolbox"
                          onClick={() => closeAndRun(onToggleToolbox)}
                        />
                        <MenuRow
                          label="Toggle Right Inspector"
                          onClick={() => closeAndRun(onToggleInspector)}
                        />
                        <MenuRow
                          label={
                            showTelemetryTags
                              ? 'Hide Trace Telemetry Tags'
                              : 'Show Trace Telemetry Tags'
                          }
                          onClick={() => closeAndRun(onToggleTelemetryTags)}
                        />
                        <div className="my-1 border-t border-slate-200 dark:border-[#1E293B]" />
                        <MenuRow
                          label="Zoom In"
                          shortcut="+"
                          onClick={() => closeAndRun(onZoomIn)}
                        />
                        <MenuRow
                          label="Zoom Reset (100%)"
                          shortcut="0"
                          onClick={() => closeAndRun(onZoomReset)}
                        />
                        <MenuRow
                          label="Zoom Out"
                          shortcut="-"
                          onClick={() => closeAndRun(onZoomOut)}
                        />
                      </>
                    )}

                    {item === 'Simulate' && (
                      <>
                        <MenuRow
                          label="Run Cascade Analysis"
                          shortcut="F5"
                          onClick={() => closeAndRun(onRunCascade)}
                        />
                        <MenuRow
                          label="System Environment Config..."
                          onClick={() => closeAndRun(onOpenSystemConfig)}
                        />
                      </>
                    )}

                    {item === 'Tools' && (
                      <>
                        <MenuRow
                          label="Select / Move Tool"
                          shortcut="V"
                          onClick={() =>
                            closeAndRun(() => onSetToolMode('select'))
                          }
                        />
                        <MenuRow
                          label="Wire Tool"
                          shortcut="W"
                          onClick={() =>
                            closeAndRun(() => onSetToolMode('wire'))
                          }
                        />
                        <MenuRow
                          label="RF Telemetry Probe"
                          shortcut="P"
                          onClick={() =>
                            closeAndRun(() => onSetToolMode('probe'))
                          }
                        />
                        <MenuRow
                          label="Oscilloscope Probe Tool"
                          shortcut="O"
                          onClick={() =>
                            closeAndRun(() => onSetToolMode('scope_probe'))
                          }
                        />
                        <MenuRow
                          label="Spectrum Analyzer Probe Tool"
                          shortcut="S"
                          onClick={() =>
                            closeAndRun(() => onSetToolMode('sa_probe'))
                          }
                        />
                        <div className="my-1 border-t border-slate-200 dark:border-[#1E293B]" />
                        <MenuRow
                          label="New Oscilloscope Window"
                          onClick={() =>
                            closeAndRun(() =>
                              onSpawnInstrumentWindow('oscilloscope'),
                            )
                          }
                        />
                        <MenuRow
                          label="New Spectrum Analyzer Window"
                          onClick={() =>
                            closeAndRun(() =>
                              onSpawnInstrumentWindow('spectrum'),
                            )
                          }
                        />
                        <div className="my-1 border-t border-slate-200 dark:border-[#1E293B]" />
                        <MenuRow
                          label="Auto-Route Schematic"
                          shortcut="R"
                          onClick={() => closeAndRun(onAutoRoute)}
                        />
                        <MenuRow
                          label={`Diagnostics (${warningCount})`}
                          onClick={() => closeAndRun(onOpenWarnings)}
                        />
                      </>
                    )}

                    {item === 'Presets' && (
                      <div className="min-w-[330px]">
                        <div className="px-3 py-1 text-[10px] font-semibold text-slate-500 dark:text-[#64748B] tracking-wider uppercase">
                          RF System Architectures
                        </div>
                        {presets.map((preset) => {
                          const active = preset.id === activePresetId;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                closeAndRun(() => onSelectPreset(preset.id))
                              }
                              className="w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between gap-3 text-slate-800 dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293B] cursor-pointer"
                            >
                              <span className="truncate">{preset.name}</span>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-sky-600 dark:text-[#38BDF8] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {item === 'Help' && (
                      <>
                        <MenuRow
                          label="RF Cascade Equations & Reference"
                          onClick={() => closeAndRun(onOpenHelp)}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Right-side warning trigger, Link Config, and Theme Switch */}
      <div className="flex items-center gap-2.5">
        {warningCount > 0 && (
          <button
            type="button"
            onClick={onOpenWarnings}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono bg-amber-500/15 text-amber-700 dark:text-[#F59E0B] border border-amber-600/40 dark:border-[#B45309] hover:bg-amber-500/25 transition-colors cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3" />
            <span>
              {warningCount} {warningCount === 1 ? 'Warning' : 'Warnings'}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSystemConfig}
          className="text-[11px] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          Link Config
        </button>
        <div className="h-3.5 w-px bg-slate-200 dark:bg-[#1E293B]" />
        <button
          type="button"
          onClick={onToggleTheme}
          title={
            theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'
          }
          className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#2D3748] bg-white dark:bg-[#131926] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-[#475569] flex items-center gap-1.5 text-[11px] transition-colors cursor-pointer"
        >
          {theme === 'light' ? (
            <>
              <Moon className="w-3 h-3 text-slate-600" />
              <span>Dark</span>
            </>
          ) : (
            <>
              <Sun className="w-3 h-3 text-amber-400" />
              <span>Light</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};

interface MenuRowProps {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}

const MenuRow: React.FC<MenuRowProps> = ({
  label,
  shortcut,
  disabled,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between gap-4 transition-colors ${
      disabled
        ? 'text-slate-400 dark:text-[#475569] cursor-not-allowed'
        : 'text-slate-800 dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293B] cursor-pointer'
    }`}
  >
    <span className="whitespace-nowrap">{label}</span>
    {shortcut && (
      <span className="text-[10px] font-mono text-slate-400 dark:text-[#64748B]">
        {shortcut}
      </span>
    )}
  </button>
);
