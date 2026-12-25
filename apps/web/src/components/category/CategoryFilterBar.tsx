'use client';

import React from 'react';
import type { Category } from '@muslim-cave/types';
import { BidiText } from '@/components/common/BidiText';

export interface CategoryFilterBarProps {
  categories: Category[];
  selectedCategoryId: string | null;
  onSelectCategory: (categoryId: string | null) => void;
  isLoading?: boolean;
}

export function CategoryFilterBar({
  categories,
  selectedCategoryId,
  onSelectCategory,
  isLoading = false,
}: CategoryFilterBarProps) {
  return (
    <nav
      aria-label="Filter audio by category"
      className="w-full flex items-center gap-2.5 overflow-x-auto pb-2 scrollbar-none py-1"
    >
      {/* "All" Option */}
      <button
        type="button"
        onClick={() => onSelectCategory(null)}
        aria-pressed={selectedCategoryId === null}
        className={`min-h-[44px] px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 whitespace-nowrap flex-shrink-0 flex items-center gap-2 active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-background-base ${
          selectedCategoryId === null
            ? 'bg-brand-green text-black font-bold shadow-md hover:bg-[#1fdf64]'
            : 'bg-surface-elevated text-foreground-secondary hover:text-white hover:bg-surface-highlight border border-border-subtle hover:border-border'
        }`}
      >
        <span>All Audio</span>
        <BidiText dir="rtl" lang="ar" className="text-xs opacity-85 font-arabic">
          الكل
        </BidiText>
      </button>

      {/* Dynamic Categories */}
      {categories.map((category) => {
        const isSelected =
          selectedCategoryId === category.id || selectedCategoryId === category.slug;
        return (
          <button
            key={category.id}
            type="button"
            onClick={() => onSelectCategory(category.id)}
            aria-pressed={isSelected}
            className={`min-h-[44px] px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 whitespace-nowrap flex-shrink-0 flex items-center gap-2 active:scale-[0.97] mc-button-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-background-base ${
              isSelected
                ? 'bg-brand-green text-black font-bold shadow-md hover:bg-[#1fdf64]'
                : 'bg-surface-elevated text-foreground-secondary hover:text-white hover:bg-surface-highlight border border-border-subtle hover:border-border'
            }`}
          >
            <span>
              <BidiText>{category.name}</BidiText>
            </span>
            {category.nameAr && (
              <BidiText dir="rtl" lang="ar" className="text-xs opacity-85 font-arabic">
                {category.nameAr}
              </BidiText>
            )}
          </button>
        );
      })}

      {isLoading && (
        <div className="flex items-center gap-2 pl-2">
          <div className="h-11 w-28 bg-surface-elevated animate-pulse rounded-full" />
          <div className="h-11 w-32 bg-surface-elevated animate-pulse rounded-full" />
        </div>
      )}
    </nav>
  );
}
