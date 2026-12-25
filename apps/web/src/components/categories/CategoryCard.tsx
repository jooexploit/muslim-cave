import type { Category } from '@muslim-cave/types';
import { CategoryArtwork } from '@/components/artwork';

export interface CategoryCardProps {
  category: Category;
  onSelect?: (category: Category) => void;
}

export function CategoryCard({ category, onSelect }: CategoryCardProps) {
  const formattedOrder = String(category.displayOrder ?? 1).padStart(2, '0');

  return (
    <article
      onClick={() => onSelect?.(category)}
      className="group relative flex flex-col justify-between bg-surface hover:bg-surface-hover border border-border-subtle hover:border-border rounded-xl overflow-hidden transition-all duration-200 shadow-medium hover:shadow-heavy cursor-pointer"
    >
      {/* Visual Artwork Banner (Genre Card Artwork) */}
      <div className="relative w-full overflow-hidden">
        <CategoryArtwork category={category} aspectRatio="wide" />

        {/* Floating Order Pill */}
        <div className="absolute top-3 left-3 z-10">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-background-base/80 backdrop-blur-md border border-border-subtle text-[10.5px] font-bold text-foreground-secondary uppercase tracking-wider shadow-sm">
            Audio #{formattedOrder}
          </span>
        </div>

        {/* Floating Play Indicator Button on Hover */}
        <div className="absolute bottom-3 right-3 z-10 opacity-0 group-hover:opacity-100 transition-all duration-200 translate-y-2 group-hover:translate-y-0">
          <div
            className="w-10 h-10 rounded-full bg-brand-green text-black flex items-center justify-center shadow-heavy hover:scale-105 active:scale-95 transition-transform"
            aria-label={`Browse ${category.name}`}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="ml-0.5"
              aria-hidden="true"
            >
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          </div>
        </div>
      </div>

      {/* Card Body: Dual Script Titles & Description */}
      <div className="p-4 flex flex-col justify-between flex-1">
        <div>
          {/* English Name */}
          <h3 className="text-base font-bold text-white group-hover:text-brand-green tracking-tight line-clamp-1 transition-colors">
            {category.name}
          </h3>

          {/* Arabic Name with RTL script support */}
          {category.nameAr && (
            <p
              dir="rtl"
              lang="ar"
              className="text-sm font-semibold text-foreground-secondary group-hover:text-white transition-colors mt-0.5 font-arabic line-clamp-1"
            >
              {category.nameAr}
            </p>
          )}

          {/* Description */}
          {category.description && (
            <p className="text-xs text-foreground-secondary mt-1.5 line-clamp-2 leading-relaxed">
              {category.description}
            </p>
          )}
        </div>

        {/* Card Footer: Slug & Tracks Indicator */}
        <div className="flex items-center justify-between pt-3 mt-3 border-t border-border-subtle/50 text-[11px] font-mono text-foreground-muted">
          <span>/{category.slug}</span>
          <span className="text-foreground-secondary font-sans font-medium">Explore Shelf →</span>
        </div>
      </div>
    </article>
  );
}

export function CategorySkeletonCard() {
  return (
    <div className="flex flex-col bg-surface border border-border-subtle rounded-xl overflow-hidden animate-pulse">
      <div className="w-full aspect-[16/10] bg-surface-elevated" />
      <div className="p-4 space-y-2.5">
        <div className="h-5 w-3/4 bg-surface-elevated rounded" />
        <div className="h-4 w-1/2 bg-surface-elevated rounded" />
        <div className="h-3 w-5/6 bg-surface-elevated rounded mt-1" />
        <div className="flex items-center justify-between pt-3 mt-2 border-t border-border-subtle/50">
          <div className="h-3 w-16 bg-surface-elevated rounded" />
          <div className="h-3 w-20 bg-surface-elevated rounded" />
        </div>
      </div>
    </div>
  );
}
