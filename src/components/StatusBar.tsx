import React from 'react';
import { SystemConfig } from '../types/rf';

interface StatusBarProps {
  config: SystemConfig;
  zoom: number;
  onToggleSnap: () => void;
  onZoomReset: () => void;
  onOpenSystemConfig: () => void;
  onOpenWarnings: () => void;
  stageCount: number;
  warningCount: number;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  config,
  zoom,
  onToggleSnap,
  onZoomReset,
  onOpenSystemConfig,
  onOpenWarnings,
  stageCount,
  warningCount,
}) => {
  return (
    <footer className="h-6 bg-[#F8FAFC] dark:bg-[#0B0F17] border-t border-slate-200 dark:border-[#1E293B] px-3 flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-[#94A3B8] select-none shrink-0">
      <div className="flex items-center gap-4">
        <span className="text-slate-500 dark:text-[#64748B]">
          Stages: {stageCount}
        </span>
        <span className="text-slate-500 dark:text-[#64748B]">
          Ref BW: {config.referenceBandwidthKHz} kHz · Pin:{' '}
          {config.inputPowerDbm.toFixed(1)} dBm · {config.ambientTempK}K
        </span>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onToggleSnap}
          title="Toggle 16px grid snapping"
          className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
        >
          Grid: {config.snapToGrid ? `Snapped (${config.gridSizePx}px)` : 'Free'}
        </button>

        <button
          type="button"
          onClick={onZoomReset}
          title="Reset zoom to 100%"
          className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>

        <button
          type="button"
          onClick={onOpenSystemConfig}
          title="Edit coax & system impedance"
          className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
        >
          Coax: {config.coaxType}
        </button>

        {stageCount === 0 ? (
          <span className="flex items-center gap-1.5 text-slate-500 dark:text-[#64748B]">
            <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-[#64748B] inline-block" />
            <span>Engine Idle</span>
          </span>
        ) : warningCount > 0 ? (
          <button
            type="button"
            onClick={onOpenWarnings}
            className="flex items-center gap-1.5 text-amber-700 dark:text-[#F59E0B] hover:text-amber-800 dark:hover:text-[#FBBF24] cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-[#F59E0B] inline-block" />
            <span>Engine Active ({warningCount} Warn)</span>
          </button>
        ) : (
          <span className="flex items-center gap-1.5 text-slate-800 dark:text-[#E2E8F0]">
            <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-[#22C55E] inline-block" />
            <span>Engine Active</span>
          </span>
        )}
      </div>
    </footer>
  );
};
