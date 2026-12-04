import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Crosshair,
  Eye,
  EyeOff,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { formatFreqMHz } from '../engine/cascadeMath';
import {
  computeScopeTrace,
  computeSpectrumTrace,
  formatTimebase,
  formatVoltage,
  formatVoltsPerDiv,
  getAutoSpanMHz,
  getAutoTimebaseNsPerDiv,
  getNiceScaleVPerDiv,
  resolveProbedSignal,
} from '../engine/instrumentPhysics';
import {
  CascadeSummary,
  InstrumentWindowState,
  RFBlock,
  SystemConfig,
} from '../types/rf';

interface FloatingInstrumentWindowProps {
  win: InstrumentWindowState;
  blocks: RFBlock[];
  summary: CascadeSummary;
  config: SystemConfig;
  isArmed: boolean;
  isFocused: boolean;
  onFocus: () => void;
  onMove: (x: number, y: number) => void;
  onResize: (w: number, h: number) => void;
  onClose: () => void;
  onToggleMinimize: () => void;
  onSpawnSibling: () => void;
  onArmCanvasProbe: () => void;
  onAddProbeBlock: (blockId: string) => void;
  onChangeProbeTarget: (probeId: string, blockId: string) => void;
  onToggleProbeEnabled: (probeId: string) => void;
  onRemoveProbe: (probeId: string) => void;
  onUpdateWindow: (patch: Partial<InstrumentWindowState>) => void;
}

const TIMEBASE_STEPS_NS = [
  0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000,
  50000, 100000, 200000, 500000, 1e6,
];

const SPAN_OPTIONS_MHZ = [
  { label: '50 kHz', val: 0.05 },
  { label: '200 kHz', val: 0.2 },
  { label: '500 kHz', val: 0.5 },
  { label: '2 MHz', val: 2 },
  { label: '10 MHz', val: 10 },
  { label: '25 MHz', val: 25 },
  { label: '100 MHz', val: 100 },
  { label: '500 MHz', val: 500 },
];

const RBW_OPTIONS_KHZ = [0.1, 1, 3, 10, 30, 100];
const DB_DIV_OPTIONS = [5, 10, 15];

export const FloatingInstrumentWindow: React.FC<
  FloatingInstrumentWindowProps
> = ({
  win,
  blocks,
  summary,
  config,
  isArmed,
  isFocused,
  onFocus,
  onMove,
  onResize,
  onClose,
  onToggleMinimize,
  onSpawnSibling,
  onArmCanvasProbe,
  onAddProbeBlock,
  onChangeProbeTarget,
  onToggleProbeEnabled,
  onRemoveProbe,
  onUpdateWindow,
}) => {
  const isCompact = win.displayMode === 'compact';

  const dragRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    compactAtStart: boolean;
  } | null>(null);

  const [hoverNormX, setHoverNormX] = useState<number | null>(null);
  const [quickAddBlockId, setQuickAddBlockId] = useState<string>('');
  const savedNormalSizeRef = useRef<{ width: number; height: number }>({
    width: Math.max(485, win.width),
    height: Math.max(395, win.height),
  });

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (dragRef.current.mode === 'move') {
        const nextX = Math.max(8, dragRef.current.origX + dx);
        const nextY = Math.max(8, dragRef.current.origY + dy);
        onMove(nextX, nextY);
      } else {
        const minW = dragRef.current.compactAtStart ? 250 : 420;
        const minH = dragRef.current.compactAtStart ? 165 : 340;
        const nextW = Math.min(920, Math.max(minW, dragRef.current.origW + dx));
        const nextH = Math.min(720, Math.max(minH, dragRef.current.origH + dy));
        onResize(nextW, nextH);
      }
    };
    const onMouseUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [onMove, onResize]);

  const handleSetDisplayMode = (mode: 'compact' | 'normal') => {
    if (mode === win.displayMode) return;
    if (mode === 'compact') {
      savedNormalSizeRef.current = {
        width: Math.max(460, win.width),
        height: Math.max(375, win.height),
      };
      onUpdateWindow({
        displayMode: 'compact',
        minimized: false,
        width: 340,
        height: 215,
      });
    } else {
      onUpdateWindow({
        displayMode: 'normal',
        minimized: false,
        width: savedNormalSizeRef.current.width,
        height: savedNormalSizeRef.current.height,
      });
    }
  };

  // Resolve signal models for attached probes
  const resolvedProbes = useMemo(() => {
    return win.probes.map((p) => ({
      probe: p,
      signal: resolveProbedSignal(p.targetBlockId, blocks, summary, config),
    }));
  }, [win.probes, blocks, summary, config]);

  const activeProbes = resolvedProbes.filter(
    (item) => item.probe.enabled && item.signal !== null,
  );
  const primarySignal = activeProbes[0]?.signal ?? null;

  // --- OSCILLOSCOPE TRACE CALCULATION ---
  const scopeComputation = useMemo(() => {
    if (win.type !== 'oscilloscope') return null;
    const effectiveTimebase =
      win.timebaseNsPerDiv > 0
        ? win.timebaseNsPerDiv
        : primarySignal
          ? getAutoTimebaseNsPerDiv(primarySignal.freqMHz)
          : 50;

    const traces = activeProbes.map(({ probe, signal }) => ({
      probe,
      signal: signal!,
      data: computeScopeTrace(signal!, config, effectiveTimebase),
    }));

    const maxPeak = traces.reduce(
      (acc, t) => Math.max(acc, t.data.vpeak),
      1e-6,
    );
    const autoScaleV = getNiceScaleVPerDiv(maxPeak);
    const effectiveScaleVPerDiv =
      win.scaleMvPerDiv > 0 ? win.scaleMvPerDiv / 1000 : autoScaleV;

    return {
      effectiveTimebase,
      effectiveScaleVPerDiv,
      traces,
    };
  }, [
    win.type,
    win.timebaseNsPerDiv,
    win.scaleMvPerDiv,
    activeProbes,
    primarySignal,
    config,
  ]);

  // --- SPECTRUM ANALYZER TRACE CALCULATION ---
  const spectrumComputation = useMemo(() => {
    if (win.type !== 'spectrum') return null;
    const effectiveCenterMHz =
      win.centerFreqMHz !== null
        ? win.centerFreqMHz
        : (primarySignal?.freqMHz ?? 7.1);
    const effectiveSpanMHz =
      win.spanMHz > 0
        ? win.spanMHz
        : getAutoSpanMHz(effectiveCenterMHz);

    const traces = activeProbes.map(({ probe, signal }) => ({
      probe,
      signal: signal!,
      data: computeSpectrumTrace(
        signal!,
        config,
        effectiveCenterMHz,
        effectiveSpanMHz,
        win.rbwKHz,
      ),
    }));

    const maxPeakDbm = traces.reduce(
      (acc, t) => Math.max(acc, t.data.peakDbm),
      -120,
    );
    const autoRef = Math.ceil((maxPeakDbm + 10) / 10) * 10;
    const effectiveRefDbm =
      win.refLevelDbm !== null ? win.refLevelDbm : autoRef;
    const dbSpan = win.dbPerDiv * 8;
    const minDbm = effectiveRefDbm - dbSpan;

    return {
      effectiveCenterMHz,
      effectiveSpanMHz,
      effectiveRefDbm,
      minDbm,
      traces,
    };
  }, [
    win.type,
    win.centerFreqMHz,
    win.spanMHz,
    win.rbwKHz,
    win.refLevelDbm,
    win.dbPerDiv,
    activeProbes,
    primarySignal,
    config,
  ]);

  const stepTimebase = (dir: -1 | 1) => {
    const curr =
      win.timebaseNsPerDiv > 0
        ? win.timebaseNsPerDiv
        : (scopeComputation?.effectiveTimebase ?? 50);
    let idx = TIMEBASE_STEPS_NS.findIndex((s) => s >= curr);
    if (idx < 0) idx = TIMEBASE_STEPS_NS.length - 1;
    const nextIdx = Math.max(
      0,
      Math.min(TIMEBASE_STEPS_NS.length - 1, idx + dir),
    );
    onUpdateWindow({ timebaseNsPerDiv: TIMEBASE_STEPS_NS[nextIdx] });
  };

  const stepVertScale = (factor: number) => {
    const currV =
      win.scaleMvPerDiv > 0
        ? win.scaleMvPerDiv / 1000
        : (scopeComputation?.effectiveScaleVPerDiv ?? 0.01);
    const nextMv = Math.max(0.00001, currV * factor * 1000);
    onUpdateWindow({ scaleMvPerDiv: nextMv });
  };

  const stepProbeOffset = (probeId: string, delta: number) => {
    onUpdateWindow({
      probes: win.probes.map((p) =>
        p.id === probeId
          ? {
              ...p,
              verticalOffsetDiv: Math.max(
                -3,
                Math.min(3, +(p.verticalOffsetDiv + delta).toFixed(1)),
              ),
            }
          : p,
      ),
    });
  };

  const stepCenterFreq = (dir: -1 | 1) => {
    if (!spectrumComputation) return;
    const step = spectrumComputation.effectiveSpanMHz * 0.25;
    const nextCf = Math.max(
      0.0001,
      +(spectrumComputation.effectiveCenterMHz + dir * step).toFixed(6),
    );
    onUpdateWindow({ centerFreqMHz: nextCf });
  };

  const svgW = 500;
  const svgH = 220;

  return (
    <div
      onMouseDown={(e) => {
        e.stopPropagation();
        onFocus();
      }}
      style={{
        left: win.x,
        top: win.y,
        width: win.width,
        height: win.minimized ? 'auto' : win.height,
        zIndex: win.zIndex,
      }}
      className={`absolute rounded-lg bg-white/95 dark:bg-[#111622]/95 backdrop-blur-md border shadow-2xl flex flex-col overflow-hidden select-none ${
        isArmed
          ? 'border-emerald-500 ring-2 ring-emerald-500/30'
          : isFocused
            ? 'border-sky-600 dark:border-[#38BDF8]'
            : 'border-slate-300 dark:border-[#2D3748]'
      }`}
    >
      {/* Draggable Title Bar */}
      <div
        onMouseDown={(e) => {
          e.stopPropagation();
          onFocus();
          dragRef.current = {
            mode: 'move',
            startX: e.clientX,
            startY: e.clientY,
            origX: win.x,
            origY: win.y,
            origW: win.width,
            origH: win.height,
            compactAtStart: isCompact,
          };
        }}
        className={`${
          isCompact ? 'h-7 px-2' : 'h-8 px-2.5'
        } bg-slate-100 dark:bg-[#0B0F17] border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-1.5 cursor-move shrink-0`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {win.type === 'oscilloscope' ? (
            <Activity className="w-3.5 h-3.5 text-amber-600 dark:text-[#F59E0B] shrink-0" />
          ) : (
            <BarChart3 className="w-3.5 h-3.5 text-sky-600 dark:text-[#38BDF8] shrink-0" />
          )}
          <span className="text-[11px] font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
            {win.title}
          </span>
          {!isCompact && (
            <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#1A2234] font-mono text-[9.5px] text-slate-600 dark:text-[#94A3B8]">
              {win.probes.length}/4 CH
            </span>
          )}
        </div>

        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="flex items-center gap-1 shrink-0"
        >
          {/* Compact / Normal Mode Switch */}
          <div
            className="flex items-center rounded bg-slate-200/80 dark:bg-[#1A2234] p-0.5 border border-slate-300/80 dark:border-[#2D3748]"
            title="Switch between Compact (plot focus) and Normal (config & telemetry)"
          >
            <button
              type="button"
              onClick={() => handleSetDisplayMode('compact')}
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium flex items-center gap-0.5 cursor-pointer transition-colors ${
                isCompact
                  ? 'bg-white dark:bg-[#0B0F17] text-sky-700 dark:text-[#38BDF8] shadow-xs'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-2.5 h-2.5" />
              <span>Compact</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetDisplayMode('normal')}
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium flex items-center gap-0.5 cursor-pointer transition-colors ${
                !isCompact
                  ? 'bg-white dark:bg-[#0B0F17] text-sky-700 dark:text-[#38BDF8] shadow-xs'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-2.5 h-2.5" />
              <span>Normal</span>
            </button>
          </div>

          {!isCompact && (
            <button
              type="button"
              onClick={onSpawnSibling}
              title={`Open another ${win.type === 'oscilloscope' ? 'Oscilloscope' : 'Spectrum Analyzer'} window`}
              className="px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-600 dark:text-[#CBD5E1] hover:bg-slate-200 dark:hover:bg-[#1E293B] hover:text-slate-950 dark:hover:text-white flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>New</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMinimize}
            title={win.minimized ? 'Restore' : 'Minimize'}
            className="p-0.5 rounded text-slate-500 dark:text-[#94A3B8] hover:bg-slate-200 dark:hover:bg-[#1E293B] hover:text-slate-950 dark:hover:text-white cursor-pointer"
          >
            {win.minimized ? (
              <Maximize2 className="w-3 h-3" />
            ) : (
              <Minimize2 className="w-3 h-3" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close Instrument Window"
            className="p-0.5 rounded text-slate-500 dark:text-[#94A3B8] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!win.minimized && (
        <div
          className={`flex-1 flex flex-col min-h-0 ${
            isCompact ? 'p-1 gap-0' : 'p-2 gap-1.5'
          }`}
        >
          {/* NORMAL MODE ONLY: Multi-Probe Channel Strip */}
          {!isCompact && (
            <div className="flex flex-wrap items-center gap-1 shrink-0">
              {resolvedProbes.map(({ probe, signal }) => (
                <div
                  key={probe.id}
                  className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10.5px] font-mono transition-opacity ${
                    probe.enabled
                      ? 'bg-slate-50 dark:bg-[#0E1420] border-slate-300 dark:border-[#2D3748]'
                      : 'bg-slate-100/60 dark:bg-[#0B0F17]/60 border-slate-200 dark:border-[#1E293B] opacity-55'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: probe.color }}
                  />
                  <span
                    className="font-bold"
                    style={{ color: probe.color }}
                  >
                    CH{probe.channelIndex}
                  </span>
                  <select
                    value={probe.targetBlockId}
                    onChange={(e) =>
                      onChangeProbeTarget(probe.id, e.target.value)
                    }
                    className="bg-transparent text-slate-800 dark:text-[#E2E8F0] outline-none max-w-[105px] truncate text-[10px] font-sans cursor-pointer"
                  >
                    {blocks.map((b) => (
                      <option
                        key={b.id}
                        value={b.id}
                        className="bg-white dark:bg-[#111622]"
                      >
                        {b.name}
                      </option>
                    ))}
                  </select>
                  {signal && (
                    <span className="text-[9.5px] text-slate-500 dark:text-[#94A3B8] hidden sm:inline">
                      {win.type === 'oscilloscope'
                        ? formatFreqMHz(signal.freqMHz)
                        : `${signal.powerDbm.toFixed(1)}dBm`}
                    </span>
                  )}
                  {win.type === 'oscilloscope' && (
                    <div
                      className="flex items-center gap-0.5 ml-0.5 border-l border-slate-300 dark:border-[#2D3748] pl-1"
                      title="Vertical Offset (divisions)"
                    >
                      <button
                        type="button"
                        onClick={() => stepProbeOffset(probe.id, -0.5)}
                        className="px-0.5 text-[9px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        ▼
                      </button>
                      <span className="text-[8.5px] text-slate-500 dark:text-[#94A3B8] min-w-[20px] text-center">
                        {probe.verticalOffsetDiv >= 0 ? '+' : ''}
                        {probe.verticalOffsetDiv.toFixed(1)}
                      </span>
                      <button
                        type="button"
                        onClick={() => stepProbeOffset(probe.id, 0.5)}
                        className="px-0.5 text-[9px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        ▲
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleProbeEnabled(probe.id)}
                    title={probe.enabled ? 'Hide Channel' : 'Show Channel'}
                    className="text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    {probe.enabled ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveProbe(probe.id)}
                    title="Detach Probe"
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}

              {win.probes.length < 4 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onArmCanvasProbe}
                    title="Click to probe a wire or block on the schematic"
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                      isArmed
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-[#4ADE80]'
                        : 'bg-slate-100 dark:bg-[#1A2234] border-slate-300 dark:border-[#2D3748] text-slate-700 dark:text-[#CBD5E1] hover:border-sky-500'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>{isArmed ? 'Click Canvas...' : '+ Probe'}</span>
                  </button>

                  {blocks.length > 0 && (
                    <select
                      value={quickAddBlockId}
                      onChange={(e) => {
                        if (e.target.value) {
                          onAddProbeBlock(e.target.value);
                          setQuickAddBlockId('');
                        }
                      }}
                      className="h-5 px-1 rounded bg-slate-100 dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] text-[10px] text-slate-700 dark:text-[#CBD5E1] outline-none cursor-pointer"
                    >
                      <option value="">+ Stage...</option>
                      {blocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          )}

          {/* NORMAL MODE ONLY: Full Instrument Config Settings Strip */}
          {!isCompact && win.type === 'oscilloscope' && scopeComputation && (
            <div className="flex flex-wrap items-center gap-1.5 px-2 py-1 rounded bg-slate-100 dark:bg-[#0D131E] border border-slate-200 dark:border-[#1E293B] text-[10px] font-mono shrink-0">
              <div className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-[#64748B]">H:</span>
                <button
                  type="button"
                  onClick={() => stepTimebase(-1)}
                  className="px-1 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-500 cursor-pointer"
                >
                  -
                </button>
                <span className="text-slate-900 dark:text-[#E2E8F0] min-w-[60px] text-center">
                  {formatTimebase(scopeComputation.effectiveTimebase)}
                </span>
                <button
                  type="button"
                  onClick={() => stepTimebase(1)}
                  className="px-1 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-500 cursor-pointer"
                >
                  +
                </button>
                {win.timebaseNsPerDiv > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateWindow({ timebaseNsPerDiv: 0 })}
                    className="px-1 rounded text-sky-700 dark:text-[#38BDF8] hover:underline cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </div>

              <div className="h-3 w-px bg-slate-300 dark:bg-[#2D3748]" />

              <div className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-[#64748B]">V:</span>
                <button
                  type="button"
                  onClick={() => stepVertScale(0.5)}
                  className="px-1 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-500 cursor-pointer"
                >
                  -
                </button>
                <span className="text-slate-900 dark:text-[#E2E8F0] min-w-[60px] text-center">
                  {formatVoltsPerDiv(scopeComputation.effectiveScaleVPerDiv)}
                </span>
                <button
                  type="button"
                  onClick={() => stepVertScale(2)}
                  className="px-1 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-500 cursor-pointer"
                >
                  +
                </button>
                {win.scaleMvPerDiv > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateWindow({ scaleMvPerDiv: 0 })}
                    className="px-1 rounded text-sky-700 dark:text-[#38BDF8] hover:underline cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </div>

              <div className="h-3 w-px bg-slate-300 dark:bg-[#2D3748]" />

              <button
                type="button"
                onClick={() =>
                  onUpdateWindow({
                    coupling: win.coupling === 'RF 50Ω' ? 'AC' : 'RF 50Ω',
                  })
                }
                className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] text-slate-800 dark:text-[#CBD5E1] cursor-pointer"
              >
                {win.coupling}
              </button>

              <span className="text-slate-500 dark:text-[#64748B] ml-auto">
                Z0={config.systemImpedanceOhm}Ω
              </span>
            </div>
          )}

          {!isCompact && win.type === 'spectrum' && spectrumComputation && (
            <div className="flex flex-wrap items-center gap-1.5 px-2 py-1 rounded bg-slate-100 dark:bg-[#0D131E] border border-slate-200 dark:border-[#1E293B] text-[10px] font-mono shrink-0">
              <div className="flex items-center gap-0.5">
                <span className="text-slate-500 dark:text-[#64748B] mr-0.5">
                  CF:
                </span>
                <button
                  type="button"
                  onClick={() => stepCenterFreq(-1)}
                  title="Shift Center Freq Down"
                  className="px-1 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-500 cursor-pointer"
                >
                  ‹
                </button>
                <span className="text-sky-700 dark:text-[#38BDF8] font-semibold px-1">
                  {formatFreqMHz(spectrumComputation.effectiveCenterMHz)}
                </span>
                <button
                  type="button"
                  onClick={() => stepCenterFreq(1)}
                  title="Shift Center Freq Up"
                  className="px-1 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-500 cursor-pointer"
                >
                  ›
                </button>
                {win.centerFreqMHz !== null && (
                  <button
                    type="button"
                    onClick={() => onUpdateWindow({ centerFreqMHz: null })}
                    className="ml-0.5 text-[9.5px] text-sky-700 dark:text-[#38BDF8] hover:underline cursor-pointer"
                  >
                    Track
                  </button>
                )}
              </div>

              <div className="h-3 w-px bg-slate-300 dark:bg-[#2D3748]" />

              <label className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-[#64748B]">Span:</span>
                <select
                  value={win.spanMHz}
                  onChange={(e) =>
                    onUpdateWindow({ spanMHz: parseFloat(e.target.value) })
                  }
                  className="bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] rounded px-1 py-0.5 text-slate-900 dark:text-[#E2E8F0] outline-none cursor-pointer"
                >
                  <option value={0}>Auto</option>
                  {SPAN_OPTIONS_MHZ.map((opt) => (
                    <option key={opt.val} value={opt.val}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-[#64748B]">RBW:</span>
                <select
                  value={win.rbwKHz}
                  onChange={(e) =>
                    onUpdateWindow({ rbwKHz: parseFloat(e.target.value) })
                  }
                  className="bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] rounded px-1 py-0.5 text-slate-900 dark:text-[#E2E8F0] outline-none cursor-pointer"
                >
                  {RBW_OPTIONS_KHZ.map((rbw) => (
                    <option key={rbw} value={rbw}>
                      {rbw < 1 ? `${rbw * 1000} Hz` : `${rbw} kHz`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-[#64748B]">Ref:</span>
                <select
                  value={win.refLevelDbm === null ? 'auto' : win.refLevelDbm}
                  onChange={(e) =>
                    onUpdateWindow({
                      refLevelDbm:
                        e.target.value === 'auto'
                          ? null
                          : parseFloat(e.target.value),
                    })
                  }
                  className="bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] rounded px-1 py-0.5 text-slate-900 dark:text-[#E2E8F0] outline-none cursor-pointer"
                >
                  <option value="auto">Auto</option>
                  {[20, 10, 0, -10, -20, -40, -60, -80].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl > 0 ? `+${lvl}` : lvl} dBm
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-[#64748B]">Scale:</span>
                <select
                  value={win.dbPerDiv}
                  onChange={(e) =>
                    onUpdateWindow({ dbPerDiv: parseFloat(e.target.value) })
                  }
                  className="bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] rounded px-1 py-0.5 text-slate-900 dark:text-[#E2E8F0] outline-none cursor-pointer"
                >
                  {DB_DIV_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d} dB/div
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() =>
                  onUpdateWindow({ peakMarkerEnabled: !win.peakMarkerEnabled })
                }
                className={`px-1.5 py-0.5 rounded border text-[9.5px] cursor-pointer ${
                  win.peakMarkerEnabled
                    ? 'bg-sky-500/15 border-sky-500/60 text-sky-700 dark:text-[#38BDF8]'
                    : 'bg-white dark:bg-[#1A2234] border-slate-300 dark:border-[#2D3748] text-slate-500'
                }`}
              >
                M1 Peak
              </button>
            </div>
          )}

          {/* High-DPI Instrument Graticule Screen (Primary Focus in Compact Mode) */}
          <div
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = (e.clientX - rect.left) / rect.width;
              setHoverNormX(Math.max(0, Math.min(1, nx)));
            }}
            onMouseLeave={() => setHoverNormX(null)}
            className={`flex-1 ${
              isCompact ? 'min-h-[115px]' : 'min-h-[145px]'
            } rounded bg-[#060911] border border-slate-700/80 dark:border-[#1E293B] relative overflow-hidden`}
          >
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              preserveAspectRatio="none"
              className="w-full h-full block"
            >
              {/* 10x8 Division Graticule */}
              {Array.from({ length: 9 }, (_, i) => {
                const x = ((i + 1) / 10) * svgW;
                return (
                  <line
                    key={`gx-${i}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={svgH}
                    stroke={i === 4 ? '#233146' : '#151E2E'}
                    strokeWidth={i === 4 ? 1 : 0.75}
                    strokeDasharray={i === 4 ? undefined : '2 3'}
                  />
                );
              })}
              {Array.from({ length: 7 }, (_, i) => {
                const y = ((i + 1) / 8) * svgH;
                return (
                  <line
                    key={`gy-${i}`}
                    x1={0}
                    y1={y}
                    x2={svgW}
                    y2={y}
                    stroke={i === 3 ? '#25354B' : '#151E2E'}
                    strokeWidth={i === 3 ? 1 : 0.75}
                    strokeDasharray={i === 3 ? undefined : '2 3'}
                  />
                );
              })}

              {/* OSCILLOSCOPE WAVEFORMS */}
              {win.type === 'oscilloscope' &&
                scopeComputation &&
                scopeComputation.traces.map(({ probe, data }) => {
                  const totalNs = scopeComputation.effectiveTimebase * 10;
                  const scaleV = scopeComputation.effectiveScaleVPerDiv;
                  const midY =
                    svgH / 2 - probe.verticalOffsetDiv * (svgH / 8);

                  const pathStr = data.points
                    .map((pt, idx) => {
                      const px = (pt.tNs / totalNs) * svgW;
                      const py = midY - (pt.v / scaleV) * (svgH / 8);
                      return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${Math.max(2, Math.min(svgH - 2, py)).toFixed(1)}`;
                    })
                    .join(' ');

                  return (
                    <g key={probe.id}>
                      <line
                        x1={0}
                        y1={midY}
                        x2={6}
                        y2={midY}
                        stroke={probe.color}
                        strokeWidth={1.6}
                      />
                      <path
                        d={pathStr}
                        fill="none"
                        stroke={probe.color}
                        strokeWidth={1.75}
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                  );
                })}

              {/* SPECTRUM ANALYZER TRACES */}
              {win.type === 'spectrum' &&
                spectrumComputation &&
                spectrumComputation.traces.map(({ probe, data }, traceIdx) => {
                  const { effectiveRefDbm, minDbm } = spectrumComputation;
                  const dbRange = Math.max(10, effectiveRefDbm - minDbm);
                  const startF = data.bins[0]?.freqMHz ?? 0;
                  const endF =
                    data.bins[data.bins.length - 1]?.freqMHz ?? startF + 1;
                  const fSpan = Math.max(1e-6, endF - startF);

                  const pathStr = data.bins
                    .map((bin, idx) => {
                      const px = ((bin.freqMHz - startF) / fSpan) * svgW;
                      const normY = (effectiveRefDbm - bin.dbm) / dbRange;
                      const py = Math.max(
                        2,
                        Math.min(svgH - 2, normY * svgH),
                      );
                      return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
                    })
                    .join(' ');

                  const peakX = ((data.peakFreqMHz - startF) / fSpan) * svgW;
                  const peakY = Math.max(
                    8,
                    Math.min(
                      svgH - 8,
                      ((effectiveRefDbm - data.peakDbm) / dbRange) * svgH,
                    ),
                  );

                  return (
                    <g key={probe.id}>
                      <path
                        d={pathStr}
                        fill="none"
                        stroke={probe.color}
                        strokeWidth={1.7}
                        vectorEffect="non-scaling-stroke"
                      />
                      {win.peakMarkerEnabled && traceIdx === 0 && (
                        <g transform={`translate(${peakX}, ${peakY})`}>
                          <path
                            d="M 0 -5 L 4 0 L 0 5 L -4 0 Z"
                            fill={probe.color}
                          />
                          <text
                            x={6}
                            y={-2}
                            fill={probe.color}
                            fontSize="9.5"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="700"
                          >
                            M1 {data.peakDbm.toFixed(1)}dBm
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

              {/* Hover Crosshair */}
              {hoverNormX !== null && (
                <line
                  x1={hoverNormX * svgW}
                  y1={0}
                  x2={hoverNormX * svgW}
                  y2={svgH}
                  stroke="#94A3B8"
                  strokeOpacity={0.6}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              )}
            </svg>

            {/* COMPACT MODE: Minimal Translucent Plot Overlay Badges */}
            {isCompact && (
              <>
                <div className="absolute top-1 left-1.5 flex flex-wrap items-center gap-1 pointer-events-none">
                  {win.type === 'oscilloscope' &&
                    scopeComputation?.traces.map(({ probe, signal, data }) => (
                      <span
                        key={probe.id}
                        className="px-1.5 py-0.5 rounded bg-[#0B0F17]/80 border font-mono text-[8.5px] leading-none"
                        style={{ borderColor: probe.color, color: probe.color }}
                      >
                        CH{probe.channelIndex} {signal.block.name.slice(0, 10)} ·{' '}
                        {formatVoltage(data.vpp)}
                      </span>
                    ))}
                  {win.type === 'spectrum' &&
                    spectrumComputation?.traces.map(({ probe, signal, data }) => (
                      <span
                        key={probe.id}
                        className="px-1.5 py-0.5 rounded bg-[#0B0F17]/80 border font-mono text-[8.5px] leading-none"
                        style={{ borderColor: probe.color, color: probe.color }}
                      >
                        CH{probe.channelIndex} {signal.block.name.slice(0, 10)} ·{' '}
                        {data.peakDbm.toFixed(1)}dBm
                      </span>
                    ))}
                </div>

                {win.type === 'oscilloscope' && scopeComputation && (
                  <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between font-mono text-[8.5px] text-slate-400 pointer-events-none">
                    <span>
                      {formatTimebase(scopeComputation.effectiveTimebase)} ·{' '}
                      {formatVoltsPerDiv(scopeComputation.effectiveScaleVPerDiv)}
                    </span>
                    <span>{win.coupling}</span>
                  </div>
                )}

                {win.type === 'spectrum' && spectrumComputation && (
                  <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between font-mono text-[8.5px] text-slate-400 pointer-events-none">
                    <span>
                      CF {formatFreqMHz(spectrumComputation.effectiveCenterMHz)}
                    </span>
                    <span>
                      Span{' '}
                      {spectrumComputation.effectiveSpanMHz < 1
                        ? `${(spectrumComputation.effectiveSpanMHz * 1000).toFixed(0)}k`
                        : `${spectrumComputation.effectiveSpanMHz}M`}{' '}
                      · RBW {win.rbwKHz}k
                    </span>
                  </div>
                )}
              </>
            )}

            {/* NORMAL MODE: Spectrum Axis Corner Labels */}
            {!isCompact && win.type === 'spectrum' && spectrumComputation && (
              <>
                <div className="absolute top-1 left-1.5 font-mono text-[9px] text-slate-400 pointer-events-none">
                  Ref {spectrumComputation.effectiveRefDbm.toFixed(0)} dBm ·{' '}
                  {win.dbPerDiv} dB/div
                </div>
                <div className="absolute bottom-1 left-1.5 font-mono text-[9px] text-slate-400 pointer-events-none">
                  Start{' '}
                  {formatFreqMHz(
                    Math.max(
                      0,
                      spectrumComputation.effectiveCenterMHz -
                        spectrumComputation.effectiveSpanMHz / 2,
                    ),
                  )}
                </div>
                <div className="absolute bottom-1 right-1.5 font-mono text-[9px] text-slate-400 pointer-events-none">
                  Stop{' '}
                  {formatFreqMHz(
                    spectrumComputation.effectiveCenterMHz +
                      spectrumComputation.effectiveSpanMHz / 2,
                  )}
                </div>
              </>
            )}

            {/* Hover Measurement Badge (Both Modes) */}
            {hoverNormX !== null && (
              <div className="absolute top-1 right-1.5 px-1.5 py-0.5 rounded bg-[#0B0F17]/90 border border-slate-700 font-mono text-[9px] text-slate-200 pointer-events-none">
                {win.type === 'oscilloscope' && scopeComputation ? (
                  <>
                    t ={' '}
                    {(
                      hoverNormX *
                      scopeComputation.effectiveTimebase *
                      10
                    ).toFixed(1)}{' '}
                    ns
                  </>
                ) : win.type === 'spectrum' && spectrumComputation ? (
                  (() => {
                    const startF = Math.max(
                      0,
                      spectrumComputation.effectiveCenterMHz -
                        spectrumComputation.effectiveSpanMHz / 2,
                    );
                    const f =
                      startF +
                      hoverNormX * spectrumComputation.effectiveSpanMHz;
                    const primaryBins =
                      spectrumComputation.traces[0]?.data.bins ?? [];
                    const bin =
                      primaryBins[
                        Math.min(
                          primaryBins.length - 1,
                          Math.round(hoverNormX * (primaryBins.length - 1)),
                        )
                      ];
                    return (
                      <>
                        {formatFreqMHz(f)}
                        {bin ? ` · ${bin.dbm.toFixed(1)} dBm` : ''}
                      </>
                    );
                  })()
                ) : null}
              </div>
            )}

            {activeProbes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-center px-4">
                <span className="font-mono text-[10.5px] text-slate-400">
                  No active probes attached.
                  {isCompact
                    ? ' Switch to Normal or click schematic wires.'
                    : ' Click "+ Probe" then click any schematic block or wire.'}
                </span>
              </div>
            )}
          </div>

          {/* NORMAL MODE ONLY: Detailed "More Info" Multi-Channel Engineering Readout Panel */}
          {!isCompact && (
            <div className="max-h-28 overflow-y-auto rounded bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] px-2 py-1.5 font-mono text-[9.5px] space-y-1.5 shrink-0">
              {win.type === 'oscilloscope' &&
                scopeComputation &&
                scopeComputation.traces.map(({ probe, signal, data }) => (
                  <div
                    key={probe.id}
                    className="pb-1 border-b last:border-b-0 border-slate-200/80 dark:border-[#1E293B]/70 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-semibold truncate max-w-[160px]"
                        style={{ color: probe.color }}
                      >
                        CH{probe.channelIndex} · {signal.block.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {data.isClipped ? (
                          <span className="px-1 rounded bg-red-500/20 text-red-600 dark:text-red-400 font-bold">
                            CLIPPED
                          </span>
                        ) : (
                          <span className="px-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-[#22C55E]">
                            LINEAR
                          </span>
                        )}
                        {data.isDigital && (
                          <span className="px-1 rounded bg-sky-500/15 text-sky-600 dark:text-[#38BDF8]">
                            DIGITAL
                          </span>
                        )}
                        {signal.isLoSource && (
                          <span className="px-1 rounded bg-violet-500/15 text-violet-600 dark:text-[#A78BFA]">
                            LO DRIVE
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-x-2 text-[9px] text-slate-600 dark:text-[#94A3B8]">
                      <span>
                        Vpp:{' '}
                        <strong className="text-slate-900 dark:text-[#E2E8F0]">
                          {formatVoltage(data.vpp)}
                        </strong>
                      </span>
                      <span>
                        Vrms:{' '}
                        <strong className="text-slate-900 dark:text-[#E2E8F0]">
                          {formatVoltage(data.vrms).replace('pp', 'rms')}
                        </strong>
                      </span>
                      <span>
                        Freq:{' '}
                        <strong className="text-sky-700 dark:text-[#38BDF8]">
                          {formatFreqMHz(data.freqMHz)}
                        </strong>
                      </span>
                      <span>
                        Pout:{' '}
                        <strong className="text-emerald-700 dark:text-[#22C55E]">
                          {data.powerDbm.toFixed(1)} dBm
                        </strong>
                      </span>
                      <span>
                        Cum G:{' '}
                        <strong className="text-slate-800 dark:text-[#CBD5E1]">
                          {signal.cumGainDb >= 0 ? '+' : ''}
                          {signal.cumGainDb.toFixed(1)} dB
                        </strong>
                      </span>
                      <span>
                        Cum NF:{' '}
                        <strong className="text-sky-700 dark:text-[#38BDF8]">
                          {signal.cumNfDb.toFixed(2)} dB
                        </strong>
                      </span>
                      <span>
                        BW:{' '}
                        <strong className="text-slate-800 dark:text-[#CBD5E1]">
                          {signal.bandwidthKHz.toFixed(0)} kHz
                        </strong>
                      </span>
                      <span>
                        P1dB Mgn:{' '}
                        <strong
                          className={
                            signal.p1dbHeadroomDb < 3
                              ? 'text-red-600 dark:text-[#EF4444]'
                              : 'text-slate-800 dark:text-[#CBD5E1]'
                          }
                        >
                          {signal.p1dbHeadroomDb >= 500
                            ? '∞'
                            : `${signal.p1dbHeadroomDb.toFixed(1)} dB`}
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}

              {win.type === 'spectrum' &&
                spectrumComputation &&
                spectrumComputation.traces.map(({ probe, signal, data }) => (
                  <div
                    key={probe.id}
                    className="pb-1 border-b last:border-b-0 border-slate-200/80 dark:border-[#1E293B]/70 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-semibold truncate max-w-[170px]"
                        style={{ color: probe.color }}
                      >
                        CH{probe.channelIndex} · {signal.block.name}
                      </span>
                      <span className="text-slate-500 dark:text-[#94A3B8]">
                        Pk @ {formatFreqMHz(data.peakFreqMHz)} (
                        <strong className="text-emerald-700 dark:text-[#22C55E]">
                          {data.peakDbm.toFixed(1)} dBm
                        </strong>
                        )
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-x-2 text-[9px] text-slate-600 dark:text-[#94A3B8]">
                      <span>
                        DANL:{' '}
                        <strong className="text-slate-800 dark:text-[#CBD5E1]">
                          {data.noiseFloorDbm.toFixed(1)} dBm
                        </strong>
                      </span>
                      <span>
                        SNR(RBW):{' '}
                        <strong className="text-blue-700 dark:text-[#60A5FA]">
                          {data.snrInRbwDb.toFixed(1)} dB
                        </strong>
                      </span>
                      <span>
                        Cum NF:{' '}
                        <strong className="text-sky-700 dark:text-[#38BDF8]">
                          {signal.cumNfDb.toFixed(2)} dB
                        </strong>
                      </span>
                      <span>
                        OIP3:{' '}
                        <strong className="text-amber-700 dark:text-[#F59E0B]">
                          {signal.cumOip3Dbm >= 95
                            ? '+99 dBm'
                            : `${signal.cumOip3Dbm.toFixed(1)} dBm`}
                        </strong>
                      </span>
                      <span>
                        IMD3:{' '}
                        <strong className="text-amber-700 dark:text-[#F59E0B]">
                          {data.imd3Dbm !== null
                            ? `${data.imd3Dbm.toFixed(1)} dBm`
                            : 'Below Floor'}
                        </strong>
                      </span>
                      <span>
                        Cum G:{' '}
                        <strong className="text-emerald-700 dark:text-[#22C55E]">
                          {signal.cumGainDb >= 0 ? '+' : ''}
                          {signal.cumGainDb.toFixed(1)} dB
                        </strong>
                      </span>
                      {signal.imageFreqMHz !== undefined ? (
                        <span className="col-span-2">
                          Image Spur:{' '}
                          <strong className="text-amber-700 dark:text-[#F59E0B]">
                            {formatFreqMHz(signal.imageFreqMHz)}
                          </strong>
                        </span>
                      ) : (
                        <span className="col-span-2">
                          Passband BW:{' '}
                          <strong className="text-slate-800 dark:text-[#CBD5E1]">
                            {signal.bandwidthKHz.toFixed(0)} kHz
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Resize Grip */}
      {!win.minimized && (
        <div
          onMouseDown={(e) => {
            e.stopPropagation();
            onFocus();
            dragRef.current = {
              mode: 'resize',
              startX: e.clientX,
              startY: e.clientY,
              origX: win.x,
              origY: win.y,
              origW: win.width,
              origH: win.height,
              compactAtStart: isCompact,
            };
          }}
          title="Drag to resize window"
          className="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize flex items-end justify-end p-0.5 text-slate-400 dark:text-[#475569] hover:text-sky-500"
        >
          <svg viewBox="0 0 10 10" className="w-2.5 h-2.5">
            <path
              d="M9 1L1 9M9 5L5 9"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
};
