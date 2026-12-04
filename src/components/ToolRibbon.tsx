import React from 'react';
import {
  Undo2,
  Redo2,
  GitCommitHorizontal,
  Crosshair,
  Route,
  ZoomIn,
  Maximize2,
  ZoomOut,
  Play,
  Download,
  Upload,
  Activity,
  BarChart3,
  FileText,
} from 'lucide-react';
import { CascadeSummary, ToolMode } from '../types/rf';

interface ToolRibbonProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  toolMode: ToolMode;
  onSetToolMode: (mode: ToolMode) => void;
  onTriggerInstrumentTool: (type: 'oscilloscope' | 'spectrum') => void;
  onAutoRoute: () => void;
  onZoomIn: () => void;
  onZoomReset: () => void;
  onZoomOut: () => void;
  onRunCascade: () => void;
  onImportJson: () => void;
  onExportJson: () => void;
  onExportPdf: () => void;
  summary: CascadeSummary;
  onInspectPlot: () => void;
}

export const ToolRibbon: React.FC<ToolRibbonProps> = ({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  toolMode,
  onSetToolMode,
  onTriggerInstrumentTool,
  onAutoRoute,
  onZoomIn,
  onZoomReset,
  onZoomOut,
  onRunCascade,
  onImportJson,
  onExportJson,
  onExportPdf,
  summary,
  onInspectPlot,
}) => {
  const fmtSigned = (val: number, unit: string, digits = 1) => {
    const sign = val >= 0 ? '+' : '';
    return `${sign}${val.toFixed(digits)} ${unit}`;
  };

  return (
    <div className="h-12 bg-[#F8FAFC] dark:bg-[#0B0F17] border-b border-slate-200 dark:border-[#1E293B] px-2.5 flex items-center justify-between gap-2 select-none shrink-0 overflow-x-auto">
      {/* Left / Center CAD Tool Actions */}
      <div className="flex items-center gap-0.5 shrink-0">
        <RibbonButton
          icon={<Undo2 className="w-4 h-4" />}
          label="Undo"
          disabled={!canUndo}
          onClick={onUndo}
        />
        <RibbonButton
          icon={<Redo2 className="w-4 h-4" />}
          label="Redo"
          disabled={!canRedo}
          onClick={onRedo}
        />

        <div className="h-7 w-px bg-slate-200 dark:bg-[#1E293B] mx-1.5" />

        <RibbonButton
          icon={<GitCommitHorizontal className="w-4 h-4" />}
          label="Wire Tool"
          active={toolMode === 'wire'}
          onClick={() =>
            onSetToolMode(toolMode === 'wire' ? 'select' : 'wire')
          }
        />
        <RibbonButton
          icon={<Crosshair className="w-4 h-4" />}
          label="RF Probe"
          active={toolMode === 'probe'}
          onClick={() =>
            onSetToolMode(toolMode === 'probe' ? 'select' : 'probe')
          }
        />
        <RibbonButton
          icon={<Activity className="w-4 h-4 text-amber-600 dark:text-[#F59E0B]" />}
          label="Scope Probe"
          active={toolMode === 'scope_probe'}
          onClick={() => onTriggerInstrumentTool('oscilloscope')}
        />
        <RibbonButton
          icon={<BarChart3 className="w-4 h-4 text-sky-600 dark:text-[#38BDF8]" />}
          label="SA Probe"
          active={toolMode === 'sa_probe'}
          onClick={() => onTriggerInstrumentTool('spectrum')}
        />
        <RibbonButton
          icon={<Route className="w-4 h-4" />}
          label="Auto-Route"
          onClick={onAutoRoute}
        />

        <div className="h-7 w-px bg-slate-200 dark:bg-[#1E293B] mx-1.5" />

        <RibbonButton
          icon={<ZoomIn className="w-4 h-4" />}
          label="Zoom In"
          onClick={onZoomIn}
        />
        <RibbonButton
          icon={<Maximize2 className="w-4 h-4" />}
          label="Zoom Reset"
          onClick={onZoomReset}
        />
        <RibbonButton
          icon={<ZoomOut className="w-4 h-4" />}
          label="Zoom Out"
          onClick={onZoomOut}
        />

        <div className="h-7 w-px bg-slate-200 dark:bg-[#1E293B] mx-1.5" />

        <RibbonButton
          icon={
            <Play className="w-4 h-4 text-emerald-600 dark:text-[#22C55E] fill-emerald-500/15 dark:fill-[#22C55E]/20" />
          }
          label="Run Cascade"
          onClick={onRunCascade}
          accentEmerald
        />
        <RibbonButton
          icon={<Download className="w-4 h-4" />}
          label="Import JSON"
          onClick={onImportJson}
        />
        <RibbonButton
          icon={<Upload className="w-4 h-4" />}
          label="Export JSON"
          onClick={onExportJson}
        />
        <RibbonButton
          icon={<FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />}
          label="Export PDF"
          onClick={onExportPdf}
        />
      </div>

      {/* Right Live Cascaded KPI Readouts */}
      <div
        onClick={onInspectPlot}
        title="Click to open Live Cascade Plot"
        className="flex items-center gap-1.5 shrink-0 cursor-pointer"
      >
        <KpiPill
          label="Gain"
          value={fmtSigned(summary.totalGainDb, 'dB', 1)}
          colorClass="text-emerald-700 dark:text-[#22C55E]"
          bgClass="bg-emerald-500/10 dark:bg-[rgba(34,197,94,0.12)]"
          borderClass="border-emerald-600/35 dark:border-[#15803D]"
        />
        <KpiPill
          label="NF"
          value={`${summary.totalNfDb.toFixed(2)} dB`}
          colorClass="text-sky-700 dark:text-[#38BDF8]"
          bgClass="bg-sky-500/10 dark:bg-[rgba(56,189,248,0.12)]"
          borderClass="border-sky-600/35 dark:border-[#0369A1]"
        />
        <KpiPill
          label="IIP3"
          value={
            summary.totalIip3Dbm >= 95
              ? '+99.0 dBm'
              : fmtSigned(summary.totalIip3Dbm, 'dBm', 1)
          }
          colorClass="text-amber-700 dark:text-[#F59E0B]"
          bgClass="bg-amber-500/10 dark:bg-[rgba(245,158,11,0.12)]"
          borderClass="border-amber-600/35 dark:border-[#B45309]"
        />
        <KpiPill
          label="SNR"
          value={`${summary.snrDb.toFixed(1)} dB`}
          colorClass="text-blue-700 dark:text-[#60A5FA]"
          bgClass="bg-blue-500/10 dark:bg-[rgba(96,165,250,0.12)]"
          borderClass="border-blue-600/35 dark:border-[#1D4ED8]"
        />
        <KpiPill
          label="SFDR"
          value={`${summary.sfdrDb.toFixed(1)} dB`}
          colorClass="text-violet-700 dark:text-[#A78BFA]"
          bgClass="bg-violet-500/10 dark:bg-[rgba(167,139,250,0.12)]"
          borderClass="border-violet-600/35 dark:border-[#6D28D9]"
        />
      </div>
    </div>
  );
};

interface RibbonButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  accentEmerald?: boolean;
}

const RibbonButton: React.FC<RibbonButtonProps> = ({
  icon,
  label,
  onClick,
  disabled,
  active,
  accentEmerald,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`h-10 px-2 rounded flex flex-col items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
      disabled
        ? 'text-slate-400 dark:text-[#475569] cursor-not-allowed opacity-60'
        : active
          ? 'bg-sky-500/15 dark:bg-[#38BDF8]/15 text-sky-700 dark:text-[#38BDF8] border border-sky-500/40 dark:border-[#38BDF8]/50 cursor-pointer'
          : accentEmerald
            ? 'text-slate-800 dark:text-[#E2E8F0] hover:bg-emerald-500/10 hover:text-emerald-800 dark:hover:text-white cursor-pointer'
            : 'text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-200/75 dark:hover:bg-[#1E293B]/80 hover:text-slate-950 dark:hover:text-white cursor-pointer'
    }`}
  >
    {icon}
    <span className="text-[10.5px] leading-none tracking-tight">{label}</span>
  </button>
);

interface KpiPillProps {
  label: string;
  value: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
}

const KpiPill: React.FC<KpiPillProps> = ({
  label,
  value,
  colorClass,
  bgClass,
  borderClass,
}) => (
  <div
    className={`px-2.5 py-1 rounded border font-mono text-[11.5px] leading-tight whitespace-nowrap shrink-0 flex items-center gap-1 ${bgClass} ${borderClass} ${colorClass}`}
  >
    <span className="opacity-90">{label}:</span>
    <span className="font-semibold">{value}</span>
  </div>
);
