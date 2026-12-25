import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BrowseSection } from '@muslim-cave/types';
import { RedisCacheService, CACHE_TTL } from '../common/cache/redis-cache.service';

@Injectable()
export class BrowseService {
  private readonly logger = new Logger(BrowseService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  async getPublicSections(): Promise<BrowseSection[]> {
    const fetcher = async () => {
      let sections = await this.prisma.browseSection.findMany({
        where: { isVisible: true },
        orderBy: { displayOrder: 'asc' },
      });

      // Auto-seed defaults if database has no browse sections
      if (sections.length === 0) {
        this.logger.log('No browse sections found. Seeding default sections...');
        await this.seedDefaultSections();
        sections = await this.prisma.browseSection.findMany({
          where: { isVisible: true },
          orderBy: { displayOrder: 'asc' },
        });
      }

      return sections.map((s) => ({
        id: s.id,
        slug: s.slug,
        title: s.title,
        titleAr: s.titleAr,
        description: s.description,
        descriptionAr: s.descriptionAr,
        coverImageUrl: s.coverImageUrl,
        displayOrder: s.displayOrder,
        isVisible: s.isVisible,
        type: s.type as any,
        targetId: s.targetId,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      }));
    };

    if (this.cache) {
      return this.cache.getOrSet('mc:browse:public_sections', CACHE_TTL.BROWSE, fetcher);
    }
    return fetcher();
  }

  private async seedDefaultSections(): Promise<void> {
    const defaults = [
      {
        slug: 'categories',
        title: 'Explore Categories',
        titleAr: 'استكشف الأقسام',
        description: 'Browse the complete audio catalog by topic and discipline',
        descriptionAr: 'تصفح المكتبة الصوتية الكاملة بحسب الأقسام والمواضيع',
        type: 'CATEGORY_GRID',
        displayOrder: 1,
        isVisible: true,
      },
      {
        slug: 'featured-reciters',
        title: 'Featured Reciters',
        titleAr: 'كبار القراء',
        description: 'Authentic Quran recitations by renowned scholars and qaris',
        descriptionAr: 'تلاوات خاشعة بأصوات أعلام القراء',
        type: 'RECITERS',
        displayOrder: 2,
        isVisible: true,
      },
      {
        slug: 'featured-series',
        title: 'Curated Series & Lessons',
        titleAr: 'السلاسل والدروس المختارة',
        description: 'Deepen your knowledge with structured scholarly lecture series',
        descriptionAr: 'سلاسل علمية منهجية ودروس موثوقة',
        type: 'FEATURED_SERIES',
        displayOrder: 3,
        isVisible: true,
      },
      {
        slug: 'recent-tracks',
        title: 'Recently Added Tracks',
        titleAr: 'أحدث التلاوات والتسجيلات',
        description: 'Freshly ingested and verified high-fidelity audio recordings',
        descriptionAr: 'تسجيلات صوتية مضافة حديثاً وعالية النقاوة',
        type: 'RECENT_TRACKS',
        displayOrder: 4,
        isVisible: true,
      },
    ];

    for (const item of defaults) {
      await this.prisma.browseSection.upsert({
        where: { slug: item.slug },
        update: {},
        create: item,
      });
    }
  }
}
