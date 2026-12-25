'use client';

import React from 'react';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
  className?: string;
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  isLoading = false,
  className = '',
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const hasPrevious = currentPage > 1;
  const hasNext = currentPage < totalPages;

  const handlePrevious = () => {
    if (hasPrevious && !isLoading) {
      onPageChange(currentPage - 1);
    }
  };

  const handleNext = () => {
    if (hasNext && !isLoading) {
      onPageChange(currentPage + 1);
    }
  };

  // Generate numbered pages array for desktop
  const getPageNumbers = (): (number | 'ellipsis')[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, 'ellipsis', totalPages];
    }

    if (currentPage >= totalPages - 3) {
      return [
        1,
        'ellipsis',
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
      ];
    }

    return [
      1,
      'ellipsis',
      currentPage - 1,
      currentPage,
      currentPage + 1,
      'ellipsis',
      totalPages,
    ];
  };

  const pageNumbers = getPageNumbers();

  return (
    <nav
      role="navigation"
      aria-label="Pagination Navigation"
      className={`w-full flex flex-col sm:flex-row items-center justify-between gap-4 py-4 select-none ${className}`}
    >
      {/* 1. Item summary info */}
      <div className="text-xs text-[#a3a3a3] font-mono">
        {totalItems !== undefined ? (
          <span>
            Showing page <strong className="text-white font-sans">{currentPage}</strong> of{' '}
            <strong className="text-white font-sans">{totalPages}</strong>{' '}
            <span className="text-[#737373]">({totalItems.toLocaleString()} total)</span>
          </span>
        ) : (
          <span>
            Page <strong className="text-white font-sans">{currentPage}</strong> of{' '}
            <strong className="text-white font-sans">{totalPages}</strong>
          </span>
        )}
      </div>

      {/* 2. Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Previous Button */}
        <button
          type="button"
          onClick={handlePrevious}
          disabled={!hasPrevious || isLoading}
          aria-label="Go to previous page"
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 h-11 min-w-[44px] rounded-full bg-surface hover:bg-surface-elevated text-xs font-semibold text-white border border-[#2e2e2e] hover:border-[#404040] disabled:opacity-30 disabled:pointer-events-none transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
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
            className="rtl:rotate-180"
            aria-hidden="true"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
          <span className="hidden sm:inline">Previous</span>
        </button>

        {/* Desktop Numbered Page Buttons */}
        <div className="hidden sm:flex items-center gap-1">
          {pageNumbers.map((p, idx) => {
            if (p === 'ellipsis') {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  className="w-9 h-11 flex items-center justify-center text-xs text-[#737373] font-mono"
                  aria-hidden="true"
                >
                  •••
                </span>
              );
            }

            const isCurrent = p === currentPage;
            return (
              <button
                key={`page-${p}`}
                type="button"
                onClick={() => !isLoading && onPageChange(p)}
                disabled={isLoading}
                aria-label={`Page ${p}`}
                aria-current={isCurrent ? 'page' : undefined}
                className={`w-10 h-11 rounded-full text-xs font-bold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green active:scale-95 ${
                  isCurrent
                    ? 'bg-brand-green text-black shadow-md'
                    : 'bg-surface hover:bg-surface-elevated text-[#a3a3a3] hover:text-white border border-[#2e2e2e] hover:border-[#404040]'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>

        {/* Mobile Page Indicator Chip */}
        <div className="sm:hidden px-3.5 h-11 flex items-center justify-center rounded-full bg-surface border border-[#2e2e2e] text-xs font-bold text-white font-mono">
          <span>{currentPage} / {totalPages}</span>
        </div>

        {/* Next Button */}
        <button
          type="button"
          onClick={handleNext}
          disabled={!hasNext || isLoading}
          aria-label="Go to next page"
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 h-11 min-w-[44px] rounded-full bg-surface hover:bg-surface-elevated text-xs font-semibold text-white border border-[#2e2e2e] hover:border-[#404040] disabled:opacity-30 disabled:pointer-events-none transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
        >
          <span className="hidden sm:inline">Next</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="rtl:rotate-180"
            aria-hidden="true"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>
    </nav>
  );
}
