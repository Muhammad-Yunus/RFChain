<div align="center">

# RF Link & Receiver Cascade Analyzer

**Browser-Native IEEE RF Schematic Editor, Real-Time Friis/IIP3 Cascade Engine & Multi-Probe Virtual Test Bench**

<p>
  <img src="https://img.shields.io/badge/React-19.0-61DAFB?style=flat-square&logo=react&logoColor=0B0F17" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8.3-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/jsPDF-Report_Engine-DC2626?style=flat-square&logo=adobeacrobatreader&logoColor=white" alt="jsPDF" />
  <img src="https://img.shields.io/badge/Architecture-Zero_Backend_SPA-16A34A?style=flat-square" alt="Zero Backend" />
  <img src="https://img.shields.io/badge/Domain-RF_%26_Microwave_CAD-0284C7?style=flat-square" alt="RF CAD" />
</p>

</div>

---

### Light Theme (Default)

<img src="docs/screenshot-light.png" alt="RF Link & Receiver Cascade Analyzer — Light Theme" width="100%" />

### Dark Theme

<img src="docs/screenshot-dark.png" alt="RF Link & Receiver Cascade Analyzer — Dark Theme" width="100%" />

---

## Key Capabilities

- **Borderless IEEE/RF Schematic Canvas** — 29 standardized IEEE RF schematic symbols across 6 categories (*Sources & Antennas*, *Filters*, *Amplifiers*, *Frequency Conversion*, *Passives & Control*, *Data Converters & DSP*) with direct end-line orthogonal wiring, drag-and-drop block splicing onto existing traces, 16 px grid snapping, zoom-to-cursor, pan, and auto-route.
- **7 Built-In Reference Architectures** — Preloaded RX, TX exciter, and RF test-bench chains covering **100% of all 29 IEEE symbols** with zero DRC or topology warnings out of the box.
- **Deterministic Cascade Physics Engine** — Live per-stage and cumulative computation of **Gain** ($\text{dB}$), **Friis Noise Figure** ($\text{dB}$), **Cascaded IIP3 / OIP3** ($\text{dBm}$), **Input P1dB & Compression Headroom** (ideal linear sentinel handling for passives), **Thermal Noise Floor** ($kTB$), **SNR**, **SFDR**, **Frequency Multipliers** ($\times N$), and **Mixer IF / Image Sideband** with pre-selector (downconverter) and post-mixer (upconverter) rejection checks.
- **Built-In Topology & DRC Validation** — Continuous verification of cycles, fan-in collisions, port mismatches (`LO_OUT` $\to$ `LO`, `OUT` $\to$ `IN`), analog/digital converter domain mismatches, missing LO drives, passband frequency offsets, and pre-LNA SNR degradation.
- **Multi-Window & Multi-Probe Test Instruments** — Draggable, resizable **Oscilloscope** and **Spectrum Analyzer** windows (`CH1`–`CH4` per window) with **physical color-coded coax probe cables** tapping directly onto active RF interconnection wires, plus **Compact** (plot-focused) and **Normal** (full settings & deep telemetry) display modes.
- **Engineering PDF Report Export** — Client-side A4 landscape PDF generator (`Ctrl+P` / *Export PDF*) producing an executive 8-KPI link budget, vector RF block diagram, cumulative cascade chart, stage-by-stage table, DRC diagnostics, and synchronized active probe snapshots.

---

## Built-In Reference Presets (All 29 IEEE Symbols Covered)

| Preset | Domain | Key Architecture Highlights |
| :--- | :--- | :--- |
| **40m HF Direct Conversion SDR (Tayloe QSD)** | 7.100 MHz RX | Antenna, 40m BPF, step attenuator, LNA, quadrature I/Q mixer + LO, baseband amp, 16-bit audio ADC |
| **VHF 144 MHz Preamp Chain** | 144.2 MHz RX | 2m Yagi antenna, cavity BPF, masthead LNA, coax loss pad, MMIC gain block, SAW BPF, 16-bit RF ADC |
| **Superheterodyne 433 MHz Receiver** | 433.92 MHz RX | Antenna, SAW BPF, LNA, double-balanced mixer + 423.22 MHz LO, 10.7 MHz crystal BPF, IF VGA/AGC, IF ADC |
| **433 MHz TX Exciter & PA Chain** | 433.92 MHz TX | 14-bit RF DAC, anti-alias LPF, IF buffer amp, single-balanced upconverter + 455.32 MHz LO, harmonic BPF, driver amp, PA, directional coupler, SPDT switch |
| **145 MHz Dual-Band SDR with Diplexer & DDC** | 145.5 MHz SDR | Whip antenna, VHF/UHF diplexer, 50 MHz HPF, FM broadcast notch trap, 1:1 RF balun, LNA, 16-bit RF ADC, FPGA DDC/decimator |
| **1.3 GHz Multiplier & Splitter Test Bench** | 1296 MHz Test | 648 MHz CW generator, MMIC gain block, 3 dB pad, $\times 2$ frequency doubler, interdigital BPF, 2-way splitter, wideband RF ADC |
| **915 MHz Y-Factor Noise Figure Bench** | 915 MHz Test | Calibrated ENR noise source, SPDT DUT switch, preselector BPF, DUT LNA, double-balanced mixer + 845 MHz LO, 70 MHz IF amp, IF ADC |

---

## Project Structure

```text
.
├── docs/
│   ├── screenshot-light.png            # Light theme UI capture
│   └── screenshot-dark.png             # Dark theme UI capture
├── src/
│   ├── components/
│   │   ├── CascadeChart.tsx            # Multi-series SVG cascade profile plotter
│   │   ├── ComponentToolbox.tsx        # Collapsible searchable IEEE RF component palette
│   │   ├── FloatingInstrumentWindow.tsx# Multi-window Scope & SA (Compact & Normal modes)
│   │   ├── IeeeSymbols.tsx             # 29 standardized viewBox SVG IEEE/RF symbols
│   │   ├── Modals.tsx                  # System config, diagnostics & equations reference modals
│   │   ├── RightInspector.tsx          # Properties editor, Cascade Plot & Stage Table tabs
│   │   ├── SchematicCanvas.tsx         # Zoom/pan canvas, wire routing & coax probe overlay
│   │   ├── StatusBar.tsx               # Bottom CAD status strip (stages, BW, Pin, grid, Z0)
│   │   ├── ToolRibbon.tsx              # CAD actions ribbon + live 5-metric KPI pills
│   │   └── TopMenuBar.tsx              # File/Edit/View/Simulate/Tools/Presets/Help + theme switch
│   ├── data/
│   │   ├── componentCatalog.ts         # Default RF parameters for all 29 schematic blocks
│   │   └── presets.ts                  # 7 validated RX, TX & test-bench presets (all 29 symbols)
│   ├── engine/
│   │   ├── cascadeMath.ts              # Graph topology validator + Friis/IIP3/P1dB/SFDR engine
│   │   └── instrumentPhysics.ts        # Deterministic time-domain Scope & RBW Spectrum solver
│   ├── types/
│   │   └── rf.ts                       # Core domain interfaces (RFBlock, RFConnection, Probes)
│   ├── utils/
│   │   └── pdfReport.ts                # Vector A4 landscape engineering PDF report generator
│   ├── App.tsx                         # Workspace state, undo/redo history & multi-window manager
│   ├── index.css                       # Tailwind v4 entry & light/dark CSS grid variables
│   └── main.tsx                        # React 19 root mount
├── .gitignore                          # Git ignore rules (excludes dist, public/assets/aistudio/)
├── index.html                          # Entry HTML & OpenGraph metadata
├── metadata.json                       # App manifest
├── package.json                        # Scripts & dependencies
├── tsconfig.json                       # TypeScript configuration
└── vite.config.ts                      # Vite + React + Tailwind v4 build config
```

---

## App System Architecture

The application executes as a **100% client-side, deterministic reactive CAD pipeline** with zero backend dependencies:

```mermaid
flowchart LR
    UI["CAD Workspace State<br/>(App.tsx: Blocks, Wires, Config, History)"]
    TOPO["Topology & DRC Validator<br/>(validateAndResolveTopology)"]
    MATH["RF Cascade Physics Engine<br/>(Friis NF, IIP3, P1dB, SNR, SFDR)"]
    INST["Virtual Instrument Solver<br/>(Scope Vpp/Vrms/OP1dB + SA DANL/RBW/IMD3)"]
    CANVAS["SchematicCanvas + Coax Overlay<br/>(IEEE SVG Symbols, Wires, BNC Probes)"]
    WIN["FloatingInstrumentWindow<br/>(Compact / Normal Multi-Channel View)"]
    INSP["RightInspector & ToolRibbon<br/>(Properties, Cascade Plot, Stage Table)"]
    PDF["Vector PDF Generator<br/>(pdfReport.ts via jsPDF)"]

    UI --> TOPO --> MATH
    MATH --> CANVAS
    MATH --> INSP
    MATH --> INST --> WIN
    UI --> WIN
    WIN --> CANVAS
    MATH --> PDF
    WIN --> PDF
```

1. **Graph Topology & Validation Layer (`cascadeMath.ts`)**: Resolves directed signal flow from `SOURCE` $\to$ `OUT/IN` edges and pairs `LO_OUT` $\to$ `LO` mixer injections while flagging loops, port/domain violations, disconnected nodes, and passband mismatches.
2. **Deterministic RF Solver (`cascadeMath.ts` & `instrumentPhysics.ts`)**: Evaluates stage power, cumulative Friis noise factor, cascaded distortion ($1/\text{IIP3}_{\text{total}}$, $1/\text{P1dB}_{\text{total}}$), and upconverter/downconverter mixer image frequencies. For virtual test instruments, `computeScopeTrace` computes full-cycle carrier $V_{\text{rms}}$ / $V_{\text{pp}}$ consistent with $P_{\text{out}}$ and $Z_0$ (with true $\text{OP1dB} = \text{IP1dB} + G - 1\text{ dB}$ `tanh` saturation and reference-bandwidth thermal noise matched to stage SNR), while `computeSpectrumTrace` models true Gaussian RBW selectivity, $kT\cdot\text{RBW} + \text{NF} + G$ DANL, continuous 2nd-order Butterworth filter noise skirts, and $\text{IMD3} = 3P_{\text{out}} - 2\cdot\text{OIP3}$ spurs strictly above DANL.
3. **Synchronized CAD Views & Export**: `SchematicCanvas` projects block coordinates through zoom/pan transforms alongside a screen-space SVG coax probe cable overlay anchored dynamically to floating `Oscilloscope` / `Spectrum Analyzer` windows, while `pdfReport.ts` renders identical live cascade and probe snapshots into a multi-page vector PDF.

---

## Tech Stack

| Layer | Technology | Version | Role |
| :--- | :--- | :--- | :--- |
| **UI Framework** | React | `^19.0.1` | Component architecture & reactive CAD state |
| **Language** | TypeScript | `^7.0.2` | Strict static typing for RF graphs & physics models |
| **Build Tool** | Vite | `^8.3.0` | Fast ESM dev server (`:3000`) & production bundler |
| **Styling** | Tailwind CSS + `@tailwindcss/vite` | `^4.3.3` | Utility-first dual Light/Dark CAD design system |
| **Iconography** | Lucide React + Custom IEEE SVG | `^0.546.0` | CAD ribbon controls & 29 IEEE RF schematic symbols |
| **PDF Engine** | jsPDF | `^4.2.1` | Client-side vector A4 landscape engineering reports |

---

## How to Build

### Prerequisites

- **Node.js** `>= 20.x` (LTS recommended)
- **npm** `>= 10.x`

### Local Development & Verification

```bash
# 1. Install dependencies
npm install

# 2. Start development server on http://localhost:3000
npm run dev

# 3. Type-check the codebase (tsc --noEmit)
npm run lint

# 4. Build optimized production bundle into dist/
npm run build

# 5. Preview the production build locally
npm run preview
```

---

## How to Deploy

Because the analyzer runs entirely in the browser with no required backend runtime or API keys, `npm run build` produces a self-contained static bundle in `dist/` that can be deployed anywhere:

### Option 1 — Static Hosting (Vercel / Netlify / Cloudflare Pages / GitHub Pages)

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Node version:** `20`

```bash
# Example: Deploy directly with Vercel CLI
npm run build
npx vercel --prod
```

### Option 2 — Self-Hosted Nginx / Container Static Serving

Serve the generated `dist/` directory with standard SPA fallback routing (`try_files $uri $uri/ /index.html;`) over HTTPS:

```nginx
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```
