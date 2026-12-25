'use client';

import React from 'react';
import { useCarouselScroll, UseCarouselScrollOptions } from './useCarouselScroll';

export interface CarouselScrollerProps extends UseCarouselScrollOptions {
  children: React.ReactNode;
  /**
   * Accessible label for the carousel region.
   */
  ariaLabel: string;
  /**
   * Optional header title or component.
   */
  title?: React.ReactNode;
  /**
   * Optional header subtitle or metadata.
   */
  subtitle?: React.ReactNode;
  /**
   * Optional action button or link rendered in the header.
   */
  headerAction?: React.ReactNode;
  /**
   * Chevron controls layout style:
   * - 'header': Chevron buttons positioned in the top-right of the header (standard Spotify style).
   * - 'overlay': Chevron buttons floating over left and right edges of the scrolling track.
   * - 'none': No chevron buttons rendered.
   * Defaults to 'header'.
   */
  chevronPlacement?: 'header' | 'overlay' | 'none';
  /**
   * Whether to show edge gradient fade masks indicating overflow.
   * Defaults to true.
   */
  showFadeMasks?: boolean;
  /**
   * Custom CSS classes for the outer wrapper.
   */
  className?: string;
  /**
   * Custom CSS classes for the horizontal scrolling container.
   */
  scrollContainerClassName?: string;
  /**
   * Gap between items. Defaults to 'gap-4'.
   */
  gap?: string;
}

/**
 * CarouselScroller
 * Emil Kowalski-inspired smooth horizontal carousel with:
 * 1. Hardware-accelerated scroll snapping (`snap-x snap-mandatory`, `overscroll-x-contain`).
 * 2. Edge gradient overflow masks indicating scrollable content.
 * 3. Tactile chevron controls with active:scale-[0.97] feedback and disabled boundaries.
 * 4. Keyboard arrow navigation and full reduced-motion compliance.
 */
export function CarouselScroller({
  children,
  ariaLabel,
  title,
  subtitle,
  headerAction,
  chevronPlacement = 'header',
  showFadeMasks = true,
  className = '',
  scrollContainerClassName = '',
  gap = 'gap-4',
  scrollRatio = 0.75,
  scrollAmountPx,
}: CarouselScrollerProps) {
  const {
    scrollRef,
    canScrollLeft,
    canScrollRight,
    scrollLeft,
    scrollRight,
    scrollToStart,
    scrollToEnd,
  } = useCarouselScroll({ scrollRatio, scrollAmountPx });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      scrollLeft();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      scrollRight();
    } else if (e.key === 'Home') {
      e.preventDefault();
      scrollToStart();
    } else if (e.key === 'End') {
      e.preventDefault();
      scrollToEnd();
    }
  };

  const renderChevrons = (variant: 'header' | 'overlay') => {
    if (chevronPlacement !== variant) return null;

    if (variant === 'header') {
      return (
        <div className="flex items-center gap-1.5 flex-shrink-0" aria-label="Carousel navigation">
          <button
            type="button"
            onClick={scrollLeft}
            disabled={!canScrollLeft}
            aria-label="Scroll left"
            className="w-8 h-8 rounded-full bg-surface-elevated hover:bg-surface-hover text-white flex items-center justify-center transition-all duration-150 active:scale-[0.97] mc-button-press border border-border-subtle disabled:opacity-20 disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={scrollRight}
            disabled={!canScrollRight}
            aria-label="Scroll right"
            className="w-8 h-8 rounded-full bg-surface-elevated hover:bg-surface-hover text-white flex items-center justify-center transition-all duration-150 active:scale-[0.97] mc-button-press border border-border-subtle disabled:opacity-20 disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      );
    }

    // Overlay chevrons
    return (
      <>
        {/* Left Overlay Button */}
        <div
          className={`absolute left-1 top-1/2 -translate-y-1/2 z-20 transition-opacity duration-200 ${
            canScrollLeft ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={scrollLeft}
            disabled={!canScrollLeft}
            aria-label="Scroll left"
            className="w-10 h-10 rounded-full bg-[#121212]/90 hover:bg-[#181818] text-white flex items-center justify-center shadow-heavy border border-border-subtle transition-all duration-150 active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        </div>

        {/* Right Overlay Button */}
        <div
          className={`absolute right-1 top-1/2 -translate-y-1/2 z-20 transition-opacity duration-200 ${
            canScrollRight ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={scrollRight}
            disabled={!canScrollRight}
            aria-label="Scroll right"
            className="w-10 h-10 rounded-full bg-[#121212]/90 hover:bg-[#181818] text-white flex items-center justify-center shadow-heavy border border-border-subtle transition-all duration-150 active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      </>
    );
  };

  const hasHeader = Boolean(title || subtitle || headerAction || chevronPlacement === 'header');

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      className={`w-full relative ${className}`}
    >
      {/* Optional Header Section */}
      {hasHeader && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div className="min-w-0 flex-1">
            {title && (
              <div className="text-xl md:text-2xl font-bold tracking-tight text-white leading-snug">
                {title}
              </div>
            )}
            {subtitle && (
              <div className="text-xs md:text-sm text-foreground-secondary mt-1">
                {subtitle}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            {headerAction}
            {renderChevrons('header')}
          </div>
        </div>
      )}

      {/* Scroller Frame */}
      <div className="relative w-full group">
        {/* Left Overflow Edge Gradient Mask */}
        {showFadeMasks && (
          <div
            aria-hidden="true"
            className={`absolute top-0 bottom-0 left-0 w-12 sm:w-16 bg-gradient-to-r from-background-base via-background-base/80 to-transparent pointer-events-none z-10 transition-opacity duration-200 ${
              canScrollLeft ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Right Overflow Edge Gradient Mask */}
        {showFadeMasks && (
          <div
            aria-hidden="true"
            className={`absolute top-0 bottom-0 right-0 w-12 sm:w-16 bg-gradient-to-l from-background-base via-background-base/80 to-transparent pointer-events-none z-10 transition-opacity duration-200 ${
              canScrollRight ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Overlay Navigation Chevrons */}
        {renderChevrons('overlay')}

        {/* Hardware-Accelerated Scroll Track */}
        <div
          ref={scrollRef}
          onKeyDown={handleKeyDown}
          tabIndex={0}
          role="group"
          aria-label={`${ariaLabel} track`}
          className={`flex overflow-x-auto scrollbar-none snap-x snap-mandatory overscroll-x-contain py-2 px-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-brand-green/50 rounded-xl ${gap} ${scrollContainerClassName}`}
          style={{
            WebkitOverflowScrolling: 'touch',
            scrollBehavior: 'smooth',
          }}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
