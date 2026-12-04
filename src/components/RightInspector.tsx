import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatFreqMHz } from '../engine/cascadeMath';
import {
  CascadeSummary,
  RFBlock,
  RFConnection,
  StageResult,
  SystemConfig,
} from '../types/rf';
import { CascadeChart } from './CascadeChart';

export type InspectorTab = 'Properties' | 'Cascade Plot' | 'Stage Table';

interface RightInspectorProps {
  theme: 'light' | 'dark';
  collapsed: boolean;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  selectedBlock: RFBlock | null;
  selectedStageResult: StageResult | null;
  allBlocks: RFBlock[];
  connections: RFConnection[];
  summary: CascadeSummary;
  config: SystemConfig;
  onUpdateBlock: (id: string, patch: Partial<RFBlock>) => void;
  onUpdateConfig: (patch: Partial<SystemConfig>) => void;
  onDeleteBlock: (id: string) => void;
  onMoveBlockOrder: (id: string, direction: -1 | 1) => void;
  onSelectBlock: (id: string) => void;
  onSelectConnection?: (id: string | null) => void;
  onAttachLoToMixer: (mixerId: string) => void;
  onExportPdf?: () => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  theme,
  collapsed,
  activeTab,
  onChangeTab,
  selectedBlock,
  selectedStageResult,
  allBlocks,
  connections,
  summary,
  config,
  onUpdateBlock,
  onUpdateConfig,
  onDeleteBlock,
  onMoveBlockOrder,
  onSelectBlock,
  onSelectConnection,
  onAttachLoToMixer,
  onExportPdf,
}) => {
  const [plotOpen, setPlotOpen] = useState(true);

  if (collapsed) return null;

  const isPassiveLoss =
    selectedBlock &&
    (selectedBlock.category === 'FILTER' ||
      selectedBlock.category === 'ATTENUATOR') &&
    selectedBlock.gainDb <= 0;

  const mixerBlocks = allBlocks.filter((b) => b.category === 'MIXER');
  const linkedLoConn = selectedBlock
    ? connections.find(
        (c) => c.toId === selectedBlock.id && c.toPort === 'LO',
      )
    : undefined;
  const linkedLoForSelectedMixer = selectedBlock
    ? allBlocks.find(
        (b) =>
          (linkedLoConn && b.id === linkedLoConn.fromId) ||
          (b.symbolKey === 'lo_synth' && b.targetMixerId === selectedBlock.id),
      )
    : undefined;

  const selectedLoConn =
    selectedBlock?.symbolKey === 'lo_synth'
      ? connections.find(
          (c) => c.fromId === selectedBlock.id && c.toPort === 'LO',
        )
      : undefined;

  const selectedBlockIssues = selectedBlock
    ? summary.interconnectionIssues.filter(
        (iss) => iss.blockId === selectedBlock.id,
      )
    : [];

  const inlineOrderIds = summary.orderedInlineIds;
  const inlineIdx = selectedBlock
    ? inlineOrderIds.indexOf(selectedBlock.id)
    : -1;

  return (
    <aside className="w-80 bg-white dark:bg-[#111622] border-l border-slate-200 dark:border-[#1E293B] flex flex-col shrink-0 select-none overflow-hidden">
      {/* Top Panel Tabs */}
      <div className="h-9 bg-slate-100 dark:bg-[#0E131E] border-b border-slate-200 dark:border-[#1E293B] flex items-stretch shrink-0">
        {(['Properties', 'Cascade Plot', 'Stage Table'] as InspectorTab[]).map(
          (tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => onChangeTab(tab)}
                className={`flex-1 text-[12px] font-medium transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-slate-950 dark:text-white border-sky-600 dark:border-[#38BDF8] bg-white dark:bg-[#131926]'
                    : 'text-slate-600 dark:text-[#94A3B8] border-transparent hover:text-slate-900 dark:hover:text-[#E2E8F0] hover:bg-slate-200/60 dark:hover:bg-[#151C2C]'
                }`}
              >
                {tab}
              </button>
            );
          },
        )}
      </div>

      {/* Tab Body */}
      {activeTab === 'Properties' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5">
            {selectedBlock ? (
              <>
                <div>
                  <input
                    type="text"
                    value={selectedBlock.name}
                    onChange={(e) =>
                      onUpdateBlock(selectedBlock.id, { name: e.target.value })
                    }
                    className="w-full bg-transparent text-[13px] font-bold text-slate-950 dark:text-[#F1F5F9] border-b border-transparent focus:border-sky-600 dark:focus:border-[#38BDF8] outline-none pb-0.5"
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
                    <span>
                      {selectedBlock.category === 'MIXER'
                        ? 'Conversion Gain'
                        : selectedBlock.category === 'SOURCE'
                          ? selectedBlock.symbolKey === 'lo_synth'
                            ? 'Local Oscillator Source'
                            : 'RF Signal Source'
                          : selectedBlock.category === 'FILTER'
                            ? 'Passive Filter Stage'
                            : selectedBlock.category === 'ATTENUATOR'
                              ? 'Passive Control Stage'
                              : selectedBlock.category === 'CONVERTER'
                                ? 'Data Converter / DSP'
                                : 'Active Gain Stage'}
                    </span>
                    {selectedStageResult && (
                      <span className="font-mono text-[10px] text-slate-400 dark:text-[#64748B]">
                        Stage {selectedStageResult.stageIndex}
                      </span>
                    )}
                  </div>
                </div>

                {selectedBlock.symbolKey === 'lo_synth' ? (
                  <div className="space-y-1.5">
                    <PropInputRow
                      label="LO Frequency"
                      value={selectedBlock.centerFreqMHz}
                      unit="MHz"
                      step={0.005}
                      min={0.001}
                      onChange={(val) => {
                        onUpdateBlock(selectedBlock.id, { centerFreqMHz: val });
                        if (selectedBlock.targetMixerId) {
                          onUpdateBlock(selectedBlock.targetMixerId, {
                            loFreqMHz: val,
                          });
                        }
                      }}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] text-slate-700 dark:text-[#CBD5E1]">
                        Target Mixer
                      </span>
                      <select
                        value={
                          selectedLoConn?.toId ??
                          selectedBlock.targetMixerId ??
                          ''
                        }
                        onChange={(e) => {
                          const targetId = e.target.value || undefined;
                          onUpdateBlock(selectedBlock.id, {
                            targetMixerId: targetId,
                          });
                          if (targetId) {
                            onUpdateBlock(targetId, {
                              loFreqMHz: selectedBlock.centerFreqMHz,
                            });
                          }
                        }}
                        className="w-40 h-7 px-2 bg-slate-50 dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] rounded text-[11.5px] text-slate-900 dark:text-[#E2E8F0] outline-none focus:border-sky-600 dark:focus:border-[#38BDF8]"
                      >
                        <option value="">Unlinked</option>
                        {mixerBlocks.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {selectedBlock.category !== 'SOURCE' && (
                      <>
                        <PropInputRow
                          label="Gain"
                          value={selectedBlock.gainDb}
                          unit="dB"
                          step={0.5}
                          onChange={(val) =>
                            onUpdateBlock(selectedBlock.id, {
                              gainDb: val,
                              ...(selectedBlock.category === 'FILTER' ||
                              selectedBlock.category === 'ATTENUATOR'
                                ? val <= 0
                                  ? { noiseFigureDb: Math.abs(val) }
                                  : {}
                                : {}),
                            })
                          }
                        />
                        <PropInputRow
                          label="Noise Figure"
                          value={
                            isPassiveLoss
                              ? Math.abs(selectedBlock.gainDb)
                              : selectedBlock.noiseFigureDb
                          }
                          unit="dB"
                          step={0.1}
                          min={0}
                          disabled={Boolean(isPassiveLoss)}
                          hint={isPassiveLoss ? '|Loss|' : undefined}
                          onChange={(val) =>
                            onUpdateBlock(selectedBlock.id, {
                              noiseFigureDb: Math.max(0, val),
                            })
                          }
                        />
                        <PropInputRow
                          label="IIP3"
                          value={selectedBlock.iip3Dbm}
                          unit="dBm"
                          step={1}
                          onChange={(val) =>
                            onUpdateBlock(selectedBlock.id, { iip3Dbm: val })
                          }
                        />
                        <PropInputRow
                          label="P1dB"
                          value={selectedBlock.p1dbInputDbm}
                          unit="dBm"
                          step={1}
                          onChange={(val) =>
                            onUpdateBlock(selectedBlock.id, {
                              p1dbInputDbm: val,
                            })
                          }
                        />
                      </>
                    )}

                    <PropInputRow
                      label="Center Freq"
                      value={selectedBlock.centerFreqMHz}
                      unit="MHz"
                      step={0.1}
                      min={0.0001}
                      onChange={(val) =>
                        onUpdateBlock(selectedBlock.id, {
                          centerFreqMHz: Math.max(0.0001, val),
                        })
                      }
                    />
                    <PropInputRow
                      label="Bandwidth"
                      value={selectedBlock.bandwidthKHz}
                      unit="kHz"
                      step={5}
                      min={0.05}
                      onChange={(val) =>
                        onUpdateBlock(selectedBlock.id, {
                          bandwidthKHz: Math.max(0.05, val),
                        })
                      }
                    />

                    {selectedBlock.category === 'MIXER' &&
                      selectedBlock.symbolKey !== 'multiplier' && (
                        <>
                          <PropInputRow
                            label="LO Freq"
                            value={
                              linkedLoForSelectedMixer
                                ? linkedLoForSelectedMixer.centerFreqMHz
                                : (selectedBlock.loFreqMHz ?? 7.105)
                            }
                            unit="MHz"
                            step={0.005}
                            min={0.0001}
                            onChange={(val) =>
                              onUpdateBlock(selectedBlock.id, {
                                loFreqMHz: Math.max(0.0001, val),
                              })
                            }
                          />
                          {selectedStageResult && (
                            <div className="px-2 py-1 rounded bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] font-mono text-[10.5px] flex items-center justify-between">
                              <span className="text-slate-600 dark:text-[#94A3B8]">
                                IF:{' '}
                                <span className="text-emerald-700 dark:text-[#22C55E]">
                                  {formatFreqMHz(
                                    selectedStageResult.outputFreqMHz,
                                  )}
                                </span>
                              </span>
                              {selectedStageResult.imageFreqMHz !==
                                undefined && (
                                <span className="text-slate-600 dark:text-[#94A3B8]">
                                  Img:{' '}
                                  <span className="text-amber-700 dark:text-[#F59E0B]">
                                    {formatFreqMHz(
                                      selectedStageResult.imageFreqMHz,
                                    )}
                                  </span>
                                </span>
                              )}
                            </div>
                          )}
                          {!linkedLoForSelectedMixer && (
                            <button
                              type="button"
                              onClick={() =>
                                onAttachLoToMixer(selectedBlock.id)
                              }
                              className="w-full py-1 px-2 rounded bg-slate-100 dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-600 dark:hover:border-[#38BDF8] text-[11px] text-sky-700 dark:text-[#38BDF8] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Attach LO Synthesizer Node</span>
                            </button>
                          )}
                        </>
                      )}

                    {selectedBlock.symbolKey === 'multiplier' && (
                      <PropInputRow
                        label="Multiplier"
                        value={selectedBlock.multiplierFactor ?? 2}
                        unit="xN"
                        step={1}
                        min={1}
                        onChange={(val) =>
                          onUpdateBlock(selectedBlock.id, {
                            multiplierFactor: Math.max(1, Math.round(val)),
                          })
                        }
                      />
                    )}
                  </div>
                )}

                {/* Checkboxes */}
                <div className="pt-1 space-y-1.5">
                  {selectedBlock.category === 'MIXER' &&
                    selectedBlock.symbolKey !== 'multiplier' && (
                      <label className="flex items-center gap-2 text-[12px] text-slate-700 dark:text-[#CBD5E1] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedBlock.enableQuadratureIQ)}
                          onChange={(e) =>
                            onUpdateBlock(selectedBlock.id, {
                              enableQuadratureIQ: e.target.checked,
                            })
                          }
                          className="w-3.5 h-3.5 rounded accent-sky-600 dark:accent-[#38BDF8] cursor-pointer"
                        />
                        <span>Enable Quadrature I/Q</span>
                      </label>
                    )}

                  {selectedBlock.symbolKey !== 'lo_synth' && (
                    <label className="flex items-center gap-2 text-[12px] text-slate-700 dark:text-[#CBD5E1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedBlock.bypassed}
                        onChange={(e) =>
                          onUpdateBlock(selectedBlock.id, {
                            bypassed: e.target.checked,
                          })
                        }
                        className="w-3.5 h-3.5 rounded accent-sky-600 dark:accent-[#38BDF8] cursor-pointer"
                      />
                      <span>Bypass Stage</span>
                    </label>
                  )}
                </div>

                {/* Stage & Interconnection Diagnostics */}
                {(selectedBlockIssues.length > 0 ||
                  (selectedStageResult &&
                    selectedStageResult.warnings.length > 0)) && (
                  <div className="space-y-1.5">
                    {selectedBlockIssues.map((iss) => (
                      <div
                        key={iss.id}
                        className={`p-2 rounded border flex items-start gap-1.5 text-[10.5px] leading-snug ${
                          iss.severity === 'error'
                            ? 'bg-red-500/10 border-red-500/50 text-red-700 dark:text-[#FCA5A5]'
                            : 'bg-amber-500/10 border-amber-600/40 dark:border-[#B45309] text-amber-800 dark:text-[#FBBF24]'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{iss.message}</span>
                      </div>
                    ))}
                    {selectedStageResult?.warnings
                      .filter((w) => w.type !== 'INTERCONNECTION')
                      .map((w) => (
                        <div
                          key={w.id}
                          className={`p-2 rounded border flex items-start gap-1.5 text-[10.5px] leading-snug ${
                            w.severity === 'critical'
                              ? 'bg-red-500/10 border-red-500/50 text-red-700 dark:text-[#FCA5A5]'
                              : 'bg-amber-500/10 border-amber-600/40 dark:border-[#B45309] text-amber-800 dark:text-[#FBBF24]'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{w.message}</span>
                        </div>
                      ))}
                  </div>
                )}

                {/* Reorder / Delete Actions */}
                <div className="pt-1.5 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {selectedBlock.symbolKey !== 'lo_synth' && (
                      <>
                        <button
                          type="button"
                          disabled={inlineIdx <= 0}
                          onClick={() => onMoveBlockOrder(selectedBlock.id, -1)}
                          title="Move stage upstream"
                          className="px-2 py-1 rounded bg-slate-100 dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] text-[11px] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-[#475569] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            inlineIdx < 0 || inlineIdx >= inlineOrderIds.length - 1
                          }
                          onClick={() => onMoveBlockOrder(selectedBlock.id, 1)}
                          title="Move stage downstream"
                          className="px-2 py-1 rounded bg-slate-100 dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] text-[11px] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-[#475569] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteBlock(selectedBlock.id)}
                    className="px-2.5 py-1 rounded bg-red-50 dark:bg-[#7F1D1D]/30 border border-red-300 dark:border-[#991B1B]/60 text-[11px] text-red-700 dark:text-[#FCA5A5] hover:bg-red-100 dark:hover:bg-[#991B1B]/50 hover:text-red-900 dark:hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <h3 className="text-[13px] font-bold text-slate-900 dark:text-[#F1F5F9]">
                    System Environment
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-[#64748B] mt-0.5">
                    Select any block on the schematic to edit stage parameters, or adjust global link conditions below.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <PropInputRow
                    label="Input Signal"
                    value={config.inputPowerDbm}
                    unit="dBm"
                    step={0.5}
                    onChange={(val) => onUpdateConfig({ inputPowerDbm: val })}
                  />
                  <PropInputRow
                    label="Ref Bandwidth"
                    value={config.referenceBandwidthKHz}
                    unit="kHz"
                    step={0.1}
                    min={0.01}
                    onChange={(val) =>
                      onUpdateConfig({
                        referenceBandwidthKHz: Math.max(0.01, val),
                      })
                    }
                  />
                  <PropInputRow
                    label="Ambient Temp"
                    value={config.ambientTempK}
                    unit="K"
                    step={5}
                    min={1}
                    onChange={(val) =>
                      onUpdateConfig({ ambientTempK: Math.max(1, val) })
                    }
                  />
                  <PropInputRow
                    label="Impedance"
                    value={config.systemImpedanceOhm}
                    unit="Ω"
                    step={25}
                    min={1}
                    onChange={(val) =>
                      onUpdateConfig({ systemImpedanceOhm: Math.max(1, val) })
                    }
                  />
                </div>

                <div className="p-2 rounded bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] font-mono text-[10.5px] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#64748B]">
                      Noise Floor (In)
                    </span>
                    <span className="text-slate-800 dark:text-[#CBD5E1]">
                      {summary.noiseFloorDbm.toFixed(2)} dBm
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#64748B]">
                      Output Power
                    </span>
                    <span className="text-emerald-700 dark:text-[#22C55E]">
                      {summary.outputPowerDbm.toFixed(2)} dBm
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#64748B]">
                      Input P1dB
                    </span>
                    <span className="text-amber-700 dark:text-[#F59E0B]">
                      {summary.totalP1dbInputDbm >= 95
                        ? '+99.0 dBm'
                        : `${summary.totalP1dbInputDbm.toFixed(1)} dBm`}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Half: Live Cascade Profile Chart */}
          <div className="border-t border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0F141F] shrink-0">
            <button
              type="button"
              onClick={() => setPlotOpen(!plotOpen)}
              className="w-full px-3 py-1.5 flex items-center justify-between text-[12px] font-semibold text-slate-800 dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#151C2C] transition-colors cursor-pointer"
            >
              <span>Live Cascade Profile</span>
              {plotOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]" />
              )}
            </button>
            {plotOpen && (
              <div className="px-2.5 pb-2.5">
                <CascadeChart
                  theme={theme}
                  stages={summary.stages}
                  selectedId={selectedBlock?.id ?? null}
                  onSelectStage={onSelectBlock}
                  height={204}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Cascade Plot Tab */}
      {activeTab === 'Cascade Plot' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div>
            <div className="text-[12.5px] font-semibold text-slate-900 dark:text-[#F1F5F9] mb-2">
              Live Cascade Profile
            </div>
            <CascadeChart
              theme={theme}
              stages={summary.stages}
              selectedId={selectedBlock?.id ?? null}
              onSelectStage={onSelectBlock}
              height={265}
              showSfdr
            />
          </div>

          <div className="p-2.5 rounded bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] space-y-1.5 font-mono text-[11px]">
            <div className="flex items-center justify-between mb-1">
              <span className="font-sans text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8]">
                End-to-End Link Budget Summary
              </span>
              {onExportPdf && (
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="px-2 py-0.5 rounded bg-white dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] hover:border-sky-600 dark:hover:border-[#38BDF8] font-sans text-[10.5px] font-medium text-slate-700 dark:text-[#E2E8F0] flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <FileText className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                  <span>PDF Report</span>
                </button>
              )}
            </div>
            <SummaryRow
              label="Total Gain"
              val={`${summary.totalGainDb >= 0 ? '+' : ''}${summary.totalGainDb.toFixed(2)} dB`}
              color="text-emerald-700 dark:text-[#22C55E]"
            />
            <SummaryRow
              label="Total Noise Figure"
              val={`${summary.totalNfDb.toFixed(2)} dB`}
              color="text-sky-700 dark:text-[#38BDF8]"
            />
            <SummaryRow
              label="Cascaded IIP3"
              val={
                summary.totalIip3Dbm >= 95
                  ? '+99.0 dBm'
                  : `${summary.totalIip3Dbm >= 0 ? '+' : ''}${summary.totalIip3Dbm.toFixed(2)} dBm`
              }
              color="text-amber-700 dark:text-[#F59E0B]"
            />
            <SummaryRow
              label="Cascaded Input P1dB"
              val={
                summary.totalP1dbInputDbm >= 95
                  ? '+99.0 dBm'
                  : `${summary.totalP1dbInputDbm.toFixed(2)} dBm`
              }
              color="text-slate-800 dark:text-[#CBD5E1]"
            />
            <SummaryRow
              label="Noise Floor (In)"
              val={`${summary.noiseFloorDbm.toFixed(2)} dBm`}
              color="text-slate-600 dark:text-[#94A3B8]"
            />
            <SummaryRow
              label="Output SNR"
              val={`${summary.snrDb.toFixed(2)} dB`}
              color="text-blue-700 dark:text-[#60A5FA]"
            />
            <SummaryRow
              label="Spurious-Free DR"
              val={`${summary.sfdrDb.toFixed(2)} dB`}
              color="text-violet-700 dark:text-[#A78BFA]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8]">
              RF Design Rule Checks ({summary.warnings.length})
            </div>
            {summary.warnings.length === 0 ? (
              <div className="p-2 rounded bg-emerald-500/10 border border-emerald-600/40 dark:border-[#15803D]/60 text-[11px] text-emerald-800 dark:text-[#4ADE80]">
                All stages within linear headroom and image-rejection limits.
              </div>
            ) : (
              summary.warnings.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    if (w.connectionId && onSelectConnection) {
                      onSelectConnection(w.connectionId);
                    }
                    if (w.stageId) {
                      onSelectBlock(w.stageId);
                    }
                  }}
                  className={`w-full text-left p-2 rounded border text-[10.5px] transition-colors cursor-pointer flex items-start gap-1.5 ${
                    w.severity === 'critical'
                      ? 'bg-red-500/10 border-red-500/50 text-red-700 dark:text-[#FCA5A5] hover:bg-red-500/15'
                      : 'bg-amber-500/10 border-amber-600/40 dark:border-[#B45309] text-amber-800 dark:text-[#FBBF24] hover:bg-amber-500/15'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w.message}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Full Stage-by-Stage Engineering Table Tab */}
      {activeTab === 'Stage Table' && (
        <div className="flex-1 overflow-auto p-2">
          <table className="min-w-[540px] w-full border-collapse font-mono text-[10.5px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-[#64748B] text-left">
                <th className="py-1.5 px-1.5 font-medium">#</th>
                <th className="py-1.5 px-1.5 font-medium">Stage</th>
                <th className="py-1.5 px-1.5 font-medium text-right">f_out</th>
                <th className="py-1.5 px-1.5 font-medium text-right">Gain</th>
                <th className="py-1.5 px-1.5 font-medium text-right">ΣGain</th>
                <th className="py-1.5 px-1.5 font-medium text-right">NF</th>
                <th className="py-1.5 px-1.5 font-medium text-right">ΣNF</th>
                <th className="py-1.5 px-1.5 font-medium text-right">ΣIIP3</th>
                <th className="py-1.5 px-1.5 font-medium text-right">Pout</th>
                <th className="py-1.5 px-1.5 font-medium text-right">SNR</th>
                <th className="py-1.5 px-1.5 font-medium text-right">SFDR</th>
                <th className="py-1.5 px-1.5 font-medium text-right">P1dB Mgn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]/60">
              {summary.stages.map((s) => {
                const isSel = s.block.id === selectedBlock?.id;
                return (
                  <tr
                    key={s.block.id}
                    onClick={() => onSelectBlock(s.block.id)}
                    className={`cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-sky-500/15 dark:bg-[#38BDF8]/15 text-slate-950 dark:text-white'
                        : 'hover:bg-slate-100 dark:hover:bg-[#1A2234] text-slate-800 dark:text-[#CBD5E1]'
                    }`}
                  >
                    <td className="py-1.5 px-1.5 text-slate-500 dark:text-[#64748B]">
                      {s.stageIndex}
                    </td>
                    <td className="py-1.5 px-1.5 font-sans whitespace-nowrap">
                      {s.block.name}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                      {formatFreqMHz(s.outputFreqMHz)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-emerald-700 dark:text-[#22C55E]">
                      {s.effectiveGainDb >= 0 ? '+' : ''}
                      {s.effectiveGainDb.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-emerald-700 dark:text-[#22C55E]">
                      {s.cumGainDb >= 0 ? '+' : ''}
                      {s.cumGainDb.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-sky-700 dark:text-[#38BDF8]">
                      {s.effectiveNfDb.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-sky-700 dark:text-[#38BDF8]">
                      {s.cumNfDb.toFixed(2)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-amber-700 dark:text-[#F59E0B]">
                      {s.cumIip3Dbm >= 95 ? '+99' : s.cumIip3Dbm.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-slate-700 dark:text-[#CBD5E1]">
                      {s.outputPowerDbm.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-blue-700 dark:text-[#60A5FA]">
                      {s.snrDb.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-1.5 text-right text-violet-700 dark:text-[#A78BFA]">
                      {s.sfdrDb.toFixed(1)}
                    </td>
                    <td
                      className={`py-1.5 px-1.5 text-right ${
                        s.p1dbHeadroomDb < 3
                          ? 'text-red-600 dark:text-[#EF4444]'
                          : 'text-slate-600 dark:text-[#94A3B8]'
                      }`}
                    >
                      {s.p1dbHeadroomDb >= 500
                        ? '∞'
                        : `${s.p1dbHeadroomDb.toFixed(1)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </aside>
  );
};

interface PropInputRowProps {
  label: string;
  value: number;
  unit: string;
  step?: number;
  min?: number;
  disabled?: boolean;
  hint?: string;
  onChange: (val: number) => void;
}

const PropInputRow: React.FC<PropInputRowProps> = ({
  label,
  value,
  unit,
  step = 0.5,
  min,
  disabled = false,
  hint,
  onChange,
}) => {
  const formatDisplay = (v: number) =>
    Number.isFinite(v) ? String(Number(v.toFixed(4))) : '0';

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatDisplay(value));

  useEffect(() => {
    if (!focused) {
      setDraft(formatDisplay(value));
    }
  }, [value, focused]);

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-[11.5px] text-slate-700 dark:text-[#CBD5E1] truncate">
          {label}
        </span>
        {hint && (
          <span className="text-[9.5px] font-mono text-sky-700 dark:text-[#38BDF8] shrink-0">
            {hint}
          </span>
        )}
      </div>

      <div
        className={`w-40 h-7 bg-slate-50 dark:bg-[#1A2234] border rounded flex items-center overflow-hidden transition-colors ${
          disabled
            ? 'border-slate-200 dark:border-[#1E293B] opacity-70'
            : 'border-slate-300 dark:border-[#2D3748] focus-within:border-sky-600 dark:focus-within:border-[#38BDF8]'
        }`}
      >
        <input
          type="number"
          step={step}
          min={min}
          disabled={disabled}
          value={focused ? draft : formatDisplay(value)}
          onFocus={() => {
            setFocused(true);
            setDraft(formatDisplay(value));
          }}
          onBlur={() => {
            setFocused(false);
            const parsed = parseFloat(draft);
            if (!Number.isNaN(parsed)) {
              const clamped =
                min !== undefined ? Math.max(min, parsed) : parsed;
              onChange(clamped);
              setDraft(formatDisplay(clamped));
            } else {
              setDraft(formatDisplay(value));
            }
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const parsed = parseFloat(raw);
            if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
              if (min === undefined || parsed >= min) {
                onChange(parsed);
              }
            }
          }}
          className="flex-1 min-w-0 h-full px-2 bg-transparent font-mono text-[12px] text-slate-900 dark:text-[#F1F5F9] outline-none"
        />
        <span className="px-2 h-full flex items-center font-mono text-[11px] text-slate-500 dark:text-[#94A3B8] border-l border-slate-200 dark:border-[#2D3748]/70 bg-slate-100 dark:bg-[#141B29] shrink-0">
          {unit}
        </span>
      </div>
    </div>
  );
};

const SummaryRow: React.FC<{ label: string; val: string; color: string }> = ({
  label,
  val,
  color,
}) => (
  <div className="flex items-center justify-between">
    <span className="text-slate-600 dark:text-[#94A3B8]">{label}</span>
    <span className={`font-semibold ${color}`}>{val}</span>
  </div>
);
