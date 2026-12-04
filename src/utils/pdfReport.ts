import { jsPDF } from 'jspdf';
import { formatFreqMHz } from '../engine/cascadeMath';
import {
  computeScopeTrace,
  computeSpectrumTrace,
  formatVoltage,
  getAutoSpanMHz,
  getAutoTimebaseNsPerDiv,
  resolveProbedSignal,
} from '../engine/instrumentPhysics';
import {
  CascadeSummary,
  InstrumentWindowState,
  RFBlock,
  RFConnection,
  StageResult,
  SymbolKey,
  SystemConfig,
} from '../types/rf';

export interface PdfReportParams {
  presetName: string;
  config: SystemConfig;
  blocks: RFBlock[];
  connections: RFConnection[];
  summary: CascadeSummary;
  instrumentWindows: InstrumentWindowState[];
}

type Rgb = [number, number, number];

const COLORS = {
  ink: [15, 23, 42] as Rgb,
  muted: [71, 85, 105] as Rgb,
  subtle: [100, 116, 139] as Rgb,
  border: [203, 213, 225] as Rgb,
  lightBg: [248, 250, 252] as Rgb,
  zebraBg: [241, 245, 249] as Rgb,
  white: [255, 255, 255] as Rgb,
  emerald: [22, 163, 74] as Rgb,
  sky: [2, 132, 199] as Rgb,
  amber: [217, 119, 6] as Rgb,
  blue: [37, 99, 235] as Rgb,
  violet: [124, 58, 237] as Rgb,
  red: [220, 38, 38] as Rgb,
  navy: [15, 35, 66] as Rgb,
};

function asciiSafe(text: string): string {
  return text
    .replace(/Ω/g, 'Ohm')
    .replace(/µ/g, 'u')
    .replace(/μ/g, 'u')
    .replace(/Σ/g, 'Cum ')
    .replace(/±/g, '+/-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/→/g, '->')
    .replace(/∞/g, 'INF')
    .replace(/[–—]/g, '-');
}

function fmtSigned(val: number, decimals = 1): string {
  return `${val >= 0 ? '+' : ''}${val.toFixed(decimals)}`;
}

function drawVectorSymbol(
  doc: jsPDF,
  symbolKey: SymbolKey,
  cx: number,
  cy: number,
  w: number,
  h: number,
  bypassed: boolean,
) {
  const stroke: Rgb = bypassed ? [148, 163, 184] : [15, 23, 42];
  doc.setDrawColor(...stroke);
  doc.setLineWidth(0.35);

  const left = cx - w / 2;
  const right = cx + w / 2;
  const top = cy - h / 2;
  const bottom = cy + h / 2;

  if (symbolKey === 'antenna') {
    const triTop = cy - h * 0.35;
    const triBottom = cy + h * 0.1;
    const halfSpan = w * 0.24;
    doc.line(cx - halfSpan, triTop, cx + halfSpan, triTop);
    doc.line(cx - halfSpan, triTop, cx, triBottom);
    doc.line(cx + halfSpan, triTop, cx, triBottom);
    doc.line(cx, triTop, cx, bottom);
    return;
  }

  if (symbolKey === 'cw_source' || symbolKey === 'noise_source' || symbolKey === 'lo_synth') {
    const r = Math.min(w, h) * 0.34;
    doc.circle(cx, cy, r, 'S');
    if (symbolKey === 'noise_source') {
      doc.line(cx - r * 0.55, cy, cx - r * 0.25, cy - r * 0.35);
      doc.line(cx - r * 0.25, cy - r * 0.35, cx, cy + r * 0.35);
      doc.line(cx, cy + r * 0.35, cx + r * 0.25, cy - r * 0.3);
      doc.line(cx + r * 0.25, cy - r * 0.3, cx + r * 0.55, cy);
    } else {
      // Sine wave inside circle
      doc.line(cx - r * 0.55, cy, cx - r * 0.28, cy - r * 0.3);
      doc.line(cx - r * 0.28, cy - r * 0.3, cx, cy);
      doc.line(cx, cy, cx + r * 0.28, cy + r * 0.3);
      doc.line(cx + r * 0.28, cy + r * 0.3, cx + r * 0.55, cy);
    }
    if (symbolKey === 'lo_synth') {
      doc.line(cx, cy - r, cx, top);
    } else {
      doc.line(cx + r, cy, right, cy);
    }
    return;
  }

  if (
    symbolKey === 'lna' ||
    symbolKey === 'gain_block' ||
    symbolKey === 'driver_amp' ||
    symbolKey === 'power_amp' ||
    symbolKey === 'vga' ||
    symbolKey === 'if_amp'
  ) {
    const tx1 = cx - w * 0.28;
    const tx2 = cx + w * 0.28;
    const ty = h * 0.36;
    doc.line(left, cy, tx1, cy);
    doc.line(tx2, cy, right, cy);
    doc.triangle(tx1, cy - ty, tx1, cy + ty, tx2, cy, 'S');
    if (symbolKey === 'vga') {
      doc.line(cx - w * 0.22, cy + ty * 0.85, cx + w * 0.22, cy - ty * 0.85);
    }
    return;
  }

  if (
    symbolKey === 'mixer_single' ||
    symbolKey === 'mixer_double' ||
    symbolKey === 'mixer_iq'
  ) {
    const r = Math.min(w, h) * 0.33;
    doc.line(left, cy, cx - r, cy);
    doc.line(cx + r, cy, right, cy);
    doc.line(cx, cy + r, cx, bottom);
    doc.circle(cx, cy, r, 'S');
    const d = r * 0.7;
    doc.line(cx - d, cy - d, cx + d, cy + d);
    doc.line(cx - d, cy + d, cx + d, cy - d);
    return;
  }

  if (symbolKey === 'multiplier') {
    const bw = w * 0.56;
    const bh = h * 0.66;
    doc.line(left, cy, cx - bw / 2, cy);
    doc.line(cx + bw / 2, cy, right, cy);
    doc.rect(cx - bw / 2, cy - bh / 2, bw, bh, 'S');
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...stroke);
    doc.text('xN', cx, cy + 1, { align: 'center' });
    return;
  }

  if (
    symbolKey === 'bpf' ||
    symbolKey === 'lpf' ||
    symbolKey === 'hpf' ||
    symbolKey === 'notch' ||
    symbolKey === 'diplexer'
  ) {
    const bw = w * 0.58;
    const bh = h * 0.66;
    const bx = cx - bw / 2;
    const by = cy - bh / 2;
    doc.line(left, cy, bx, cy);
    doc.line(bx + bw, cy, right, cy);
    doc.rect(bx, by, bw, bh, 'S');

    // Three horizontal wave rows inside filter box
    const rows = [-bh * 0.24, 0, bh * 0.24];
    rows.forEach((dy) => {
      const y0 = cy + dy;
      doc.line(bx + 1.2, y0, cx - 1.2, y0 - 0.7);
      doc.line(cx - 1.2, y0 - 0.7, cx + 1.2, y0 + 0.7);
      doc.line(cx + 1.2, y0 + 0.7, bx + bw - 1.2, y0);
    });

    // Standard IEEE slash attenuation marks (LPF slashes top+mid, HPF slashes mid+bottom, BPF slashes top+bottom)
    if (symbolKey === 'lpf') {
      doc.line(cx - 1.2, cy - bh * 0.24 + 1.0, cx + 1.2, cy - bh * 0.24 - 1.0);
      doc.line(cx - 1.2, cy + 1.0, cx + 1.2, cy - 1.0);
    } else if (symbolKey === 'hpf') {
      doc.line(cx - 1.2, cy + 1.0, cx + 1.2, cy - 1.0);
      doc.line(cx - 1.2, cy + bh * 0.24 + 1.0, cx + 1.2, cy + bh * 0.24 - 1.0);
    } else if (symbolKey === 'bpf') {
      doc.line(cx - 1.2, cy - bh * 0.24 + 1.0, cx + 1.2, cy - bh * 0.24 - 1.0);
      doc.line(cx - 1.2, cy + bh * 0.24 + 1.0, cx + 1.2, cy + bh * 0.24 - 1.0);
    } else if (symbolKey === 'notch') {
      doc.line(cx - 1.2, cy + 1.0, cx + 1.2, cy - 1.0);
    }
    return;
  }

  if (symbolKey === 'atten_fixed' || symbolKey === 'atten_step') {
    const zx1 = cx - w * 0.28;
    const zx2 = cx + w * 0.28;
    const seg = (zx2 - zx1) / 4;
    const amp = h * 0.22;
    doc.line(left, cy, zx1, cy);
    doc.line(zx1, cy, zx1 + seg * 0.5, cy - amp);
    doc.line(zx1 + seg * 0.5, cy - amp, zx1 + seg * 1.5, cy + amp);
    doc.line(zx1 + seg * 1.5, cy + amp, zx1 + seg * 2.5, cy - amp);
    doc.line(zx1 + seg * 2.5, cy - amp, zx1 + seg * 3.5, cy + amp);
    doc.line(zx1 + seg * 3.5, cy + amp, zx2, cy);
    doc.line(zx2, cy, right, cy);
    if (symbolKey === 'atten_step') {
      doc.line(cx - w * 0.22, cy + amp * 1.3, cx + w * 0.22, cy - amp * 1.3);
    }
    return;
  }

  if (
    symbolKey === 'adc_rf' ||
    symbolKey === 'adc_audio' ||
    symbolKey === 'dac_rf' ||
    symbolKey === 'ddc'
  ) {
    const bw = w * 0.62;
    const bh = h * 0.64;
    const bx = cx - bw / 2;
    const by = cy - bh / 2;
    doc.line(left, cy, bx, cy);
    doc.line(bx + bw, cy, right, cy);
    doc.rect(bx, by, bw, bh, 'S');
    doc.setFont('courier', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(...stroke);
    const tag =
      symbolKey === 'dac_rf' ? 'DAC' : symbolKey === 'ddc' ? 'DDC' : 'ADC';
    doc.text(tag, cx, cy + 1, { align: 'center' });
    return;
  }

  // Fallback box for switch / splitter / coupler / balun
  const bw = w * 0.58;
  const bh = h * 0.62;
  doc.line(left, cy, cx - bw / 2, cy);
  doc.line(cx + bw / 2, cy, right, cy);
  doc.rect(cx - bw / 2, cy - bh / 2, bw, bh, 'S');
  doc.setFont('courier', 'bold');
  doc.setFontSize(5);
  doc.setTextColor(...stroke);
  const shortTag = symbolKey.slice(0, 4).toUpperCase();
  doc.text(shortTag, cx, cy + 1, { align: 'center' });
}

function drawPageHeader(
  doc: jsPDF,
  presetName: string,
  stageCount: number,
  warningCount: number,
  criticalCount: number,
  timestamp: string,
  compact: boolean,
) {
  const pageW = 297;
  doc.setFillColor(...COLORS.navy);
  doc.rect(0, 0, pageW, compact ? 13 : 20, 'F');

  doc.setFillColor(...COLORS.sky);
  doc.rect(0, compact ? 13 : 20, pageW, 0.8, 'F');

  doc.setTextColor(...COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 10.5 : 13.5);
  doc.text(
    'RF LINK & RECEIVER CASCADE ENGINEERING REPORT',
    12,
    compact ? 8.3 : 9.5,
  );

  if (!compact) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      asciiSafe(
        `Architecture: ${presetName}   |   Active Stages: ${stageCount}   |   Generated: ${timestamp}`,
      ),
      12,
      15.5,
    );
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text(asciiSafe(presetName), pageW - 12, 8.3, { align: 'right' });
  }

  if (!compact) {
    const badgeW = 54;
    const badgeX = pageW - 12 - badgeW;
    const badgeY = 5.5;
    if (warningCount === 0) {
      doc.setFillColor(22, 101, 52);
      doc.roundedRect(badgeX, badgeY, badgeW, 9, 1.5, 1.5, 'F');
      doc.setTextColor(220, 252, 231);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('PASS: LINEAR & VALID', badgeX + badgeW / 2, badgeY + 5.8, {
        align: 'center',
      });
    } else {
      const fill: Rgb = criticalCount > 0 ? [153, 27, 27] : [146, 64, 14];
      doc.setFillColor(...fill);
      doc.roundedRect(badgeX, badgeY, badgeW, 9, 1.5, 1.5, 'F');
      doc.setTextColor(254, 243, 199);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(
        `${warningCount} DIAGNOSTIC${warningCount > 1 ? 'S' : ''}`,
        badgeX + badgeW / 2,
        badgeY + 5.8,
        { align: 'center' },
      );
    }
  }
}

function drawKpiGrid(
  doc: jsPDF,
  summary: CascadeSummary,
  startY: number,
): number {
  const kpis: {
    label: string;
    value: string;
    accent: Rgb;
  }[] = [
    {
      label: 'TOTAL GAIN',
      value: `${fmtSigned(summary.totalGainDb, 2)} dB`,
      accent: COLORS.emerald,
    },
    {
      label: 'TOTAL NOISE FIGURE',
      value: `${summary.totalNfDb.toFixed(2)} dB`,
      accent: COLORS.sky,
    },
    {
      label: 'CASCADED IIP3',
      value:
        summary.totalIip3Dbm >= 95
          ? '+99.0 dBm'
          : `${fmtSigned(summary.totalIip3Dbm, 2)} dBm`,
      accent: COLORS.amber,
    },
    {
      label: 'CASCADED INPUT P1dB',
      value:
        summary.totalP1dbInputDbm >= 95
          ? '+99.0 dBm'
          : `${summary.totalP1dbInputDbm.toFixed(2)} dBm`,
      accent: COLORS.muted,
    },
    {
      label: 'INPUT NOISE FLOOR',
      value: `${summary.noiseFloorDbm.toFixed(2)} dBm`,
      accent: COLORS.subtle,
    },
    {
      label: 'OUTPUT POWER',
      value: `${summary.outputPowerDbm.toFixed(2)} dBm`,
      accent: COLORS.emerald,
    },
    {
      label: 'OUTPUT SNR',
      value: `${summary.snrDb.toFixed(2)} dB`,
      accent: COLORS.blue,
    },
    {
      label: 'SPURIOUS-FREE DR (SFDR)',
      value: `${summary.sfdrDb.toFixed(2)} dB`,
      accent: COLORS.violet,
    },
  ];

  const cardW = 66;
  const gapX = 3;
  const cardH = 9.5;
  const gapY = 2.5;

  kpis.forEach((kpi, idx) => {
    const row = Math.floor(idx / 4);
    const col = idx % 4;
    const x = 12 + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, cardW, cardH, 1.2, 1.2, 'FD');

    doc.setFillColor(...kpi.accent);
    doc.rect(x, y, 1.5, cardH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.subtle);
    doc.text(kpi.label, x + 3.5, y + 3.6);

    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...kpi.accent);
    doc.text(kpi.value, x + 3.5, y + 7.9);
  });

  return startY + cardH * 2 + gapY;
}

function drawBlockDiagram(
  doc: jsPDF,
  summary: CascadeSummary,
  blocks: RFBlock[],
  connections: RFConnection[],
  startY: number,
): number {
  const boxX = 12;
  const boxW = 273;
  const stages = summary.stages;

  const hasLoMixer = stages.some((s) =>
    connections.some((c) => c.toId === s.block.id && c.toPort === 'LO'),
  );
  const twoRows = stages.length > 9;
  const boxH = twoRows ? 64 : hasLoMixer ? 54 : 42;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.ink);
  doc.text('1. RF Signal Chain Block Diagram', boxX, startY);

  const frameY = startY + 2;
  doc.setFillColor(...COLORS.white);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(boxX, frameY, boxW, boxH, 1.5, 1.5, 'FD');

  if (stages.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.subtle);
    doc.text(
      'No connected RF signal chain stages to display.',
      boxX + boxW / 2,
      frameY + boxH / 2,
      { align: 'center' },
    );
    return frameY + boxH;
  }

  const maxPerRow = twoRows ? Math.ceil(stages.length / 2) : stages.length;
  const padX = 8;
  const usableW = boxW - padX * 2;
  const pitch = usableW / maxPerRow;
  const symW = Math.min(20, pitch * 0.54);
  const symH = twoRows ? 10 : 12;

  stages.forEach((stage, idx) => {
    const row = twoRows ? Math.floor(idx / maxPerRow) : 0;
    const col = twoRows ? idx % maxPerRow : idx;
    const cx = boxX + padX + col * pitch + pitch / 2;
    const rowBaseY = twoRows
      ? frameY + 13 + row * 29
      : frameY + (hasLoMixer ? 17 : 19);

    // Interconnect line to next stage on same row
    const hasNextSameRow =
      idx < stages.length - 1 &&
      (!twoRows || Math.floor((idx + 1) / maxPerRow) === row);
    if (hasNextSameRow) {
      const x1 = cx + symW / 2;
      const x2 = cx + pitch - symW / 2;
      doc.setDrawColor(...COLORS.sky);
      doc.setLineWidth(0.4);
      doc.line(x1, rowBaseY, x2, rowBaseY);
      // Arrowhead
      doc.setFillColor(...COLORS.sky);
      doc.triangle(
        x2,
        rowBaseY,
        x2 - 1.8,
        rowBaseY - 0.9,
        x2 - 1.8,
        rowBaseY + 0.9,
        'F',
      );
      // Power telemetry pill above trace
      doc.setFont('courier', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(...COLORS.muted);
      doc.text(
        `${stage.outputPowerDbm.toFixed(1)}dBm`,
        (x1 + x2) / 2,
        rowBaseY - 1.6,
        { align: 'center' },
      );
    }

    // Stage Title above symbol
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...(stage.block.bypassed ? COLORS.subtle : COLORS.ink));
    const title = asciiSafe(
      `S${stage.stageIndex} ${stage.block.name}`.slice(0, 18),
    );
    doc.text(title, cx, rowBaseY - symH / 2 - 2.2, { align: 'center' });

    // IEEE Vector Symbol
    drawVectorSymbol(
      doc,
      stage.block.symbolKey,
      cx,
      rowBaseY,
      symW,
      symH,
      stage.block.bypassed,
    );

    // Metrics below symbol
    doc.setFont('courier', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(...COLORS.sky);
    doc.text(
      asciiSafe(formatFreqMHz(stage.outputFreqMHz)),
      cx,
      rowBaseY + symH / 2 + 3.2,
      { align: 'center' },
    );

    if (stage.block.bypassed) {
      doc.setTextColor(...COLORS.subtle);
      doc.text('[BYPASS]', cx, rowBaseY + symH / 2 + 6.4, { align: 'center' });
    } else if (stage.block.category !== 'SOURCE') {
      doc.setTextColor(...COLORS.emerald);
      const gainStr = `G:${fmtSigned(stage.effectiveGainDb, 1)}`;
      const nfStr = `NF:${stage.effectiveNfDb.toFixed(1)}`;
      doc.text(`${gainStr} ${nfStr}`, cx, rowBaseY + symH / 2 + 6.4, {
        align: 'center',
      });
    }

    // Wired LO Synthesizer below Mixer
    const loConn = connections.find(
      (c) => c.toId === stage.block.id && c.toPort === 'LO',
    );
    const loBlock = loConn
      ? blocks.find((b) => b.id === loConn.fromId)
      : undefined;
    if (loBlock && !twoRows) {
      const loCy = rowBaseY + symH / 2 + 17;
      doc.setDrawColor(...COLORS.violet);
      doc.setLineWidth(0.35);
      doc.line(cx, loCy - 4.5, cx, rowBaseY + symH / 2);
      doc.setFillColor(...COLORS.violet);
      doc.triangle(
        cx,
        rowBaseY + symH / 2,
        cx - 0.9,
        rowBaseY + symH / 2 + 1.8,
        cx + 0.9,
        rowBaseY + symH / 2 + 1.8,
        'F',
      );
      drawVectorSymbol(doc, 'lo_synth', cx, loCy, 11, 7, false);
      doc.setFont('courier', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(...COLORS.violet);
      doc.text(
        asciiSafe(`LO ${formatFreqMHz(loBlock.centerFreqMHz)}`),
        cx,
        loCy + 6.2,
        { align: 'center' },
      );
    }
  });

  return frameY + boxH;
}

function drawCascadeProfileChart(
  doc: jsPDF,
  stages: StageResult[],
  startY: number,
): number {
  const boxX = 12;
  const boxW = 273;
  const boxH = 58;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.ink);
  doc.text(
    '2. Cumulative Cascade Profile (Gain, NF, IIP3, SNR, SFDR vs. Stage)',
    boxX,
    startY,
  );

  const frameY = startY + 2;
  doc.setFillColor(...COLORS.white);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(boxX, frameY, boxW, boxH, 1.5, 1.5, 'FD');

  const series: {
    label: string;
    color: Rgb;
    getVal: (s: StageResult) => number | null;
  }[] = [
    { label: 'Cum Gain (dB)', color: COLORS.emerald, getVal: (s) => s.cumGainDb },
    { label: 'Cum NF (dB)', color: COLORS.sky, getVal: (s) => s.cumNfDb },
    {
      label: 'Cum IIP3 (dBm)',
      color: COLORS.amber,
      getVal: (s) => (s.cumIip3Dbm >= 95 ? null : s.cumIip3Dbm),
    },
    { label: 'Output SNR (dB)', color: COLORS.blue, getVal: (s) => s.snrDb },
    {
      label: 'SFDR (dB)',
      color: COLORS.violet,
      getVal: (s) => (s.cumIip3Dbm >= 95 ? null : s.sfdrDb),
    },
  ];

  // Top-right legend
  let lx = boxX + boxW - 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  for (let i = series.length - 1; i >= 0; i--) {
    const ser = series[i];
    const tw = doc.getTextWidth(ser.label);
    lx -= tw;
    doc.setTextColor(...ser.color);
    doc.text(ser.label, lx, frameY + 5);
    lx -= 5;
    doc.setDrawColor(...ser.color);
    doc.setLineWidth(0.8);
    doc.line(lx, frameY + 4.2, lx + 3.5, frameY + 4.2);
    lx -= 4;
  }

  if (stages.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.subtle);
    doc.text(
      'No cascade stages available to plot.',
      boxX + boxW / 2,
      frameY + boxH / 2,
      { align: 'center' },
    );
    return frameY + boxH;
  }

  const plotX = boxX + 16;
  const plotY = frameY + 8.5;
  const plotW = boxW - 24;
  const plotH = boxH - 18;

  let minV = Infinity;
  let maxV = -Infinity;
  stages.forEach((s) => {
    series.forEach((ser) => {
      const v = ser.getVal(s);
      if (v !== null && Number.isFinite(v)) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    });
  });
  if (!Number.isFinite(minV) || !Number.isFinite(maxV)) {
    minV = -20;
    maxV = 80;
  }
  const span = Math.max(10, maxV - minV);
  const yMin = Math.floor(minV - span * 0.12);
  const yMax = Math.ceil(maxV + span * 0.12);

  // Horizontal grid lines + ticks
  const ticks = 4;
  for (let t = 0; t <= ticks; t++) {
    const ratio = t / ticks;
    const gy = plotY + plotH * ratio;
    const val = yMax - ratio * (yMax - yMin);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.subtle);
    doc.text(val.toFixed(0), plotX - 2, gy + 1.1, { align: 'right' });
  }

  const xAt = (idx: number) =>
    stages.length <= 1
      ? plotX + plotW / 2
      : plotX + (idx / (stages.length - 1)) * plotW;
  const yAt = (v: number) => {
    const t = (v - yMin) / Math.max(1e-6, yMax - yMin);
    return plotY + plotH * (1 - t);
  };

  // Vertical stage lines & X labels
  stages.forEach((s, idx) => {
    const gx = xAt(idx);
    doc.setDrawColor(236, 240, 245);
    doc.setLineWidth(0.2);
    doc.line(gx, plotY, gx, plotY + plotH);

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(...COLORS.muted);
    doc.text(`S${s.stageIndex}`, gx, plotY + plotH + 3.8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(...COLORS.subtle);
    doc.text(
      asciiSafe(s.block.name.slice(0, 12)),
      gx,
      plotY + plotH + 6.8,
      { align: 'center' },
    );
  });

  // Series lines & nodes
  series.forEach((ser) => {
    const pts: { x: number; y: number }[] = [];
    stages.forEach((s, idx) => {
      const v = ser.getVal(s);
      if (v !== null && Number.isFinite(v)) {
        pts.push({ x: xAt(idx), y: yAt(v) });
      }
    });
    if (pts.length === 0) return;

    doc.setDrawColor(...ser.color);
    doc.setLineWidth(0.55);
    for (let i = 0; i < pts.length - 1; i++) {
      doc.line(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    }

    doc.setFillColor(...COLORS.white);
    doc.setLineWidth(0.45);
    pts.forEach((pt) => {
      doc.circle(pt.x, pt.y, 0.9, 'FD');
    });
  });

  return frameY + boxH;
}

export function buildCascadePdfDoc(params: PdfReportParams): jsPDF {
  const { presetName, config, blocks, connections, summary, instrumentWindows } =
    params;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const criticalCount = summary.warnings.filter(
    (w) => w.severity === 'critical',
  ).length;

  // --- PAGE 1 ---
  drawPageHeader(
    doc,
    presetName,
    summary.stages.length,
    summary.warnings.length,
    criticalCount,
    timestamp,
    false,
  );

  // System Parameters Strip
  let y = 23.5;
  doc.setFillColor(...COLORS.lightBg);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(12, y, 273, 7.5, 1, 1, 'FD');
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.ink);
  doc.text(
    asciiSafe(
      `Pin: ${config.inputPowerDbm.toFixed(1)} dBm   |   Ref Noise BW: ${config.referenceBandwidthKHz} kHz   |   Ambient Temp: ${config.ambientTempK} K   |   Z0: ${config.systemImpedanceOhm} Ohm   |   Coax: ${config.coaxType}`,
    ),
    15.5,
    y + 4.9,
  );

  y = drawKpiGrid(doc, summary, y + 10);
  y = drawBlockDiagram(doc, summary, blocks, connections, y + 5.5);
  drawCascadeProfileChart(doc, summary.stages, y + 5.5);

  // --- PAGE 2: Stage Table, Design Rule Checks, Active Instrument Probes ---
  doc.addPage();
  drawPageHeader(
    doc,
    presetName,
    summary.stages.length,
    summary.warnings.length,
    criticalCount,
    timestamp,
    true,
  );
  y = 19;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 196) {
      doc.addPage();
      drawPageHeader(
        doc,
        presetName,
        summary.stages.length,
        summary.warnings.length,
        criticalCount,
        timestamp,
        true,
      );
      y = 19;
    }
  };

  // Section 3: Stage-by-Stage Engineering Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.ink);
  doc.text('3. Stage-by-Stage Cascade Link Budget Table', 12, y);
  y += 2.5;

  const cols: { label: string; w: number; align: 'left' | 'right' }[] = [
    { label: '#', w: 8, align: 'left' },
    { label: 'Stage Name', w: 50, align: 'left' },
    { label: 'Cat', w: 18, align: 'left' },
    { label: 'f_out', w: 24, align: 'right' },
    { label: 'Gain', w: 17, align: 'right' },
    { label: 'Cum G', w: 19, align: 'right' },
    { label: 'NF', w: 16, align: 'right' },
    { label: 'Cum NF', w: 18, align: 'right' },
    { label: 'Cum IIP3', w: 20, align: 'right' },
    { label: 'Pout', w: 21, align: 'right' },
    { label: 'SNR', w: 20, align: 'right' },
    { label: 'SFDR', w: 20, align: 'right' },
    { label: 'P1dB Mgn', w: 22, align: 'right' },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(...COLORS.navy);
    doc.rect(12, y, 273, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.white);
    let cx = 12;
    cols.forEach((col) => {
      const tx = col.align === 'right' ? cx + col.w - 1.5 : cx + 1.5;
      doc.text(col.label, tx, y + 4.4, { align: col.align });
      cx += col.w;
    });
    y += 6.5;
  };

  drawTableHeader();

  if (summary.stages.length === 0) {
    doc.setFillColor(...COLORS.lightBg);
    doc.rect(12, y, 273, 8, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.subtle);
    doc.text('No stages in active RF cascade.', 15, y + 5.2);
    y += 8;
  } else {
    summary.stages.forEach((s, idx) => {
      if (y + 6.2 > 195) {
        doc.addPage();
        drawPageHeader(
          doc,
          presetName,
          summary.stages.length,
          summary.warnings.length,
          criticalCount,
          timestamp,
          true,
        );
        y = 19;
        drawTableHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(...COLORS.zebraBg);
        doc.rect(12, y, 273, 6.2, 'F');
      } else {
        doc.setFillColor(...COLORS.white);
        doc.rect(12, y, 273, 6.2, 'F');
      }
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.15);
      doc.line(12, y + 6.2, 285, y + 6.2);

      const stageName = asciiSafe(
        s.block.bypassed ? `${s.block.name} [BYP]` : s.block.name,
      ).slice(0, 26);

      const values: { text: string; color: Rgb; mono?: boolean }[] = [
        { text: String(s.stageIndex), color: COLORS.subtle, mono: true },
        { text: stageName, color: COLORS.ink, mono: false },
        { text: s.block.category, color: COLORS.muted, mono: true },
        {
          text: asciiSafe(formatFreqMHz(s.outputFreqMHz)),
          color: COLORS.muted,
          mono: true,
        },
        { text: fmtSigned(s.effectiveGainDb, 1), color: COLORS.emerald, mono: true },
        { text: fmtSigned(s.cumGainDb, 1), color: COLORS.emerald, mono: true },
        { text: s.effectiveNfDb.toFixed(1), color: COLORS.sky, mono: true },
        { text: s.cumNfDb.toFixed(2), color: COLORS.sky, mono: true },
        {
          text: s.cumIip3Dbm >= 95 ? '+99.0' : fmtSigned(s.cumIip3Dbm, 1),
          color: COLORS.amber,
          mono: true,
        },
        { text: s.outputPowerDbm.toFixed(1), color: COLORS.ink, mono: true },
        { text: s.snrDb.toFixed(1), color: COLORS.blue, mono: true },
        { text: s.sfdrDb.toFixed(1), color: COLORS.violet, mono: true },
        {
          text:
            s.p1dbHeadroomDb >= 500
              ? 'INF'
              : `${s.p1dbHeadroomDb.toFixed(1)} dB`,
          color: s.p1dbHeadroomDb < 3 ? COLORS.red : COLORS.muted,
          mono: true,
        },
      ];

      let cx = 12;
      cols.forEach((col, ci) => {
        const cell = values[ci];
        doc.setFont(cell.mono ? 'courier' : 'helvetica', 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(...cell.color);
        const tx = col.align === 'right' ? cx + col.w - 1.5 : cx + 1.5;
        doc.text(cell.text, tx, y + 4.2, { align: col.align });
        cx += col.w;
      });
      y += 6.2;
    });
  }

  y += 7;

  // Section 4: RF Design Rule Checks & Interconnection Diagnostics
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.ink);
  doc.text(
    `4. RF Design Rule Checks & Interconnection Diagnostics (${summary.warnings.length})`,
    12,
    y,
  );
  y += 3;

  if (summary.warnings.length === 0) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(134, 239, 172);
    doc.setLineWidth(0.3);
    doc.roundedRect(12, y, 273, 9, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(21, 128, 61);
    doc.text(
      'PASS: All stages and interconnections satisfy linear P1dB headroom, image-rejection, pre-LNA NF, and port/domain topology rules.',
      15,
      y + 5.7,
    );
    y += 12;
  } else {
    summary.warnings.forEach((w) => {
      const msgLines = doc.splitTextToSize(asciiSafe(w.message), 232);
      const rowH = Math.max(7, msgLines.length * 4 + 2.5);
      ensureSpace(rowH + 2);

      const isCrit = w.severity === 'critical';
      doc.setFillColor(...(isCrit ? [254, 242, 242] as Rgb : [255, 251, 235] as Rgb));
      doc.setDrawColor(...(isCrit ? [252, 165, 165] as Rgb : [252, 211, 77] as Rgb));
      doc.setLineWidth(0.25);
      doc.roundedRect(12, y, 273, rowH, 1, 1, 'FD');

      doc.setFont('courier', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...(isCrit ? COLORS.red : COLORS.amber));
      doc.text(isCrit ? '[CRITICAL]' : '[WARNING]', 15, y + 4.6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.ink);
      doc.text(msgLines, 38, y + 4.6);

      y += rowH + 1.8;
    });
    y += 3;
  }

  // Section 5: Active Instrument Probe Snapshots (if any instrument windows open)
  const windowsWithProbes = instrumentWindows.filter((w) => w.probes.length > 0);
  if (windowsWithProbes.length > 0) {
    ensureSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(
      `5. Active Test Instrument Probe Snapshots (${windowsWithProbes.length} Window${windowsWithProbes.length > 1 ? 's' : ''})`,
      12,
      y,
    );
    y += 3;

    const pCols: { label: string; w: number; align: 'left' | 'right' }[] = [
      { label: 'Instrument', w: 46, align: 'left' },
      { label: 'Ch', w: 12, align: 'left' },
      { label: 'Probed Node', w: 50, align: 'left' },
      { label: 'Freq', w: 28, align: 'right' },
      { label: 'Power', w: 24, align: 'right' },
      { label: 'Primary Readout', w: 46, align: 'right' },
      { label: 'Secondary / Noise', w: 41, align: 'right' },
      { label: 'State', w: 26, align: 'right' },
    ];

    const drawProbeHeader = () => {
      doc.setFillColor(...COLORS.navy);
      doc.rect(12, y, 273, 6.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLORS.white);
      let cx = 12;
      pCols.forEach((col) => {
        const tx = col.align === 'right' ? cx + col.w - 1.5 : cx + 1.5;
        doc.text(col.label, tx, y + 4.3, { align: col.align });
        cx += col.w;
      });
      y += 6.2;
    };

    drawProbeHeader();

    let rowCounter = 0;
    windowsWithProbes.forEach((win) => {
      const enabledProbes = win.probes.filter((p) => p.enabled);
      const probesToPrint = enabledProbes.length > 0 ? enabledProbes : win.probes;
      const primarySig =
        probesToPrint
          .map((p) => resolveProbedSignal(p.targetBlockId, blocks, summary, config))
          .find((s) => s !== null) ?? null;

      probesToPrint.forEach((prb) => {
        const sig = resolveProbedSignal(prb.targetBlockId, blocks, summary, config);
        if (!sig) return;

        if (y + 6.2 > 195) {
          doc.addPage();
          drawPageHeader(
            doc,
            presetName,
            summary.stages.length,
            summary.warnings.length,
            criticalCount,
            timestamp,
            true,
          );
          y = 19;
          drawProbeHeader();
        }

        if (rowCounter % 2 === 1) {
          doc.setFillColor(...COLORS.zebraBg);
          doc.rect(12, y, 273, 6.2, 'F');
        } else {
          doc.setFillColor(...COLORS.white);
          doc.rect(12, y, 273, 6.2, 'F');
        }
        doc.setDrawColor(...COLORS.border);
        doc.setLineWidth(0.15);
        doc.line(12, y + 6.2, 285, y + 6.2);

        let primaryReadout = '';
        let secondaryReadout = '';
        if (win.type === 'oscilloscope') {
          const tb =
            win.timebaseNsPerDiv > 0
              ? win.timebaseNsPerDiv
              : getAutoTimebaseNsPerDiv(primarySig?.freqMHz ?? sig.freqMHz);
          const trace = computeScopeTrace(sig, config, tb, 240);
          primaryReadout = asciiSafe(formatVoltage(trace.vpp));
          secondaryReadout = asciiSafe(
            `Vrms: ${formatVoltage(trace.vrms).replace('pp', 'rms')}`,
          );
        } else {
          const cf = win.centerFreqMHz ?? (primarySig?.freqMHz ?? sig.freqMHz);
          const sp = win.spanMHz > 0 ? win.spanMHz : getAutoSpanMHz(cf);
          const spec = computeSpectrumTrace(sig, config, cf, sp, win.rbwKHz, 360);
          primaryReadout = `Pk ${spec.peakDbm.toFixed(1)} dBm`;
          secondaryReadout = `DANL ${spec.noiseFloorDbm.toFixed(1)} | SNR ${spec.snrInRbwDb.toFixed(1)}dB`;
        }

        const stateLabel = !prb.enabled
          ? 'MUTED'
          : sig.isClipped
            ? 'CLIPPED'
            : sig.isDigital
              ? 'DIGITAL'
              : sig.isLoSource
                ? 'LO DRIVE'
                : 'LINEAR';
        const stateColor: Rgb = !prb.enabled
          ? COLORS.subtle
          : sig.isClipped
            ? COLORS.red
            : sig.isDigital
              ? COLORS.sky
              : COLORS.emerald;

        const rowCells: { text: string; color: Rgb; mono?: boolean }[] = [
          { text: asciiSafe(win.title).slice(0, 24), color: COLORS.ink },
          { text: `CH${prb.channelIndex}`, color: COLORS.amber, mono: true },
          { text: asciiSafe(sig.block.name).slice(0, 26), color: COLORS.ink },
          {
            text: asciiSafe(formatFreqMHz(sig.freqMHz)),
            color: COLORS.sky,
            mono: true,
          },
          {
            text: `${sig.powerDbm.toFixed(1)} dBm`,
            color: COLORS.emerald,
            mono: true,
          },
          { text: primaryReadout, color: COLORS.ink, mono: true },
          { text: secondaryReadout, color: COLORS.muted, mono: true },
          { text: stateLabel, color: stateColor, mono: true },
        ];

        let cx = 12;
        pCols.forEach((col, ci) => {
          const cell = rowCells[ci];
          doc.setFont(cell.mono ? 'courier' : 'helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(...cell.color);
          const tx = col.align === 'right' ? cx + col.w - 1.5 : cx + 1.5;
          doc.text(cell.text, tx, y + 4.2, { align: col.align });
          cx += col.w;
        });

        y += 6.2;
        rowCounter++;
      });
    });
  }

  // --- Footer on every page ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.2);
    doc.line(12, 199, 285, 199);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.subtle);
    doc.text(
      asciiSafe(
        `RF Link & Receiver Cascade Analyzer  |  ${presetName}  |  Z0 = ${config.systemImpedanceOhm} Ohm`,
      ),
      12,
      203.5,
    );
    doc.text(`Page ${p} of ${totalPages}`, 285, 203.5, { align: 'right' });
  }

  return doc;
}

export function generateCascadePdfReport(params: PdfReportParams): string {
  const doc = buildCascadePdfDoc(params);
  const slug =
    params.presetName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42) || 'custom-chain';
  const filename = `rf-cascade-report-${slug}.pdf`;
  doc.save(filename);
  return filename;
}
