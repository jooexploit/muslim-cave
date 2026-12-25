'use client';

import React from 'react';

export interface AudioEqualizerProps {
  /**
   * Predefined size presets:
   * - 'xs': 12x12px (h-3 w-3)
   * - 'sm': 14x14px (h-3.5 w-3.5)
   * - 'md': 16x16px (h-4 w-4)
   * - 'lg': 20x20px (h-5 w-5)
   */
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /**
   * Tailwind background color class for the bars.
   * Defaults to 'bg-brand-green'. Can be 'bg-black', 'bg-white', etc.
   */
  barColorClass?: string;
  /**
   * Whether the audio is currently playing. If false, renders resting static bars.
   */
  isPlaying?: boolean;
  className?: string;
  ariaLabel?: string;
}

const sizeContainerMap = {
  xs: 'h-3 w-3 gap-[1.5px]',
  sm: 'h-3.5 w-3.5 gap-[2px]',
  md: 'h-4 w-4 gap-[2px]',
  lg: 'h-5 w-5 gap-[2.5px]',
};

const barWidthMap = {
  xs: 'w-[2px] rounded-[0.5px]',
  sm: 'w-[2.5px] rounded-[0.5px]',
  md: 'w-1 rounded-[0.5px]',
  lg: 'w-[4.5px] rounded-[1px]',
};

/**
 * AudioEqualizer
 * GPU-composited 3-bar audio equalizer using transform: scaleY(...) with transform-origin: bottom.
 * Strictly avoids layout/reflow shifts by keeping height 100% and animating scaleY on compositor.
 * Automatically respects @media (prefers-reduced-motion: reduce) by rendering static bar levels.
 */
export function AudioEqualizer({
  size = 'sm',
  barColorClass = 'bg-brand-green',
  isPlaying = true,
  className = '',
  ariaLabel = 'Audio playing equalizer',
}: AudioEqualizerProps) {
  const containerSize = sizeContainerMap[size] || sizeContainerMap.sm;
  const barWidth = barWidthMap[size] || barWidthMap.sm;

  return (
    <span
      className={`inline-flex items-end ${containerSize} ${className}`}
      aria-label={ariaLabel}
      role="presentation"
    >
      <span
        className={`h-full ${barWidth} ${barColorClass} mc-equalizer-bar ${
          isPlaying ? 'mc-equalizer-bar-1' : ''
        }`}
        style={!isPlaying ? { transform: 'scaleY(0.35)' } : undefined}
      />
      <span
        className={`h-full ${barWidth} ${barColorClass} mc-equalizer-bar ${
          isPlaying ? 'mc-equalizer-bar-2' : ''
        }`}
        style={!isPlaying ? { transform: 'scaleY(0.7)' } : undefined}
      />
      <span
        className={`h-full ${barWidth} ${barColorClass} mc-equalizer-bar ${
          isPlaying ? 'mc-equalizer-bar-3' : ''
        }`}
        style={!isPlaying ? { transform: 'scaleY(0.45)' } : undefined}
      />
    </span>
  );
}
