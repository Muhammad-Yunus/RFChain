import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { CascadeWarning, SystemConfig } from '../types/rf';

interface ModalWrapperProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalWrapper: React.FC<ModalWrapperProps> = ({
  title,
  onClose,
  children,
}) => (
  <div
    onMouseDown={onClose}
    className="fixed inset-0 z-50 bg-slate-950/45 dark:bg-black/65 flex items-center justify-center p-4"
  >
    <div
      onMouseDown={(e) => e.stopPropagation()}
      className="w-full max-w-md bg-white dark:bg-[#111622] border border-slate-200 dark:border-[#2D3748] rounded-[6px] shadow-2xl overflow-hidden"
    >
      <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0B0F17] border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between">
        <h2 className="text-[13px] font-bold text-slate-900 dark:text-[#F1F5F9]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4">{children}</div>
    </div>
  </div>
);

interface SystemConfigModalProps {
  config: SystemConfig;
  onUpdateConfig: (patch: Partial<SystemConfig>) => void;
  onClose: () => void;
}

export const SystemConfigModal: React.FC<SystemConfigModalProps> = ({
  config,
  onUpdateConfig,
  onClose,
}) => {
  return (
    <ModalWrapper title="System Environment & Link Config" onClose={onClose}>
      <div className="space-y-3">
        <ConfigField
          label="Ambient Noise Temp"
          unit="K"
          value={config.ambientTempK}
          step={5}
          min={1}
          onChange={(v) => onUpdateConfig({ ambientTempK: Math.max(1, v) })}
        />
        <ConfigField
          label="Antenna Input Power"
          unit="dBm"
          value={config.inputPowerDbm}
          step={0.5}
          onChange={(v) => onUpdateConfig({ inputPowerDbm: v })}
        />
        <ConfigField
          label="Reference Noise BW"
          unit="kHz"
          value={config.referenceBandwidthKHz}
          step={0.1}
          min={0.01}
          onChange={(v) =>
            onUpdateConfig({ referenceBandwidthKHz: Math.max(0.01, v) })
          }
        />
        <ConfigField
          label="System Impedance"
          unit="Ω"
          value={config.systemImpedanceOhm}
          step={25}
          min={1}
          onChange={(v) =>
            onUpdateConfig({ systemImpedanceOhm: Math.max(1, v) })
          }
        />
        <div className="flex items-center justify-between gap-3">
          <label className="text-[12px] text-slate-700 dark:text-[#CBD5E1]">
            Coax / Line Spec
          </label>
          <select
            value={config.coaxType}
            onChange={(e) => onUpdateConfig({ coaxType: e.target.value })}
            className="w-48 h-8 px-2.5 bg-slate-50 dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] rounded text-[12px] font-mono text-slate-900 dark:text-[#F1F5F9] outline-none focus:border-sky-600 dark:focus:border-[#38BDF8]"
          >
            <option value="RG-316 (50Ω)">RG-316 (50Ω)</option>
            <option value="LMR-400 (50Ω)">LMR-400 (50Ω)</option>
            <option value="RG-58 (50Ω)">RG-58 (50Ω)</option>
            <option value="Microstrip (50Ω)">Microstrip (50Ω)</option>
            <option value="RG-6 (75Ω)">RG-6 (75Ω)</option>
          </select>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-sky-600 hover:bg-sky-700 dark:bg-[#0369A1] dark:hover:bg-[#0284C7] text-white text-[12px] font-medium cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
};

const ConfigField: React.FC<{
  label: string;
  unit: string;
  value: number;
  step: number;
  min?: number;
  onChange: (v: number) => void;
}> = ({ label, unit, value, step, min, onChange }) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(value));

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  return (
    <div className="flex items-center justify-between gap-3">
      <label className="text-[12px] text-slate-700 dark:text-[#CBD5E1]">
        {label}
      </label>
      <div className="w-48 h-8 bg-slate-50 dark:bg-[#1A2234] border border-slate-300 dark:border-[#2D3748] focus-within:border-sky-600 dark:focus-within:border-[#38BDF8] rounded flex items-center overflow-hidden">
        <input
          type="number"
          step={step}
          min={min}
          value={focused ? draft : String(value)}
          onFocus={() => {
            setFocused(true);
            setDraft(String(value));
          }}
          onBlur={() => {
            setFocused(false);
            const n = parseFloat(draft);
            if (!Number.isNaN(n)) {
              const clamped = min !== undefined ? Math.max(min, n) : n;
              onChange(clamped);
              setDraft(String(clamped));
            } else {
              setDraft(String(value));
            }
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const n = parseFloat(raw);
            if (!Number.isNaN(n) && (min === undefined || n >= min)) {
              onChange(n);
            }
          }}
          className="flex-1 min-w-0 h-full px-2.5 bg-transparent font-mono text-[12px] text-slate-900 dark:text-[#F1F5F9] outline-none"
        />
        <span className="px-2.5 h-full flex items-center font-mono text-[11px] text-slate-500 dark:text-[#94A3B8] border-l border-slate-200 dark:border-[#2D3748] bg-slate-100 dark:bg-[#141B29]">
          {unit}
        </span>
      </div>
    </div>
  );
};

interface WarningsModalProps {
  warnings: CascadeWarning[];
  onSelectStage: (id: string) => void;
  onSelectConnection?: (id: string | null) => void;
  onClose: () => void;
}

export const WarningsModal: React.FC<WarningsModalProps> = ({
  warnings,
  onSelectStage,
  onSelectConnection,
  onClose,
}) => (
  <ModalWrapper
    title={`RF Design Rule Diagnostics (${warnings.length})`}
    onClose={onClose}
  >
    <div className="space-y-2.5 max-h-80 overflow-y-auto">
      {warnings.length === 0 ? (
        <div className="p-3 rounded bg-emerald-500/10 border border-emerald-600/40 dark:border-[#15803D] flex items-center gap-2 text-[12px] text-emerald-800 dark:text-[#4ADE80]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            No active RF cascade warnings. All stages have adequate P1dB headroom, pre-LNA loss &le; 6 dB, and proper image rejection.
          </span>
        </div>
      ) : (
        warnings.map((w) => {
          const isCritical = w.severity === 'critical';
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => {
                if (w.connectionId && onSelectConnection) {
                  onSelectConnection(w.connectionId);
                }
                if (w.stageId) {
                  onSelectStage(w.stageId);
                }
                onClose();
              }}
              className={`w-full text-left p-2.5 rounded border flex items-start gap-2 cursor-pointer transition-colors ${
                isCritical
                  ? 'bg-red-500/10 border-red-500/50 hover:bg-red-500/15'
                  : 'bg-amber-500/10 border-amber-600/40 dark:border-[#B45309] hover:bg-amber-500/15'
              }`}
            >
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  isCritical
                    ? 'text-red-600 dark:text-[#EF4444]'
                    : 'text-amber-600 dark:text-[#F59E0B]'
                }`}
              />
              <div>
                <div
                  className={`text-[11.5px] font-semibold ${
                    isCritical
                      ? 'text-red-700 dark:text-[#FCA5A5]'
                      : 'text-amber-800 dark:text-[#FBBF24]'
                  }`}
                >
                  {w.stageName}
                </div>
                <div className="text-[11px] text-slate-700 dark:text-[#E2E8F0] mt-0.5 leading-snug">
                  {w.message}
                </div>
              </div>
            </button>
          );
        })
      )}
    </div>
  </ModalWrapper>
);

export const HelpModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <ModalWrapper title="RF Cascade Physics & Shortcuts" onClose={onClose}>
    <div className="space-y-3 text-[11.5px] text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
      <div className="p-2.5 rounded bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] font-mono text-[10.5px] space-y-1.5">
        <div>
          <span className="text-sky-700 dark:text-[#38BDF8]">Friis NF:</span> F_tot = F1 + Σ (Fi - 1) / Π G_prev
        </div>
        <div>
          <span className="text-amber-700 dark:text-[#F59E0B]">IIP3 (mW):</span> 1/IIP3_tot = 1/IIP3_1 + Σ G_prev / IIP3_i
        </div>
        <div>
          <span className="text-blue-700 dark:text-[#60A5FA]">Noise Floor:</span> k·T·B (dBm) + NF_tot
        </div>
        <div>
          <span className="text-violet-700 dark:text-[#A78BFA]">SFDR:</span> (2/3) · (IIP3_tot - NoiseFloor)
        </div>
        <div>
          <span className="text-emerald-700 dark:text-[#22C55E]">Mixer Image:</span> f_img = f_LO ± f_IF
        </div>
      </div>

      <div className="space-y-1">
        <div className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
          Keyboard Shortcuts
        </div>
        <div className="grid grid-cols-2 gap-1 font-mono text-[11px] text-slate-500 dark:text-[#94A3B8]">
          <span>Ctrl+Z / Ctrl+Y</span>
          <span className="text-right text-slate-900 dark:text-[#E2E8F0]">
            Undo / Redo
          </span>
          <span>Delete / Backspace</span>
          <span className="text-right text-slate-900 dark:text-[#E2E8F0]">
            Remove Stage
          </span>
          <span>B</span>
          <span className="text-right text-slate-900 dark:text-[#E2E8F0]">
            Bypass Selected
          </span>
          <span>W / P / V</span>
          <span className="text-right text-slate-900 dark:text-[#E2E8F0]">
            Wire / RF Probe / Select
          </span>
          <span>O / S</span>
          <span className="text-right text-slate-900 dark:text-[#E2E8F0]">
            Scope Probe / Spectrum Probe
          </span>
          <span>R / F</span>
          <span className="text-right text-slate-900 dark:text-[#E2E8F0]">
            Auto-Route / Fit View
          </span>
        </div>
      </div>
    </div>
  </ModalWrapper>
);
