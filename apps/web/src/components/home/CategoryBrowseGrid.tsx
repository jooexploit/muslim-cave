'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Category } from '@muslim-cave/types';
import { getCategoryArtworkPath } from '@/components/artwork';

export interface CategoryBrowseGridProps {
  categories: Category[];
  selectedCategoryId?: string | null;
  onSelectCategory?: (categoryId: string) => void;
  title?: string;
  showBrowseAll?: boolean;
}

export function CategoryBrowseGrid({
  categories,
  selectedCategoryId,
  onSelectCategory,
  title = 'Explore Categories',
  showBrowseAll = true,
}: CategoryBrowseGridProps) {
  if (!categories || categories.length === 0) return null;

  // Filter out test or admin milestone categories
  const displayCategories = categories.filter(
    (c) =>
      c.isVisible !== false && !c.name.toLowerCase().includes('milestone') && !c.slug.includes('test'),
  );

  return (
    <section
      id="categories"
      aria-labelledby="browse-categories-heading"
      className="space-y-3.5 select-none"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2
            id="browse-categories-heading"
            className="text-base sm:text-xl font-bold text-white tracking-tight"
          >
            {title}
          </h2>
        </div>

        {selectedCategoryId ? (
          <button
            type="button"
            onClick={() => onSelectCategory && onSelectCategory(selectedCategoryId)}
            className="text-xs font-semibold text-brand-green hover:underline flex items-center gap-1 active:scale-95 transition-transform"
          >
            <span>Clear filter</span>
            <span>✕</span>
          </button>
        ) : (
          showBrowseAll && (
            <Link
              href="/explore"
              className="text-xs font-semibold text-[#a3a3a3] hover:text-white transition-colors flex items-center gap-1"
            >
              <span>Browse All</span>
              <span>→</span>
            </Link>
          )
        )}
      </div>

      {/* Clean 2-column on mobile, 3 on tablet, 4 on desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {displayCategories.map((cat) => {
          const artworkPath = getCategoryArtworkPath(cat);
          const isSelected = selectedCategoryId === cat.id || selectedCategoryId === cat.slug;

          const handleClick = (e: React.MouseEvent) => {
            if (onSelectCategory) {
              e.preventDefault();
              onSelectCategory(cat.id);
            }
          };

          return (
            <Link
              key={cat.id}
              href={`/explore?category=${encodeURIComponent(cat.slug)}`}
              onClick={handleClick}
              className={`group relative overflow-hidden rounded-xl sm:rounded-2xl bg-[#141414] border ${
                isSelected
                  ? 'border-brand-green ring-1 ring-brand-green/50 shadow-lg shadow-black/50'
                  : 'border-[#262626] hover:border-[#404040]'
              } transition-all duration-300 flex flex-col justify-between min-h-[116px] sm:min-h-[140px] md:min-h-[152px] p-3 sm:p-3.5 select-none active:scale-[0.98] shadow-sm`}
            >
              {/* Category cover */}
              <div className="absolute inset-0 z-0 overflow-hidden">
                <Image
                  src={artworkPath}
                  onError={(e) => {
                    if (e.currentTarget.getAttribute('src') !== '/artwork/listening/dusk.webp')
                      e.currentTarget.src = '/artwork/listening/dusk.webp';
                  }}
                  alt={cat.name}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  unoptimized
                  className="w-full h-full object-cover object-right transition-transform duration-500 ease-out group-hover:scale-105"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-transparent" />
              </div>
              <div className="relative z-10 mt-auto pt-9">
                {cat.nameAr && (
                  <span
                    dir="rtl"
                    lang="ar"
                    className="block w-fit font-arabic text-sm font-bold text-amber-100"
                  >
                    {cat.nameAr}
                  </span>
                )}
                <h3 className="text-sm sm:text-base font-bold leading-tight text-white">{cat.name}</h3>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
