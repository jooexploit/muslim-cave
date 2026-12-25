'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

export interface UseCarouselScrollOptions {
  /**
   * Proportion of container width to scroll on each chevron click.
   * Defaults to 0.75 (75% of visible container width).
   */
  scrollRatio?: number;
  /**
   * Fixed pixel scroll amount (overrides scrollRatio if provided).
   */
  scrollAmountPx?: number;
}

export interface UseCarouselScrollReturn {
  scrollRef: React.RefObject<HTMLDivElement>;
  canScrollLeft: boolean;
  canScrollRight: boolean;
  scrollLeft: () => void;
  scrollRight: () => void;
  scrollToIndex: (index: number) => void;
  scrollToStart: () => void;
  scrollToEnd: () => void;
  checkScroll: () => void;
}

/**
 * useCarouselScroll
 * High-performance hardware-accelerated carousel scroll hook.
 * Manages scroll boundaries (canScrollLeft / canScrollRight), supports RTL layout,
 * observes container resizing and DOM mutations, and respects prefers-reduced-motion.
 */
export function useCarouselScroll(
  options: UseCarouselScrollOptions = {},
): UseCarouselScrollReturn {
  const { scrollRatio = 0.75, scrollAmountPx } = options;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState<boolean>(false);
  const [canScrollRight, setCanScrollRight] = useState<boolean>(false);

  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);

    if (maxScroll <= 2) {
      // Content does not overflow container
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }

    const isRtl =
      typeof window !== 'undefined' &&
      window.getComputedStyle(el).direction === 'rtl';

    if (isRtl) {
      // Modern browsers represent RTL scrollLeft as either 0 to -maxScroll or 0 to maxScroll
      const currentScroll = Math.abs(scrollLeft);
      // In RTL: moving visually left moves towards maxScroll or 0 depending on browser
      setCanScrollLeft(currentScroll < maxScroll - 4);
      setCanScrollRight(currentScroll > 4);
    } else {
      // LTR standard
      setCanScrollLeft(scrollLeft > 4);
      setCanScrollRight(scrollLeft < maxScroll - 4);
    }
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    // Initial check
    checkScroll();

    // Passive scroll listener for zero main-thread jank
    const handleScroll = () => {
      checkScroll();
    };
    el.addEventListener('scroll', handleScroll, { passive: true });

    // ResizeObserver on the container
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        checkScroll();
      });
      resizeObserver.observe(el);
    }

    // MutationObserver on child elements (when new items load or DOM changes)
    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        checkScroll();
      });
      mutationObserver.observe(el, { childList: true, subtree: true });
    }

    // Window resize fallback
    window.addEventListener('resize', checkScroll);

    return () => {
      el.removeEventListener('scroll', handleScroll);
      if (resizeObserver) resizeObserver.disconnect();
      if (mutationObserver) mutationObserver.disconnect();
      window.removeEventListener('resize', checkScroll);
    };
  }, [checkScroll]);

  const getScrollBehavior = (): ScrollBehavior => {
    if (typeof window === 'undefined') return 'smooth';
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    return prefersReducedMotion ? 'auto' : 'smooth';
  };

  const scrollLeft = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    const isRtl = window.getComputedStyle(el).direction === 'rtl';
    const distance =
      scrollAmountPx ?? Math.round(el.clientWidth * scrollRatio);
    const delta = isRtl ? distance : -distance;

    el.scrollBy({
      left: delta,
      behavior: getScrollBehavior(),
    });
  }, [scrollRatio, scrollAmountPx]);

  const scrollRight = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    const isRtl = window.getComputedStyle(el).direction === 'rtl';
    const distance =
      scrollAmountPx ?? Math.round(el.clientWidth * scrollRatio);
    const delta = isRtl ? -distance : distance;

    el.scrollBy({
      left: delta,
      behavior: getScrollBehavior(),
    });
  }, [scrollRatio, scrollAmountPx]);

  const scrollToIndex = useCallback((index: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const children = el.children;
    if (index >= 0 && index < children.length) {
      const child = children[index] as HTMLElement;
      child.scrollIntoView({
        behavior: getScrollBehavior(),
        inline: 'start',
        block: 'nearest',
      });
    }
  }, []);

  const scrollToStart = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isRtl = window.getComputedStyle(el).direction === 'rtl';
    el.scrollTo({
      left: isRtl ? 0 : 0,
      behavior: getScrollBehavior(),
    });
  }, []);

  const scrollToEnd = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isRtl = window.getComputedStyle(el).direction === 'rtl';
    const maxScroll = el.scrollWidth - el.clientWidth;
    el.scrollTo({
      left: isRtl ? -maxScroll : maxScroll,
      behavior: getScrollBehavior(),
    });
  }, []);

  return {
    scrollRef,
    canScrollLeft,
    canScrollRight,
    scrollLeft,
    scrollRight,
    scrollToIndex,
    scrollToStart,
    scrollToEnd,
    checkScroll,
  };
}
