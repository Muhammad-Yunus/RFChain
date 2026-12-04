import {
  CascadeSummary,
  CascadeWarning,
  InterconnectionIssue,
  RFBlock,
  RFConnection,
  StageResult,
  SystemConfig,
} from '../types/rf';

const BOLTZMANN_J_PER_K = 1.380649e-23;

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 10);
}

export function linearToDb(linear: number): number {
  if (linear <= 0) return -999;
  return 10 * Math.log10(linear);
}

export function dbmToMw(dbm: number): number {
  return Math.pow(10, dbm / 10);
}

export function mwToDbm(mw: number): number {
  if (mw <= 0) return -999;
  return 10 * Math.log10(mw);
}

export function formatFreqMHz(freqMHz: number): string {
  if (freqMHz < 0.001) {
    return `${(freqMHz * 1e6).toFixed(0)} Hz`;
  }
  if (freqMHz < 1) {
    const kHz = freqMHz * 1000;
    return Number.isInteger(kHz) ? `${kHz} kHz` : `${kHz.toFixed(1)} kHz`;
  }
  return `${freqMHz.toFixed(3)} MHz`;
}

function isDigitalConverterOutput(block: RFBlock): boolean {
  return (
    block.symbolKey === 'adc_rf' ||
    block.symbolKey === 'adc_audio' ||
    block.symbolKey === 'ddc'
  );
}

function isAnalogRfStage(block: RFBlock): boolean {
  return (
    block.category === 'FILTER' ||
    block.category === 'AMP' ||
    block.category === 'MIXER' ||
    block.category === 'ATTENUATOR'
  );
}

export interface TopologyValidationResult {
  orderedChain: RFBlock[];
  loByMixerId: Map<string, RFBlock>;
  issues: InterconnectionIssue[];
  invalidConnectionIds: Set<string>;
  invalidBlockIds: Set<string>;
}

/**
 * Validates schematic interconnections and traverses the connected RF signal graph.
 */
export function validateAndResolveTopology(
  blocks: RFBlock[],
  connections: RFConnection[],
): TopologyValidationResult {
  const blockMap = new Map<string, RFBlock>();
  for (const b of blocks) blockMap.set(b.id, b);

  const issues: InterconnectionIssue[] = [];
  const invalidConnectionIds = new Set<string>();
  const invalidBlockIds = new Set<string>();

  const rfEdgesByFrom = new Map<string, RFConnection[]>();
  const rfEdgesByTo = new Map<string, RFConnection[]>();
  const loEdgesByTo = new Map<string, RFConnection[]>();
  const loByMixerId = new Map<string, RFBlock>();

  for (const conn of connections) {
    const src = blockMap.get(conn.fromId);
    const dst = blockMap.get(conn.toId);
    if (!src || !dst) continue;

    // 1. Self-loop check
    if (conn.fromId === conn.toId) {
      invalidConnectionIds.add(conn.id);
      invalidBlockIds.add(src.id);
      issues.push({
        id: `issue-self-${conn.id}`,
        severity: 'error',
        code: 'CYCLE',
        connectionId: conn.id,
        blockId: src.id,
        message: `Self-loop detected on "${src.name}". Output cannot feed back directly into its own input.`,
      });
      continue;
    }

    // 2. Port Type Mismatch
    if (conn.fromPort === 'LO_OUT' && conn.toPort !== 'LO') {
      invalidConnectionIds.add(conn.id);
      invalidBlockIds.add(src.id);
      invalidBlockIds.add(dst.id);
      issues.push({
        id: `issue-port-${conn.id}`,
        severity: 'error',
        code: 'PORT_MISMATCH',
        connectionId: conn.id,
        blockId: dst.id,
        message: `Port mismatch: LO Synthesizer "${src.name}" must connect to a Mixer LO port, not "${dst.name}" RF IN.`,
      });
      continue;
    }

    if (conn.fromPort === 'OUT' && conn.toPort === 'LO') {
      if (src.category !== 'SOURCE') {
        invalidConnectionIds.add(conn.id);
        invalidBlockIds.add(dst.id);
        issues.push({
          id: `issue-port-${conn.id}`,
          severity: 'error',
          code: 'PORT_MISMATCH',
          connectionId: conn.id,
          blockId: dst.id,
          message: `Port mismatch: "${src.name}" RF OUT cannot drive "${dst.name}" LO injection port.`,
        });
        continue;
      }
    }

    // 3. Source block receiving an input
    if (dst.category === 'SOURCE' && dst.symbolKey !== 'lo_synth') {
      invalidConnectionIds.add(conn.id);
      invalidBlockIds.add(dst.id);
      issues.push({
        id: `issue-src-in-${conn.id}`,
        severity: 'error',
        code: 'SOURCE_HAS_INPUT',
        connectionId: conn.id,
        blockId: dst.id,
        message: `Source block "${dst.name}" cannot accept an upstream RF input.`,
      });
      continue;
    }

    // 4. Signal Domain Mismatch (ADC/DDC digital stream -> analog RF stage)
    if (conn.toPort === 'IN') {
      if (isDigitalConverterOutput(src) && isAnalogRfStage(dst)) {
        invalidConnectionIds.add(conn.id);
        invalidBlockIds.add(src.id);
        invalidBlockIds.add(dst.id);
        issues.push({
          id: `issue-domain-${conn.id}`,
          severity: 'error',
          code: 'DOMAIN_MISMATCH',
          connectionId: conn.id,
          blockId: dst.id,
          message: `Domain mismatch: Digital output of "${src.name}" cannot directly drive analog stage "${dst.name}".`,
        });
      }
      if (src.symbolKey === 'dac_rf' && dst.symbolKey === 'ddc') {
        invalidConnectionIds.add(conn.id);
        invalidBlockIds.add(dst.id);
        issues.push({
          id: `issue-domain-dac-${conn.id}`,
          severity: 'error',
          code: 'DOMAIN_MISMATCH',
          connectionId: conn.id,
          blockId: dst.id,
          message: `Domain mismatch: Analog DAC output "${src.name}" cannot feed digital DDC "${dst.name}".`,
        });
      }
    }

    if (conn.toPort === 'LO') {
      const list = loEdgesByTo.get(conn.toId) ?? [];
      list.push(conn);
      loEdgesByTo.set(conn.toId, list);
      if (list.length === 1) {
        loByMixerId.set(conn.toId, src);
      }
    } else {
      const outList = rfEdgesByFrom.get(conn.fromId) ?? [];
      outList.push(conn);
      rfEdgesByFrom.set(conn.fromId, outList);

      const inList = rfEdgesByTo.get(conn.toId) ?? [];
      inList.push(conn);
      rfEdgesByTo.set(conn.toId, inList);
    }
  }

  // 5. Fan-in collision check (multiple wires into single IN or LO port)
  for (const [toId, inList] of rfEdgesByTo.entries()) {
    if (inList.length > 1) {
      const dst = blockMap.get(toId);
      invalidBlockIds.add(toId);
      for (const c of inList) invalidConnectionIds.add(c.id);
      issues.push({
        id: `issue-fanin-${toId}`,
        severity: 'error',
        code: 'FAN_IN_COLLISION',
        blockId: toId,
        message: `Input collision on "${dst?.name ?? toId}": ${inList.length} outputs wired to one IN port without a power combiner.`,
      });
    }
  }

  for (const [toId, loList] of loEdgesByTo.entries()) {
    if (loList.length > 1) {
      const dst = blockMap.get(toId);
      invalidBlockIds.add(toId);
      for (const c of loList) invalidConnectionIds.add(c.id);
      issues.push({
        id: `issue-lo-fanin-${toId}`,
        severity: 'error',
        code: 'FAN_IN_COLLISION',
        blockId: toId,
        message: `Multiple LO sources wired to "${dst?.name ?? toId}" LO port.`,
      });
    }
  }

  // 6. Traverse primary RF chain starting from first inline SOURCE (or leftmost root block)
  const inlineBlocks = blocks.filter((b) => b.symbolKey !== 'lo_synth');
  const rootSource =
    inlineBlocks.find((b) => b.category === 'SOURCE') ??
    inlineBlocks.find((b) => (rfEdgesByTo.get(b.id)?.length ?? 0) === 0) ??
    inlineBlocks[0];

  const orderedChain: RFBlock[] = [];
  const visited = new Set<string>();

  if (rootSource) {
    let curr: RFBlock | undefined = rootSource;
    while (curr) {
      if (visited.has(curr.id)) {
        invalidBlockIds.add(curr.id);
        issues.push({
          id: `issue-cycle-${curr.id}`,
          severity: 'error',
          code: 'CYCLE',
          blockId: curr.id,
          message: `Circular RF feedback loop detected back into "${curr.name}".`,
        });
        break;
      }
      visited.add(curr.id);
      orderedChain.push(curr);

      const outgoing = rfEdgesByFrom.get(curr.id) ?? [];
      if (outgoing.length === 0) break;
      const nextEdge = outgoing[0];
      curr = blockMap.get(nextEdge.toId);
    }
  }

  // 7. Check for disconnected blocks & missing LO on Mixers
  for (const b of blocks) {
    if (b.symbolKey === 'lo_synth') {
      const hasLoOut = connections.some(
        (c) => c.fromId === b.id && c.toPort === 'LO',
      );
      if (!hasLoOut) {
        invalidBlockIds.add(b.id);
        issues.push({
          id: `issue-disc-lo-${b.id}`,
          severity: 'warning',
          code: 'DISCONNECTED',
          blockId: b.id,
          message: `LO Synthesizer "${b.name}" is not connected to any Mixer LO port.`,
        });
      }
      continue;
    }

    if (!visited.has(b.id) && inlineBlocks.length > 1) {
      invalidBlockIds.add(b.id);
      issues.push({
        id: `issue-disc-${b.id}`,
        severity: 'warning',
        code: 'DISCONNECTED',
        blockId: b.id,
        message: `Stage "${b.name}" is disconnected from the active RF signal chain.`,
      });
    }

    if (
      b.category === 'MIXER' &&
      b.symbolKey !== 'multiplier' &&
      !b.bypassed &&
      !loByMixerId.has(b.id)
    ) {
      invalidBlockIds.add(b.id);
      issues.push({
        id: `issue-missing-lo-${b.id}`,
        severity: 'warning',
        code: 'MISSING_LO',
        blockId: b.id,
        message: `Mixer "${b.name}" has no LO Synthesizer wired to its LO port.`,
      });
    }
  }

  return {
    orderedChain,
    loByMixerId,
    issues,
    invalidConnectionIds,
    invalidBlockIds,
  };
}

export function calculateCascade(
  config: SystemConfig,
  blocks: RFBlock[],
  connections?: RFConnection[],
): {
  stages: StageResult[];
  topology: TopologyValidationResult;
} {
  // If connections omitted (e.g. legacy call), synthesize linear chain
  const effectiveConnections: RFConnection[] =
    connections ??
    (() => {
      const conns: RFConnection[] = [];
      const inline = blocks.filter((b) => b.symbolKey !== 'lo_synth');
      for (let i = 0; i < inline.length - 1; i++) {
        conns.push({
          id: `auto-${inline[i].id}-${inline[i + 1].id}`,
          fromId: inline[i].id,
          fromPort: 'OUT',
          toId: inline[i + 1].id,
          toPort: 'IN',
        });
      }
      for (const b of blocks) {
        if (b.symbolKey === 'lo_synth' && b.targetMixerId) {
          conns.push({
            id: `auto-lo-${b.id}`,
            fromId: b.id,
            fromPort: 'LO_OUT',
            toId: b.targetMixerId,
            toPort: 'LO',
          });
        }
      }
      return conns;
    })();

  const topology = validateAndResolveTopology(blocks, effectiveConnections);
  const inlineBlocks = topology.orderedChain;
  if (inlineBlocks.length === 0) return { stages: [], topology };

  const n0DbmPerHz =
    10 * Math.log10(BOLTZMANN_J_PER_K * config.ambientTempK * 1000);
  const bwHz = Math.max(1, config.referenceBandwidthKHz * 1000);
  const thermalFloorInputDbm = n0DbmPerHz + 10 * Math.log10(bwHz);

  const results: StageResult[] = [];

  let cumGainLinear = 1;
  let cumNoiseFactor = 1;
  let invIip3TotalMw = 0;
  let invP1dbTotalMw = 0;

  let currentFreqMHz = inlineBlocks[0].centerFreqMHz || 7.1;
  let currentPowerDbm = config.inputPowerDbm;

  let seenFirstAmp = false;
  let preLnaWarningEmitted = false;
  const activePrecedingFilters: RFBlock[] = [];

  for (let i = 0; i < inlineBlocks.length; i++) {
    const block = inlineBlocks[i];
    const stageWarnings: CascadeWarning[] = [];

    const isSource = block.category === 'SOURCE';
    const isPassiveLoss =
      (block.category === 'FILTER' || block.category === 'ATTENUATOR') &&
      block.gainDb <= 0;

    let effGainDb = block.gainDb;
    let effNfDb = block.noiseFigureDb;
    let effIip3Dbm = block.iip3Dbm;
    let effP1dbInputDbm = block.p1dbInputDbm;

    if (block.bypassed) {
      effGainDb = 0;
      effNfDb = 0;
      effIip3Dbm = 999;
      effP1dbInputDbm = 999;
    } else if (isPassiveLoss) {
      effNfDb = Math.abs(block.gainDb);
    }

    const inputFreqMHz = isSource
      ? block.centerFreqMHz || currentFreqMHz
      : currentFreqMHz;

    // Passband / Frequency Mismatch Validation against incoming signal
    if (!isSource && !block.bypassed && i > 0) {
      const prevEdge = effectiveConnections.find(
        (c) => c.toId === block.id && c.toPort === 'IN',
      );
      const isNarrowbandStage =
        block.category === 'FILTER' || block.bandwidthKHz <= 20000;
      if (isNarrowbandStage && block.bandwidthKHz > 0) {
        const halfBwMHz = (block.bandwidthKHz / 1000) * 0.75;
        const allowedOffsetMHz = Math.max(halfBwMHz, 0.25);
        const diffMHz = Math.abs(inputFreqMHz - block.centerFreqMHz);
        if (diffMHz > allowedOffsetMHz) {
          const msg = `Frequency mismatch into "${block.name}": incoming ${formatFreqMHz(inputFreqMHz)} is outside passband (${formatFreqMHz(block.centerFreqMHz)} ± ${(block.bandwidthKHz / 2).toFixed(0)} kHz).`;
          if (prevEdge) topology.invalidConnectionIds.add(prevEdge.id);
          topology.invalidBlockIds.add(block.id);
          topology.issues.push({
            id: `issue-freq-${block.id}`,
            severity: 'warning',
            code: 'FREQ_MISMATCH',
            connectionId: prevEdge?.id,
            blockId: block.id,
            message: msg,
          });
          stageWarnings.push({
            id: `warn-freq-${block.id}`,
            stageId: block.id,
            stageName: block.name,
            type: 'INTERCONNECTION',
            severity: 'warning',
            message: msg,
            connectionId: prevEdge?.id,
          });
        }
      }
    }

    let outputFreqMHz = inputFreqMHz;
    let imageFreqMHz: number | undefined;
    let effectiveLoMHz: number | undefined;

    if (isSource) {
      outputFreqMHz = block.centerFreqMHz || inputFreqMHz;
    } else if (!block.bypassed) {
      if (block.category === 'MIXER') {
        if (block.symbolKey === 'multiplier') {
          const factor = Math.max(1, block.multiplierFactor ?? 2);
          outputFreqMHz = inputFreqMHz * factor;
        } else {
          const linkedLo = topology.loByMixerId.get(block.id);
          const loMHz = linkedLo
            ? linkedLo.centerFreqMHz
            : (block.loFreqMHz ?? inputFreqMHz);
          effectiveLoMHz = loMHz;
          const ifFreqMHz = Math.abs(inputFreqMHz - loMHz);
          outputFreqMHz = ifFreqMHz;
          const isUpconverter = outputFreqMHz > inputFreqMHz;
          if (isUpconverter) {
            // Upconverter conjugate image sideband at mixer output: f_LO + f_in (for |f_LO - f_in| output)
            imageFreqMHz = loMHz + inputFreqMHz;
          } else if (loMHz >= inputFreqMHz) {
            // High-side downconverter RF image: f_LO + f_IF = 2*f_LO - f_RF
            imageFreqMHz = loMHz + ifFreqMHz;
          } else {
            // Low-side downconverter RF image: |f_LO - f_IF| = |2*f_LO - f_RF|
            imageFreqMHz = Math.abs(loMHz - ifFreqMHz);
          }

          if (!block.enableQuadratureIQ && imageFreqMHz !== undefined) {
            let rejectedByFilter = false;
            if (isUpconverter) {
              // Check post-mixer filters before any subsequent mixer
              for (let j = i + 1; j < inlineBlocks.length; j++) {
                const postBlk = inlineBlocks[j];
                if (postBlk.category === 'MIXER' && !postBlk.bypassed) break;
                if (postBlk.category === 'FILTER' && !postBlk.bypassed) {
                  const halfBwMHz = (postBlk.bandwidthKHz / 1000) * 0.6;
                  if (Math.abs(imageFreqMHz - postBlk.centerFreqMHz) > halfBwMHz) {
                    rejectedByFilter = true;
                    break;
                  }
                }
              }
            } else {
              rejectedByFilter = activePrecedingFilters.some((flt) => {
                const halfBwMHz = (flt.bandwidthKHz / 1000) * 0.6;
                return Math.abs(imageFreqMHz! - flt.centerFreqMHz) > halfBwMHz;
              });
            }
            if (!rejectedByFilter) {
              stageWarnings.push({
                id: `warn-img-${block.id}`,
                stageId: block.id,
                stageName: block.name,
                type: 'MIXER_IMAGE',
                severity: 'warning',
                message: isUpconverter
                  ? `Unfiltered mixer image sideband at ${formatFreqMHz(imageFreqMHz)} exiting "${block.name}". Add a post-mixer BPF or enable Quadrature I/Q.`
                  : `Unfiltered image frequency at ${formatFreqMHz(imageFreqMHz)} entering "${block.name}". Add a pre-selector BPF or enable Quadrature I/Q.`,
              });
            }
          }
        }
      }
    }

    if (block.category === 'FILTER' && !block.bypassed) {
      activePrecedingFilters.push(block);
    }

    // Friis Noise Figure
    const stageNoiseFactor = dbToLinear(Math.max(0, effNfDb));
    if (i === 0) {
      cumNoiseFactor = isSource ? 1 : stageNoiseFactor;
    } else {
      cumNoiseFactor += (stageNoiseFactor - 1) / Math.max(1e-12, cumGainLinear);
    }

    // Cascaded Linearity (treat >= 95 dBm as ideal linear sentinel)
    if (!block.bypassed && !isSource) {
      if (effIip3Dbm < 95) {
        invIip3TotalMw += cumGainLinear / dbmToMw(effIip3Dbm);
      }
      if (effP1dbInputDbm < 95) {
        invP1dbTotalMw += cumGainLinear / dbmToMw(effP1dbInputDbm);
      }
    }

    const inputPowerDbm = currentPowerDbm;
    const outputPowerDbm = isSource
      ? config.inputPowerDbm + effGainDb
      : inputPowerDbm + effGainDb;
    const p1dbHeadroomDb =
      effP1dbInputDbm < 95 ? effP1dbInputDbm - inputPowerDbm : 999;

    if (!block.bypassed && !isSource && effP1dbInputDbm < 95) {
      if (inputPowerDbm >= effP1dbInputDbm) {
        stageWarnings.push({
          id: `warn-p1db-${block.id}`,
          stageId: block.id,
          stageName: block.name,
          type: 'P1DB_COMPRESSION',
          severity: 'critical',
          message: `"${block.name}" is in P1dB compression/saturation (Pin ${inputPowerDbm.toFixed(1)} dBm >= P1dB ${effP1dbInputDbm.toFixed(1)} dBm).`,
        });
      } else if (inputPowerDbm >= effP1dbInputDbm - 3.0) {
        stageWarnings.push({
          id: `warn-p1db-near-${block.id}`,
          stageId: block.id,
          stageName: block.name,
          type: 'P1DB_COMPRESSION',
          severity: 'warning',
          message: `"${block.name}" has low P1dB headroom (${p1dbHeadroomDb.toFixed(1)} dB remaining).`,
        });
      }
    }

    const stageGainLinear = dbToLinear(effGainDb);
    cumGainLinear *= stageGainLinear;
    const cumGainDb = linearToDb(cumGainLinear);
    const cumNfDb = linearToDb(cumNoiseFactor);

    if (block.category === 'AMP' && !block.bypassed && !seenFirstAmp) {
      seenFirstAmp = true;
    }
    if (!seenFirstAmp && !preLnaWarningEmitted && cumNfDb > 6.0) {
      preLnaWarningEmitted = true;
      stageWarnings.push({
        id: `warn-prelna-${block.id}`,
        stageId: block.id,
        stageName: block.name,
        type: 'PRE_LNA_SNR_DROP',
        severity: 'warning',
        message: `Pre-LNA SNR drop of ${cumNfDb.toFixed(2)} dB (> 6.0 dB threshold) at "${block.name}".`,
      });
    }

    const cumIip3Dbm =
      invIip3TotalMw > 0 ? mwToDbm(1 / invIip3TotalMw) : 99;
    const cumP1dbInputDbm =
      invP1dbTotalMw > 0 ? mwToDbm(1 / invP1dbTotalMw) : 99;
    const cumOip3Dbm = cumIip3Dbm + cumGainDb;

    const inputReferredNoiseFloorDbm = thermalFloorInputDbm + cumNfDb;
    const outputNoiseFloorDbm = inputReferredNoiseFloorDbm + cumGainDb;
    const snrDb = config.inputPowerDbm - inputReferredNoiseFloorDbm;
    const sfdrDb = (2 / 3) * (cumIip3Dbm - inputReferredNoiseFloorDbm);

    results.push({
      stageIndex: i + 1,
      block,
      effectiveGainDb: effGainDb,
      effectiveNfDb: effNfDb,
      effectiveIip3Dbm: effIip3Dbm,
      effectiveP1dbInputDbm: effP1dbInputDbm,
      inputFreqMHz,
      outputFreqMHz,
      imageFreqMHz,
      loFreqMHz: effectiveLoMHz,
      inputPowerDbm,
      outputPowerDbm,
      cumGainDb,
      cumNfDb,
      cumIip3Dbm,
      cumOip3Dbm,
      cumP1dbInputDbm,
      inputReferredNoiseFloorDbm,
      outputNoiseFloorDbm,
      snrDb,
      sfdrDb,
      p1dbHeadroomDb,
      warnings: stageWarnings,
    });

    currentFreqMHz = outputFreqMHz;
    currentPowerDbm = outputPowerDbm;
  }

  return { stages: results, topology };
}

export function summarizeCascade(
  config: SystemConfig,
  blocks: RFBlock[],
  connections?: RFConnection[],
): CascadeSummary {
  const { stages, topology } = calculateCascade(config, blocks, connections);

  const topoWarnings: CascadeWarning[] = topology.issues
    .filter((iss) => iss.code !== 'FREQ_MISMATCH')
    .map((iss) => ({
      id: iss.id,
      stageId: iss.blockId ?? blocks[0]?.id ?? '',
      stageName:
        blocks.find((b) => b.id === iss.blockId)?.name ?? 'Schematic Topology',
      type: 'INTERCONNECTION',
      severity: iss.severity === 'error' ? 'critical' : 'warning',
      message: iss.message,
      connectionId: iss.connectionId,
    }));

  if (stages.length === 0) {
    return {
      stages: [],
      totalGainDb: 0,
      totalNfDb: 0,
      totalIip3Dbm: 99,
      totalP1dbInputDbm: 99,
      outputPowerDbm: config.inputPowerDbm,
      noiseFloorDbm: -174,
      snrDb: 0,
      sfdrDb: 0,
      warnings: topoWarnings,
      interconnectionIssues: topology.issues,
      orderedInlineIds: [],
    };
  }

  const last = stages[stages.length - 1];
  const stageWarnings = stages.flatMap((s) => s.warnings);

  return {
    stages,
    totalGainDb: last.cumGainDb,
    totalNfDb: last.cumNfDb,
    totalIip3Dbm: last.cumIip3Dbm,
    totalP1dbInputDbm: last.cumP1dbInputDbm,
    outputPowerDbm: last.outputPowerDbm,
    noiseFloorDbm: last.inputReferredNoiseFloorDbm,
    snrDb: last.snrDb,
    sfdrDb: last.sfdrDb,
    warnings: [...topoWarnings, ...stageWarnings],
    interconnectionIssues: topology.issues,
    orderedInlineIds: stages.map((s) => s.block.id),
  };
}
