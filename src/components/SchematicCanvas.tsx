import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Maximize2,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatFreqMHz } from '../engine/cascadeMath';
import {
  InstrumentWindowState,
  InterconnectionIssue,
  RFBlock,
  RFConnection,
  StageResult,
  SymbolKey,
  SystemConfig,
  ToolMode,
} from '../types/rf';
import { IeeeSymbol } from './IeeeSymbols';

interface SchematicCanvasProps {
  theme: 'light' | 'dark';
  blocks: RFBlock[];
  connections: RFConnection[];
  stageResults: StageResult[];
  interconnectionIssues: InterconnectionIssue[];
  config: SystemConfig;
  selectedId: string | null;
  selectedConnectionId: string | null;
  onSelectBlock: (id: string | null) => void;
  onSelectConnection: (id: string | null) => void;
  onMoveBlock: (id: string, x: number, y: number) => void;
  onCommitMove: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  pan: { x: number; y: number };
  onPanChange: (pan: { x: number; y: number }) => void;
  onFitView: () => void;
  toolMode: ToolMode;
  showTelemetryTags: boolean;
  instrumentWindows: InstrumentWindowState[];
  focusedWindowId?: string | null;
  armedWindowId: string | null;
  onAttachInstrumentProbe: (blockId: string) => void;
  onFocusInstrumentWindow: (windowId: string) => void;
  onDropCatalogItem: (
    symbolKey: SymbolKey,
    x: number,
    y: number,
    spliceConnectionId?: string,
  ) => void;
  onWireConnect: (
    fromId: string,
    fromPort: 'OUT' | 'LO_OUT',
    toId: string,
    toPort: 'IN' | 'LO',
  ) => void;
  onDeleteConnection: (connectionId: string) => void;
  isPulsing: boolean;
}

export const SYMBOL_W = 112;
export const SYMBOL_H = 64;
export const SYMBOL_PORT_Y = 32; // Exact vertical center of 112x64 IEEE symbol leads

interface ProbeTarget {
  stage: StageResult;
  x: number;
  y: number;
  label: string;
}

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function getPortCoordsStatic(
  block: RFBlock,
  port: 'IN' | 'OUT' | 'LO' | 'LO_OUT',
): { x: number; y: number } {
  if (port === 'IN') {
    return { x: block.position.x, y: block.position.y + SYMBOL_PORT_Y };
  }
  if (port === 'OUT') {
    if (block.symbolKey === 'antenna') {
      return {
        x: block.position.x + SYMBOL_W / 2,
        y: block.position.y + SYMBOL_H,
      };
    }
    return {
      x: block.position.x + SYMBOL_W,
      y: block.position.y + SYMBOL_PORT_Y,
    };
  }
  if (port === 'LO') {
    return {
      x: block.position.x + SYMBOL_W / 2,
      y: block.position.y + SYMBOL_H,
    };
  }
  return { x: block.position.x + SYMBOL_W / 2, y: block.position.y };
}

interface PolylineGeom {
  points: { x: number; y: number }[];
  pathD: string;
  labelX: number;
  labelY: number;
}

function getConnectionPolyline(
  conn: RFConnection,
  src: RFBlock,
  dst: RFBlock,
): PolylineGeom {
  const p1 = getPortCoordsStatic(src, conn.fromPort);
  const p2 = getPortCoordsStatic(dst, conn.toPort);
  let points: { x: number; y: number }[] = [p1, p2];
  let pathD = '';
  let labelX = Math.round((p1.x + p2.x) / 2);
  let labelY = Math.round((p1.y + p2.y) / 2);

  if (conn.toPort === 'LO') {
    const midY = Math.round((p1.y + p2.y) / 2);
    if (Math.abs(p1.x - p2.x) < 1) {
      points = [p1, p2];
      pathD = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y + 3}`;
    } else {
      points = [p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2];
      pathD = `M ${p1.x} ${p1.y} V ${midY} H ${p2.x} V ${p2.y + 3}`;
    }
  } else if (src.symbolKey === 'antenna') {
    const midX = Math.round((p1.x + p2.x) / 2);
    if (p2.x < p1.x + 12) {
      const dropY = Math.max(p1.y, p2.y) + 24;
      points = [
        p1,
        { x: p1.x, y: dropY },
        { x: p2.x - 20, y: dropY },
        { x: p2.x - 20, y: p2.y },
        p2,
      ];
      pathD = `M ${p1.x} ${p1.y} V ${dropY} H ${p2.x - 20} V ${p2.y} H ${p2.x - 3}`;
      labelX = Math.round((p1.x + p2.x) / 2);
      labelY = dropY + 14;
    } else if (Math.abs(p1.y - p2.y) < 1) {
      points = [p1, p2];
      pathD = `M ${p1.x} ${p1.y} L ${p2.x - 3} ${p2.y}`;
      labelX = midX;
      labelY = p2.y;
    } else if (p2.y > p1.y) {
      points = [p1, { x: p1.x, y: p2.y }, p2];
      pathD = `M ${p1.x} ${p1.y} V ${p2.y} H ${p2.x - 3}`;
      labelX = midX;
      labelY = p2.y;
    } else {
      const dropY = p1.y + 16;
      points = [
        p1,
        { x: p1.x, y: dropY },
        { x: midX, y: dropY },
        { x: midX, y: p2.y },
        p2,
      ];
      pathD = `M ${p1.x} ${p1.y} V ${dropY} H ${midX} V ${p2.y} H ${p2.x - 3}`;
      labelX = Math.round((midX + p2.x) / 2);
      labelY = p2.y;
    }
  } else {
    const midX = Math.round((p1.x + p2.x) / 2);
    if (p2.x < p1.x + 12) {
      const loopY = Math.min(p1.y, p2.y) - 56;
      points = [
        p1,
        { x: p1.x + 20, y: p1.y },
        { x: p1.x + 20, y: loopY },
        { x: p2.x - 20, y: loopY },
        { x: p2.x - 20, y: p2.y },
        p2,
      ];
      pathD = `M ${p1.x} ${p1.y} H ${p1.x + 20} V ${loopY} H ${p2.x - 20} V ${p2.y} H ${p2.x - 3}`;
      labelX = Math.round((p1.x + p2.x) / 2);
      labelY = loopY;
    } else if (Math.abs(p1.y - p2.y) < 1) {
      points = [p1, p2];
      pathD = `M ${p1.x} ${p1.y} L ${p2.x - 3} ${p2.y}`;
    } else {
      points = [p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2];
      pathD = `M ${p1.x} ${p1.y} H ${midX} V ${p2.y} H ${p2.x - 3}`;
    }
  }

  return { points, pathD, labelX, labelY };
}

function samplePolylineAt(
  points: { x: number; y: number }[],
  t: number,
): { x: number; y: number; tx: number; ty: number } {
  if (points.length === 0) return { x: 0, y: 0, tx: 1, ty: 0 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y, tx: 1, ty: 0 };

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(
      points[i + 1].x - points[i].x,
      points[i + 1].y - points[i].y,
    );
    segLens.push(len);
    totalLen += len;
  }
  if (totalLen < 1e-3) {
    return { x: points[0].x, y: points[0].y, tx: 1, ty: 0 };
  }

  const targetDist = Math.max(0, Math.min(1, t)) * totalLen;
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (acc + len >= targetDist || i === segLens.length - 1) {
      const a = points[i];
      const b = points[i + 1];
      const localT = len > 1e-6 ? (targetDist - acc) / len : 0;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const invLen = len > 1e-6 ? 1 / len : 1;
      return {
        x: a.x + dx * localT,
        y: a.y + dy * localT,
        tx: dx * invLen,
        ty: dy * invLen,
      };
    }
    acc += len;
  }
  return { x: points[0].x, y: points[0].y, tx: 1, ty: 0 };
}

function getWindowPortAnchor(
  win: InstrumentWindowState,
  channelIndex: number,
  tapSx: number,
  tapSy: number,
): { sx: number; sy: number; nx: number; ny: number } {
  const wx = win.x;
  const wy = win.y;
  const ww = win.width;
  const wh = win.minimized ? 32 : win.height;
  const wcx = wx + ww / 2;
  const wcy = wy + wh / 2;
  const dx = tapSx - wcx;
  const dy = tapSy - wcy;
  const stagger = (channelIndex - 2.5) * 18;
  const clamp = (v: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, v));

  if (Math.abs(dx / Math.max(1, ww)) > Math.abs(dy / Math.max(1, wh))) {
    if (dx >= 0) {
      return {
        sx: wx + ww,
        sy: clamp(wcy + stagger, wy + 16, wy + wh - 12),
        nx: 1,
        ny: 0,
      };
    }
    return {
      sx: wx,
      sy: clamp(wcy + stagger, wy + 16, wy + wh - 12),
      nx: -1,
      ny: 0,
    };
  }
  if (dy >= 0) {
    return {
      sx: clamp(wcx + stagger, wx + 28, wx + ww - 28),
      sy: wy + wh,
      nx: 0,
      ny: 1,
    };
  }
  return {
    sx: clamp(wcx + stagger, wx + 28, wx + ww - 28),
    sy: wy,
    nx: 0,
    ny: -1,
  };
}

export const SchematicCanvas: React.FC<SchematicCanvasProps> = ({
  theme,
  blocks,
  connections,
  stageResults,
  interconnectionIssues,
  config,
  selectedId,
  selectedConnectionId,
  onSelectBlock,
  onSelectConnection,
  onMoveBlock,
  onCommitMove,
  zoom,
  onZoomChange,
  pan,
  onPanChange,
  onFitView,
  toolMode,
  showTelemetryTags,
  instrumentWindows,
  focusedWindowId,
  armedWindowId,
  onAttachInstrumentProbe,
  onFocusInstrumentWindow,
  onDropCatalogItem,
  onWireConnect,
  onDeleteConnection,
  isPulsing,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isLight = theme === 'light';

  const [dragState, setDragState] = useState<{
    type: 'node' | 'pan';
    nodeId?: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [wireSource, setWireSource] = useState<{
    blockId: string;
    port: 'OUT' | 'LO_OUT';
    x: number;
    y: number;
  } | null>(null);

  const [hoverPort, setHoverPort] = useState<{
    blockId: string;
    port: 'IN' | 'OUT' | 'LO' | 'LO_OUT';
    x: number;
    y: number;
  } | null>(null);

  const [hoverBlockId, setHoverBlockId] = useState<string | null>(null);
  const [spliceTargetConnId, setSpliceTargetConnId] = useState<string | null>(
    null,
  );

  const [mouseCanvasPos, setMouseCanvasPos] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const [probeTarget, setProbeTarget] = useState<ProbeTarget | null>(null);

  const blockMap = useMemo(() => {
    const m = new Map<string, RFBlock>();
    for (const b of blocks) m.set(b.id, b);
    return m;
  }, [blocks]);

  const stageById = useMemo(() => {
    const map = new Map<string, StageResult>();
    for (const s of stageResults) {
      map.set(s.block.id, s);
    }
    return map;
  }, [stageResults]);

  const issuesByConn = useMemo(() => {
    const map = new Map<string, InterconnectionIssue[]>();
    for (const iss of interconnectionIssues) {
      if (iss.connectionId) {
        const list = map.get(iss.connectionId) ?? [];
        list.push(iss);
        map.set(iss.connectionId, list);
      }
    }
    return map;
  }, [interconnectionIssues]);

  const issuesByBlock = useMemo(() => {
    const map = new Map<string, InterconnectionIssue[]>();
    for (const iss of interconnectionIssues) {
      if (iss.blockId) {
        const list = map.get(iss.blockId) ?? [];
        list.push(iss);
        map.set(iss.blockId, list);
      }
    }
    return map;
  }, [interconnectionIssues]);

  const screenToCanvas = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const snap = (val: number) => {
    if (!config.snapToGrid) return Math.round(val);
    const g = config.gridSizePx || 16;
    return Math.round(val / g) * g;
  };

  const getPortCoords = (
    block: RFBlock,
    port: 'IN' | 'OUT' | 'LO' | 'LO_OUT',
  ) => getPortCoordsStatic(block, port);

  // Live Wire Compatibility Check while hovering a potential target port
  const liveWireValidationError = useMemo(() => {
    if (!wireSource || !hoverPort) return null;
    const src = blockMap.get(wireSource.blockId);
    const dst = blockMap.get(hoverPort.blockId);
    if (!src || !dst) return null;

    if (src.id === dst.id) {
      return 'Invalid: Cannot self-loop block onto itself';
    }
    if (hoverPort.port === 'OUT' || hoverPort.port === 'LO_OUT') {
      return 'Invalid: Connect output to an IN or LO port';
    }
    if (wireSource.port === 'LO_OUT' && hoverPort.port !== 'LO') {
      return 'Invalid: LO Synthesizer must wire to Mixer LO port';
    }
    if (wireSource.port === 'OUT' && hoverPort.port === 'LO' && src.category !== 'SOURCE') {
      return 'Invalid: Only LO / Source can feed Mixer LO port';
    }
    if (dst.category === 'SOURCE' && dst.symbolKey !== 'lo_synth') {
      return 'Invalid: Source block has no RF input';
    }
    const isDigitalSrc =
      src.symbolKey === 'adc_rf' ||
      src.symbolKey === 'adc_audio' ||
      src.symbolKey === 'ddc';
    const isAnalogDst =
      dst.category === 'FILTER' ||
      dst.category === 'AMP' ||
      dst.category === 'MIXER' ||
      dst.category === 'ATTENUATOR';
    if (isDigitalSrc && isAnalogDst) {
      return 'Invalid: Digital ADC/DDC output cannot drive analog stage';
    }
    return null;
  }, [wireSource, hoverPort, blockMap]);

  // Compute nearest RF wire for Drag-and-Drop splicing or live wire probing
  const findNearestWire = (
    cx: number,
    cy: number,
    includeLo = false,
  ): RFConnection | null => {
    let bestConn: RFConnection | null = null;
    let bestDist = 34;
    for (const conn of connections) {
      if (!includeLo && conn.toPort !== 'IN') continue;
      const src = blockMap.get(conn.fromId);
      const dst = blockMap.get(conn.toId);
      if (!src || !dst) continue;
      const { points } = getConnectionPolyline(conn, src, dst);
      let d = Infinity;
      for (let i = 0; i < points.length - 1; i++) {
        d = Math.min(
          d,
          distToSegment(
            cx,
            cy,
            points[i].x,
            points[i].y,
            points[i + 1].x,
            points[i + 1].y,
          ),
        );
      }
      if (d < bestDist) {
        bestDist = d;
        bestConn = conn;
      }
    }
    return bestConn;
  };

  const findNearestRfWire = (cx: number, cy: number): string | null =>
    findNearestWire(cx, cy, false)?.id ?? null;

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (wireSource) {
      setWireSource(null);
      return;
    }
    if (toolMode === 'probe') {
      setProbeTarget(null);
      return;
    }
    onSelectBlock(null);
    onSelectConnection(null);
    setDragState({
      type: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    });
  };

  const isInstrumentProbeMode =
    toolMode === 'scope_probe' ||
    toolMode === 'sa_probe' ||
    armedWindowId !== null;

  const handleNodeMouseDown = (e: React.MouseEvent, block: RFBlock) => {
    e.stopPropagation();

    if (isInstrumentProbeMode) {
      onAttachInstrumentProbe(block.id);
      onSelectBlock(block.id);
      onSelectConnection(null);
      return;
    }

    if (toolMode === 'probe') {
      const stage = stageById.get(block.id);
      if (stage) {
        setProbeTarget({
          stage,
          x: block.position.x + SYMBOL_W / 2,
          y: block.position.y - 16,
          label: `${block.name} (Output)`,
        });
      }
      onSelectBlock(block.id);
      onSelectConnection(null);
      return;
    }

    onSelectBlock(block.id);
    onSelectConnection(null);
    if (toolMode === 'wire') return;

    setDragState({
      type: 'node',
      nodeId: block.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: block.position.x,
      origY: block.position.y,
      moved: false,
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (wireSource || isInstrumentProbeMode) {
      setMouseCanvasPos(screenToCanvas(e.clientX, e.clientY));
    } else if (mouseCanvasPos) {
      setMouseCanvasPos(null);
    }

    if (!dragState) return;
    const dx = e.clientX - dragState.startClientX;
    const dy = e.clientY - dragState.startClientY;
    const moved = dragState.moved || Math.abs(dx) > 2 || Math.abs(dy) > 2;

    if (dragState.type === 'pan') {
      onPanChange({
        x: dragState.origX + dx,
        y: dragState.origY + dy,
      });
      if (!dragState.moved && moved) {
        setDragState({ ...dragState, moved: true });
      }
    } else if (dragState.type === 'node' && dragState.nodeId) {
      const nextX = snap(dragState.origX + dx / zoom);
      const nextY = snap(dragState.origY + dy / zoom);
      onMoveBlock(dragState.nodeId, Math.max(16, nextX), Math.max(16, nextY));
      if (!dragState.moved && moved) {
        setDragState({ ...dragState, moved: true });
      }
    }
  };

  const handleMouseUp = () => {
    if (dragState?.type === 'node' && dragState.moved) {
      onCommitMove();
    }
    setDragState(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    const nextZoom = Math.min(1.8, Math.max(0.45, +(zoom + delta).toFixed(2)));
    if (nextZoom === zoom) return;

    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const wx = (mouseX - pan.x) / zoom;
      const wy = (mouseY - pan.y) / zoom;
      onPanChange({
        x: mouseX - wx * nextZoom,
        y: mouseY - wy * nextZoom,
      });
    }
    onZoomChange(nextZoom);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const pt = screenToCanvas(e.clientX, e.clientY);
    setSpliceTargetConnId(findNearestRfWire(pt.x, pt.y));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const symbolKey = e.dataTransfer.getData(
      'application/rf-symbol',
    ) as SymbolKey;
    const spliceId = spliceTargetConnId ?? undefined;
    setSpliceTargetConnId(null);
    if (!symbolKey) return;

    const pt = screenToCanvas(e.clientX, e.clientY);
    onDropCatalogItem(
      symbolKey,
      Math.max(16, snap(pt.x - SYMBOL_W / 2)),
      Math.max(16, snap(pt.y - SYMBOL_H / 2)),
      spliceId,
    );
  };

  const handlePortClick = (
    e: React.MouseEvent,
    block: RFBlock,
    port: 'IN' | 'OUT' | 'LO' | 'LO_OUT',
  ) => {
    e.stopPropagation();
    const pt = getPortCoords(block, port);

    if (!wireSource) {
      if (port === 'OUT' || port === 'LO_OUT') {
        setWireSource({ blockId: block.id, port, x: pt.x, y: pt.y });
        setMouseCanvasPos(pt);
      }
    } else {
      if (wireSource.blockId !== block.id && (port === 'IN' || port === 'LO')) {
        onWireConnect(wireSource.blockId, wireSource.port, block.id, port);
        setWireSource(null);
        setMouseCanvasPos(null);
      } else {
        setWireSource(null);
        setMouseCanvasPos(null);
      }
    }
  };

  const dotStep = 16 * zoom;
  const skyStroke = isLight ? '#0284C7' : '#38BDF8';
  const emeraldStroke = isLight ? '#16A34A' : '#22C55E';
  const amberStroke = isLight ? '#D97706' : '#F59E0B';
  const redStroke = isLight ? '#DC2626' : '#EF4444';
  const pulseStroke = isLight ? '#0EA5E9' : '#7DD3FC';

  const selectedConn = connections.find((c) => c.id === selectedConnectionId);
  const selectedConnIssues = selectedConn
    ? issuesByConn.get(selectedConn.id) ?? []
    : [];

  return (
    <div
      ref={containerRef}
      onMouseDown={handleCanvasMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        handleMouseUp();
        setSpliceTargetConnId(null);
        setMouseCanvasPos(null);
      }}
      onWheel={handleWheel}
      onDragOver={handleDragOver}
      onDragLeave={() => setSpliceTargetConnId(null)}
      onDrop={handleDrop}
      className={`flex-1 relative overflow-hidden bg-[#F4F6F9] dark:bg-[#080B11] select-none ${
        toolMode === 'probe' || isInstrumentProbeMode
          ? 'cursor-crosshair'
          : toolMode === 'wire'
            ? 'cursor-cell'
            : dragState?.type === 'pan'
              ? 'cursor-grabbing'
              : 'cursor-default'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(var(--cad-grid-dot) 1.15px, transparent 1.15px)',
        backgroundSize: `${dotStep}px ${dotStep}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
    >
      {/* Active Tool Mode Hint Banner */}
      {(toolMode !== 'select' || wireSource || armedWindowId !== null) && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded bg-white/95 dark:bg-[#111622]/95 border border-sky-500/50 dark:border-[#38BDF8]/50 text-[11px] font-mono text-sky-700 dark:text-[#38BDF8] shadow-lg pointer-events-none">
          {liveWireValidationError ? (
            <span className="text-red-600 dark:text-[#EF4444]">
              {liveWireValidationError}
            </span>
          ) : wireSource ? (
            'Click a target IN or LO end-line port to complete interconnection'
          ) : toolMode === 'wire' ? (
            'Wire Tool: Click any block OUT or LO_OUT end-line port'
          ) : armedWindowId !== null ? (
            'Multi-Probe Armed: Click any schematic block or wire to attach channel'
          ) : toolMode === 'scope_probe' ? (
            'Oscilloscope Probe: Click any block or wire to attach Scope channel (CH1–CH4)'
          ) : toolMode === 'sa_probe' ? (
            'Spectrum Analyzer Probe: Click any block or wire to attach SA channel (CH1–CH4)'
          ) : (
            'RF Probe Tool: Click any wire or block symbol to inspect RF telemetry'
          )}
        </div>
      )}

      {/* Selected Wire Action Bar */}
      {selectedConn && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-3 right-3 z-30 px-2.5 py-1.5 rounded bg-white/95 dark:bg-[#111622]/95 border border-slate-300 dark:border-[#2D3748] shadow-lg flex items-center gap-2.5 text-[11px] font-mono"
        >
          <span className="text-slate-700 dark:text-[#CBD5E1]">
            {blockMap.get(selectedConn.fromId)?.name} →{' '}
            {blockMap.get(selectedConn.toId)?.name} ({selectedConn.toPort})
          </span>
          {selectedConnIssues.length > 0 && (
            <span className="text-red-600 dark:text-[#EF4444] font-semibold">
              [{selectedConnIssues[0].code}]
            </span>
          )}
          <button
            type="button"
            onClick={() => onDeleteConnection(selectedConn.id)}
            className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Disconnect</span>
          </button>
        </div>
      )}

      {/* Transformed Canvas Layer */}
      <div
        className="absolute inset-0 origin-top-left"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {/* SVG Direct End-Line Interconnection Layer */}
        <svg
          className="overflow-visible pointer-events-none"
          style={{ width: 1, height: 1, position: 'absolute', left: 0, top: 0 }}
        >
          <defs>
            <marker
              id="arrow-sky"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={skyStroke} />
            </marker>
            <marker
              id="arrow-emerald"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={emeraldStroke} />
            </marker>
            <marker
              id="arrow-amber"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={amberStroke} />
            </marker>
            <marker
              id="arrow-red"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={redStroke} />
            </marker>
          </defs>

          {connections.map((conn) => {
            const src = blockMap.get(conn.fromId);
            const dst = blockMap.get(conn.toId);
            if (!src || !dst) return null;

            const srcStage = stageById.get(src.id);
            const connIssues = issuesByConn.get(conn.id) ?? [];
            const hasError = connIssues.some((i) => i.severity === 'error');
            const hasWarn =
              connIssues.length > 0 ||
              (srcStage && srcStage.warnings.length > 0);
            const isSelectedConn = selectedConnectionId === conn.id;
            const isSpliceHighlight = spliceTargetConnId === conn.id;

            const { pathD, labelX, labelY } = getConnectionPolyline(
              conn,
              src,
              dst,
            );

            const isIfTrace =
              conn.toPort === 'IN' &&
              ((src.category === 'MIXER' && !src.bypassed) ||
                (srcStage &&
                  srcStage.outputFreqMHz < 1.0 &&
                  src.category !== 'SOURCE'));

            const strokeColor = hasError
              ? redStroke
              : hasWarn
                ? amberStroke
                : isIfTrace
                  ? emeraldStroke
                  : skyStroke;

            const markerId = hasError
              ? 'url(#arrow-red)'
              : hasWarn
                ? 'url(#arrow-amber)'
                : isIfTrace
                  ? 'url(#arrow-emerald)'
                  : 'url(#arrow-sky)';

            const isFirstSourceTrace =
              conn.toPort === 'IN' && src.category === 'SOURCE';

            let traceLabel = '';
            if (conn.toPort === 'IN' && srcStage) {
              if (isFirstSourceTrace) {
                traceLabel = `${formatFreqMHz(srcStage.outputFreqMHz)} | ${srcStage.outputPowerDbm.toFixed(1)} dBm`;
              } else if (src.category === 'MIXER' && !src.bypassed) {
                traceLabel = `${formatFreqMHz(srcStage.outputFreqMHz)} IF`;
              } else {
                traceLabel = `${srcStage.outputPowerDbm.toFixed(1)} dBm`;
              }
            }

            const firstTraceFill = isLight ? '#334155' : '#CBD5E1';
            const ifTraceFill = isLight ? '#15803D' : '#4ADE80';
            const stdTraceFill = isLight ? '#475569' : '#94A3B8';

            return (
              <g key={conn.id}>
                {/* Wide clickable hit area */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isInstrumentProbeMode) {
                      onAttachInstrumentProbe(src.id);
                    } else if (toolMode === 'probe' && srcStage) {
                      setProbeTarget({
                        stage: srcStage,
                        x: labelX,
                        y: labelY - 10,
                        label: `${src.name} → ${dst.name}`,
                      });
                    } else {
                      onSelectConnection(conn.id);
                      onSelectBlock(null);
                    }
                  }}
                />
                {/* Selection / Splice Highlight Halo */}
                {(isSelectedConn || isSpliceHighlight) && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={isSpliceHighlight ? '#38BDF8' : strokeColor}
                    strokeOpacity={0.35}
                    strokeWidth={6}
                  />
                )}
                {/* Direct End-Line RF Interconnect Wire */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={isPulsing ? pulseStroke : strokeColor}
                  strokeWidth={isPulsing || isSelectedConn ? 2.4 : 1.75}
                  strokeDasharray={hasError ? '5 3' : undefined}
                  markerEnd={markerId}
                  className="transition-colors duration-200"
                />

                {/* Interconnection Validation Alert Pill on Wire */}
                {connIssues.length > 0 && (
                  <g
                    transform={`translate(${labelX}, ${labelY + 14})`}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectConnection(conn.id);
                    }}
                  >
                    <circle
                      r={7}
                      fill={hasError ? redStroke : amberStroke}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="10"
                      fontWeight="700"
                    >
                      !
                    </text>
                  </g>
                )}

                {/* Trace Telemetry Tag */}
                {showTelemetryTags && traceLabel && (
                  <g
                    transform={`translate(${labelX}, ${labelY - 10})`}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isInstrumentProbeMode) {
                        onAttachInstrumentProbe(src.id);
                      } else if (srcStage) {
                        setProbeTarget({
                          stage: srcStage,
                          x: labelX,
                          y: labelY - 12,
                          label: `${src.name} → ${dst.name}`,
                        });
                      }
                    }}
                  >
                    <text
                      x={0}
                      y={0}
                      textAnchor="middle"
                      fill={
                        isFirstSourceTrace
                          ? firstTraceFill
                          : isIfTrace
                            ? ifTraceFill
                            : stdTraceFill
                      }
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {traceLabel}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Open Output Test-Lead Stubs for Probed Tail / Unwired Blocks */}
          {blocks.map((block) => {
            const hasOutgoing = connections.some(
              (c) =>
                c.fromId === block.id &&
                c.fromPort === (block.symbolKey === 'lo_synth' ? 'LO_OUT' : 'OUT'),
            );
            if (hasOutgoing) return null;
            const isProbed = instrumentWindows.some((w) =>
              w.probes.some((p) => p.enabled && p.targetBlockId === block.id),
            );
            if (!isProbed) return null;
            const p1 = getPortCoords(
              block,
              block.symbolKey === 'lo_synth' ? 'LO_OUT' : 'OUT',
            );
            const p2 =
              block.symbolKey === 'lo_synth'
                ? { x: p1.x, y: p1.y - 24 }
                : block.symbolKey === 'antenna'
                  ? { x: p1.x, y: p1.y + 24 }
                  : { x: p1.x + 28, y: p1.y };
            return (
              <g key={`stub-${block.id}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={skyStroke}
                  strokeWidth={1.75}
                />
                <circle cx={p2.x} cy={p2.y} r={2.2} fill={skyStroke} />
              </g>
            );
          })}

          {/* Live Wire Tool Preview Line */}
          {wireSource && mouseCanvasPos && (
            <line
              x1={wireSource.x}
              y1={wireSource.y}
              x2={hoverPort ? hoverPort.x : mouseCanvasPos.x}
              y2={hoverPort ? hoverPort.y : mouseCanvasPos.y}
              stroke={liveWireValidationError ? redStroke : skyStroke}
              strokeWidth={2}
              strokeDasharray="5 4"
            />
          )}
        </svg>

        {/* Borderless RF Block Diagram Nodes (Direct Icon End-Line Connections) */}
        {blocks.map((block) => {
          const isSelected = selectedId === block.id;
          const isHovered = hoverBlockId === block.id;
          const stage = stageById.get(block.id);
          const blockIssues = issuesByBlock.get(block.id) ?? [];
          const hasTopoError = blockIssues.some((i) => i.severity === 'error');
          const hasTopoWarn = blockIssues.length > 0;
          const hasStageWarn = stage && stage.warnings.length > 0;
          const hasCritical =
            hasTopoError ||
            Boolean(stage?.warnings.some((w) => w.severity === 'critical'));
          const anyIssue = hasTopoWarn || hasStageWarn;

          const isLoSynth = block.symbolKey === 'lo_synth';
          const isSource = block.category === 'SOURCE';
          const isMixer =
            block.category === 'MIXER' && block.symbolKey !== 'multiplier';

          const effGain = stage ? stage.effectiveGainDb : block.gainDb;
          const effNf = stage ? stage.effectiveNfDb : block.noiseFigureDb;
          const effIip3 = stage ? stage.effectiveIip3Dbm : block.iip3Dbm;

          const showPortDots = isHovered || isSelected || toolMode === 'wire' || Boolean(wireSource);

          return (
            <div
              key={block.id}
              onMouseEnter={() => setHoverBlockId(block.id)}
              onMouseLeave={() => setHoverBlockId(null)}
              onMouseDown={(e) => handleNodeMouseDown(e, block)}
              style={{
                left: block.position.x,
                top: block.position.y,
                width: SYMBOL_W,
                height: SYMBOL_H,
              }}
              className={`absolute ${
                isSelected ? 'z-20' : 'z-10'
              } ${toolMode === 'select' ? 'cursor-move' : 'cursor-pointer'}`}
            >
              {/* Title Centered Above Symbol (No Card Box) */}
              <div
                className={`absolute left-1/2 -translate-x-1/2 w-[144px] flex flex-col items-center justify-end text-center pointer-events-none ${
                  block.symbolKey === 'antenna' ? '-top-12' : '-top-9'
                }`}
              >
                <div className="flex items-center justify-center gap-1">
                  <span className="text-[11px] font-semibold leading-[1.15] text-slate-900 dark:text-[#F1F5F9] line-clamp-2">
                    {block.name}
                  </span>
                  {block.bypassed && (
                    <span className="text-[8.5px] font-mono px-1 rounded bg-slate-200 dark:bg-[#1E293B] text-slate-600 dark:text-[#94A3B8] shrink-0">
                      BYP
                    </span>
                  )}
                  {anyIssue && (
                    <span
                      className={`shrink-0 ${
                        hasCritical
                          ? 'text-red-600 dark:text-[#EF4444]'
                          : 'text-amber-600 dark:text-[#F59E0B]'
                      }`}
                    >
                      {hasCritical ? (
                        <AlertOctagon className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                    </span>
                  )}
                </div>
                {block.symbolKey === 'antenna' && (
                  <div className="font-mono text-[9.5px] leading-[1.2] text-sky-700 dark:text-[#38BDF8] mt-0.5">
                    {formatFreqMHz(block.centerFreqMHz)} ·{' '}
                    {config.inputPowerDbm.toFixed(1)} dBm
                  </div>
                )}
              </div>

              {/* Subtle Dashed Selection / Validation Highlight Halo Around Icon Only */}
              {(isSelected || hasCritical || hasTopoWarn) && (
                <div
                  className={`absolute -inset-1 rounded-[5px] pointer-events-none transition-colors ${
                    isSelected
                      ? 'border border-dashed border-sky-600 dark:border-[#38BDF8] bg-sky-500/[0.05] dark:bg-[#38BDF8]/[0.06]'
                      : hasCritical
                        ? 'border border-dashed border-red-500/75 bg-red-500/[0.04]'
                        : 'border border-dashed border-amber-500/70 bg-amber-500/[0.04]'
                  }`}
                />
              )}

              {/* Borderless Crisp IEEE Schematic Symbol */}
              <div
                className={`w-full h-full flex items-center justify-center ${
                  block.bypassed ? 'opacity-45' : ''
                }`}
              >
                <IeeeSymbol
                  symbolKey={block.symbolKey}
                  className={`w-[112px] h-[64px] transition-colors ${
                    isSelected
                      ? 'text-sky-700 dark:text-[#38BDF8]'
                      : hasCritical
                        ? 'text-red-700 dark:text-[#FCA5A5]'
                        : 'text-slate-800 dark:text-[#F1F5F9]'
                  }`}
                  strokeWidth={1.6}
                />
              </div>

              {/* Direct End-Line Terminal Ports */}
              {isLoSynth ? (
                <PortTerminal
                  visible={showPortDots}
                  title="LO Output Port (LO_OUT)"
                  label="LO"
                  positionClass="-top-1.5 left-1/2 -translate-x-1/2"
                  labelClass="-top-4 left-2.5"
                  colorClass="border-sky-600 dark:border-[#38BDF8]"
                  onMouseEnter={() => {
                    const pt = getPortCoords(block, 'LO_OUT');
                    setHoverPort({ blockId: block.id, port: 'LO_OUT', ...pt });
                  }}
                  onMouseLeave={() => setHoverPort(null)}
                  onClick={(e) => handlePortClick(e, block, 'LO_OUT')}
                />
              ) : (
                <>
                  {!isSource && (
                    <PortTerminal
                      visible={showPortDots}
                      title="RF Input Port (IN)"
                      label="IN"
                      positionClass="-left-1.5 top-1/2 -translate-y-1/2"
                      labelClass="-top-3.5 left-0"
                      colorClass="border-sky-600 dark:border-[#38BDF8]"
                      onMouseEnter={() => {
                        const pt = getPortCoords(block, 'IN');
                        setHoverPort({ blockId: block.id, port: 'IN', ...pt });
                      }}
                      onMouseLeave={() => setHoverPort(null)}
                      onClick={(e) => handlePortClick(e, block, 'IN')}
                    />
                  )}
                  <PortTerminal
                    visible={showPortDots}
                    title={
                      block.symbolKey === 'antenna'
                        ? 'Antenna RF Feed Port (Bottom Tip)'
                        : isMixer
                          ? 'IF Output Port'
                          : 'RF Output Port (OUT)'
                    }
                    label={isMixer ? 'IF' : 'OUT'}
                    positionClass={
                      block.symbolKey === 'antenna'
                        ? '-bottom-1.5 left-1/2 -translate-x-1/2'
                        : '-right-1.5 top-1/2 -translate-y-1/2'
                    }
                    labelClass={
                      block.symbolKey === 'antenna'
                        ? '-bottom-0.5 left-3.5'
                        : '-top-3.5 right-0'
                    }
                    colorClass={
                      isMixer
                        ? 'border-emerald-600 dark:border-[#22C55E]'
                        : 'border-sky-600 dark:border-[#38BDF8]'
                    }
                    onMouseEnter={() => {
                      const pt = getPortCoords(block, 'OUT');
                      setHoverPort({ blockId: block.id, port: 'OUT', ...pt });
                    }}
                    onMouseLeave={() => setHoverPort(null)}
                    onClick={(e) => handlePortClick(e, block, 'OUT')}
                  />
                  {isMixer && (
                    <PortTerminal
                      visible={showPortDots}
                      title="LO Injection Port (LO)"
                      label="LO"
                      positionClass="-bottom-1.5 left-1/2 -translate-x-1/2"
                      labelClass="-bottom-0.5 left-3"
                      colorClass="border-sky-600 dark:border-[#38BDF8]"
                      onMouseEnter={() => {
                        const pt = getPortCoords(block, 'LO');
                        setHoverPort({ blockId: block.id, port: 'LO', ...pt });
                      }}
                      onMouseLeave={() => setHoverPort(null)}
                      onClick={(e) => handlePortClick(e, block, 'LO')}
                    />
                  )}
                </>
              )}

              {/* Unboxed Monospace Telemetry Directly Below Symbol (skip Antenna so bottom feed stays clear) */}
              {block.symbolKey !== 'antenna' && (
                <div className="absolute top-[68px] left-1/2 -translate-x-1/2 w-[144px] text-center font-mono text-[10px] leading-[1.3] pointer-events-none">
                  {isLoSynth ? (
                    <div className="text-sky-700 dark:text-[#38BDF8] font-medium">
                      {block.centerFreqMHz.toFixed(3)} MHz
                    </div>
                  ) : isSource ? (
                    <>
                      <div className="text-sky-700 dark:text-[#38BDF8]">
                        {formatFreqMHz(block.centerFreqMHz)}
                      </div>
                      <div className="text-slate-600 dark:text-[#94A3B8]">
                        Pin: {config.inputPowerDbm.toFixed(1)} dBm
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-emerald-700 dark:text-[#22C55E] font-medium">
                        Gain:{' '}
                        {effGain >= 0
                          ? `+${effGain.toFixed(1)}`
                          : effGain.toFixed(1)}{' '}
                        dB
                      </div>
                      <div className="text-sky-700 dark:text-[#38BDF8]">
                        NF: {effNf.toFixed(1)} dB
                      </div>
                      <div className="text-amber-700 dark:text-[#F59E0B]">
                        IIP3:{' '}
                        {effIip3 >= 95
                          ? '+99 dBm'
                          : `${effIip3 >= 0 ? '+' : ''}${effIip3.toFixed(1)} dBm`}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Probe tap pins are integrated directly with the coax cable layer below */}

        {/* RF Telemetry Probe Floating Inspector */}
        {probeTarget && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              left: Math.max(12, probeTarget.x - 130),
              top: Math.max(12, probeTarget.y - 178),
            }}
            className="absolute z-40 w-64 rounded-[6px] bg-white/95 dark:bg-[#0B0F17]/95 border border-sky-600 dark:border-[#38BDF8] shadow-2xl p-2.5 font-mono text-[11px]"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-200 dark:border-[#1E293B]">
              <span className="font-sans text-[11.5px] font-semibold text-sky-700 dark:text-[#38BDF8] truncate">
                Probe: {probeTarget.label}
              </span>
              <button
                type="button"
                onClick={() => setProbeTarget(null)}
                className="text-slate-400 dark:text-[#64748B] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              <ProbeRow
                label="Output Freq"
                value={formatFreqMHz(probeTarget.stage.outputFreqMHz)}
                color="text-slate-900 dark:text-[#E2E8F0]"
              />
              {probeTarget.stage.imageFreqMHz !== undefined && (
                <ProbeRow
                  label="Image Freq"
                  value={formatFreqMHz(probeTarget.stage.imageFreqMHz)}
                  color="text-amber-700 dark:text-[#F59E0B]"
                />
              )}
              <ProbeRow
                label="Signal Power"
                value={`${probeTarget.stage.outputPowerDbm.toFixed(2)} dBm`}
                color="text-emerald-700 dark:text-[#22C55E]"
              />
              <ProbeRow
                label="Cum Gain"
                value={`${probeTarget.stage.cumGainDb >= 0 ? '+' : ''}${probeTarget.stage.cumGainDb.toFixed(2)} dB`}
                color="text-emerald-700 dark:text-[#22C55E]"
              />
              <ProbeRow
                label="Cum NF"
                value={`${probeTarget.stage.cumNfDb.toFixed(2)} dB`}
                color="text-sky-700 dark:text-[#38BDF8]"
              />
              <ProbeRow
                label="Cum IIP3"
                value={
                  probeTarget.stage.cumIip3Dbm >= 95
                    ? '+99.0 dBm'
                    : `${probeTarget.stage.cumIip3Dbm.toFixed(1)} dBm`
                }
                color="text-amber-700 dark:text-[#F59E0B]"
              />
              <ProbeRow
                label="Noise Floor (In)"
                value={`${probeTarget.stage.inputReferredNoiseFloorDbm.toFixed(1)} dBm`}
                color="text-slate-600 dark:text-[#94A3B8]"
              />
              <ProbeRow
                label="Stage SNR"
                value={`${probeTarget.stage.snrDb.toFixed(1)} dB`}
                color="text-blue-700 dark:text-[#60A5FA]"
              />
              <ProbeRow
                label="Stage SFDR"
                value={`${probeTarget.stage.sfdrDb.toFixed(1)} dB`}
                color="text-violet-700 dark:text-[#A78BFA]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Coax Probe Cables Overlay: Connects Scope / SA Windows Directly to Active Interconnection Wires */}
      {(instrumentWindows.some((w) => w.probes.some((p) => p.enabled)) ||
        isInstrumentProbeMode) && (
        <svg className="absolute inset-0 w-full h-full z-[35] pointer-events-none overflow-visible">
          {(() => {
            type ResolvedProbeCable = {
              win: InstrumentWindowState;
              probe: InstrumentWindowState['probes'][number];
              block: RFBlock;
            };

            const flatActive: ResolvedProbeCable[] = [];
            for (const win of instrumentWindows) {
              for (const probe of win.probes) {
                if (!probe.enabled) continue;
                const block = blockMap.get(probe.targetBlockId);
                if (!block) continue;
                flatActive.push({ win, probe, block });
              }
            }

            // Group probes sharing the same target block / interconnection wire so taps distribute cleanly
            const grouped = new Map<string, ResolvedProbeCable[]>();
            for (const item of flatActive) {
              const list = grouped.get(item.block.id) ?? [];
              list.push(item);
              grouped.set(item.block.id, list);
            }

            const cables: React.ReactNode[] = [];

            grouped.forEach((group, blockId) => {
              const block = blockMap.get(blockId);
              if (!block) return;

              const expectedPort =
                block.symbolKey === 'lo_synth' ? 'LO_OUT' : 'OUT';
              const outgoingConn =
                connections.find(
                  (c) =>
                    c.fromId === block.id &&
                    c.fromPort === expectedPort &&
                    !issuesByConn.get(c.id)?.some((i) => i.severity === 'error'),
                ) ??
                connections.find(
                  (c) => c.fromId === block.id && c.fromPort === expectedPort,
                );
              const dstBlock = outgoingConn
                ? blockMap.get(outgoingConn.toId)
                : undefined;

              let polyline: { x: number; y: number }[];
              if (outgoingConn && dstBlock) {
                polyline = getConnectionPolyline(
                  outgoingConn,
                  block,
                  dstBlock,
                ).points;
              } else {
                const p1 = getPortCoordsStatic(block, expectedPort);
                const p2 =
                  block.symbolKey === 'lo_synth'
                    ? { x: p1.x, y: p1.y - 24 }
                    : block.symbolKey === 'antenna'
                      ? { x: p1.x, y: p1.y + 24 }
                      : { x: p1.x + 28, y: p1.y };
                polyline = [p1, p2];
              }

              const n = group.length;
              group.forEach(({ win, probe }, idx) => {
                const t =
                  n === 1
                    ? 0.5
                    : 0.3 + (idx / Math.max(1, n - 1)) * 0.4;
                const tapCanvas = samplePolylineAt(polyline, t);
                const tapSx = tapCanvas.x * zoom + pan.x;
                const tapSy = tapCanvas.y * zoom + pan.y;

                const winPort = getWindowPortAnchor(
                  win,
                  probe.channelIndex,
                  tapSx,
                  tapSy,
                );

                // Pick perpendicular approach direction onto the active interconnection wire pointing back toward window
                const n1x = -tapCanvas.ty;
                const n1y = tapCanvas.tx;
                const dot =
                  n1x * (winPort.sx - tapSx) + n1y * (winPort.sy - tapSy);
                const anx = dot >= 0 ? n1x : -n1x;
                const any = dot >= 0 ? n1y : -n1y;

                const tipBaseX = tapSx + anx * 16;
                const tipBaseY = tapSy + any * 16;
                const needleBaseX = tapSx + anx * 5;
                const needleBaseY = tapSy + any * 5;

                const dist = Math.hypot(
                  tipBaseX - winPort.sx,
                  tipBaseY - winPort.sy,
                );
                const bend = Math.max(26, Math.min(115, dist * 0.42));

                const c1x = winPort.sx + winPort.nx * bend;
                const c1y = winPort.sy + winPort.ny * bend;
                const c2x = tipBaseX + anx * Math.max(22, bend * 0.85);
                const c2y = tipBaseY + any * Math.max(22, bend * 0.85);

                const cablePath = `M ${winPort.sx.toFixed(1)} ${winPort.sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${tipBaseX.toFixed(1)} ${tipBaseY.toFixed(1)}`;
                const bncEndX = winPort.sx + winPort.nx * 7;
                const bncEndY = winPort.sy + winPort.ny * 7;

                const badgeX = tapSx + anx * 27;
                const badgeY = tapSy + any * 27;
                const tagText = `${win.type === 'oscilloscope' ? 'OSC' : 'SA'}${probe.channelIndex}`;

                cables.push(
                  <g key={`cable-${win.id}-${probe.id}`}>
                    {/* Outer Coax Jacket Contrast Sheath */}
                    <path
                      d={cablePath}
                      fill="none"
                      stroke={isLight ? '#0F172A' : '#020617'}
                      strokeOpacity={isLight ? 0.24 : 0.78}
                      strokeWidth={4.2}
                      strokeLinecap="round"
                    />
                    {/* Color-Coded Coax Probe Cable */}
                    <path
                      d={cablePath}
                      fill="none"
                      stroke={probe.color}
                      strokeWidth={2.1}
                      strokeLinecap="round"
                    />
                    {/* Cable Highlight Sheen */}
                    <path
                      d={cablePath}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeOpacity={0.35}
                      strokeWidth={0.6}
                      strokeLinecap="round"
                    />

                    {/* Instrument Chassis BNC Connector Boot */}
                    <line
                      x1={winPort.sx}
                      y1={winPort.sy}
                      x2={bncEndX}
                      y2={bncEndY}
                      stroke={isLight ? '#334155' : '#475569'}
                      strokeWidth={6}
                      strokeLinecap="butt"
                    />
                    <circle
                      cx={winPort.sx}
                      cy={winPort.sy}
                      r={3}
                      fill={probe.color}
                      stroke={isLight ? '#FFFFFF' : '#0B0F17'}
                      strokeWidth={1.2}
                    />

                    {/* Probe Stylus Handle + Needle Tip on Interconnection Line */}
                    <line
                      x1={tipBaseX}
                      y1={tipBaseY}
                      x2={needleBaseX}
                      y2={needleBaseY}
                      stroke={isLight ? '#1E293B' : '#334155'}
                      strokeWidth={4.8}
                      strokeLinecap="round"
                    />
                    <line
                      x1={tipBaseX - anx * 2.5}
                      y1={tipBaseY - any * 2.5}
                      x2={needleBaseX + anx * 3}
                      y2={needleBaseY + any * 3}
                      stroke={probe.color}
                      strokeWidth={2.6}
                      strokeLinecap="round"
                    />
                    <line
                      x1={needleBaseX}
                      y1={needleBaseY}
                      x2={tapSx}
                      y2={tapSy}
                      stroke={probe.color}
                      strokeWidth={1.5}
                    />

                    {/* Active Wire Contact Tap Halo & Pin */}
                    <circle
                      cx={tapSx}
                      cy={tapSy}
                      r={5.5}
                      fill={probe.color}
                      fillOpacity={0.22}
                    />
                    <circle
                      cx={tapSx}
                      cy={tapSy}
                      r={3}
                      fill={probe.color}
                      stroke={isLight ? '#FFFFFF' : '#080B11'}
                      strokeWidth={1.25}
                      className="pointer-events-auto cursor-pointer"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onFocusInstrumentWindow(win.id);
                      }}
                    />

                    {/* Probe Shoulder Marker Badge (Clickable to Focus Instrument) */}
                    <g
                      transform={`translate(${badgeX}, ${badgeY})`}
                      className="pointer-events-auto cursor-pointer"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onFocusInstrumentWindow(win.id);
                      }}
                    >
                      <rect
                        x={-16}
                        y={-7.5}
                        width={32}
                        height={15}
                        rx={7.5}
                        fill={isLight ? '#FFFFFF' : '#0B0F17'}
                        fillOpacity={0.95}
                        stroke={probe.color}
                        strokeWidth={1.25}
                      />
                      <text
                        x={0}
                        y={3.2}
                        textAnchor="middle"
                        fill={probe.color}
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {tagText}
                      </text>
                    </g>
                  </g>,
                );
              });
            });

            // Live Dashed Probe Cable Preview while hovering active wires/blocks in Scope/SA Probe mode
            if (isInstrumentProbeMode && mouseCanvasPos) {
              const preferredType =
                toolMode === 'sa_probe' ? 'spectrum' : 'oscilloscope';
              const targetWin =
                (armedWindowId
                  ? instrumentWindows.find((w) => w.id === armedWindowId)
                  : undefined) ??
                instrumentWindows.find(
                  (w) => w.id === focusedWindowId && w.type === preferredType,
                ) ??
                [...instrumentWindows]
                  .reverse()
                  .find((w) => w.type === preferredType);

              const nearConn = findNearestWire(
                mouseCanvasPos.x,
                mouseCanvasPos.y,
                true,
              );
              const hoveredBlk = hoverBlockId
                ? blockMap.get(hoverBlockId)
                : undefined;

              let previewTapCanvas: {
                x: number;
                y: number;
                tx: number;
                ty: number;
              } | null = null;

              if (nearConn) {
                const src = blockMap.get(nearConn.fromId);
                const dst = blockMap.get(nearConn.toId);
                if (src && dst) {
                  previewTapCanvas = samplePolylineAt(
                    getConnectionPolyline(nearConn, src, dst).points,
                    0.5,
                  );
                }
              } else if (hoveredBlk) {
                const expPort =
                  hoveredBlk.symbolKey === 'lo_synth' ? 'LO_OUT' : 'OUT';
                const outConn = connections.find(
                  (c) => c.fromId === hoveredBlk.id && c.fromPort === expPort,
                );
                const dst = outConn ? blockMap.get(outConn.toId) : undefined;
                if (outConn && dst) {
                  previewTapCanvas = samplePolylineAt(
                    getConnectionPolyline(outConn, hoveredBlk, dst).points,
                    0.5,
                  );
                } else {
                  const pt = getPortCoordsStatic(hoveredBlk, expPort);
                  previewTapCanvas = { x: pt.x, y: pt.y, tx: 1, ty: 0 };
                }
              }

              if (previewTapCanvas && targetWin) {
                const tapSx = previewTapCanvas.x * zoom + pan.x;
                const tapSy = previewTapCanvas.y * zoom + pan.y;
                const nextCh =
                  (([1, 2, 3, 4] as const).find(
                    (ch) =>
                      !targetWin.probes.some((p) => p.channelIndex === ch),
                  ) ?? 1);
                const winPort = getWindowPortAnchor(
                  targetWin,
                  nextCh,
                  tapSx,
                  tapSy,
                );
                const previewColor =
                  preferredType === 'spectrum' ? skyStroke : amberStroke;
                const dist = Math.hypot(
                  tapSx - winPort.sx,
                  tapSy - winPort.sy,
                );
                const bend = Math.max(24, Math.min(110, dist * 0.4));
                const c1x = winPort.sx + winPort.nx * bend;
                const c1y = winPort.sy + winPort.ny * bend;
                const n1x = -previewTapCanvas.ty;
                const n1y = previewTapCanvas.tx;
                const dot =
                  n1x * (winPort.sx - tapSx) + n1y * (winPort.sy - tapSy);
                const anx = dot >= 0 ? n1x : -n1x;
                const any = dot >= 0 ? n1y : -n1y;
                const c2x = tapSx + anx * Math.max(24, bend * 0.8);
                const c2y = tapSy + any * Math.max(24, bend * 0.8);

                cables.push(
                  <g key="preview-probe-cable" opacity={0.85}>
                    <path
                      d={`M ${winPort.sx.toFixed(1)} ${winPort.sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${tapSx.toFixed(1)} ${tapSy.toFixed(1)}`}
                      fill="none"
                      stroke={previewColor}
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                    />
                    <circle
                      cx={tapSx}
                      cy={tapSy}
                      r={6}
                      fill="none"
                      stroke={previewColor}
                      strokeWidth={1.6}
                      strokeDasharray="2 2"
                    />
                    <circle cx={tapSx} cy={tapSy} r={2.8} fill={previewColor} />
                  </g>,
                );
              }
            }

            return cables;
          })()}
        </svg>
      )}

      {/* Bottom-Left Canvas Zoom & Pan HUD */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 left-3 z-30 flex items-center gap-0.5 px-1.5 py-1 rounded bg-white/90 dark:bg-[#111622]/90 border border-slate-200 dark:border-[#1E293B] shadow-md font-mono text-[11px]"
      >
        <button
          type="button"
          onClick={() =>
            onZoomChange(Math.max(0.45, +(zoom - 0.1).toFixed(2)))
          }
          title="Zoom Out"
          className="p-1 rounded text-slate-600 dark:text-[#94A3B8] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B] cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            onZoomChange(1.0);
            onPanChange({ x: 0, y: 0 });
          }}
          title="Reset to 100%"
          className="px-2 py-0.5 rounded text-slate-700 dark:text-[#CBD5E1] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B] cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() =>
            onZoomChange(Math.min(1.8, +(zoom + 0.1).toFixed(2)))
          }
          title="Zoom In"
          className="p-1 rounded text-slate-600 dark:text-[#94A3B8] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B] cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <div className="h-3.5 w-px bg-slate-200 dark:bg-[#1E293B] mx-0.5" />
        <button
          type="button"
          onClick={onFitView}
          title="Fit Schematic to Viewport"
          className="px-1.5 py-0.5 rounded text-slate-600 dark:text-[#94A3B8] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B] flex items-center gap-1 cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          <span className="font-sans text-[10.5px]">Fit</span>
        </button>
      </div>

      {/* Empty Canvas Prompt */}
      {blocks.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
          <p className="text-[13px] font-medium text-slate-600 dark:text-[#94A3B8]">
            Schematic canvas is empty
          </p>
          <p className="text-[11.5px] text-slate-500 dark:text-[#64748B] mt-1">
            Click or drag any IEEE/RF component from the left toolbox, or load a preset from Presets.
          </p>
        </div>
      )}
    </div>
  );
};

interface PortTerminalProps {
  visible: boolean;
  title: string;
  label: string;
  positionClass: string;
  labelClass: string;
  colorClass: string;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onClick: (e: React.MouseEvent) => void;
}

const PortTerminal: React.FC<PortTerminalProps> = ({
  visible,
  title,
  label,
  positionClass,
  labelClass,
  colorClass,
  onMouseEnter,
  onMouseLeave,
  onClick,
}) => (
  <button
    type="button"
    title={title}
    onMouseEnter={onMouseEnter}
    onMouseLeave={onMouseLeave}
    onMouseDown={(e) => e.stopPropagation()}
    onClick={onClick}
    className={`absolute ${positionClass} w-3 h-3 rounded-full bg-[#F4F6F9] dark:bg-[#080B11] border-2 ${colorClass} hover:scale-125 transition-all cursor-crosshair ${
      visible ? 'opacity-100' : 'opacity-0'
    }`}
  >
    <span
      className={`absolute ${labelClass} font-mono text-[8.5px] text-slate-500 dark:text-[#94A3B8] pointer-events-none`}
    >
      {label}
    </span>
  </button>
);

const ProbeRow: React.FC<{ label: string; value: string; color: string }> = ({
  label,
  value,
  color,
}) => (
  <div className="flex items-center justify-between">
    <span className="text-slate-500 dark:text-[#64748B]">{label}</span>
    <span className={color}>{value}</span>
  </div>
);
