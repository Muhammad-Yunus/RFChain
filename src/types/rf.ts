export type BlockCategory =
  | 'SOURCE'
  | 'FILTER'
  | 'AMP'
  | 'MIXER'
  | 'ATTENUATOR'
  | 'CONVERTER';

export type SymbolKey =
  | 'antenna'
  | 'cw_source'
  | 'noise_source'
  | 'lo_synth'
  | 'bpf'
  | 'lpf'
  | 'hpf'
  | 'notch'
  | 'diplexer'
  | 'lna'
  | 'gain_block'
  | 'driver_amp'
  | 'power_amp'
  | 'vga'
  | 'if_amp'
  | 'mixer_single'
  | 'mixer_double'
  | 'mixer_iq'
  | 'multiplier'
  | 'atten_fixed'
  | 'atten_step'
  | 'rf_switch'
  | 'splitter'
  | 'coupler'
  | 'balun'
  | 'adc_rf'
  | 'adc_audio'
  | 'dac_rf'
  | 'ddc';

export interface RFBlock {
  id: string;
  name: string;
  category: BlockCategory;
  symbolKey: SymbolKey;
  gainDb: number;
  noiseFigureDb: number;
  iip3Dbm: number;
  p1dbInputDbm: number;
  centerFreqMHz: number;
  bandwidthKHz: number;
  loFreqMHz?: number;
  injectionSide?: 'HIGH' | 'LOW';
  enableQuadratureIQ?: boolean;
  multiplierFactor?: number;
  bypassed: boolean;
  position: { x: number; y: number };
  targetMixerId?: string;
}

export type PortKind = 'IN' | 'OUT' | 'LO' | 'LO_OUT';

export interface RFConnection {
  id: string;
  fromId: string;
  fromPort: 'OUT' | 'LO_OUT';
  toId: string;
  toPort: 'IN' | 'LO';
}

export type InterconnectionIssueCode =
  | 'CYCLE'
  | 'FAN_IN_COLLISION'
  | 'PORT_MISMATCH'
  | 'DOMAIN_MISMATCH'
  | 'MISSING_LO'
  | 'FREQ_MISMATCH'
  | 'DISCONNECTED'
  | 'SOURCE_HAS_INPUT';

export interface InterconnectionIssue {
  id: string;
  severity: 'error' | 'warning';
  code: InterconnectionIssueCode;
  connectionId?: string;
  blockId?: string;
  message: string;
}

export interface SystemConfig {
  ambientTempK: number;
  inputPowerDbm: number;
  referenceBandwidthKHz: number;
  systemImpedanceOhm: number;
  coaxType: string;
  gridSizePx: number;
  snapToGrid: boolean;
}

export type WarningSeverity = 'warning' | 'critical';

export interface CascadeWarning {
  id: string;
  stageId: string;
  stageName: string;
  type:
    | 'P1DB_COMPRESSION'
    | 'MIXER_IMAGE'
    | 'PRE_LNA_SNR_DROP'
    | 'INTERCONNECTION';
  severity: WarningSeverity;
  message: string;
  connectionId?: string;
}

export interface StageResult {
  stageIndex: number;
  block: RFBlock;
  effectiveGainDb: number;
  effectiveNfDb: number;
  effectiveIip3Dbm: number;
  effectiveP1dbInputDbm: number;
  inputFreqMHz: number;
  outputFreqMHz: number;
  imageFreqMHz?: number;
  loFreqMHz?: number;
  inputPowerDbm: number;
  outputPowerDbm: number;
  cumGainDb: number;
  cumNfDb: number;
  cumIip3Dbm: number;
  cumOip3Dbm: number;
  cumP1dbInputDbm: number;
  inputReferredNoiseFloorDbm: number;
  outputNoiseFloorDbm: number;
  snrDb: number;
  sfdrDb: number;
  p1dbHeadroomDb: number;
  warnings: CascadeWarning[];
}

export interface CascadeSummary {
  stages: StageResult[];
  totalGainDb: number;
  totalNfDb: number;
  totalIip3Dbm: number;
  totalP1dbInputDbm: number;
  outputPowerDbm: number;
  noiseFloorDbm: number;
  snrDb: number;
  sfdrDb: number;
  warnings: CascadeWarning[];
  interconnectionIssues: InterconnectionIssue[];
  orderedInlineIds: string[];
}

export interface CatalogItem {
  symbolKey: SymbolKey;
  label: string;
  category: BlockCategory;
  group:
    | 'Sources & Antennas'
    | 'Filters'
    | 'Amplifiers'
    | 'Frequency Conversion'
    | 'Passives & Control'
    | 'Data Converters & DSP';
  defaultName: string;
  defaults: Omit<RFBlock, 'id' | 'position' | 'name' | 'category' | 'symbolKey'>;
}

export interface PresetDefinition {
  id: string;
  name: string;
  description: string;
  config: SystemConfig;
  blocks: RFBlock[];
  connections: RFConnection[];
}

export type ToolMode = 'select' | 'wire' | 'probe' | 'scope_probe' | 'sa_probe';

export type InstrumentType = 'oscilloscope' | 'spectrum';

export interface ProbeChannel {
  id: string;
  channelIndex: 1 | 2 | 3 | 4;
  targetBlockId: string;
  color: string;
  enabled: boolean;
  verticalOffsetDiv: number;
}

export interface InstrumentWindowState {
  id: string;
  type: InstrumentType;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  displayMode: 'compact' | 'normal';
  probes: ProbeChannel[];
  // Oscilloscope controls
  timebaseNsPerDiv: number; // 0 = auto from primary active probe
  scaleMvPerDiv: number;    // 0 = auto-fit active channels
  coupling: 'AC' | 'RF 50Ω';
  // Spectrum Analyzer controls
  centerFreqMHz: number | null; // null = track primary active probe
  spanMHz: number;
  rbwKHz: number;
  refLevelDbm: number | null;   // null = auto-scale
  dbPerDiv: number;
  peakMarkerEnabled: boolean;
}

