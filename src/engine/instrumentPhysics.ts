import { dbmToMw, dbToLinear } from './cascadeMath';
import {
  CascadeSummary,
  RFBlock,
  StageResult,
  SystemConfig,
} from '../types/rf';

export const PROBE_COLORS: Record<1 | 2 | 3 | 4, string> = {
  1: '#F59E0B', // CH1 Amber/Gold
  2: '#38BDF8', // CH2 Cyan/Sky
  3: '#22C55E', // CH3 Emerald
  4: '#C084FC', // CH4 Violet
};

export interface ProbedSignalModel {
  block: RFBlock;
  stage?: StageResult;
  freqMHz: number;
  powerDbm: number;
  cumGainDb: number;
  cumNfDb: number;
  cumOip3Dbm: number;
  p1dbHeadroomDb: number;
  imageFreqMHz?: number;
  loFreqMHz?: number;
  bandwidthKHz: number;
  isDigital: boolean;
  isLoSource: boolean;
  isClipped: boolean;
}

export function resolveProbedSignal(
  blockId: string,
  blocks: RFBlock[],
  summary: CascadeSummary,
  config: SystemConfig,
): ProbedSignalModel | null {
  const block = blocks.find((b) => b.id === blockId);
  if (!block) return null;

  const stage = summary.stages.find((s) => s.block.id === blockId);
  if (stage) {
    const isDigital =
      block.symbolKey === 'adc_rf' ||
      block.symbolKey === 'adc_audio' ||
      block.symbolKey === 'ddc';
    return {
      block,
      stage,
      freqMHz: Math.max(0.0001, stage.outputFreqMHz),
      powerDbm: stage.outputPowerDbm,
      cumGainDb: stage.cumGainDb,
      cumNfDb: stage.cumNfDb,
      cumOip3Dbm: stage.cumOip3Dbm,
      p1dbHeadroomDb: stage.p1dbHeadroomDb,
      imageFreqMHz: stage.imageFreqMHz,
      loFreqMHz: stage.loFreqMHz,
      bandwidthKHz: Math.max(0.1, block.bandwidthKHz),
      isDigital,
      isLoSource: false,
      isClipped: stage.p1dbHeadroomDb < 0,
    };
  }

  // Fallback for LO Synthesizer or disconnected blocks
  if (block.symbolKey === 'lo_synth') {
    return {
      block,
      freqMHz: Math.max(0.0001, block.centerFreqMHz),
      powerDbm: 0.0, // Standard 0 dBm LO drive level
      cumGainDb: 0,
      cumNfDb: 3,
      cumOip3Dbm: 35,
      p1dbHeadroomDb: 20,
      bandwidthKHz: Math.max(0.1, block.bandwidthKHz),
      isDigital: false,
      isLoSource: true,
      isClipped: false,
    };
  }

  return {
    block,
    freqMHz: Math.max(0.0001, block.centerFreqMHz),
    powerDbm: config.inputPowerDbm + (block.bypassed ? 0 : block.gainDb),
    cumGainDb: block.bypassed ? 0 : block.gainDb,
    cumNfDb: block.bypassed ? 0 : block.noiseFigureDb,
    cumOip3Dbm: block.iip3Dbm + block.gainDb,
    p1dbHeadroomDb: 99,
    bandwidthKHz: Math.max(0.1, block.bandwidthKHz),
    isDigital:
      block.symbolKey === 'adc_rf' ||
      block.symbolKey === 'adc_audio' ||
      block.symbolKey === 'ddc',
    isLoSource: false,
    isClipped: false,
  };
}

export function dbmToVrms(powerDbm: number, z0Ohm: number): number {
  const watts = dbmToMw(powerDbm) * 1e-3;
  return Math.sqrt(Math.max(0, watts * Math.max(1, z0Ohm)));
}

export function formatVoltage(voltsPp: number): string {
  const abs = Math.abs(voltsPp);
  if (abs < 1e-6) return `${(voltsPp * 1e9).toFixed(2)} nVpp`;
  if (abs < 1e-3) return `${(voltsPp * 1e6).toFixed(2)} µVpp`;
  if (abs < 1) return `${(voltsPp * 1e3).toFixed(2)} mVpp`;
  return `${voltsPp.toFixed(3)} Vpp`;
}

export function formatVoltsPerDiv(vPerDiv: number): string {
  const abs = Math.abs(vPerDiv);
  if (abs < 1e-6) return `${(vPerDiv * 1e9).toFixed(0)} nV/div`;
  if (abs < 1e-3) return `${(vPerDiv * 1e6).toFixed(1)} µV/div`;
  if (abs < 1) return `${(vPerDiv * 1e3).toFixed(1)} mV/div`;
  return `${vPerDiv.toFixed(2)} V/div`;
}

export function formatTimebase(nsPerDiv: number): string {
  if (nsPerDiv < 1000) return `${Number(nsPerDiv.toFixed(2))} ns/div`;
  if (nsPerDiv < 1e6) return `${Number((nsPerDiv / 1000).toFixed(2))} µs/div`;
  return `${Number((nsPerDiv / 1e6).toFixed(2))} ms/div`;
}

export function getAutoTimebaseNsPerDiv(freqMHz: number): number {
  // Aim for ~4 cycles across 10 horizontal divisions (0.4 cycles per div)
  const periodNs = 1000 / Math.max(0.0001, freqMHz);
  const target = periodNs * 0.4;
  const steps = [
    0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000,
    50000, 100000, 200000, 500000, 1e6,
  ];
  return steps.find((s) => s >= target) ?? 1e6;
}

export function getNiceScaleVPerDiv(maxVpeak: number): number {
  // Fit waveform within ~3.2 vertical divisions peak (6.4 div pp in 8-div screen)
  const target = Math.max(1e-9, maxVpeak / 2.8);
  const exp = Math.floor(Math.log10(target));
  const base = Math.pow(10, exp);
  const norm = target / base;
  if (norm <= 1) return 1 * base;
  if (norm <= 2) return 2 * base;
  if (norm <= 5) return 5 * base;
  return 10 * base;
}

export interface ScopeTraceData {
  points: { tNs: number; v: number }[];
  vpp: number;
  vrms: number;
  vpeak: number;
  powerDbm: number;
  freqMHz: number;
  isClipped: boolean;
  isDigital: boolean;
}

const BOLTZMANN_J_PER_K = 1.380649e-23;

export function computeScopeTrace(
  signal: ProbedSignalModel,
  config: SystemConfig,
  timebaseNsPerDiv: number,
  numSamples = 240,
): ScopeTraceData {
  const totalNs = timebaseNsPerDiv * 10;
  const vrms = dbmToVrms(signal.powerDbm, config.systemImpedanceOhm);
  const vpeak = vrms * Math.SQRT2;

  // Deterministic physical broadband thermal noise amplitude within stage passband
  const kTBWatts =
    BOLTZMANN_J_PER_K *
    config.ambientTempK *
    Math.max(100, signal.bandwidthKHz * 1000);
  const noiseWattsOut =
    kTBWatts *
    dbToLinear(signal.cumNfDb) *
    dbToLinear(signal.cumGainDb);
  const vNoiseRms = Math.sqrt(
    Math.max(0, noiseWattsOut * Math.max(1, config.systemImpedanceOhm)),
  );

  // Harmonic distortion ratio from OIP3 / P1dB compression
  const headroom = signal.p1dbHeadroomDb;
  const hd3Ratio =
    headroom < 15
      ? Math.min(0.28, 0.015 * Math.pow(10, Math.max(0, 10 - headroom) / 20))
      : 0;
  const clipCeiling =
    signal.isClipped && signal.stage
      ? dbmToVrms(
          signal.stage.effectiveP1dbInputDbm + signal.stage.effectiveGainDb,
          config.systemImpedanceOhm,
        ) * Math.SQRT2
      : Infinity;

  const phaseOffset = ((signal.stage?.stageIndex ?? 1) - 1) * 0.35;
  const freqPerNs = signal.freqMHz * 1e-3; // cycles per nanosecond

  const points: { tNs: number; v: number }[] = [];
  let minV = Infinity;
  let maxV = -Infinity;

  // For digital ADC/DDC stages, emulate discrete sample-and-hold steps cleanly
  const sampleCount = signal.isDigital ? 48 : numSamples;
  const rawSteps: { tNs: number; v: number }[] = [];

  for (let i = 0; i <= sampleCount; i++) {
    const tNs = (i / sampleCount) * totalNs;
    const phase = 2 * Math.PI * freqPerNs * tNs + phaseOffset;

    // Pure analytical carrier + deterministic 3rd harmonic if near compression
    let v =
      vpeak * Math.sin(phase) +
      vpeak * hd3Ratio * Math.sin(3 * phase);

    // Deterministic multi-tone thermal noise synthesis (zero Math.random)
    if (vNoiseRms > 0) {
      const u = i / sampleCount;
      const noiseWave =
        (Math.sin(2 * Math.PI * 13.7 * u + phaseOffset) +
          0.7 * Math.sin(2 * Math.PI * 31.3 * u + 1.1) +
          0.5 * Math.sin(2 * Math.PI * 57.9 * u + 2.4)) /
        1.32;
      v += vNoiseRms * noiseWave;
    }

    if (Number.isFinite(clipCeiling) && clipCeiling > 0) {
      v = clipCeiling * Math.tanh(v / clipCeiling);
    }

    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    rawSteps.push({ tNs, v });
  }

  if (signal.isDigital) {
    // Expand into crisp staircase steps for digital converter domain
    for (let i = 0; i < rawSteps.length; i++) {
      points.push(rawSteps[i]);
      if (i + 1 < rawSteps.length) {
        points.push({ tNs: rawSteps[i + 1].tNs, v: rawSteps[i].v });
      }
    }
  } else {
    points.push(...rawSteps);
  }

  const measuredVpp =
    Number.isFinite(maxV - minV) && maxV > minV ? maxV - minV : vpeak * 2;

  return {
    points,
    vpp: measuredVpp,
    vrms,
    vpeak,
    powerDbm: signal.powerDbm,
    freqMHz: signal.freqMHz,
    isClipped: signal.isClipped,
    isDigital: signal.isDigital,
  };
}

export interface SpectrumTraceData {
  bins: { freqMHz: number; dbm: number }[];
  peakFreqMHz: number;
  peakDbm: number;
  noiseFloorDbm: number;
  imd3Dbm: number | null;
  snrInRbwDb: number;
}

export function getAutoSpanMHz(freqMHz: number): number {
  if (freqMHz < 0.05) return 0.05; // 50 kHz span for audio/baseband IF
  if (freqMHz < 1) return 0.5;
  if (freqMHz < 30) return 2.0;
  if (freqMHz < 200) return 10.0;
  return 25.0;
}

export function computeSpectrumTrace(
  signal: ProbedSignalModel,
  config: SystemConfig,
  centerFreqMHz: number,
  spanMHz: number,
  rbwKHz: number,
  numBins = 220,
): SpectrumTraceData {
  const startFreq = Math.max(0, centerFreqMHz - spanMHz / 2);
  const stopFreq = centerFreqMHz + spanMHz / 2;
  const rbwHz = Math.max(10, rbwKHz * 1000);
  const rbwMHz = Math.max(rbwKHz / 1000, spanMHz / 90); // visual Gaussian resolution width

  // True thermal noise in selected RBW
  const n0DbmPerHz =
    10 * Math.log10(BOLTZMANN_J_PER_K * config.ambientTempK * 1000);
  const noiseInRbwDbm =
    n0DbmPerHz +
    10 * Math.log10(rbwHz) +
    signal.cumNfDb +
    signal.cumGainDb;

  // List of analytical spectral tones at this node
  const tones: { freqMHz: number; dbm: number }[] = [
    { freqMHz: signal.freqMHz, dbm: signal.powerDbm },
  ];

  // Deterministic IMD3 products around fundamental (+/- offset) if active nonlinearity exists
  let imd3Dbm: number | null = null;
  if (!signal.isLoSource && signal.cumOip3Dbm < 90) {
    const imd3Dbc = 2 * (signal.cumOip3Dbm - signal.powerDbm);
    const level = signal.powerDbm - imd3Dbc;
    if (level > noiseInRbwDbm - 15) {
      imd3Dbm = level;
      const toneOffsetMHz = Math.max(rbwMHz * 3.2, spanMHz * 0.08);
      tones.push({ freqMHz: signal.freqMHz - toneOffsetMHz, dbm: level });
      tones.push({ freqMHz: signal.freqMHz + toneOffsetMHz, dbm: level });
    }
  }

  // Mixer LO leakage & unfiltered Image spur
  if (signal.loFreqMHz !== undefined) {
    tones.push({
      freqMHz: signal.loFreqMHz,
      dbm: signal.powerDbm - 38,
    });
  }
  if (signal.imageFreqMHz !== undefined && !signal.block.enableQuadratureIQ) {
    tones.push({
      freqMHz: signal.imageFreqMHz,
      dbm: signal.powerDbm - 18,
    });
  }

  // 2nd Harmonic if within display span
  if (signal.freqMHz * 2 >= startFreq && signal.freqMHz * 2 <= stopFreq) {
    const hd2Level = signal.isClipped
      ? signal.powerDbm - 18
      : signal.powerDbm - 42;
    tones.push({ freqMHz: signal.freqMHz * 2, dbm: hd2Level });
  }

  const passbandHalfMHz = Math.max(0.005, signal.bandwidthKHz / 2000);
  const isFilterBlock = signal.block.category === 'FILTER' && !signal.block.bypassed;

  const bins: { freqMHz: number; dbm: number }[] = [];
  let peakFreqMHz = signal.freqMHz;
  let peakDbm = -999;

  for (let i = 0; i <= numBins; i++) {
    const f = startFreq + (i / numBins) * (stopFreq - startFreq);

    // Filter passband shaping on broadband noise floor
    let floorDbm = noiseInRbwDbm;
    if (isFilterBlock) {
      const ratio = Math.abs(f - signal.freqMHz) / passbandHalfMHz;
      if (ratio > 1) {
        const rolloff = Math.min(35, 18 * Math.log10(ratio + 0.5));
        floorDbm -= Math.max(0, rolloff);
      }
    }

    // Subtle deterministic RBW noise grass ripple (+/- 0.8 dB) for instrument realism
    const ripple =
      0.55 * Math.sin(i * 1.73 + (signal.stage?.stageIndex ?? 1)) +
      0.35 * Math.cos(i * 2.91);
    let totalMw = dbmToMw(floorDbm + ripple);

    // LO phase noise skirt if probing LO Synth
    if (signal.isLoSource) {
      const dfMHz = Math.max(rbwMHz * 0.5, Math.abs(f - signal.freqMHz));
      const phaseNoiseDbm =
        signal.powerDbm - 55 - 20 * Math.log10(dfMHz / Math.max(1e-4, rbwMHz));
      totalMw += dbmToMw(phaseNoiseDbm);
    }

    for (const tone of tones) {
      const df = f - tone.freqMHz;
      const gaussArg = -2.7726 * Math.pow(df / rbwMHz, 2);
      if (gaussArg > -40) {
        totalMw += dbmToMw(tone.dbm) * Math.exp(gaussArg);
      }
    }

    const dbm = 10 * Math.log10(Math.max(1e-20, totalMw));
    if (dbm > peakDbm) {
      peakDbm = dbm;
      peakFreqMHz = f;
    }
    bins.push({ freqMHz: f, dbm });
  }

  return {
    bins,
    peakFreqMHz,
    peakDbm,
    noiseFloorDbm: noiseInRbwDbm,
    imd3Dbm,
    snrInRbwDb: signal.powerDbm - noiseInRbwDbm,
  };
}
