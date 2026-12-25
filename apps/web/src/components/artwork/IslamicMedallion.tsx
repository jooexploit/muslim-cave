'use client';

import React, { useId } from 'react';

export type MedallionPalette =
  | 'emerald'
  | 'gold'
  | 'sapphire'
  | 'ruby'
  | 'bronze'
  | 'amethyst';

export type MedallionVariant = 'star' | 'acoustic' | 'composite';

export interface IslamicMedallionProps {
  title?: string;
  arabicTitle?: string;
  number?: number | string;
  subtitle?: string;
  palette?: MedallionPalette;
  variant?: MedallionVariant;
  aspectRatio?: 'square' | 'wide';
  size?: number | string;
  className?: string;
  showEqualizer?: boolean;
}

const PALETTES: Record<
  MedallionPalette,
  {
    primary: string;
    secondary: string;
    deep: string;
    darkSurface: string;
    bgRadialStart: string;
    bgRadialEnd: string;
    textAccent: string;
  }
> = {
  emerald: {
    primary: '#1ed760',
    secondary: '#10b981',
    deep: '#064e3b',
    darkSurface: '#041f17',
    bgRadialStart: '#0a261c',
    bgRadialEnd: '#020906',
    textAccent: '#a7f3d0',
  },
  gold: {
    primary: '#f59e0b',
    secondary: '#eab308',
    deep: '#b45309',
    darkSurface: '#2b1a03',
    bgRadialStart: '#2d1c04',
    bgRadialEnd: '#0a0601',
    textAccent: '#fef08a',
  },
  sapphire: {
    primary: '#3b82f6',
    secondary: '#60a5fa',
    deep: '#1d4ed8',
    darkSurface: '#0f1d3b',
    bgRadialStart: '#142852',
    bgRadialEnd: '#030712',
    textAccent: '#bfdbfe',
  },
  ruby: {
    primary: '#ef4444',
    secondary: '#f87171',
    deep: '#b91c1c',
    darkSurface: '#2c080d',
    bgRadialStart: '#330a10',
    bgRadialEnd: '#0a0103',
    textAccent: '#fecdd3',
  },
  bronze: {
    primary: '#d97706',
    secondary: '#ea580c',
    deep: '#9a3412',
    darkSurface: '#2b0f04',
    bgRadialStart: '#301306',
    bgRadialEnd: '#0b0401',
    textAccent: '#fed7aa',
  },
  amethyst: {
    primary: '#a855f7',
    secondary: '#c084fc',
    deep: '#7c3aed',
    darkSurface: '#200b3b',
    bgRadialStart: '#280d4a',
    bgRadialEnd: '#080210',
    textAccent: '#f3e8ff',
  },
};

/**
 * Procedural Fallback Component: IslamicMedallion
 * Generates responsive SVG artwork combining the 8-pointed Rub-el-Hizb star,
 * concentric acoustic audio waves, and illuminated Arabic typography or numbers.
 */
export function IslamicMedallion({
  title,
  arabicTitle,
  number,
  subtitle,
  palette = 'emerald',
  variant = 'composite',
  aspectRatio = 'square',
  size,
  className = '',
  showEqualizer = true,
}: IslamicMedallionProps) {
  const rawId = useId();
  const id = rawId.replace(/:/g, '');
  const colors = PALETTES[palette] || PALETTES.emerald;

  const isWide = aspectRatio === 'wide';
  const width = isWide ? 710 : 400;
  const height = 400;
  const cx = width / 2;
  const cy = height / 2;

  // Format number if provided (e.g., "001" or Surah/Episode)
  const formattedNumber =
    number !== undefined && number !== null
      ? typeof number === 'number'
        ? String(number).padStart(3, '0')
        : String(number)
      : null;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${width} ${height}`}
      width={size ?? '100%'}
      height={size ?? '100%'}
      className={`select-none overflow-hidden ${className}`}
      aria-label={title || arabicTitle || 'Islamic Audio Medallion'}
      role="img"
    >
      <defs>
        {/* Background Radial Gradient */}
        <radialGradient
          id={`bg-grad-${id}`}
          cx="50%"
          cy="50%"
          r="70%"
        >
          <stop offset="0%" stopColor={colors.bgRadialStart} />
          <stop offset="50%" stopColor={colors.darkSurface} />
          <stop offset="100%" stopColor={colors.bgRadialEnd} />
        </radialGradient>

        {/* Primary Metallic Gradient */}
        <linearGradient
          id={`primary-grad-${id}`}
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <stop offset="0%" stopColor={colors.textAccent} />
          <stop offset="30%" stopColor={colors.primary} />
          <stop offset="70%" stopColor={colors.secondary} />
          <stop offset="100%" stopColor={colors.deep} />
        </linearGradient>

        {/* Soft Aura Glow Filter */}
        <filter
          id={`glow-filter-${id}`}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
        >
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        {/* Drop Shadow Filter */}
        <filter
          id={`drop-shadow-${id}`}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
        >
          <feDropShadow
            dx="0"
            dy="6"
            stdDeviation="8"
            floodColor="#000000"
            floodOpacity="0.8"
          />
        </filter>
      </defs>

      {/* Background Base */}
      <rect width={width} height={height} fill={`url(#bg-grad-${id})`} />

      {/* Subtle Geometric Backdrop Rays & Circles */}
      <g stroke={colors.primary} strokeOpacity="0.08" strokeWidth="1" fill="none">
        <circle cx={cx} cy={cy} r={170} />
        <circle cx={cx} cy={cy} r={140} strokeDasharray="4 6" />
        <circle cx={cx} cy={cy} r={110} />
        <line x1={cx - 180} y1={cy} x2={cx + 180} y2={cy} />
        <line x1={cx} y1={cy - 180} x2={cx} y2={cy + 180} />
        <line x1={cx - 127} y1={cy - 127} x2={cx + 127} y2={cy + 127} />
        <line x1={cx - 127} y1={cy + 127} x2={cx + 127} y2={cy - 127} />
      </g>

      {/* Concentric Acoustic Wave Rings */}
      {(variant === 'acoustic' || variant === 'composite') && (
        <g stroke={`url(#primary-grad-${id})`} fill="none" opacity="0.35">
          <circle
            cx={cx}
            cy={cy}
            r={158}
            strokeWidth="1.2"
            strokeDasharray="2 8"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r={132} strokeWidth="1" strokeDasharray="6 6" />
          <circle cx={cx} cy={cy} r={105} strokeWidth="1.2" />
        </g>
      )}

      {/* 8-Pointed Rub-el-Hizb Star Medallion */}
      {(variant === 'star' || variant === 'composite') && (
        <g filter={`url(#drop-shadow-${id})`}>
          {/* Square 1 */}
          <rect
            x={cx - 75}
            y={cy - 75}
            width={150}
            height={150}
            rx={14}
            fill={colors.darkSurface}
            stroke={`url(#primary-grad-${id})`}
            strokeWidth="2.2"
          />
          {/* Square 2 (Rotated 45 degrees around center) */}
          <rect
            x={cx - 75}
            y={cy - 75}
            width={150}
            height={150}
            rx={14}
            fill={colors.darkSurface}
            stroke={`url(#primary-grad-${id})`}
            strokeWidth="2.2"
            transform={`rotate(45 ${cx} ${cy})`}
            opacity="0.95"
          />

          {/* Inner Rosette Discs */}
          <circle
            cx={cx}
            cy={cy}
            r={82}
            fill={colors.bgRadialEnd}
            stroke={`url(#primary-grad-${id})`}
            strokeWidth="1.6"
          />
          <circle
            cx={cx}
            cy={cy}
            r={74}
            fill="none"
            stroke={colors.primary}
            strokeWidth="0.8"
            strokeOpacity="0.4"
            strokeDasharray="4 3"
          />
        </g>
      )}

      {/* Central Content: Arabic Title, Number, or Quranic Glyphs */}
      <g textAnchor="middle">
        {formattedNumber && (
          <text
            x={cx}
            y={arabicTitle ? cy - 24 : cy - 10}
            fontFamily="'Inter', -apple-system, sans-serif"
            fontSize="12"
            fontWeight="800"
            fill={colors.textAccent}
            letterSpacing="2.5"
          >
            {formattedNumber}
          </text>
        )}

        {arabicTitle ? (
          <text
            x={cx}
            y={formattedNumber ? cy + 12 : cy + 6}
            fontFamily="'Amiri', 'Traditional Arabic', serif"
            fontSize={arabicTitle.length > 15 ? '20' : '26'}
            fontWeight="bold"
            fill="#ffffff"
            filter={`url(#glow-filter-${id})`}
          >
            {arabicTitle}
          </text>
        ) : (
          /* Default Sacred Rub-el-Hizb Calligraphic Symbol ۞ */
          <text
            x={cx}
            y={formattedNumber ? cy + 16 : cy + 14}
            fontFamily="'Amiri', 'Traditional Arabic', serif"
            fontSize="44"
            fontWeight="bold"
            fill={`url(#primary-grad-${id})`}
            filter={`url(#glow-filter-${id})`}
          >
            ۞
          </text>
        )}

        {title && (
          <text
            x={cx}
            y={cy + 38}
            fontFamily="'Inter', -apple-system, sans-serif"
            fontSize="9.5"
            fontWeight="800"
            fill={colors.textAccent}
            letterSpacing="1.5"
          >
            {title.length > 24 ? `${title.slice(0, 22)}...` : title.toUpperCase()}
          </text>
        )}

        {subtitle && (
          <text
            x={cx}
            y={height - 24}
            fontFamily="'Inter', -apple-system, sans-serif"
            fontSize="9"
            fontWeight="600"
            fill="#9ca3af"
            letterSpacing="1"
          >
            {subtitle}
          </text>
        )}
      </g>

      {/* Bottom Equalizer Bars (Acoustic Sanctuary) */}
      {showEqualizer && (
        <g
          transform={`translate(${cx}, ${height - 50})`}
          fill={`url(#primary-grad-${id})`}
          opacity="0.8"
        >
          <rect x="-24" y="-4" width="2" height="8" rx="1" />
          <rect x="-18" y="-8" width="2" height="16" rx="1" />
          <rect x="-12" y="-12" width="2" height="24" rx="1" />
          <rect x="-6" y="-6" width="2" height="12" rx="1" />
          <rect x="0" y="-14" width="2" height="28" rx="1" />
          <rect x="6" y="-9" width="2" height="18" rx="1" />
          <rect x="12" y="-13" width="2" height="26" rx="1" />
          <rect x="18" y="-7" width="2" height="14" rx="1" />
          <rect x="24" y="-3" width="2" height="6" rx="1" />
        </g>
      )}

      {/* Outer Subtle Frame */}
      <rect
        x="12"
        y="12"
        width={width - 24}
        height={height - 24}
        rx="16"
        fill="none"
        stroke={`url(#primary-grad-${id})`}
        strokeWidth="1"
        strokeOpacity="0.25"
      />
    </svg>
  );
}
