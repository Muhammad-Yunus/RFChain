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
  cumIip3Dbm: number;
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
      cumIip3Dbm: stage.cumIip3Dbm,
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
      cumIip3Dbm: 35,
      cumOip3Dbm: 35,
      p1dbHeadroomDb: 20,
      bandwidthKHz: Math.max(0.1, block.bandwidthKHz),
      isDigital: false,
      isLoSource: true,
      isClipped: false,
    };
  }

  const effGain = block.bypassed ? 0 : block.gainDb;
  const effIip3 = block.bypassed ? 99 : block.iip3Dbm;
  return {
    block,
    freqMHz: Math.max(0.0001, block.centerFreqMHz),
    powerDbm: config.inputPowerDbm + effGain,
    cumGainDb: effGain,
    cumNfDb: block.bypassed ? 0 : block.noiseFigureDb,
    cumIip3Dbm: effIip3,
    cumOip3Dbm: effIip3 >= 95 ? 99 : effIip3 + effGain,
    p1dbHeadroomDb: 999,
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

export function formatTimeValueNs(ns: number): string {
  if (ns < 1000) return `${ns.toFixed(1)} ns`;
  if (ns < 1e6) return `${(ns / 1000).toFixed(2)} µs`;
  return `${(ns / 1e6).toFixed(3)} ms`;
}

export function formatBandwidthKHz(bwKHz: number): string {
  if (bwKHz >= 1000) return `${(bwKHz / 1000).toFixed(2)} MHz`;
  if (bwKHz < 10) return `${Number(bwKHz.toFixed(2))} kHz`;
  return `${bwKHz.toFixed(0)} kHz`;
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
  // Fit waveform within ~2.8 vertical divisions peak (5.6 div pp in 8-div screen)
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
  const linearVrms = dbmToVrms(signal.powerDbm, config.systemImpedanceOhm);
  const linearVpeak = linearVrms * Math.SQRT2;

  // Deterministic physical thermal noise amplitude in the system's reference noise bandwidth
  // so displayed trace SNR matches cascade stage.snrDb
  const noiseBwHz = signal.isLoSource
    ? Math.max(10, signal.bandwidthKHz * 1000)
    : Math.max(10, config.referenceBandwidthKHz * 1000);
  const kTBWatts = BOLTZMANN_J_PER_K * config.ambientTempK * noiseBwHz;
  const noiseWattsOut =
    kTBWatts * dbToLinear(signal.cumNfDb) * dbToLinear(signal.cumGainDb);
  const vNoiseRms = Math.sqrt(
    Math.max(0, noiseWattsOut * Math.max(1, config.systemImpedanceOhm)),
  );

  // Harmonic distortion ratio from OIP3 / P1dB compression
  const headroom = signal.p1dbHeadroomDb;
  const hd3Ratio =
    headroom < 15
      ? Math.min(0.28, 0.015 * Math.pow(10, Math.max(0, 10 - headroom) / 20))
      : 0;
  // True OP1dB = IP1dB + Gain - 1 dB compression
  const clipCeiling =
    signal.isClipped && signal.stage
      ? dbmToVrms(
          signal.stage.effectiveP1dbInputDbm +
            signal.stage.effectiveGainDb -
            1.0,
          config.systemImpedanceOhm,
        ) * Math.SQRT2
      : Infinity;

  const phaseOffset = ((signal.stage?.stageIndex ?? 1) - 1) * 0.35;
  const freqPerNs = signal.freqMHz * 1e-3; // cycles per nanosecond
  const cyclesInView = Math.max(0.1, totalNs * freqPerNs);

  // Ensure sufficient sampling density per cycle to avoid Nyquist aliasing across timebase steps
  const sampleCount = signal.isDigital
    ? Math.max(64, Math.min(180, Math.round(Math.max(4, cyclesInView) * 14)))
    : Math.max(numSamples, Math.min(480, Math.round(Math.max(4, cyclesInView) * 24)));

  const rawSteps: { tNs: number; v: number }[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const tNs = (i / sampleCount) * totalNs;
    const phase = 2 * Math.PI * freqPerNs * tNs + phaseOffset;

    let v =
      linearVpeak * Math.sin(phase) +
      linearVpeak * hd3Ratio * Math.sin(3 * phase);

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

    rawSteps.push({ tNs, v });
  }

  // Exact full-cycle carrier Vrms / Vpp measurement independent of timebase zoom or thermal grass
  let carrierVrms = linearVrms;
  let carrierVpeak = linearVpeak;
  let carrierVpp = linearVpeak * 2;

  if (signal.isClipped || hd3Ratio > 0.005) {
    const cycleSamples = 128;
    let sumSq = 0;
    let cMin = Infinity;
    let cMax = -Infinity;
    for (let k = 0; k < cycleSamples; k++) {
      const ph = (k / cycleSamples) * 2 * Math.PI;
      let vc =
        linearVpeak * Math.sin(ph) +
        linearVpeak * hd3Ratio * Math.sin(3 * ph);
      if (Number.isFinite(clipCeiling) && clipCeiling > 0) {
        vc = clipCeiling * Math.tanh(vc / clipCeiling);
      }
      sumSq += vc * vc;
      if (vc < cMin) cMin = vc;
      if (vc > cMax) cMax = vc;
    }
    carrierVrms = Math.sqrt(sumSq / cycleSamples);
    carrierVpeak = Math.max(Math.abs(cMax), Math.abs(cMin));
    carrierVpp = cMax - cMin;
  }

  const points: { tNs: number; v: number }[] = [];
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

  return {
    points,
    vpp: carrierVpp,
    vrms: carrierVrms,
    vpeak: carrierVpeak,
    powerDbm: signal.powerDbm,
    freqMHz: signal.freqMHz,
    isClipped: signal.isClipped,
    isDigital: signal.isDigital,
  };
}

export interface SpectrumTraceData {
  bins: { freqMHz: number; dbm: number }[];
  startFreqMHz: number;
  stopFreqMHz: number;
  peakFreqMHz: number;
  peakDbm: number;
  noiseFloorDbm: number;
  imd3Dbm: number | null;
  snrInRbwDb: number;
}

export function getAutoSpanMHz(freqMHz: number): number {
  if (freqMHz <= 0.02) return 0.01; // 10 kHz span keeps 5 kHz IF centered at [0, 10 kHz]
  if (freqMHz < 0.1) return 0.05;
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
  numBins = 360,
): SpectrumTraceData {
  const safeSpan = Math.max(0.001, spanMHz);
  const startFreq = Math.max(0, centerFreqMHz - safeSpan / 2);
  const stopFreq = startFreq + safeSpan;
  const rbwHz = Math.max(10, rbwKHz * 1000);
  const rbwMHz = Math.max(rbwKHz / 1000, safeSpan / 90); // visual Gaussian resolution width

  // True thermal noise in selected RBW: k*T*RBW + CumNF + CumGain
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

  // Deterministic 2-tone equivalent IMD3 spur level: P_IMD3 = 3*P_out - 2*OIP3 = P_out - 2*(OIP3 - P_out)
  let imd3Dbm: number | null = null;
  const isIdealLinear = signal.cumIip3Dbm >= 95;
  if (!signal.isLoSource && !isIdealLinear) {
    const imd3Dbc = 2 * (signal.cumOip3Dbm - signal.powerDbm);
    const level = signal.powerDbm - imd3Dbc;
    if (level >= noiseInRbwDbm) {
      imd3Dbm = level;
      const toneOffsetMHz = Math.max(rbwMHz * 3.2, safeSpan * 0.08);
      tones.push({ freqMHz: signal.freqMHz - toneOffsetMHz, dbm: level });
      tones.push({ freqMHz: signal.freqMHz + toneOffsetMHz, dbm: level });
    }
  }

  // Mixer LO leakage & image spur
  if (signal.loFreqMHz !== undefined) {
    tones.push({
      freqMHz: signal.loFreqMHz,
      dbm: signal.powerDbm - 38,
    });
  }
  if (signal.imageFreqMHz !== undefined && !signal.block.enableQuadratureIQ) {
    const hasUnfilteredImage =
      signal.stage?.warnings.some((w) => w.type === 'MIXER_IMAGE') ?? true;
    tones.push({
      freqMHz: signal.imageFreqMHz,
      dbm: signal.powerDbm - (hasUnfilteredImage ? 18 : 50),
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

    // Smooth 2nd-order Butterworth passband shaping (-3.01 dB at band edge) on noise floor
    let floorDbm = noiseInRbwDbm;
    if (isFilterBlock) {
      const ratio = Math.abs(f - signal.freqMHz) / passbandHalfMHz;
      const rolloff = Math.min(40, 10 * Math.log10(1 + Math.pow(ratio, 4)));
      floorDbm -= rolloff;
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
    startFreqMHz: startFreq,
    stopFreqMHz: stopFreq,
    peakFreqMHz,
    peakDbm,
    noiseFloorDbm: noiseInRbwDbm,
    imd3Dbm,
    snrInRbwDb: signal.powerDbm - noiseInRbwDbm,
  };
}
