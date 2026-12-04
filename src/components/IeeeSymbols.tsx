import React from 'react';
import { SymbolKey } from '../types/rf';

interface IeeeSymbolProps {
  symbolKey: SymbolKey;
  className?: string;
  strokeWidth?: number;
}

/**
 * Authentic IEEE / RF Schematic Symbols on viewBox="0 0 84 48".
 * Standardized port terminal coordinates:
 *  - Left IN:     (0, 24)
 *  - Right OUT:   (84, 24)  [Exception: Antenna OUT is at bottom mast tip (42, 48)]
 *  - Mixer LO:    (42, 48)
 *  - LO Synth:    (42, 0)
 */
export const IeeeSymbol: React.FC<IeeeSymbolProps> = ({
  symbolKey,
  className = 'w-[112px] h-[64px] text-slate-800 dark:text-[#F1F5F9]',
  strokeWidth = 1.5,
}) => {
  const stroke = 'currentColor';
  const sw = strokeWidth;

  switch (symbolKey) {
    case 'antenna':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE inverted-triangle antenna: feed exits strictly from bottom mast tip (42, 48) */}
          <path
            d="M27 6H57L42 25L27 6Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <line
            x1="42"
            y1="6"
            x2="42"
            y2="48"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
        </svg>
      );

    case 'cw_source':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <circle cx="42" cy="24" r="15" stroke={stroke} strokeWidth={sw} />
          <path
            d="M32 24C34.8 17 39.2 17 42 24C44.8 31 49.2 31 52 24"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <line x1="57" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'noise_source':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <circle cx="42" cy="24" r="15" stroke={stroke} strokeWidth={sw} />
          <path
            d="M31 25L34.5 16L37.5 30L41 18L44.5 31L47.5 17L50.5 26L53 22"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="57" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'lo_synth':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <circle cx="42" cy="28" r="15" stroke={stroke} strokeWidth={sw} />
          <path
            d="M32 28C34.8 21 39.2 21 42 28C44.8 35 49.2 35 52 28"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          {/* Upward LO output lead directly to (42, 0) */}
          <line x1="42" y1="0" x2="42" y2="13" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'bpf':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE 3-wave Band-Pass Filter (low & high bands struck out) */}
          <rect
            x="18"
            y="6"
            width="48"
            height="36"
            rx="2"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M25 14C29.5 10 35 10 42 14C49 18 54.5 18 59 14"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 24C29.5 20 35 20 42 24C49 28 54.5 28 59 24"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 34C29.5 30 35 30 42 34C49 38 54.5 38 59 34"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <line x1="38" y1="18" x2="46" y2="10" stroke={stroke} strokeWidth={sw} />
          <line x1="38" y1="38" x2="46" y2="30" stroke={stroke} strokeWidth={sw} />
          <line x1="0" y1="24" x2="18" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="66" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'lpf':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE/IEC 3-wave Low-Pass Filter (top/high & mid bands struck out, bottom low band passes) */}
          <rect
            x="18"
            y="6"
            width="48"
            height="36"
            rx="2"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M25 14C29.5 10 35 10 42 14C49 18 54.5 18 59 14"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 24C29.5 20 35 20 42 24C49 28 54.5 28 59 24"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 34C29.5 30 35 30 42 34C49 38 54.5 38 59 34"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <line x1="38" y1="18" x2="46" y2="10" stroke={stroke} strokeWidth={sw} />
          <line x1="38" y1="28" x2="46" y2="20" stroke={stroke} strokeWidth={sw} />
          <line x1="0" y1="24" x2="18" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="66" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'hpf':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE/IEC 3-wave High-Pass Filter (mid & bottom/low bands struck out, top high band passes) */}
          <rect
            x="18"
            y="6"
            width="48"
            height="36"
            rx="2"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M25 14C29.5 10 35 10 42 14C49 18 54.5 18 59 14"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 24C29.5 20 35 20 42 24C49 28 54.5 28 59 24"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 34C29.5 30 35 30 42 34C49 38 54.5 38 59 34"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <line x1="38" y1="28" x2="46" y2="20" stroke={stroke} strokeWidth={sw} />
          <line x1="38" y1="38" x2="46" y2="30" stroke={stroke} strokeWidth={sw} />
          <line x1="0" y1="24" x2="18" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="66" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'notch':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE 3-wave Band-Stop / Notch Filter (center band struck out) */}
          <rect
            x="18"
            y="6"
            width="48"
            height="36"
            rx="2"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M25 14C29.5 10 35 10 42 14C49 18 54.5 18 59 14"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 24C29.5 20 35 20 42 24C49 28 54.5 28 59 24"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <path
            d="M25 34C29.5 30 35 30 42 34C49 38 54.5 38 59 34"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <line x1="38" y1="28" x2="46" y2="20" stroke={stroke} strokeWidth={sw} />
          <line x1="0" y1="24" x2="18" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="66" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'diplexer':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* RF Diplexer: Common port splits into two distinct bandpass/LPF-HPF filter paths */}
          <rect
            x="18"
            y="6"
            width="48"
            height="36"
            rx="2"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M0 24H25L32 15H36M25 24L32 33H36"
            stroke={stroke}
            strokeWidth={1.25}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="36" y="10" width="15" height="10" rx="1" stroke={stroke} strokeWidth={1.15} />
          <rect x="36" y="28" width="15" height="10" rx="1" stroke={stroke} strokeWidth={1.15} />
          <path
            d="M51 15H57L62 24H84"
            stroke={stroke}
            strokeWidth={1.25}
            strokeLinecap="round"
          />
          {/* Second band terminated / auxiliary port stub */}
          <path
            d="M51 33H59"
            stroke={stroke}
            strokeWidth={1.25}
            strokeLinecap="round"
          />
          <circle cx="60.5" cy="33" r="1.5" stroke={stroke} strokeWidth={1.1} />
        </svg>
      );

    case 'lna':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <path
            d="M20 7L64 24L20 41V7Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="20" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="64" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <text
            x="24.5"
            y="27"
            fill="currentColor"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            LNA
          </text>
        </svg>
      );

    case 'gain_block':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Standard IEEE RF Gain Block Amplifier */}
          <path
            d="M20 7L64 24L20 41V7Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="20" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="64" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <text
            x="26"
            y="27.5"
            fill="currentColor"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            +G
          </text>
        </svg>
      );

    case 'driver_amp':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <path
            d="M20 7L64 24L20 41V7Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="20" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="64" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <text
            x="24.5"
            y="27"
            fill="currentColor"
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            DRV
          </text>
        </svg>
      );

    case 'power_amp':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <path
            d="M20 6L65 24L20 42V6Z"
            stroke={stroke}
            strokeWidth={sw + 0.35}
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="20" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="65" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <text
            x="25.5"
            y="27.5"
            fill="currentColor"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            PA
          </text>
        </svg>
      );

    case 'vga':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE Variable Gain Amplifier (triangle + diagonal arrow) */}
          <path
            d="M20 7L64 24L20 41V7Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <line x1="16" y1="40" x2="58" y2="8" stroke={stroke} strokeWidth={sw} />
          <path
            d="M51 8H58V15"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="20" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="64" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'if_amp':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <path
            d="M20 7L64 24L20 41V7Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="20" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="64" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'mixer_single':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <circle cx="42" cy="24" r="15.5" stroke={stroke} strokeWidth={sw} />
          <line x1="31" y1="13" x2="53" y2="35" stroke={stroke} strokeWidth={sw} />
          <line x1="53" y1="13" x2="31" y2="35" stroke={stroke} strokeWidth={sw} />
          <line x1="0" y1="24" x2="26.5" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="57.5" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="42" y1="39.5" x2="42" y2="48" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'mixer_double':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic RF Double-Balanced Diode-Ring Mixer (circle + X + balanced diode ring) */}
          <circle cx="42" cy="24" r="15.5" stroke={stroke} strokeWidth={sw} />
          <line x1="31" y1="13" x2="53" y2="35" stroke={stroke} strokeWidth={sw} />
          <line x1="53" y1="13" x2="31" y2="35" stroke={stroke} strokeWidth={sw} />
          <path
            d="M42 13L53 24L42 35L31 24Z"
            stroke={stroke}
            strokeWidth={1.05}
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="26.5" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="57.5" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="42" y1="39.5" x2="42" y2="48" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'mixer_iq':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* IEEE Mixer circle-X with I/Q quadrature badge */}
          <circle cx="42" cy="24" r="15.5" stroke={stroke} strokeWidth={sw} />
          <line x1="31" y1="13" x2="53" y2="35" stroke={stroke} strokeWidth={sw} />
          <line x1="53" y1="13" x2="31" y2="35" stroke={stroke} strokeWidth={sw} />
          <line x1="0" y1="24" x2="26.5" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="57.5" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="42" y1="39.5" x2="42" y2="48" stroke={stroke} strokeWidth={sw} />
          <text
            x="61"
            y="16"
            fill="currentColor"
            fontSize="7.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            IQ
          </text>
        </svg>
      );

    case 'multiplier':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <rect
            x="22"
            y="8"
            width="40"
            height="32"
            rx="2"
            stroke={stroke}
            strokeWidth={sw}
          />
          <text
            x="42"
            y="29"
            textAnchor="middle"
            fill="currentColor"
            fontSize="14"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            ×N
          </text>
          <line x1="0" y1="24" x2="22" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="62" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'atten_fixed':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE Attenuator / resistive pad inside standard RF block or resistor line */}
          <path
            d="M0 24H16L20 15L27 33L34 15L41 33L48 15L55 33L62 15L66 24H84"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'atten_step':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Classic IEEE Variable / Step Attenuator */}
          <path
            d="M0 24H16L20 15L27 33L34 15L41 33L48 15L55 33L62 15L66 24H84"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="22" y1="40" x2="60" y2="8" stroke={stroke} strokeWidth={sw} />
          <path
            d="M53 8H60V15"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'rf_switch':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Authentic SPDT RF Switch: Common IN -> active throw 1 -> OUT; throw 2 cleanly open/terminated */}
          <line x1="0" y1="24" x2="23" y2="24" stroke={stroke} strokeWidth={sw} />
          <circle cx="26" cy="24" r="3" stroke={stroke} strokeWidth={sw} />
          <line x1="28.5" y1="22.5" x2="53" y2="14" stroke={stroke} strokeWidth={sw} />
          <circle cx="56" cy="14" r="3" stroke={stroke} strokeWidth={sw} />
          <circle cx="56" cy="34" r="3" stroke={stroke} strokeWidth={sw} />
          <path
            d="M59 14H68V24H84"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="59" y1="34" x2="68" y2="34" stroke={stroke} strokeWidth={sw} />
          <rect x="68" y="31" width="6" height="6" stroke={stroke} strokeWidth={1.1} />
        </svg>
      );

    case 'splitter':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Authentic RF 2-Way Power Splitter: IN forks into thru OUT & secondary 50-ohm port */}
          <line x1="0" y1="24" x2="26" y2="24" stroke={stroke} strokeWidth={sw} />
          <path
            d="M26 24L42 13H62V24H84"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M26 24L42 35H58"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Isolation resistor / 2nd port terminal */}
          <line
            x1="46"
            y1="13"
            x2="46"
            y2="35"
            stroke={stroke}
            strokeWidth={1.1}
            strokeDasharray="2 2"
          />
          <circle cx="61" cy="35" r="2.5" stroke={stroke} strokeWidth={1.25} />
        </svg>
      );

    case 'coupler':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Authentic IEEE Directional Coupler: Straight thru-line at y=24 with coupled parallel line */}
          <line x1="0" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="22" y1="34" x2="62" y2="34" stroke={stroke} strokeWidth={sw} />
          <path
            d="M32 24L42 34M52 24L42 34"
            stroke={stroke}
            strokeWidth={1.15}
          />
          <circle cx="20" cy="34" r="2" stroke={stroke} strokeWidth={1.15} />
          <rect x="62" y="31" width="6" height="6" stroke={stroke} strokeWidth={1.1} />
        </svg>
      );

    case 'balun':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          {/* Authentic RF Transformer / Balun with primary & secondary windings + magnetic core */}
          <line x1="0" y1="24" x2="18" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="18" y1="24" x2="18" y2="11" stroke={stroke} strokeWidth={sw} />
          <line x1="18" y1="11" x2="26" y2="11" stroke={stroke} strokeWidth={sw} />
          <path
            d="M26 11C32 11 32 19.5 26 19.5C32 19.5 32 28 26 28C32 28 32 36.5 26 36.5"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          {/* Primary ground return */}
          <line x1="26" y1="36.5" x2="18" y2="36.5" stroke={stroke} strokeWidth={sw} />
          <line x1="18" y1="36.5" x2="18" y2="41" stroke={stroke} strokeWidth={sw} />
          <line x1="14" y1="41" x2="22" y2="41" stroke={stroke} strokeWidth={sw} />

          {/* Dual magnetic core bars */}
          <line x1="39" y1="9" x2="39" y2="39" stroke={stroke} strokeWidth={sw} />
          <line x1="45" y1="9" x2="45" y2="39" stroke={stroke} strokeWidth={sw} />

          {/* Secondary winding */}
          <path
            d="M58 11C52 11 52 19.5 58 19.5C52 19.5 52 28 58 28C52 28 52 36.5 58 36.5"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
          />
          <line x1="58" y1="11" x2="66" y2="11" stroke={stroke} strokeWidth={sw} />
          <line x1="66" y1="11" x2="66" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="66" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="58" y1="36.5" x2="66" y2="36.5" stroke={stroke} strokeWidth={sw} />
          <line x1="66" y1="36.5" x2="66" y2="41" stroke={stroke} strokeWidth={sw} />
          <line x1="62" y1="41" x2="70" y2="41" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'adc_rf':
    case 'adc_audio':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <path
            d="M27 8H68V40H27L13 24L27 8Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <text
            x="32"
            y="28.5"
            fill="currentColor"
            fontSize="12"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            ADC
          </text>
          <line x1="0" y1="24" x2="13" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="68" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'dac_rf':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <path
            d="M16 8H57L71 24L57 40H16V8Z"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <text
            x="24"
            y="28.5"
            fill="currentColor"
            fontSize="12"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            DAC
          </text>
          <line x1="0" y1="24" x2="16" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="71" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );

    case 'ddc':
      return (
        <svg viewBox="0 0 84 48" fill="none" className={className}>
          <rect
            x="20"
            y="8"
            width="44"
            height="32"
            rx="2"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d="M42 15V32M34 25L42 33L50 25"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="0" y1="24" x2="20" y2="24" stroke={stroke} strokeWidth={sw} />
          <line x1="64" y1="24" x2="84" y2="24" stroke={stroke} strokeWidth={sw} />
        </svg>
      );
  }
};
