import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COMPONENT_CATALOG } from './data/componentCatalog';
import { PRESETS } from './data/presets';
import {
  summarizeCascade,
  validateAndResolveTopology,
} from './engine/cascadeMath';
import { PROBE_COLORS } from './engine/instrumentPhysics';
import {
  CatalogItem,
  InstrumentType,
  InstrumentWindowState,
  ProbeChannel,
  RFBlock,
  RFConnection,
  SymbolKey,
  SystemConfig,
  ToolMode,
} from './types/rf';
import { TopMenuBar } from './components/TopMenuBar';
import { ToolRibbon } from './components/ToolRibbon';
import { ComponentToolbox } from './components/ComponentToolbox';
import {
  SchematicCanvas,
  SYMBOL_H,
  SYMBOL_W,
} from './components/SchematicCanvas';
import { InspectorTab, RightInspector } from './components/RightInspector';
import { StatusBar } from './components/StatusBar';
import { FloatingInstrumentWindow } from './components/FloatingInstrumentWindow';
import {
  HelpModal,
  SystemConfigModal,
  WarningsModal,
} from './components/Modals';
import { generateCascadePdfReport } from './utils/pdfReport';

interface HistorySnapshot {
  blocks: RFBlock[];
  connections: RFConnection[];
  config: SystemConfig;
}

function cloneBlocks(blocks: RFBlock[]): RFBlock[] {
  return blocks.map((b) => ({ ...b, position: { ...b.position } }));
}

function cloneConnections(connections: RFConnection[]): RFConnection[] {
  return connections.map((c) => ({ ...c }));
}

function generateBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `blk-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function generateConnId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `conn-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `conn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function synthesizeConnections(blocks: RFBlock[]): RFConnection[] {
  const conns: RFConnection[] = [];
  const inline = blocks.filter((b) => b.symbolKey !== 'lo_synth');
  for (let i = 0; i < inline.length - 1; i++) {
    conns.push({
      id: generateConnId(),
      fromId: inline[i].id,
      fromPort: 'OUT',
      toId: inline[i + 1].id,
      toPort: 'IN',
    });
  }
  for (const b of blocks) {
    if (b.symbolKey === 'lo_synth' && b.targetMixerId) {
      conns.push({
        id: generateConnId(),
        fromId: b.id,
        fromPort: 'LO_OUT',
        toId: b.targetMixerId,
        toPort: 'LO',
      });
    }
  }
  return conns;
}

function autoRouteBlocks(
  blocks: RFBlock[],
  connections: RFConnection[],
  grid = 16,
): RFBlock[] {
  const snap = (v: number) => Math.round(v / grid) * grid;
  const pitchX = 192; // 112px symbol + 80px end-line interconnect span
  const startX = 32;
  const baseY = 176;
  const row2Y = 336;

  const topology = validateAndResolveTopology(blocks, connections);
  const chainIds = new Set(topology.orderedChain.map((b) => b.id));
  const posMap = new Map<string, { x: number; y: number }>();

  topology.orderedChain.forEach((b, idx) => {
    posMap.set(b.id, {
      x: snap(startX + idx * pitchX),
      y: b.symbolKey === 'antenna' ? snap(baseY - 32) : baseY,
    });
  });

  // Place disconnected inline blocks neatly on row 2
  const disconnectedInline = blocks.filter(
    (b) => b.symbolKey !== 'lo_synth' && !chainIds.has(b.id),
  );
  disconnectedInline.forEach((b, idx) => {
    posMap.set(b.id, {
      x: snap(startX + idx * pitchX),
      y: row2Y,
    });
  });

  // Place LO Synthesizers directly under their wired Mixer (or on row 2 if unlinked)
  let unlinkedLoIdx = disconnectedInline.length;
  for (const b of blocks) {
    if (b.symbolKey !== 'lo_synth') continue;
    const loConn = connections.find(
      (c) => c.fromId === b.id && c.toPort === 'LO',
    );
    const mixerId = loConn?.toId ?? b.targetMixerId;
    const mixerPos = mixerId ? posMap.get(mixerId) : undefined;
    if (mixerPos) {
      posMap.set(b.id, {
        x: mixerPos.x,
        y: snap(mixerPos.y + 160),
      });
    } else {
      posMap.set(b.id, {
        x: snap(startX + unlinkedLoIdx * pitchX),
        y: row2Y,
      });
      unlinkedLoIdx++;
    }
  }

  return blocks.map((b) => ({
    ...b,
    position: posMap.get(b.id) ?? b.position,
  }));
}

export default function App() {
  const initialPreset = PRESETS[0];

  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [config, setConfig] = useState<SystemConfig>({ ...initialPreset.config });
  const [blocks, setBlocks] = useState<RFBlock[]>(() =>
    cloneBlocks(initialPreset.blocks),
  );
  const [connections, setConnections] = useState<RFConnection[]>(() =>
    cloneConnections(initialPreset.connections),
  );
  const [selectedId, setSelectedId] = useState<string | null>('blk-mixer');
  const [selectedConnectionId, setSelectedConnectionId] = useState<
    string | null
  >(null);

  // Dual Theme (Light default, persisted in localStorage)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('rf-cad-theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('rf-cad-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Undo/Redo history
  const [history, setHistory] = useState<HistorySnapshot[]>([
    {
      blocks: cloneBlocks(initialPreset.blocks),
      connections: cloneConnections(initialPreset.connections),
      config: { ...initialPreset.config },
    },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // UI & Viewport State
  const [toolboxCollapsed, setToolboxCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('Properties');
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [showTelemetryTags, setShowTelemetryTags] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPulsing, setIsPulsing] = useState(false);

  // Multi-Window & Multi-Probe Oscilloscope / Spectrum Analyzer State
  const [instrumentWindows, setInstrumentWindows] = useState<
    InstrumentWindowState[]
  >([]);
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>(null);
  const [armedWindowId, setArmedWindowId] = useState<string | null>(null);
  const zCounterRef = useRef(50);

  // Modals & Toast
  const [showSystemConfig, setShowSystemConfig] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showWarnings, setShowWarnings] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasAreaRef = useRef<HTMLDivElement>(null);

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!isPulsing) return;
    const t = setTimeout(() => setIsPulsing(false), 650);
    return () => clearTimeout(t);
  }, [isPulsing]);

  const pushHistory = useCallback(
    (
      nextBlocks: RFBlock[],
      nextConnections: RFConnection[],
      nextConfig: SystemConfig,
    ) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const updated = [
          ...sliced,
          {
            blocks: cloneBlocks(nextBlocks),
            connections: cloneConnections(nextConnections),
            config: { ...nextConfig },
          },
        ].slice(-40);
        setHistoryIndex(updated.length - 1);
        return updated;
      });
    },
    [historyIndex],
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const nextIdx = historyIndex - 1;
    const snap = history[nextIdx];
    setBlocks(cloneBlocks(snap.blocks));
    setConnections(cloneConnections(snap.connections));
    setConfig({ ...snap.config });
    setSelectedConnectionId(null);
    setHistoryIndex(nextIdx);
  }, [canUndo, history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    const nextIdx = historyIndex + 1;
    const snap = history[nextIdx];
    setBlocks(cloneBlocks(snap.blocks));
    setConnections(cloneConnections(snap.connections));
    setConfig({ ...snap.config });
    setSelectedConnectionId(null);
    setHistoryIndex(nextIdx);
  }, [canRedo, history, historyIndex]);

  // Live RF Cascade Calculation + Interconnection Validation
  const summary = useMemo(
    () => summarizeCascade(config, blocks, connections),
    [config, blocks, connections],
  );

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedId) ?? null,
    [blocks, selectedId],
  );

  const selectedStageResult = useMemo(
    () => summary.stages.find((s) => s.block.id === selectedId) ?? null,
    [summary.stages, selectedId],
  );

  const handleFitView = useCallback(() => {
    if (blocks.length === 0) {
      setZoom(1.0);
      setPan({ x: 0, y: 0 });
      return;
    }
    const rect = canvasAreaRef.current?.getBoundingClientRect();
    const viewW = rect?.width ?? 820;
    const viewH = rect?.height ?? 560;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const b of blocks) {
      minX = Math.min(minX, b.position.x - 28);
      minY = Math.min(minY, b.position.y - 46);
      maxX = Math.max(maxX, b.position.x + SYMBOL_W + 28);
      maxY = Math.max(maxY, b.position.y + SYMBOL_H + 54);
    }

    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(160, maxY - minY);
    const pad = 40;
    const nextZoom = Math.min(
      1.35,
      Math.max(
        0.45,
        +Math.min((viewW - pad) / contentW, (viewH - pad) / contentH).toFixed(2),
      ),
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    setZoom(nextZoom);
    setPan({
      x: Math.round(viewW / 2 - cx * nextZoom),
      y: Math.round(viewH / 2 - cy * nextZoom),
    });
  }, [blocks]);

  // Handlers
  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const nextBlocks = cloneBlocks(preset.blocks);
      const nextConns = cloneConnections(preset.connections);
      const nextConfig = { ...preset.config };
      setActivePresetId(preset.id);
      setBlocks(nextBlocks);
      setConnections(nextConns);
      setConfig(nextConfig);
      const mixer = nextBlocks.find((b) => b.category === 'MIXER');
      setSelectedId(mixer?.id ?? nextBlocks[0]?.id ?? null);
      setSelectedConnectionId(null);
      setInstrumentWindows([]);
      setFocusedWindowId(null);
      setArmedWindowId(null);
      setPan({ x: 0, y: 0 });
      setZoom(1.0);
      pushHistory(nextBlocks, nextConns, nextConfig);
      showToastMsg(`Loaded preset: ${preset.name}`);
    },
    [pushHistory, showToastMsg],
  );

  const handleNewSchematic = useCallback(() => {
    const antItem = COMPONENT_CATALOG.find((c) => c.symbolKey === 'antenna')!;
    const antBlock: RFBlock = {
      id: generateBlockId(),
      name: antItem.defaultName,
      category: antItem.category,
      symbolKey: antItem.symbolKey,
      ...antItem.defaults,
      position: { x: 32, y: 144 },
    };
    const nextBlocks = [antBlock];
    const nextConns: RFConnection[] = [];
    setActivePresetId('');
    setBlocks(nextBlocks);
    setConnections(nextConns);
    setSelectedId(antBlock.id);
    setSelectedConnectionId(null);
    setInstrumentWindows([]);
    setFocusedWindowId(null);
    setArmedWindowId(null);
    setSelectedConnectionId(null);
    setPan({ x: 0, y: 0 });
    setZoom(1.0);
    pushHistory(nextBlocks, nextConns, config);
    showToastMsg('Created new schematic chain');
  }, [config, pushHistory, showToastMsg]);

  const handleUpdateBlock = useCallback(
    (id: string, patch: Partial<RFBlock>) => {
      const target = blocks.find((b) => b.id === id);
      if (!target) return;

      let nextConns = connections;

      // If editing targetMixerId on an LO Synthesizer, update LO connection
      if (target.symbolKey === 'lo_synth' && 'targetMixerId' in patch) {
        const filtered = connections.filter(
          (c) => !(c.fromId === id && c.toPort === 'LO'),
        );
        if (patch.targetMixerId) {
          nextConns = [
            ...filtered,
            {
              id: generateConnId(),
              fromId: id,
              fromPort: 'LO_OUT',
              toId: patch.targetMixerId,
              toPort: 'LO',
            },
          ];
        } else {
          nextConns = filtered;
        }
      }

      const wiredLoIdsForMixer = new Set(
        nextConns
          .filter((c) => c.toId === id && c.toPort === 'LO')
          .map((c) => c.fromId),
      );
      const wiredMixerIdsForLo = new Set(
        nextConns
          .filter((c) => c.fromId === id && c.toPort === 'LO')
          .map((c) => c.toId),
      );

      const nextBlocks = blocks.map((b) => {
        if (b.id === id) return { ...b, ...patch };
        if (
          b.symbolKey === 'lo_synth' &&
          (wiredLoIdsForMixer.has(b.id) || b.targetMixerId === id) &&
          patch.loFreqMHz !== undefined
        ) {
          return { ...b, centerFreqMHz: patch.loFreqMHz };
        }
        if (
          target.symbolKey === 'lo_synth' &&
          (wiredMixerIdsForLo.has(b.id) || b.id === patch.targetMixerId) &&
          (patch.centerFreqMHz !== undefined || 'targetMixerId' in patch)
        ) {
          return {
            ...b,
            loFreqMHz: patch.centerFreqMHz ?? target.centerFreqMHz,
          };
        }
        return b;
      });

      setBlocks(nextBlocks);
      if (nextConns !== connections) {
        setConnections(nextConns);
      }
      pushHistory(nextBlocks, nextConns, config);
    },
    [blocks, connections, config, pushHistory],
  );

  const handleUpdateConfig = useCallback(
    (patch: Partial<SystemConfig>) => {
      const nextConfig = { ...config, ...patch };
      setConfig(nextConfig);
      pushHistory(blocks, connections, nextConfig);
    },
    [blocks, connections, config, pushHistory],
  );

  const handleMoveBlock = useCallback((id: string, x: number, y: number) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, position: { x, y } } : b)),
    );
  }, []);

  const handleCommitMove = useCallback(() => {
    pushHistory(blocks, connections, config);
  }, [blocks, connections, config, pushHistory]);

  const handleAttachLoToMixer = useCallback(
    (mixerId: string) => {
      const mixer = blocks.find((b) => b.id === mixerId);
      const loItem = COMPONENT_CATALOG.find((c) => c.symbolKey === 'lo_synth');
      if (!mixer || !loItem) return;
      const newLo: RFBlock = {
        id: generateBlockId(),
        name: loItem.defaultName,
        category: loItem.category,
        symbolKey: loItem.symbolKey,
        ...loItem.defaults,
        centerFreqMHz: mixer.loFreqMHz ?? loItem.defaults.centerFreqMHz,
        targetMixerId: mixer.id,
        position: {
          x: mixer.position.x,
          y: mixer.position.y + 160,
        },
      };
      const nextBlocks = [...blocks, newLo];
      const nextConns: RFConnection[] = [
        ...connections.filter((c) => !(c.toId === mixer.id && c.toPort === 'LO')),
        {
          id: generateConnId(),
          fromId: newLo.id,
          fromPort: 'LO_OUT',
          toId: mixer.id,
          toPort: 'LO',
        },
      ];
      setBlocks(nextBlocks);
      setConnections(nextConns);
      setSelectedId(newLo.id);
      setSelectedConnectionId(null);
      pushHistory(nextBlocks, nextConns, config);
      showToastMsg(`Attached LO Synthesizer to ${mixer.name}`);
    },
    [blocks, connections, config, pushHistory, showToastMsg],
  );

  const handleAddComponent = useCallback(
    (
      item: CatalogItem,
      dropPos?: { x: number; y: number },
      spliceConnectionId?: string,
    ) => {
      const id = generateBlockId();

      // Case 1: Drag-and-drop directly onto an existing RF wire -> splice block into connection
      if (spliceConnectionId && item.symbolKey !== 'lo_synth') {
        const targetConn = connections.find((c) => c.id === spliceConnectionId);
        if (targetConn && targetConn.toPort === 'IN') {
          const newBlock: RFBlock = {
            id,
            name: item.defaultName,
            category: item.category,
            symbolKey: item.symbolKey,
            ...item.defaults,
            position: dropPos ?? { x: 240, y: 176 },
          };
          const nextBlocks = [...blocks, newBlock];
          const remaining = connections.filter(
            (c) => c.id !== spliceConnectionId,
          );
          const nextConns: RFConnection[] = [
            ...remaining,
            {
              id: generateConnId(),
              fromId: targetConn.fromId,
              fromPort: targetConn.fromPort,
              toId: newBlock.id,
              toPort: 'IN',
            },
            {
              id: generateConnId(),
              fromId: newBlock.id,
              fromPort: 'OUT',
              toId: targetConn.toId,
              toPort: 'IN',
            },
          ];
          const routedBlocks = autoRouteBlocks(
            nextBlocks,
            nextConns,
            config.gridSizePx,
          );
          setBlocks(routedBlocks);
          setConnections(nextConns);
          setSelectedId(newBlock.id);
          setSelectedConnectionId(null);
          pushHistory(routedBlocks, nextConns, config);
          showToastMsg(`Spliced ${item.label} into RF chain`);
          return;
        }
      }

      // Case 2: LO Synthesizer
      if (item.symbolKey === 'lo_synth') {
        const mixerFromSel =
          selectedBlock?.category === 'MIXER' ? selectedBlock : undefined;
        const freeMixer = blocks.find(
          (b) =>
            b.category === 'MIXER' &&
            !connections.some((c) => c.toId === b.id && c.toPort === 'LO'),
        );
        const nearbyMixer = dropPos
          ? blocks.find(
              (b) =>
                b.category === 'MIXER' &&
                Math.abs(dropPos.x - b.position.x) <= 96 &&
                dropPos.y >= b.position.y + 64 &&
                dropPos.y <= b.position.y + 240,
            )
          : undefined;

        const targetMixer = dropPos
          ? nearbyMixer
          : (mixerFromSel ??
            freeMixer ??
            blocks.find((b) => b.category === 'MIXER'));

        const newLo: RFBlock = {
          id,
          name: item.defaultName,
          category: item.category,
          symbolKey: item.symbolKey,
          ...item.defaults,
          centerFreqMHz:
            targetMixer?.loFreqMHz ?? item.defaults.centerFreqMHz,
          targetMixerId: targetMixer?.id,
          position: dropPos ?? {
            x: targetMixer ? targetMixer.position.x : 416,
            y: targetMixer ? targetMixer.position.y + 160 : 336,
          },
        };
        const nextBlocks = [...blocks, newLo];
        const nextConns = targetMixer
          ? [
              ...connections.filter(
                (c) => !(c.toId === targetMixer.id && c.toPort === 'LO'),
              ),
              {
                id: generateConnId(),
                fromId: newLo.id,
                fromPort: 'LO_OUT' as const,
                toId: targetMixer.id,
                toPort: 'LO' as const,
              },
            ]
          : connections;

        setBlocks(nextBlocks);
        setConnections(nextConns);
        setSelectedId(newLo.id);
        setSelectedConnectionId(null);
        pushHistory(nextBlocks, nextConns, config);
        showToastMsg(
          targetMixer
            ? `Added ${item.label} → ${targetMixer.name} LO`
            : `Added ${item.label} (connect LO_OUT to a Mixer)`,
        );
        return;
      }

      // Case 3: Drag-and-drop onto open canvas (free placement or auto-extend open tail)
      if (dropPos) {
        const newBlock: RFBlock = {
          id,
          name: item.defaultName,
          category: item.category,
          symbolKey: item.symbolKey,
          ...item.defaults,
          position: dropPos,
        };
        const nextBlocks = [...blocks, newBlock];
        let nextConns = connections;

        // If dropped immediately downstream of the current tail stage, auto-connect
        const chainIds = summary.orderedInlineIds;
        const tailId = chainIds[chainIds.length - 1];
        const tailBlock = blocks.find((b) => b.id === tailId);
        if (
          tailBlock &&
          item.category !== 'SOURCE' &&
          dropPos.x >= tailBlock.position.x + SYMBOL_W &&
          dropPos.x <= tailBlock.position.x + 272 &&
          Math.abs(dropPos.y - tailBlock.position.y) <= 48
        ) {
          nextConns = [
            ...connections,
            {
              id: generateConnId(),
              fromId: tailBlock.id,
              fromPort: 'OUT',
              toId: newBlock.id,
              toPort: 'IN',
            },
          ];
        }

        setBlocks(nextBlocks);
        setConnections(nextConns);
        setSelectedId(newBlock.id);
        setSelectedConnectionId(null);
        pushHistory(nextBlocks, nextConns, config);
        showToastMsg(`Placed ${item.label}`);
        return;
      }

      // Case 4: Click in toolbox -> insert after selected stage or append to chain tail
      const newBlock: RFBlock = {
        id,
        name: item.defaultName,
        category: item.category,
        symbolKey: item.symbolKey,
        ...item.defaults,
        position: { x: 224, y: 176 },
      };

      const nextBlocksRaw = [...blocks, newBlock];
      let nextConns = [...connections];

      if (item.category === 'SOURCE' && blocks.length > 0) {
        // Place additional source cleanly without overwriting active source wire
        newBlock.position = { x: 32, y: 336 };
        setBlocks(nextBlocksRaw);
        setConnections(nextConns);
        setSelectedId(newBlock.id);
        setSelectedConnectionId(null);
        pushHistory(nextBlocksRaw, nextConns, config);
        showToastMsg(`Added ${item.label} (wire OUT to target IN)`);
        return;
      }

      const orderedIds = summary.orderedInlineIds;
      const anchorId =
        selectedId && orderedIds.includes(selectedId)
          ? selectedId
          : orderedIds[orderedIds.length - 1];

      if (anchorId) {
        const outgoing = nextConns.find(
          (c) => c.fromId === anchorId && c.fromPort === 'OUT' && c.toPort === 'IN',
        );
        if (outgoing) {
          nextConns = [
            ...nextConns.filter((c) => c.id !== outgoing.id),
            {
              id: generateConnId(),
              fromId: anchorId,
              fromPort: 'OUT',
              toId: newBlock.id,
              toPort: 'IN',
            },
            {
              id: generateConnId(),
              fromId: newBlock.id,
              fromPort: 'OUT',
              toId: outgoing.toId,
              toPort: 'IN',
            },
          ];
        } else {
          nextConns.push({
            id: generateConnId(),
            fromId: anchorId,
            fromPort: 'OUT',
            toId: newBlock.id,
            toPort: 'IN',
          });
        }
      }

      const routedBlocks = autoRouteBlocks(
        nextBlocksRaw,
        nextConns,
        config.gridSizePx,
      );
      setBlocks(routedBlocks);
      setConnections(nextConns);
      setSelectedId(newBlock.id);
      setSelectedConnectionId(null);
      pushHistory(routedBlocks, nextConns, config);
      showToastMsg(`Added ${item.label}`);
    },
    [
      blocks,
      connections,
      config,
      pushHistory,
      selectedBlock,
      selectedId,
      showToastMsg,
      summary.orderedInlineIds,
    ],
  );

  const handleDropCatalogItem = useCallback(
    (
      symbolKey: SymbolKey,
      x: number,
      y: number,
      spliceConnectionId?: string,
    ) => {
      const item = COMPONENT_CATALOG.find((c) => c.symbolKey === symbolKey);
      if (!item) return;
      handleAddComponent(item, { x, y }, spliceConnectionId);
    },
    [handleAddComponent],
  );

  const handleDeleteBlock = useCallback(
    (id: string) => {
      const incomingRf = connections.filter(
        (c) => c.toId === id && c.toPort === 'IN',
      );
      const outgoingRf = connections.filter(
        (c) => c.fromId === id && c.fromPort === 'OUT' && c.toPort === 'IN',
      );

      let nextConns = connections.filter(
        (c) => c.fromId !== id && c.toId !== id,
      );

      // Heal 1-to-1 inline chain if a middle block is removed
      if (incomingRf.length === 1 && outgoingRf.length === 1) {
        nextConns = [
          ...nextConns,
          {
            id: generateConnId(),
            fromId: incomingRf[0].fromId,
            fromPort: incomingRf[0].fromPort,
            toId: outgoingRf[0].toId,
            toPort: 'IN',
          },
        ];
      }

      const nextBlocks = blocks
        .filter((b) => b.id !== id)
        .map((b) =>
          b.targetMixerId === id ? { ...b, targetMixerId: undefined } : b,
        );

      setBlocks(nextBlocks);
      setConnections(nextConns);
      setInstrumentWindows((prev) =>
        prev.map((w) => ({
          ...w,
          probes: w.probes.filter((p) => p.targetBlockId !== id),
        })),
      );
      if (selectedId === id) {
        setSelectedId(nextBlocks[0]?.id ?? null);
      }
      setSelectedConnectionId(null);
      pushHistory(nextBlocks, nextConns, config);
    },
    [blocks, connections, config, pushHistory, selectedId],
  );

  const handleDeleteConnection = useCallback(
    (connectionId: string) => {
      const target = connections.find((c) => c.id === connectionId);
      if (!target) return;
      const nextConns = connections.filter((c) => c.id !== connectionId);
      const nextBlocks =
        target.toPort === 'LO'
          ? blocks.map((b) =>
              b.id === target.fromId && b.targetMixerId === target.toId
                ? { ...b, targetMixerId: undefined }
                : b,
            )
          : blocks;

      setBlocks(nextBlocks);
      setConnections(nextConns);
      if (selectedConnectionId === connectionId) {
        setSelectedConnectionId(null);
      }
      pushHistory(nextBlocks, nextConns, config);
      showToastMsg('Disconnected interconnection wire');
    },
    [blocks, connections, config, pushHistory, selectedConnectionId, showToastMsg],
  );

  const handleMoveBlockOrder = useCallback(
    (id: string, direction: -1 | 1) => {
      const order = [...summary.orderedInlineIds];
      const idx = order.indexOf(id);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= order.length) return;

      const [moved] = order.splice(idx, 1);
      order.splice(targetIdx, 0, moved);

      const orderSet = new Set(order);
      // Preserve non-chain edges (LO wires, external branches)
      const preserved = connections.filter(
        (c) =>
          !(c.toPort === 'IN' && orderSet.has(c.fromId) && orderSet.has(c.toId)),
      );
      const rebuilt: RFConnection[] = [];
      for (let i = 0; i < order.length - 1; i++) {
        rebuilt.push({
          id: generateConnId(),
          fromId: order[i],
          fromPort: 'OUT',
          toId: order[i + 1],
          toPort: 'IN',
        });
      }

      const nextConns = [...rebuilt, ...preserved];
      const nextBlocks = autoRouteBlocks(blocks, nextConns, config.gridSizePx);
      setBlocks(nextBlocks);
      setConnections(nextConns);
      pushHistory(nextBlocks, nextConns, config);
    },
    [blocks, connections, config, pushHistory, summary.orderedInlineIds],
  );

  const handleWireConnect = useCallback(
    (
      fromId: string,
      fromPort: 'OUT' | 'LO_OUT',
      toId: string,
      toPort: 'IN' | 'LO',
    ) => {
      const duplicate = connections.find(
        (c) =>
          c.fromId === fromId &&
          c.fromPort === fromPort &&
          c.toId === toId &&
          c.toPort === toPort,
      );
      if (duplicate) {
        setSelectedConnectionId(duplicate.id);
        return;
      }

      const newConn: RFConnection = {
        id: generateConnId(),
        fromId,
        fromPort,
        toId,
        toPort,
      };

      const nextConns = [...connections, newConn];
      let nextBlocks = blocks;

      const src = blocks.find((b) => b.id === fromId);
      const dst = blocks.find((b) => b.id === toId);

      if (fromPort === 'LO_OUT' && toPort === 'LO' && src && dst) {
        nextBlocks = blocks.map((b) => {
          if (b.id === fromId) return { ...b, targetMixerId: toId };
          if (b.id === toId) return { ...b, loFreqMHz: src.centerFreqMHz };
          return b;
        });
      }

      const check = summarizeCascade(config, nextBlocks, nextConns);
      const connIssue = check.interconnectionIssues.find(
        (iss) => iss.connectionId === newConn.id,
      );

      setBlocks(nextBlocks);
      setConnections(nextConns);
      setSelectedConnectionId(newConn.id);
      setSelectedId(null);
      pushHistory(nextBlocks, nextConns, config);

      if (connIssue) {
        showToastMsg(`Validation ${connIssue.severity.toUpperCase()}: ${connIssue.message}`);
      } else if (src && dst) {
        showToastMsg(`Connected ${src.name} → ${dst.name}`);
      }
    },
    [blocks, connections, config, pushHistory, showToastMsg],
  );

  const handleAutoRoute = useCallback(() => {
    const next = autoRouteBlocks(blocks, connections, config.gridSizePx);
    setBlocks(next);
    pushHistory(next, connections, config);
    showToastMsg('Auto-routed RF block diagram to 16px grid');
  }, [blocks, connections, config, pushHistory, showToastMsg]);

  const handleRunCascade = useCallback(() => {
    setIsPulsing(true);
    if (summary.warnings.length > 0) {
      showToastMsg(
        `Cascade complete — ${summary.warnings.length} diagnostic(s) flagged`,
      );
    } else {
      showToastMsg(
        `Cascade verified: Gain ${summary.totalGainDb >= 0 ? '+' : ''}${summary.totalGainDb.toFixed(1)} dB | NF ${summary.totalNfDb.toFixed(2)} dB`,
      );
    }
  }, [summary, showToastMsg]);

  const handleExportJson = useCallback(() => {
    const payload = JSON.stringify(
      {
        schema: 'rf-cascade-schematic-v2',
        presetName:
          PRESETS.find((p) => p.id === activePresetId)?.name ?? 'Custom Chain',
        config,
        blocks,
        connections,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rf-cascade-schematic.json';
    a.click();
    URL.revokeObjectURL(url);
    showToastMsg('Exported schematic JSON');
  }, [activePresetId, blocks, connections, config, showToastMsg]);

  const handleExportPdf = useCallback(() => {
    try {
      const presetName =
        PRESETS.find((p) => p.id === activePresetId)?.name ??
        'Custom RF Cascade Chain';
      const filename = generateCascadePdfReport({
        presetName,
        config,
        blocks,
        connections,
        summary,
        instrumentWindows,
      });
      showToastMsg(`Generated PDF report: ${filename}`);
    } catch (err) {
      console.error('PDF export failed:', err);
      showToastMsg('Failed to generate PDF report');
    }
  }, [
    activePresetId,
    blocks,
    config,
    connections,
    instrumentWindows,
    showToastMsg,
    summary,
  ]);

  const handleImportJsonClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!Array.isArray(parsed.blocks) || !parsed.config) {
            showToastMsg('Invalid schematic JSON format');
            return;
          }
          const importedConns: RFConnection[] = Array.isArray(
            parsed.connections,
          )
            ? parsed.connections
            : synthesizeConnections(parsed.blocks);
          setBlocks(parsed.blocks);
          setConnections(importedConns);
          setConfig(parsed.config);
          setActivePresetId('');
          setSelectedId(parsed.blocks[0]?.id ?? null);
          setSelectedConnectionId(null);
          pushHistory(parsed.blocks, importedConns, parsed.config);
          showToastMsg(
            `Imported ${parsed.blocks.length} stages & ${importedConns.length} connections`,
          );
        } catch {
          showToastMsg('Failed to parse JSON file');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    },
    [pushHistory, showToastMsg],
  );

  // --- Multi-Window & Multi-Probe Instrument Handlers ---
  const createProbeForWindow = useCallback(
    (blockId: string, existing: ProbeChannel[]): ProbeChannel | null => {
      const used = new Set(existing.map((p) => p.channelIndex));
      const freeChannel = ([1, 2, 3, 4] as const).find((ch) => !used.has(ch));
      if (!freeChannel) return null;
      return {
        id: `prb-${Date.now().toString(36)}-${freeChannel}-${Math.random().toString(36).slice(2, 5)}`,
        channelIndex: freeChannel,
        targetBlockId: blockId,
        color: PROBE_COLORS[freeChannel],
        enabled: true,
        verticalOffsetDiv: 0,
      };
    },
    [],
  );

  const spawnInstrumentWindow = useCallback(
    (type: InstrumentType, initialBlockId?: string): string => {
      const sameTypeCount = instrumentWindows.filter(
        (w) => w.type === type,
      ).length;
      const totalCount = instrumentWindows.length;
      const z = ++zCounterRef.current;
      const id = `win-${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      const defaultTargetId =
        initialBlockId ??
        selectedId ??
        summary.orderedInlineIds[summary.orderedInlineIds.length - 1] ??
        blocks[0]?.id;

      const initialProbes: ProbeChannel[] = [];
      if (defaultTargetId) {
        const ch1 = createProbeForWindow(defaultTargetId, []);
        if (ch1) initialProbes.push(ch1);
      }

      const baseOffsetX = type === 'oscilloscope' ? 28 : 490;
      const newWin: InstrumentWindowState = {
        id,
        type,
        title:
          type === 'oscilloscope'
            ? `Oscilloscope #${sameTypeCount + 1}`
            : `Spectrum Analyzer #${sameTypeCount + 1}`,
        x: Math.min(540, baseOffsetX + (totalCount % 4) * 32),
        y: Math.min(320, 44 + (totalCount % 4) * 28),
        width: 485,
        height: 395,
        zIndex: z,
        minimized: false,
        displayMode: 'normal',
        probes: initialProbes,
        timebaseNsPerDiv: 0,
        scaleMvPerDiv: 0,
        coupling: 'RF 50Ω',
        centerFreqMHz: null,
        spanMHz: 0,
        rbwKHz: 3,
        refLevelDbm: null,
        dbPerDiv: 10,
        peakMarkerEnabled: true,
      };

      setInstrumentWindows((prev) => [...prev, newWin]);
      setFocusedWindowId(id);
      return id;
    },
    [
      blocks,
      createProbeForWindow,
      instrumentWindows,
      selectedId,
      summary.orderedInlineIds,
    ],
  );

  const focusInstrumentWindow = useCallback((winId: string) => {
    const z = ++zCounterRef.current;
    setFocusedWindowId(winId);
    setInstrumentWindows((prev) =>
      prev.map((w) => (w.id === winId ? { ...w, zIndex: z, minimized: false } : w)),
    );
  }, []);

  const handleTriggerInstrumentTool = useCallback(
    (type: InstrumentType) => {
      const targetMode: ToolMode =
        type === 'oscilloscope' ? 'scope_probe' : 'sa_probe';
      if (toolMode === targetMode) {
        setToolMode('select');
        setArmedWindowId(null);
        return;
      }
      setToolMode(targetMode);
      setArmedWindowId(null);
      const existing = instrumentWindows.find((w) => w.type === type);
      if (!existing) {
        spawnInstrumentWindow(type);
      } else {
        focusInstrumentWindow(existing.id);
      }
      showToastMsg(
        type === 'oscilloscope'
          ? 'Oscilloscope Probe active — click blocks or wires to add CH1–CH4'
          : 'Spectrum Analyzer Probe active — click blocks or wires to add CH1–CH4',
      );
    },
    [
      focusInstrumentWindow,
      instrumentWindows,
      showToastMsg,
      spawnInstrumentWindow,
      toolMode,
    ],
  );

  const handleAttachInstrumentProbe = useCallback(
    (blockId: string) => {
      const block = blocks.find((b) => b.id === blockId);
      if (!block) return;

      const preferredType: InstrumentType =
        toolMode === 'sa_probe' ? 'spectrum' : 'oscilloscope';

      let targetWin = armedWindowId
        ? instrumentWindows.find((w) => w.id === armedWindowId)
        : undefined;

      if (!targetWin) {
        const matchingFocused = instrumentWindows.find(
          (w) => w.id === focusedWindowId && w.type === preferredType,
        );
        const matchingAny = [...instrumentWindows]
          .reverse()
          .find((w) => w.type === preferredType);
        targetWin = matchingFocused ?? matchingAny;
      }

      if (!targetWin) {
        const createdId = spawnInstrumentWindow(preferredType, blockId);
        setArmedWindowId(null);
        showToastMsg(
          `Attached CH1 @ ${block.name} to new ${preferredType === 'oscilloscope' ? 'Oscilloscope' : 'Spectrum Analyzer'}`,
        );
        focusInstrumentWindow(createdId);
        return;
      }

      const already = targetWin.probes.find((p) => p.targetBlockId === blockId);
      if (already) {
        setInstrumentWindows((prev) =>
          prev.map((w) =>
            w.id === targetWin!.id
              ? {
                  ...w,
                  minimized: false,
                  zIndex: ++zCounterRef.current,
                  probes: w.probes.map((p) =>
                    p.id === already.id ? { ...p, enabled: true } : p,
                  ),
                }
              : w,
          ),
        );
        setFocusedWindowId(targetWin.id);
        setArmedWindowId(null);
        showToastMsg(
          `CH${already.channelIndex} (${block.name}) enabled on ${targetWin.title}`,
        );
        return;
      }

      const newProbe = createProbeForWindow(blockId, targetWin.probes);
      if (!newProbe) {
        showToastMsg(
          `${targetWin.title} already has 4/4 channels — click "+ New" for another window`,
        );
        setArmedWindowId(null);
        return;
      }

      setInstrumentWindows((prev) =>
        prev.map((w) =>
          w.id === targetWin!.id
            ? {
                ...w,
                minimized: false,
                zIndex: ++zCounterRef.current,
                probes: [...w.probes, newProbe],
              }
            : w,
        ),
      );
      setFocusedWindowId(targetWin.id);
      setArmedWindowId(null);
      showToastMsg(
        `Attached CH${newProbe.channelIndex} @ ${block.name} → ${targetWin.title}`,
      );
    },
    [
      armedWindowId,
      blocks,
      createProbeForWindow,
      focusInstrumentWindow,
      focusedWindowId,
      instrumentWindows,
      showToastMsg,
      spawnInstrumentWindow,
      toolMode,
    ],
  );

  const addProbeDirectToWindow = useCallback(
    (winId: string, blockId: string) => {
      const targetWin = instrumentWindows.find((w) => w.id === winId);
      const block = blocks.find((b) => b.id === blockId);
      if (!targetWin || !block) return;
      const newProbe = createProbeForWindow(blockId, targetWin.probes);
      if (!newProbe) {
        showToastMsg(`${targetWin.title} full (max 4 channels)`);
        return;
      }
      setInstrumentWindows((prev) =>
        prev.map((w) =>
          w.id === winId
            ? { ...w, probes: [...w.probes, newProbe] }
            : w,
        ),
      );
      showToastMsg(`Added CH${newProbe.channelIndex} @ ${block.name}`);
    },
    [blocks, createProbeForWindow, instrumentWindows, showToastMsg],
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handleExportPdf();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        handleRunCascade();
        return;
      }
      if (isInput) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedConnectionId) {
          e.preventDefault();
          handleDeleteConnection(selectedConnectionId);
        } else if (selectedId) {
          e.preventDefault();
          handleDeleteBlock(selectedId);
        }
      } else if (e.key.toLowerCase() === 'b' && selectedBlock) {
        handleUpdateBlock(selectedBlock.id, {
          bypassed: !selectedBlock.bypassed,
        });
      } else if (e.key.toLowerCase() === 'w') {
        setArmedWindowId(null);
        setToolMode('wire');
      } else if (e.key.toLowerCase() === 'p') {
        setArmedWindowId(null);
        setToolMode('probe');
      } else if (e.key.toLowerCase() === 'o') {
        handleTriggerInstrumentTool('oscilloscope');
      } else if (e.key.toLowerCase() === 's') {
        handleTriggerInstrumentTool('spectrum');
      } else if (e.key.toLowerCase() === 'v' || e.key === 'Escape') {
        setArmedWindowId(null);
        setToolMode('select');
      } else if (e.key.toLowerCase() === 'r') {
        handleAutoRoute();
      } else if (e.key.toLowerCase() === 'f') {
        handleFitView();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleAutoRoute,
    handleDeleteBlock,
    handleDeleteConnection,
    handleExportPdf,
    handleFitView,
    handleRedo,
    handleRunCascade,
    handleTriggerInstrumentTool,
    handleUndo,
    handleUpdateBlock,
    selectedBlock,
    selectedConnectionId,
    selectedId,
  ]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-[#E2E8F0]">
      {/* Hidden JSON File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Zone 1A: Top Menu Bar (h-8) */}
      <TopMenuBar
        theme={theme}
        onToggleTheme={handleToggleTheme}
        presets={PRESETS}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        onNewSchematic={handleNewSchematic}
        onImportJson={handleImportJsonClick}
        onExportJson={handleExportJson}
        onExportPdf={handleExportPdf}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        onDeleteSelected={() => {
          if (selectedConnectionId) handleDeleteConnection(selectedConnectionId);
          else if (selectedId) handleDeleteBlock(selectedId);
        }}
        onToggleBypassSelected={() =>
          selectedBlock &&
          handleUpdateBlock(selectedBlock.id, {
            bypassed: !selectedBlock.bypassed,
          })
        }
        hasSelected={Boolean(selectedId || selectedConnectionId)}
        onToggleToolbox={() => setToolboxCollapsed((c) => !c)}
        onToggleInspector={() => setInspectorCollapsed((c) => !c)}
        showTelemetryTags={showTelemetryTags}
        onToggleTelemetryTags={() => setShowTelemetryTags((t) => !t)}
        onZoomIn={() =>
          setZoom((z) => Math.min(1.8, +(z + 0.1).toFixed(2)))
        }
        onZoomReset={() => {
          setZoom(1.0);
          setPan({ x: 0, y: 0 });
        }}
        onZoomOut={() =>
          setZoom((z) => Math.max(0.45, +(z - 0.1).toFixed(2)))
        }
        onRunCascade={handleRunCascade}
        onOpenSystemConfig={() => setShowSystemConfig(true)}
        onSetToolMode={(mode) => {
          setArmedWindowId(null);
          setToolMode(mode);
        }}
        onSpawnInstrumentWindow={(type) => {
          spawnInstrumentWindow(type);
        }}
        onAutoRoute={handleAutoRoute}
        onOpenHelp={() => setShowHelp(true)}
        onOpenWarnings={() => setShowWarnings(true)}
        warningCount={summary.warnings.length}
      />

      {/* Zone 1B: CAD Tool Ribbon (h-12) */}
      <ToolRibbon
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        toolMode={toolMode}
        onSetToolMode={(mode) => {
          setArmedWindowId(null);
          setToolMode(mode);
        }}
        onTriggerInstrumentTool={handleTriggerInstrumentTool}
        onAutoRoute={handleAutoRoute}
        onZoomIn={() =>
          setZoom((z) => Math.min(1.8, +(z + 0.1).toFixed(2)))
        }
        onZoomReset={() => {
          setZoom(1.0);
          setPan({ x: 0, y: 0 });
        }}
        onZoomOut={() =>
          setZoom((z) => Math.max(0.45, +(z - 0.1).toFixed(2)))
        }
        onRunCascade={handleRunCascade}
        onImportJson={handleImportJsonClick}
        onExportJson={handleExportJson}
        onExportPdf={handleExportPdf}
        summary={summary}
        onInspectPlot={() => {
          setInspectorCollapsed(false);
          setInspectorTab('Cascade Plot');
        }}
      />

      {/* Middle 3-Column CAD Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Zone 2: Left Collapsible Component Toolbox */}
        <ComponentToolbox
          collapsed={toolboxCollapsed}
          onToggleCollapse={() => setToolboxCollapsed((c) => !c)}
          onAddComponent={(item) => handleAddComponent(item)}
        />

        {/* Zone 3: Central Interactive Schematic Canvas */}
        <div
          ref={canvasAreaRef}
          className="flex-1 flex min-w-0 min-h-0 relative"
        >
          <SchematicCanvas
            theme={theme}
            blocks={blocks}
            connections={connections}
            stageResults={summary.stages}
            interconnectionIssues={summary.interconnectionIssues}
            config={config}
            selectedId={selectedId}
            selectedConnectionId={selectedConnectionId}
            onSelectBlock={(id) => {
              setSelectedId(id);
              if (id) setSelectedConnectionId(null);
            }}
            onSelectConnection={(id) => {
              setSelectedConnectionId(id);
              if (id) setSelectedId(null);
            }}
            onMoveBlock={handleMoveBlock}
            onCommitMove={handleCommitMove}
            zoom={zoom}
            onZoomChange={setZoom}
            pan={pan}
            onPanChange={setPan}
            onFitView={handleFitView}
            toolMode={toolMode}
            showTelemetryTags={showTelemetryTags}
            instrumentWindows={instrumentWindows}
            focusedWindowId={focusedWindowId}
            armedWindowId={armedWindowId}
            onAttachInstrumentProbe={handleAttachInstrumentProbe}
            onFocusInstrumentWindow={focusInstrumentWindow}
            onDropCatalogItem={handleDropCatalogItem}
            onWireConnect={handleWireConnect}
            onDeleteConnection={handleDeleteConnection}
            isPulsing={isPulsing}
          />

          {/* Floating Draggable Multi-Window Instruments (Oscilloscope & Spectrum Analyzer) */}
          {instrumentWindows.map((win) => (
            <FloatingInstrumentWindow
              key={win.id}
              win={win}
              blocks={blocks}
              summary={summary}
              config={config}
              isArmed={armedWindowId === win.id}
              isFocused={focusedWindowId === win.id}
              onFocus={() => focusInstrumentWindow(win.id)}
              onMove={(x, y) =>
                setInstrumentWindows((prev) =>
                  prev.map((w) => (w.id === win.id ? { ...w, x, y } : w)),
                )
              }
              onResize={(width, height) =>
                setInstrumentWindows((prev) =>
                  prev.map((w) =>
                    w.id === win.id ? { ...w, width, height } : w,
                  ),
                )
              }
              onClose={() => {
                setInstrumentWindows((prev) =>
                  prev.filter((w) => w.id !== win.id),
                );
                if (armedWindowId === win.id) setArmedWindowId(null);
              }}
              onToggleMinimize={() =>
                setInstrumentWindows((prev) =>
                  prev.map((w) =>
                    w.id === win.id ? { ...w, minimized: !w.minimized } : w,
                  ),
                )
              }
              onSpawnSibling={() => spawnInstrumentWindow(win.type)}
              onArmCanvasProbe={() =>
                setArmedWindowId((prev) => (prev === win.id ? null : win.id))
              }
              onAddProbeBlock={(blockId) =>
                addProbeDirectToWindow(win.id, blockId)
              }
              onChangeProbeTarget={(probeId, blockId) =>
                setInstrumentWindows((prev) =>
                  prev.map((w) =>
                    w.id === win.id
                      ? {
                          ...w,
                          probes: w.probes.map((p) =>
                            p.id === probeId
                              ? { ...p, targetBlockId: blockId }
                              : p,
                          ),
                        }
                      : w,
                  ),
                )
              }
              onToggleProbeEnabled={(probeId) =>
                setInstrumentWindows((prev) =>
                  prev.map((w) =>
                    w.id === win.id
                      ? {
                          ...w,
                          probes: w.probes.map((p) =>
                            p.id === probeId
                              ? { ...p, enabled: !p.enabled }
                              : p,
                          ),
                        }
                      : w,
                  ),
                )
              }
              onRemoveProbe={(probeId) =>
                setInstrumentWindows((prev) =>
                  prev.map((w) =>
                    w.id === win.id
                      ? {
                          ...w,
                          probes: w.probes.filter((p) => p.id !== probeId),
                        }
                      : w,
                  ),
                )
              }
              onUpdateWindow={(patch) =>
                setInstrumentWindows((prev) =>
                  prev.map((w) => (w.id === win.id ? { ...w, ...patch } : w)),
                )
              }
            />
          ))}
        </div>

        {/* Zone 4: Right Dockable Inspector & Live Plot Panel */}
        <RightInspector
          theme={theme}
          collapsed={inspectorCollapsed}
          activeTab={inspectorTab}
          onChangeTab={setInspectorTab}
          selectedBlock={selectedBlock}
          selectedStageResult={selectedStageResult}
          allBlocks={blocks}
          connections={connections}
          summary={summary}
          config={config}
          onUpdateBlock={handleUpdateBlock}
          onUpdateConfig={handleUpdateConfig}
          onDeleteBlock={handleDeleteBlock}
          onMoveBlockOrder={handleMoveBlockOrder}
          onSelectBlock={(id) => {
            setSelectedId(id);
            setSelectedConnectionId(null);
          }}
          onSelectConnection={(id) => {
            setSelectedConnectionId(id);
          }}
          onAttachLoToMixer={handleAttachLoToMixer}
          onExportPdf={handleExportPdf}
        />

        {/* Transient CAD Action Feedback Toast */}
        {toast && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded bg-white/95 dark:bg-[#111622]/95 border border-sky-600/40 dark:border-[#38BDF8]/50 text-[11.5px] font-mono text-slate-900 dark:text-[#E2E8F0] shadow-xl pointer-events-none">
            {toast}
          </div>
        )}
      </div>

      {/* Zone 5: Bottom Status Bar (h-6) */}
      <StatusBar
        config={config}
        zoom={zoom}
        onToggleSnap={() =>
          handleUpdateConfig({ snapToGrid: !config.snapToGrid })
        }
        onZoomReset={() => {
          setZoom(1.0);
          setPan({ x: 0, y: 0 });
        }}
        onOpenSystemConfig={() => setShowSystemConfig(true)}
        onOpenWarnings={() => setShowWarnings(true)}
        stageCount={summary.stages.length}
        warningCount={summary.warnings.length}
      />

      {/* CAD Dialogs */}
      {showSystemConfig && (
        <SystemConfigModal
          config={config}
          onUpdateConfig={handleUpdateConfig}
          onClose={() => setShowSystemConfig(false)}
        />
      )}
      {showWarnings && (
        <WarningsModal
          warnings={summary.warnings}
          onSelectStage={(id) => {
            setSelectedId(id);
            setInspectorCollapsed(false);
            setInspectorTab('Properties');
          }}
          onSelectConnection={(id) => setSelectedConnectionId(id)}
          onClose={() => setShowWarnings(false)}
        />
      )}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}
