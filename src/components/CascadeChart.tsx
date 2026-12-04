import React, { useMemo, useState } from 'react';
import { StageResult } from '../types/rf';

interface CascadeChartProps {
  theme: 'light' | 'dark';
  stages: StageResult[];
  selectedId: string | null;
  onSelectStage: (id: string) => void;
  height?: number;
  showSfdr?: boolean;
}

interface SeriesDef {
  key: 'gain' | 'nf' | 'iip3' | 'snr' | 'sfdr';
  label: string;
  lightColor: string;
  darkColor: string;
  unit: string;
  getValue: (s: StageResult) => number | null;
}

const ALL_SERIES: SeriesDef[] = [
  {
    key: 'gain',
    label: 'Gain',
    lightColor: '#16A34A',
    darkColor: '#22C55E',
    unit: 'dB',
    getValue: (s) => s.cumGainDb,
  },
  {
    key: 'nf',
    label: 'NF',
    lightColor: '#0284C7',
    darkColor: '#38BDF8',
    unit: 'dB',
    getValue: (s) => s.cumNfDb,
  },
  {
    key: 'iip3',
    label: 'IIP3',
    lightColor: '#D97706',
    darkColor: '#F59E0B',
    unit: 'dBm',
    getValue: (s) => (s.cumIip3Dbm >= 95 ? null : s.cumIip3Dbm),
  },
  {
    key: 'snr',
    label: 'SNR',
    lightColor: '#2563EB',
    darkColor: '#60A5FA',
    unit: 'dB',
    getValue: (s) => s.snrDb,
  },
  {
    key: 'sfdr',
    label: 'SFDR',
    lightColor: '#7C3AED',
    darkColor: '#A78BFA',
    unit: 'dB',
    getValue: (s) => (s.cumIip3Dbm >= 95 ? null : s.sfdrDb),
  },
];

export const CascadeChart: React.FC<CascadeChartProps> = ({
  theme,
  stages,
  selectedId,
  onSelectStage,
  height = 220,
  showSfdr = false,
}) => {
  const isLight = theme === 'light';
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [visible, setVisible] = useState<Record<string, boolean>>({
    gain: true,
    nf: true,
    iip3: true,
    snr: true,
    sfdr: showSfdr,
  });

  const activeSeries = useMemo(
    () =>
      ALL_SERIES.filter((s) =>
        s.key === 'sfdr' ? showSfdr && visible.sfdr : visible[s.key],
      ),
    [visible, showSfdr],
  );

  const width = 292;
  const padL = 30;
  const padR = 42;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { minVal, maxVal } = useMemo(() => {
    if (stages.length === 0 || activeSeries.length === 0) {
      return { minVal: -20, maxVal: 60 };
    }
    let min = Infinity;
    let max = -Infinity;
    for (const s of stages) {
      for (const ser of activeSeries) {
        const v = ser.getValue(s);
        if (v !== null && Number.isFinite(v)) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { minVal: -20, maxVal: 60 };
    }
    const span = Math.max(10, max - min);
    return {
      minVal: Math.floor(min - span * 0.12),
      maxVal: Math.ceil(max + span * 0.12),
    };
  }, [stages, activeSeries]);

  const xForIdx = (idx: number) => {
    if (stages.length <= 1) return padL + plotW / 2;
    return padL + (idx / (stages.length - 1)) * plotW;
  };

  const yForVal = (val: number) => {
    const t = (val - minVal) / Math.max(1e-6, maxVal - minVal);
    return padT + plotH * (1 - t);
  };

  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const activeStageIdx = useMemo(() => {
    if (hoverIdx !== null) return hoverIdx;
    const sel = stages.findIndex((s) => s.block.id === selectedId);
    return sel >= 0 ? sel : null;
  }, [hoverIdx, stages, selectedId]);

  const rightLabels = useMemo(() => {
    const items: {
      key: string;
      label: string;
      color: string;
      y: number;
      x: number;
    }[] = [];
    for (const ser of activeSeries) {
      let lastX = padL + plotW;
      let lastY: number | null = null;
      for (let i = stages.length - 1; i >= 0; i--) {
        const v = ser.getValue(stages[i]);
        if (v !== null && Number.isFinite(v)) {
          lastX = xForIdx(i);
          lastY = yForVal(v);
          break;
        }
      }
      if (lastY !== null) {
        items.push({
          key: ser.key,
          label: ser.label,
          color: isLight ? ser.lightColor : ser.darkColor,
          y: lastY,
          x: lastX + 5,
        });
      }
    }
    items.sort((a, b) => a.y - b.y);
    const minSep = 11;
    for (let i = 1; i < items.length; i++) {
      if (items[i].y - items[i - 1].y < minSep) {
        items[i].y = items[i - 1].y + minSep;
      }
    }
    for (let i = 0; i < items.length; i++) {
      items[i].y = Math.min(padT + plotH + 2, Math.max(padT + 4, items[i].y));
    }
    return items;
  }, [activeSeries, stages, minVal, maxVal, plotH, plotW, isLight]);

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const gridLineColor = isLight ? '#E2E8F0' : '#1E293B';
  const tickTextColor = '#64748B';
  const activeTickColor = isLight ? '#0284C7' : '#38BDF8';
  const dotFill = isLight ? '#FFFFFF' : '#0B0F17';

  return (
    <div className="select-none">
      {/* Interactive Legend Toggles */}
      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
        {ALL_SERIES.filter((s) => showSfdr || s.key !== 'sfdr').map((ser) => {
          const isOn = visible[ser.key];
          const color = isLight ? ser.lightColor : ser.darkColor;
          return (
            <button
              key={ser.key}
              type="button"
              onClick={() =>
                setVisible((prev) => ({ ...prev, [ser.key]: !prev[ser.key] }))
              }
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono flex items-center gap-1 border transition-opacity cursor-pointer ${
                isOn
                  ? 'bg-white dark:bg-[#0B0F17] border-slate-300 dark:border-[#2D3748] text-slate-800 dark:text-[#E2E8F0]'
                  : 'bg-transparent border-slate-200 dark:border-[#1E293B] text-slate-400 dark:text-[#475569] opacity-60'
              }`}
            >
              <span
                className="w-2 h-0.5 inline-block"
                style={{ backgroundColor: color }}
              />
              {ser.label}
            </button>
          );
        })}
      </div>

      {/* SVG Plot */}
      <div className="relative bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] rounded-[5px] p-1">
        {stages.length === 0 ? (
          <div
            style={{ height }}
            className="flex items-center justify-center text-[11px] text-slate-500 dark:text-[#64748B]"
          >
            Add stages to plot cascade profile
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block overflow-visible"
            onMouseLeave={() => setHoverIdx(null)}
          >
            {gridTicks.map((t, i) => {
              const y = padT + plotH * t;
              const val = maxVal - t * (maxVal - minVal);
              return (
                <g key={i}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + plotW}
                    y2={y}
                    stroke={gridLineColor}
                    strokeWidth={0.75}
                  />
                  <text
                    x={padL - 4}
                    y={y + 3}
                    textAnchor="end"
                    fill={tickTextColor}
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {val.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {stages.map((s, idx) => {
              const x = xForIdx(idx);
              return (
                <g key={s.block.id}>
                  <line
                    x1={x}
                    y1={padT}
                    x2={x}
                    y2={padT + plotH}
                    stroke={gridLineColor}
                    strokeWidth={0.6}
                    strokeDasharray="2 2"
                  />
                  <text
                    x={x}
                    y={height - 6}
                    textAnchor="middle"
                    fill={
                      s.block.id === selectedId || hoverIdx === idx
                        ? activeTickColor
                        : tickTextColor
                    }
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    S{s.stageIndex}
                  </text>
                </g>
              );
            })}

            {activeStageIdx !== null && stages[activeStageIdx] && (
              <line
                x1={xForIdx(activeStageIdx)}
                y1={padT}
                x2={xForIdx(activeStageIdx)}
                y2={padT + plotH}
                stroke={activeTickColor}
                strokeOpacity={0.5}
                strokeWidth={1}
              />
            )}

            {activeSeries.map((ser) => {
              const color = isLight ? ser.lightColor : ser.darkColor;
              const pts: { x: number; y: number; idx: number }[] = [];
              stages.forEach((s, idx) => {
                const v = ser.getValue(s);
                if (v !== null && Number.isFinite(v)) {
                  pts.push({ x: xForIdx(idx), y: yForVal(v), idx });
                }
              });
              const d = buildSmoothPath(pts);
              return (
                <g key={ser.key}>
                  {d && (
                    <path
                      d={d}
                      fill="none"
                      stroke={color}
                      strokeWidth={1.75}
                      strokeLinecap="round"
                    />
                  )}
                  {pts.map((pt) => (
                    <circle
                      key={pt.idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={
                        hoverIdx === pt.idx ||
                        stages[pt.idx].block.id === selectedId
                          ? 3.2
                          : 2.1
                      }
                      fill={dotFill}
                      stroke={color}
                      strokeWidth={1.5}
                    />
                  ))}
                </g>
              );
            })}

            {rightLabels.map((lbl) => (
              <text
                key={`lbl-${lbl.key}`}
                x={lbl.x}
                y={lbl.y + 3}
                fill={lbl.color}
                fontSize="9.5"
                fontFamily="Inter, sans-serif"
                fontWeight="600"
              >
                {lbl.label}
              </text>
            ))}

            {stages.map((s, idx) => {
              const x = xForIdx(idx);
              const colW =
                stages.length > 1 ? plotW / (stages.length - 1) : plotW;
              return (
                <rect
                  key={`hit-${s.block.id}`}
                  x={x - colW / 2}
                  y={padT}
                  width={colW}
                  height={plotH + 16}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onClick={() => onSelectStage(s.block.id)}
                />
              );
            })}
          </svg>
        )}

        {/* Compact Stage Readout Strip under Chart */}
        {activeStageIdx !== null && stages[activeStageIdx] && (
          <div className="mt-1 px-1.5 py-1 bg-slate-50 dark:bg-[#131926] border border-slate-200 dark:border-[#1E293B] rounded text-[10px] font-mono flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
            <span className="text-slate-900 dark:text-[#E2E8F0] font-sans font-medium truncate max-w-[120px]">
              S{stages[activeStageIdx].stageIndex}:{' '}
              {stages[activeStageIdx].block.name}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-emerald-700 dark:text-[#22C55E]">
                G:{stages[activeStageIdx].cumGainDb >= 0 ? '+' : ''}
                {stages[activeStageIdx].cumGainDb.toFixed(1)}
              </span>
              <span className="text-sky-700 dark:text-[#38BDF8]">
                NF:{stages[activeStageIdx].cumNfDb.toFixed(2)}
              </span>
              <span className="text-amber-700 dark:text-[#F59E0B]">
                IIP3:
                {stages[activeStageIdx].cumIip3Dbm >= 95
                  ? '+99'
                  : stages[activeStageIdx].cumIip3Dbm.toFixed(1)}
              </span>
              <span className="text-blue-700 dark:text-[#60A5FA]">
                SNR:{stages[activeStageIdx].snrDb.toFixed(1)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
