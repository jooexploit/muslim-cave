export * from './insights';

export interface DatabaseHealth {
  status: 'connected' | 'disconnected';
  latencyMs?: number;
}

export interface HealthStatus {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: number;
  environment: string;
  database: DatabaseHealth;
  redis?: {
    status: 'connected' | 'disconnected';
    hitRatioPercentage?: number;
    usedMemoryHuman?: string;
  };
  storage?: {
    driver: string;
    status: 'ok' | 'error';
  };
}

export type CategoryContentKind = 'AUDIO_ITEMS' | 'RADIO_STATIONS';

export type CategoryLayoutType =
  | 'QURAN_RECITATION'
  | 'SCHOLARLY_LECTURE'
  | 'PODCAST_EPISODE'
  | 'GENERIC_AUDIO'
  | 'RADIO_STATIONS';

export interface Category {
  id: string;
  slug: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  icon?: string | null;
  coverImageUrl?: string | null;
  displayOrder: number;
  isVisible: boolean;
  isActive: boolean;
  isArchived?: boolean;
  contentKind?: CategoryContentKind;
  layoutType?: CategoryLayoutType;
  parentId?: string | null;
  children?: Category[];
  audioItemsCount?: number;
  radioStationsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface GetCategoriesQuery {
  includeHidden?: boolean;
}

export type CreatorRole =
  | 'RECITER'
  | 'SPEAKER'
  | 'SCHOLAR'
  | 'PODCAST_HOST'
  | 'AUTHOR';

export type ContentStatus =
  | 'DRAFT'
  | 'READY_FOR_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ARCHIVED';

export type AudioSourceType = 'DIRECT_UPLOAD' | 'EXTERNAL_URL';

export type RightsStatus =
  | 'UNVERIFIED'
  | 'VERIFIED_PERMITTED'
  | 'FLAGGED'
  | 'TAKEN_DOWN';

export type TechnicalSourceStatus =
  | 'UNCHECKED'
  | 'HEALTHY'
  | 'DEGRADED'
  | 'UNAVAILABLE';

export type SeriesType = 'PODCAST' | 'LECTURE_SERIES' | 'QURANIC_SERIES';

export interface Creator {
  id: string;
  slug: string;
  name: string;
  nameAr?: string | null;
  bio?: string | null;
  bioAr?: string | null;
  avatarUrl?: string | null;
  roles: CreatorRole[];
  searchAliases?: string[];
  isFeatured?: boolean;
  displayOrder?: number;
  itemsCount?: number;
  seriesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorDetails extends Creator {
  items: PublicAudioItem[];
  series: AudioSeries[];
  itemsCount: number;
  seriesCount: number;
}

export interface AudioSeries {
  id: string;
  slug: string;
  title: string;
  titleAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  coverImageUrl?: string | null;
  type: SeriesType;
  creatorId?: string | null;
  creator?: Creator | null;
  itemsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AudioSeriesDetails extends AudioSeries {
  creator?: Creator | null;
  items: PublicAudioItem[];
  itemsCount: number;
}

export interface PublicAudioSource {
  id: string;
  sourceType: AudioSourceType;
  format: string;
  durationSeconds?: number | null;
  bitrateKbps?: number | null;
  fileSizeBytes?: string | null; // Converted from BigInt
  acceptsRanges?: boolean | null;
  providerName: string;
  attributionText?: string | null;
  streamUrl?: string | null;
  downloadUrl?: string | null;
}

export interface PublicAudioItem {
  id: string;
  slug: string;
  title: string;
  titleAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  coverImageUrl?: string | null;
  status: ContentStatus;
  categoryId: string;
  creatorId?: string | null;
  creator?: Creator | null;
  seriesId?: string | null;
  series?: AudioSeries | null;
  mushafId?: string | null;
  mushaf?: QuranMushafInfo | null;
  externalId?: string | null;
  episodeNumber?: number | null;
  seasonNumber: number;
  surahNumber?: number | null;
  rewayah?: string | null;
  recitationStyle?: string | null;
  audioSource?: PublicAudioSource | null;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GetAudioItemsQuery {
  categoryId?: string;
  creatorId?: string;
  seriesId?: string;
  surahNumber?: number;
  search?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

// ------------------------------------------
// Milestone 6: Admin Domain & Security Types
// ------------------------------------------

export interface AdminUserPublic {
  id: string;
  email: string;
  username: string;
  isTotpEnabled: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface AdminAuthSession {
  adminUser: AdminUserPublic;
  isMfaVerified: boolean;
  expiresAt: string;
}

export interface AdminAudioSource {
  id: string;
  sourceType: AudioSourceType;
  storageProvider?: string | null;
  storageKey?: string | null;
  externalUrl?: string | null;
  downloadUrl?: string | null;
  format: string;
  durationSeconds?: number | null;
  bitrateKbps?: number | null;
  fileSizeBytes?: string | null;
  acceptsRanges?: boolean | null;
  providerName: string;
  attributionText?: string | null;
  licenseType?: string | null;
  licenseProofUrl?: string | null;
  isStreamingPermitted: boolean;
  isDownloadPermitted: boolean;
  rightsStatus: RightsStatus;
  rightsVerifiedAt?: string | null;
  rightsVerifiedBy?: string | null;
  takedownReason?: string | null;
  technicalStatus: TechnicalSourceStatus;
  lastTechnicalCheckAt?: string | null;
  technicalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAudioItem extends Omit<PublicAudioItem, 'audioSource'> {
  audioSourceId?: string | null;
  audioSource?: AdminAudioSource | null;
  category?: Category | null;
}

export interface AdminDashboardStats {
  totalTracks: number;
  publishedTracks: number;
  draftTracks: number;
  reviewTracks: number;
  archivedTracks: number;
  totalCreators: number;
  totalSeries: number;
  totalCategories: number;
  recentTracks: AdminAudioItem[];
}

export interface AdminAuditLog {
  id: string;
  adminUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface CreateCategoryDto {
  name: string;
  nameAr?: string;
  slug?: string;
  description?: string;
  descriptionAr?: string;
  icon?: string;
  coverImageUrl?: string | null;
  displayOrder?: number;
  isVisible?: boolean;
  isActive?: boolean;
  parentId?: string;
  contentKind?: CategoryContentKind;
  layoutType?: CategoryLayoutType;
}

export interface UpdateCategoryDto extends Partial<CreateCategoryDto> {
  isArchived?: boolean;
}

export interface CreateCreatorDto {
  name: string;
  nameAr?: string;
  slug?: string;
  bio?: string;
  bioAr?: string;
  avatarUrl?: string;
  roles: CreatorRole[];
}

export interface UpdateCreatorDto extends Partial<CreateCreatorDto> {}

export interface CreateSeriesDto {
  title: string;
  titleAr?: string;
  slug?: string;
  description?: string;
  descriptionAr?: string;
  coverImageUrl?: string;
  type?: SeriesType;
  creatorId?: string;
}

export interface UpdateSeriesDto extends Partial<CreateSeriesDto> {}

export interface CreateAudioItemDto {
  title: string;
  titleAr?: string;
  slug?: string;
  description?: string;
  descriptionAr?: string;
  coverImageUrl?: string;
  status?: ContentStatus;
  categoryId: string;
  creatorId?: string;
  seriesId?: string;
  episodeNumber?: number;
  seasonNumber?: number;
  surahNumber?: number;
  rewayah?: string;
  recitationStyle?: string;
  // Source creation / attachment
  sourceType?: AudioSourceType;
  storageProvider?: string;
  storageKey?: string;
  externalUrl?: string;
  providerName?: string;
  attributionText?: string;
  licenseType?: string;
  licenseProofUrl?: string;
  isStreamingPermitted?: boolean;
  isDownloadPermitted?: boolean;
  rightsStatus?: RightsStatus;
  technicalStatus?: TechnicalSourceStatus;
}

export interface UpdateAudioItemDto extends Partial<CreateAudioItemDto> {}

// ------------------------------------------
// Browse Section Types
// ------------------------------------------

export type BrowseSectionType =
  | 'CATEGORY_GRID'
  | 'RECENT_TRACKS'
  | 'FEATURED_SERIES'
  | 'RECITERS'
  | 'CURATED_COLLECTION';

export interface BrowseSection {
  id: string;
  slug: string;
  title: string;
  titleAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  coverImageUrl?: string | null;
  displayOrder: number;
  isVisible: boolean;
  type: BrowseSectionType;
  targetId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PopulatedBrowseSection extends BrowseSection {
  items?: (PublicAudioItem | Category | AudioSeries | Creator)[];
  data?: any;
}

export interface CreateBrowseSectionDto {
  title: string;
  titleAr?: string;
  slug?: string;
  description?: string;
  descriptionAr?: string;
  coverImageUrl?: string | null;
  displayOrder?: number;
  isVisible?: boolean;
  type: BrowseSectionType;
  targetId?: string | null;
}

export interface UpdateBrowseSectionDto extends Partial<CreateBrowseSectionDto> {}

export interface ReorderBrowseSectionsDto {
  items: { id: string; displayOrder: number }[];
}

// ------------------------------------------
// Image Asset Types
// ------------------------------------------

export interface UploadedImageInfo {
  filename: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
}

// ------------------------------------------
// Quran Catalog & Provider Integration Types
// ------------------------------------------

export interface CanonicalSurah {
  number: number;
  name: string;
  nameAr: string;
  englishTranslation: string;
  ayahTotal: number;
  makkia: boolean;
}

export interface QuranProviderInfo {
  id: string;
  key: string;
  name: string;
  officialUrl: string;
  permissionUrl?: string | null;
  permissionReviewDate?: string | null;
  licenseStatement?: string | null;
  isEnabled: boolean;
  syncStatus: string;
  lastSyncAt?: string | null;
  lastSyncDetails?: Record<string, unknown> | null;
  totalReciters: number;
  totalMushafs: number;
  totalSurahs: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuranMushafInfo {
  id: string;
  providerKey: string;
  externalMushafId: string;
  creatorId: string;
  seriesId?: string | null;
  name: string;
  nameAr?: string | null;
  rewayah?: string | null;
  rewayahId?: number | null;
  recitationStyle?: string | null;
  serverUrl: string;
  surahTotal: number;
  surahList: string;
  availableSurahCount: number;
  isComplete: boolean;
  isEnabled: boolean;
  isPublished: boolean;
  creator?: Creator | null;
  series?: AudioSeries | null;
}

export type QuranSyncMode =
  | 'DRY_RUN'
  | 'SYNC_METADATA'
  | 'VALIDATE_SOURCES'
  | 'PUBLISH_ELIGIBLE';

export interface QuranSyncRequest {
  providerKey?: string;
  mode?: QuranSyncMode;
  reciterLimit?: number;
  validateAudioSamples?: boolean;
}

export interface QuranSyncSummary {
  providerKey: string;
  mode: QuranSyncMode;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  recitersDiscovered: number;
  recitersCreated: number;
  recitersUpdated: number;
  mushafsDiscovered: number;
  mushafsCreated: number;
  mushafsUpdated: number;
  surahsDiscovered: number;
  surahsCreated: number;
  surahsUpdated: number;
  sourcesValidated: number;
  sourcesHealthy: number;
  sourcesDegraded: number;
  sourcesUnchecked: number;
  itemsPublished: number;
  errors: string[];
}

export interface QuranReciterCard {
  id: string;
  slug: string;
  name: string;
  nameAr?: string | null;
  avatarUrl?: string | null;
  mushafsCount: number;
  completeMushafsCount: number;
  totalAvailableSurahs: number;
  riwayat: string[];
  styles: string[];
}

export const CANONICAL_SURAHS: CanonicalSurah[] = [
  { number: 1, name: 'Al-Fatihah', nameAr: 'الفاتحة', englishTranslation: 'The Opening', ayahTotal: 7, makkia: true },
  { number: 2, name: 'Al-Baqarah', nameAr: 'البقرة', englishTranslation: 'The Cow', ayahTotal: 286, makkia: false },
  { number: 3, name: 'Ali \'Imran', nameAr: 'آل عمران', englishTranslation: 'Family of Imran', ayahTotal: 200, makkia: false },
  { number: 4, name: 'An-Nisa', nameAr: 'النساء', englishTranslation: 'The Women', ayahTotal: 176, makkia: false },
  { number: 5, name: 'Al-Ma\'idah', nameAr: 'المائدة', englishTranslation: 'The Table Spread', ayahTotal: 120, makkia: false },
  { number: 6, name: 'Al-An\'am', nameAr: 'الأنعام', englishTranslation: 'The Cattle', ayahTotal: 165, makkia: true },
  { number: 7, name: 'Al-A\'raf', nameAr: 'الأعراف', englishTranslation: 'The Heights', ayahTotal: 206, makkia: true },
  { number: 8, name: 'Al-Anfal', nameAr: 'الأنفال', englishTranslation: 'The Spoils of War', ayahTotal: 75, makkia: false },
  { number: 9, name: 'At-Tawbah', nameAr: 'التوبة', englishTranslation: 'The Repentance', ayahTotal: 129, makkia: false },
  { number: 10, name: 'Yunus', nameAr: 'يونس', englishTranslation: 'Jonah', ayahTotal: 109, makkia: true },
  { number: 11, name: 'Hud', nameAr: 'هود', englishTranslation: 'Hud', ayahTotal: 123, makkia: true },
  { number: 12, name: 'Yusuf', nameAr: 'يوسف', englishTranslation: 'Joseph', ayahTotal: 111, makkia: true },
  { number: 13, name: 'Ar-Ra\'d', nameAr: 'الرعد', englishTranslation: 'The Thunder', ayahTotal: 43, makkia: false },
  { number: 14, name: 'Ibrahim', nameAr: 'إبراهيم', englishTranslation: 'Abraham', ayahTotal: 52, makkia: true },
  { number: 15, name: 'Al-Hijr', nameAr: 'الحجر', englishTranslation: 'The Rocky Tract', ayahTotal: 99, makkia: true },
  { number: 16, name: 'An-Nahl', nameAr: 'النحل', englishTranslation: 'The Bee', ayahTotal: 128, makkia: true },
  { number: 17, name: 'Al-Isra', nameAr: 'الإسراء', englishTranslation: 'The Night Journey', ayahTotal: 111, makkia: true },
  { number: 18, name: 'Al-Kahf', nameAr: 'الكهف', englishTranslation: 'The Cave', ayahTotal: 110, makkia: true },
  { number: 19, name: 'Maryam', nameAr: 'مريم', englishTranslation: 'Mary', ayahTotal: 98, makkia: true },
  { number: 20, name: 'Taha', nameAr: 'طه', englishTranslation: 'Ta-Ha', ayahTotal: 135, makkia: true },
  { number: 21, name: 'Al-Anbiya', nameAr: 'الأنبياء', englishTranslation: 'The Prophets', ayahTotal: 112, makkia: true },
  { number: 22, name: 'Al-Hajj', nameAr: 'الحج', englishTranslation: 'The Pilgrimage', ayahTotal: 78, makkia: false },
  { number: 23, name: 'Al-Mu\'minun', nameAr: 'المؤمنون', englishTranslation: 'The Believers', ayahTotal: 118, makkia: true },
  { number: 24, name: 'An-Nur', nameAr: 'النور', englishTranslation: 'The Light', ayahTotal: 64, makkia: false },
  { number: 25, name: 'Al-Furqan', nameAr: 'الفرقان', englishTranslation: 'The Criterion', ayahTotal: 77, makkia: true },
  { number: 26, name: 'Ash-Shu\'ara', nameAr: 'الشعراء', englishTranslation: 'The Poets', ayahTotal: 227, makkia: true },
  { number: 27, name: 'An-Naml', nameAr: 'النمل', englishTranslation: 'The Ant', ayahTotal: 93, makkia: true },
  { number: 28, name: 'Al-Qasas', nameAr: 'القصص', englishTranslation: 'The Stories', ayahTotal: 88, makkia: true },
  { number: 29, name: 'Al-\'Ankabut', nameAr: 'العنكبوت', englishTranslation: 'The Spider', ayahTotal: 69, makkia: true },
  { number: 30, name: 'Ar-Rum', nameAr: 'الروم', englishTranslation: 'The Romans', ayahTotal: 60, makkia: true },
  { number: 31, name: 'Luqman', nameAr: 'لقمان', englishTranslation: 'Luqman', ayahTotal: 34, makkia: true },
  { number: 32, name: 'As-Sajdah', nameAr: 'السجدة', englishTranslation: 'The Prostration', ayahTotal: 30, makkia: true },
  { number: 33, name: 'Al-Ahzab', nameAr: 'الأحزاب', englishTranslation: 'The Combined Forces', ayahTotal: 73, makkia: false },
  { number: 34, name: 'Saba', nameAr: 'سبأ', englishTranslation: 'Sheba', ayahTotal: 54, makkia: true },
  { number: 35, name: 'Fatir', nameAr: 'فاطر', englishTranslation: 'Originator', ayahTotal: 45, makkia: true },
  { number: 36, name: 'Ya-Sin', nameAr: 'يس', englishTranslation: 'Ya Sin', ayahTotal: 83, makkia: true },
  { number: 37, name: 'As-Saffat', nameAr: 'الصافات', englishTranslation: 'Those who set the Ranks', ayahTotal: 182, makkia: true },
  { number: 38, name: 'Sad', nameAr: 'ص', englishTranslation: 'The Letter Sad', ayahTotal: 88, makkia: true },
  { number: 39, name: 'Az-Zumar', nameAr: 'الزمر', englishTranslation: 'The Troops', ayahTotal: 75, makkia: true },
  { number: 40, name: 'Ghafir', nameAr: 'غافر', englishTranslation: 'The Forgiver', ayahTotal: 85, makkia: true },
  { number: 41, name: 'Fussilat', nameAr: 'فصلت', englishTranslation: 'Explained in Detail', ayahTotal: 54, makkia: true },
  { number: 42, name: 'Ash-Shura', nameAr: 'الشورى', englishTranslation: 'The Consultation', ayahTotal: 53, makkia: true },
  { number: 43, name: 'Az-Zukhruf', nameAr: 'الزخرف', englishTranslation: 'The Ornaments of Gold', ayahTotal: 89, makkia: true },
  { number: 44, name: 'Ad-Dukhan', nameAr: 'الدخان', englishTranslation: 'The Smoke', ayahTotal: 59, makkia: true },
  { number: 45, name: 'Al-Jathiyah', nameAr: 'الجاثية', englishTranslation: 'The Crouching', ayahTotal: 37, makkia: true },
  { number: 46, name: 'Al-Ahqaf', nameAr: 'الأحقاف', englishTranslation: 'The Wind-Curved Sandhills', ayahTotal: 35, makkia: true },
  { number: 47, name: 'Muhammad', nameAr: 'محمد', englishTranslation: 'Muhammad', ayahTotal: 38, makkia: false },
  { number: 48, name: 'Al-Fath', nameAr: 'الفتح', englishTranslation: 'The Victory', ayahTotal: 29, makkia: false },
  { number: 49, name: 'Al-Hujurat', nameAr: 'الحجرات', englishTranslation: 'The Rooms', ayahTotal: 18, makkia: false },
  { number: 50, name: 'Qaf', nameAr: 'ق', englishTranslation: 'The Letter Qaf', ayahTotal: 45, makkia: true },
  { number: 51, name: 'Adh-Dhariyat', nameAr: 'الذاريات', englishTranslation: 'The Winnowing Winds', ayahTotal: 60, makkia: true },
  { number: 52, name: 'At-Tur', nameAr: 'الطور', englishTranslation: 'The Mount', ayahTotal: 49, makkia: true },
  { number: 53, name: 'An-Najm', nameAr: 'النجم', englishTranslation: 'The Star', ayahTotal: 62, makkia: true },
  { number: 54, name: 'Al-Qamar', nameAr: 'القمر', englishTranslation: 'The Moon', ayahTotal: 55, makkia: true },
  { number: 55, name: 'Ar-Rahman', nameAr: 'الرحمن', englishTranslation: 'The Beneficent', ayahTotal: 78, makkia: false },
  { number: 56, name: 'Al-Waqi\'ah', nameAr: 'الواقعة', englishTranslation: 'The Inevitable', ayahTotal: 96, makkia: true },
  { number: 57, name: 'Al-Hadid', nameAr: 'الحديد', englishTranslation: 'The Iron', ayahTotal: 29, makkia: false },
  { number: 58, name: 'Al-Mujadila', nameAr: 'المجادلة', englishTranslation: 'The Pleading Woman', ayahTotal: 22, makkia: false },
  { number: 59, name: 'Al-Hashr', nameAr: 'الحشر', englishTranslation: 'The Exile', ayahTotal: 24, makkia: false },
  { number: 60, name: 'Al-Mumtahanah', nameAr: 'الممتحنة', englishTranslation: 'She that is to be examined', ayahTotal: 13, makkia: false },
  { number: 61, name: 'As-Saff', nameAr: 'الصف', englishTranslation: 'The Ranks', ayahTotal: 14, makkia: false },
  { number: 62, name: 'Al-Jumu\'ah', nameAr: 'الجمعة', englishTranslation: 'Friday', ayahTotal: 11, makkia: false },
  { number: 63, name: 'Al-Munafiqun', nameAr: 'المنافقون', englishTranslation: 'The Hypocrites', ayahTotal: 11, makkia: false },
  { number: 64, name: 'At-Taghabun', nameAr: 'التغابن', englishTranslation: 'Mutual Disillusion', ayahTotal: 18, makkia: false },
  { number: 65, name: 'At-Talaq', nameAr: 'الطلاق', englishTranslation: 'The Divorce', ayahTotal: 12, makkia: false },
  { number: 66, name: 'At-Tahrim', nameAr: 'التحريم', englishTranslation: 'The Prohibition', ayahTotal: 12, makkia: false },
  { number: 67, name: 'Al-Mulk', nameAr: 'الملك', englishTranslation: 'The Sovereignty', ayahTotal: 30, makkia: true },
  { number: 68, name: 'Al-Qalam', nameAr: 'القلم', englishTranslation: 'The Pen', ayahTotal: 52, makkia: true },
  { number: 69, name: 'Al-Haqqah', nameAr: 'الحاقة', englishTranslation: 'The Reality', ayahTotal: 52, makkia: true },
  { number: 70, name: 'Al-Ma\'arij', nameAr: 'المعارج', englishTranslation: 'The Ascending Stairways', ayahTotal: 44, makkia: true },
  { number: 71, name: 'Nuh', nameAr: 'نوح', englishTranslation: 'Noah', ayahTotal: 28, makkia: true },
  { number: 72, name: 'Al-Jinn', nameAr: 'الجن', englishTranslation: 'The Jinn', ayahTotal: 28, makkia: true },
  { number: 73, name: 'Al-Muzzammil', nameAr: 'المزمل', englishTranslation: 'The Enshrouded One', ayahTotal: 20, makkia: true },
  { number: 74, name: 'Al-Muddaththir', nameAr: 'المدثر', englishTranslation: 'The Cloaked One', ayahTotal: 56, makkia: true },
  { number: 75, name: 'Al-Qiyamah', nameAr: 'القيامة', englishTranslation: 'The Resurrection', ayahTotal: 40, makkia: true },
  { number: 76, name: 'Al-Insan', nameAr: 'الإنسان', englishTranslation: 'Man', ayahTotal: 31, makkia: false },
  { number: 77, name: 'Al-Mursalat', nameAr: 'المرسلات', englishTranslation: 'The Emissaries', ayahTotal: 50, makkia: true },
  { number: 78, name: 'An-Naba', nameAr: 'النبأ', englishTranslation: 'The Tidings', ayahTotal: 40, makkia: true },
  { number: 79, name: 'An-Nazi\'at', nameAr: 'النازعات', englishTranslation: 'Those who drag forth', ayahTotal: 46, makkia: true },
  { number: 80, name: '\'Abasa', nameAr: 'عبس', englishTranslation: 'He Frowned', ayahTotal: 42, makkia: true },
  { number: 81, name: 'At-Takwir', nameAr: 'التكوير', englishTranslation: 'The Overthrowing', ayahTotal: 29, makkia: true },
  { number: 82, name: 'Al-Infitar', nameAr: 'الانفطار', englishTranslation: 'The Cleaving', ayahTotal: 19, makkia: true },
  { number: 83, name: 'Al-Mutaffifin', nameAr: 'المطففين', englishTranslation: 'The Defrauding', ayahTotal: 36, makkia: true },
  { number: 84, name: 'Al-Inshiqaq', nameAr: 'الانشقاق', englishTranslation: 'The Splitting Open', ayahTotal: 25, makkia: true },
  { number: 85, name: 'Al-Buruj', nameAr: 'البروج', englishTranslation: 'The Mansions of the Stars', ayahTotal: 22, makkia: true },
  { number: 86, name: 'At-Tariq', nameAr: 'الطارق', englishTranslation: 'The Morning Star', ayahTotal: 17, makkia: true },
  { number: 87, name: 'Al-A\'la', nameAr: 'الأعلى', englishTranslation: 'The Most High', ayahTotal: 19, makkia: true },
  { number: 88, name: 'Al-Ghashiyah', nameAr: 'الغاشية', englishTranslation: 'The Overwhelming', ayahTotal: 26, makkia: true },
  { number: 89, name: 'Al-Fajr', nameAr: 'الفجر', englishTranslation: 'The Dawn', ayahTotal: 30, makkia: true },
  { number: 90, name: 'Al-Balad', nameAr: 'البلد', englishTranslation: 'The City', ayahTotal: 20, makkia: true },
  { number: 91, name: 'Ash-Shams', nameAr: 'الشمس', englishTranslation: 'The Sun', ayahTotal: 15, makkia: true },
  { number: 92, name: 'Al-Layl', nameAr: 'الليل', englishTranslation: 'The Night', ayahTotal: 21, makkia: true },
  { number: 93, name: 'Ad-Duha', nameAr: 'الضحى', englishTranslation: 'The Morning Hours', ayahTotal: 11, makkia: true },
  { number: 94, name: 'Ash-Sharh', nameAr: 'الشرح', englishTranslation: 'The Relief', ayahTotal: 8, makkia: true },
  { number: 95, name: 'At-Tin', nameAr: 'التين', englishTranslation: 'The Fig', ayahTotal: 8, makkia: true },
  { number: 96, name: 'Al-\'Alaq', nameAr: 'العلق', englishTranslation: 'The Clot', ayahTotal: 19, makkia: true },
  { number: 97, name: 'Al-Qadr', nameAr: 'القدر', englishTranslation: 'The Power', ayahTotal: 5, makkia: true },
  { number: 98, name: 'Al-Bayyinah', nameAr: 'البينة', englishTranslation: 'The Clear Proof', ayahTotal: 8, makkia: false },
  { number: 99, name: 'Az-Zalzalah', nameAr: 'الزلزلة', englishTranslation: 'The Earthquake', ayahTotal: 8, makkia: false },
  { number: 100, name: 'Al-\'Adiyat', nameAr: 'العاديات', englishTranslation: 'The Courser', ayahTotal: 11, makkia: true },
  { number: 101, name: 'Al-Qari\'ah', nameAr: 'القارعة', englishTranslation: 'The Calamity', ayahTotal: 11, makkia: true },
  { number: 102, name: 'At-Takathur', nameAr: 'التكاثر', englishTranslation: 'The Rivalry in world increase', ayahTotal: 8, makkia: true },
  { number: 103, name: 'Al-\'Asr', nameAr: 'العصر', englishTranslation: 'The Declining Day', ayahTotal: 3, makkia: true },
  { number: 104, name: 'Al-Humazah', nameAr: 'الهمزة', englishTranslation: 'The Traducer', ayahTotal: 9, makkia: true },
  { number: 105, name: 'Al-Fil', nameAr: 'الفيل', englishTranslation: 'The Elephant', ayahTotal: 5, makkia: true },
  { number: 106, name: 'Quraysh', nameAr: 'قريش', englishTranslation: 'Quraysh', ayahTotal: 4, makkia: true },
  { number: 107, name: 'Al-Ma\'un', nameAr: 'الماعون', englishTranslation: 'The Small Kindness', ayahTotal: 7, makkia: true },
  { number: 108, name: 'Al-Kawthar', nameAr: 'الكوثر', englishTranslation: 'The Abundance', ayahTotal: 3, makkia: true },
  { number: 109, name: 'Al-Kafirun', nameAr: 'الكافرون', englishTranslation: 'The Disbelievers', ayahTotal: 6, makkia: true },
  { number: 110, name: 'An-Nasr', nameAr: 'النصر', englishTranslation: 'The Divine Support', ayahTotal: 3, makkia: false },
  { number: 111, name: 'Al-Masad', nameAr: 'المسد', englishTranslation: 'The Palm Fiber', ayahTotal: 5, makkia: true },
  { number: 112, name: 'Al-Ikhlas', nameAr: 'الإخلاص', englishTranslation: 'The Sincerity', ayahTotal: 4, makkia: true },
  { number: 113, name: 'Al-Falaq', nameAr: 'الفلق', englishTranslation: 'The Daybreak', ayahTotal: 5, makkia: true },
  { number: 114, name: 'An-Nas', nameAr: 'الناس', englishTranslation: 'Mankind', ayahTotal: 6, makkia: true },
];

// ------------------------------------------
// Islamic Live Radio Domain Models & DTOs
// ------------------------------------------

export type RadioStationType =
  | 'QURAN'
  | 'ISLAMIC_PROGRAMMING'
  | 'ISLAMIC_TALK';

export type RadioStreamProtocol = 'MP3' | 'AAC' | 'HLS' | 'UNKNOWN';

export type StreamingPermissionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'DENIED'
  | 'EXPIRED';

export interface PublicRadioStation {
  id: string;
  slug: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  countryCode: string;
  countryName?: string | null;
  countryNameAr?: string | null;
  city?: string | null;
  cityAr?: string | null;
  broadcasterName: string;
  stationType: RadioStationType;
  streamUrl: string;
  streamProtocol: RadioStreamProtocol;
  mimeType?: string | null;
  officialPageUrl?: string | null;
  publicAttribution?: string | null;
  publicAttributionAr?: string | null;
  coverImageUrl?: string | null;
  displayOrder: number;
  isFeatured: boolean;
  technicalStatus: TechnicalSourceStatus;
  isLive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRadioStation extends PublicRadioStation {
  fallbackStreamUrls: string[];
  sourceProvider: string;
  sourceReferenceUrl?: string | null;
  streamingPermissionStatus: StreamingPermissionStatus;
  streamingPermissionEvidence?: string | null;
  downloadPermitted: boolean;
  rightsReviewedAt?: string | null;
  rightsReviewedBy?: string | null;
  categoryId: string;
  category?: Category;
  status: ContentStatus;
  isActive: boolean;
  isVisible: boolean;
  lastCheckedAt?: string | null;
  lastErrorCode?: string | null;
}

export interface CreateRadioStationDto {
  slug?: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  countryCode?: string;
  countryName?: string;
  countryNameAr?: string;
  city?: string;
  cityAr?: string;
  broadcasterName: string;
  stationType?: RadioStationType;
  streamUrl: string;
  fallbackStreamUrls?: string[];
  streamProtocol?: RadioStreamProtocol;
  mimeType?: string;
  officialPageUrl?: string;
  sourceProvider?: string;
  sourceReferenceUrl?: string;
  streamingPermissionStatus?: StreamingPermissionStatus;
  streamingPermissionEvidence?: string;
  publicAttribution?: string;
  publicAttributionAr?: string;
  categoryId?: string;
  coverImageUrl?: string;
  displayOrder?: number;
  isFeatured?: boolean;
  status?: ContentStatus;
  isActive?: boolean;
  isVisible?: boolean;
}

export interface UpdateRadioStationDto extends Partial<CreateRadioStationDto> {}

export interface TestRadioSourceResult {
  isReachable: boolean;
  streamProtocol: RadioStreamProtocol;
  statusCode?: number;
  contentType?: string;
  corsAllowed: boolean;
  isLiveStream: boolean;
  durationMs: number;
  codecs?: string[];
  error?: string;
}

export interface GetRadioStationsQuery {
  categorySlug?: string;
  q?: string;
  country?: string;
  stationType?: RadioStationType;
}

// ------------------------------------------
// Music-Free (Vocals-Only Separation) Types
// ------------------------------------------

export type MusicFreeJobStatus =
  | 'QUEUED'
  | 'VALIDATING'
  | 'PROCESSING'
  | 'VALIDATING_OUTPUT'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type MusicFreeSourceType = 'CATALOG_ITEM' | 'DIRECT_UPLOAD' | 'EXTERNAL_URL';

export type MusicFreePermissionScope = 'SHARED_PUBLIC' | 'SESSION_PRIVATE';

export type MusicFreeOutputTarget = 'AUDIO' | 'VIDEO';

export interface MusicFreeAsset {
  id: string;
  cacheKey: string;
  sourceFingerprint: string;
  permissionScope: MusicFreePermissionScope;
  sourceType: MusicFreeSourceType;
  sourceCatalogItemId?: string | null;
  sourceTitle: string;
  sourceTitleAr?: string | null;
  creatorName?: string | null;
  artworkUrl?: string | null;
  streamUrl: string;
  downloadUrl?: string | null;
  format: string;
  durationSeconds: number;
  fileSizeBytes: string;
  modelPreset: string;
  modelVersion: string;
  isDownloadPermitted: boolean;
  isVideo?: boolean;
  outputTarget?: MusicFreeOutputTarget;
  createdAt: string;
}

export interface MusicFreeJob {
  id: string;
  sourceType: MusicFreeSourceType;
  catalogItemId?: string | null;
  sourceFingerprint: string;
  cacheKey: string;
  permissionScope: MusicFreePermissionScope;
  modelPreset: string;
  modelVersion: string;
  outputTarget?: MusicFreeOutputTarget | null;
  status: MusicFreeJobStatus;
  progressStage?: string | null;
  progressPercent?: number | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  originalFilename?: string | null;
  originalDurationSeconds?: number | null;
  queuedAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  resultAssetId?: string | null;
  resultAsset?: MusicFreeAsset | null;
  isCachedHit?: boolean;
  telegramConnected?: boolean;
  telegramChatId?: string | null;
  telegramUsername?: string | null;
  telegramNotificationSent?: boolean;
  claimToken?: string | null;
}

export interface CreateTelegramLinkTokenDto {
  jobId: string;
  language?: 'ar' | 'en';
}

export interface TelegramLinkTokenResponse {
  token: string;
  deepLink: string;
  botUsername: string;
  expiresAt: string;
}

export interface TelegramLinkStatusResponse {
  status: 'PENDING' | 'CONNECTED' | 'EXPIRED';
  chatId?: string | null;
  username?: string | null;
}

export interface TelegramSubscriptionStatusResponse {
  isConnected: boolean;
  chatId?: string | null;
  username?: string | null;
  language?: string;
}

export interface ClaimMusicFreeJobDto {
  jobId: string;
  claimToken: string;
}

export interface CreateMusicFreeJobDto {
  sourceType: MusicFreeSourceType;
  catalogItemId?: string;
  externalUrl?: string;
  title?: string;
  modelPreset?: string;
  outputTarget?: MusicFreeOutputTarget;
}

export interface MusicFreeSearchResultItem {
  id: string;
  type: 'CATALOG_ITEM';
  title: string;
  titleAr?: string | null;
  creatorName?: string | null;
  artworkUrl?: string | null;
  durationSeconds?: number | null;
  format?: string | null;
  isEligible: boolean;
  hasCachedResult: boolean;
}

export interface WebAudioSearchResult {
  id: string;
  title: string;
  channel: string;
  uploader?: string | null;
  durationSeconds: number;
  durationFormatted: string;
  thumbnailUrl?: string | null;
  webpageUrl: string;
}

// ============================================================================
// User Identity, Telegram Authentication & Quota Types
// ============================================================================

export type UserRole = 'USER' | 'PREMIUM_USER' | 'BANNED';

export interface PublicUser {
  id: string;
  telegramId: string;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  photoUrl?: string | null;
  role: UserRole;
  isActive: boolean;
  isSuspended: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface UserQuotaDetails {
  dailyDurationSecondsLimit: number;
  dailyDurationSecondsUsed: number;
  dailyRemainingSeconds: number;
  dailyResetAt: string;
  maxConcurrentJobs: number;
  activeJobsCount: number;
  totalJobsCompleted: number;
  totalAudioSecondsProcessed: number;
}

export interface TelegramAuthPayload {
  id: number | string;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

export interface TelegramAuthResponse {
  user: PublicUser;
  quota: UserQuotaDetails;
  sessionToken: string;
}

// ============================================================================
// Smart Load Protection & Queue Management Types
// ============================================================================

export type LoadProtectionState = 'NORMAL' | 'HIGH_LOAD' | 'PROTECTED' | 'RECOVERING';

export interface PlatformUserMetrics {
  totalRegisteredTelegram: number;
  newRegistrationsToday: number;
  newRegistrationsThisMonth: number;
  dailyActiveUsers: number;
  monthlyActiveUsers: number;
  musicRemovalUsers: number;
  estimatedDailyVisitors: number;
}

export interface ProcessingMetrics {
  totalSubmitted: number;
  totalCompleted: number;
  totalFailed: number;
  totalCancelled: number;
  currentlyQueued: number;
  currentlyProcessing: number;
  rejectedCapacity: number;
  totalAudioMinutesProcessed: number;
  averageProcessingDurationSeconds: number;
  averageQueueWaitSeconds: number;
  successRatePercentage: number;
  todaySubmitted: number;
  todayCompleted: number;
  todayFailed: number;
  todayAudioMinutes: number;
}

export interface LiveQueueStatus {
  currentConcurrency: number;
  maxConcurrency: number;
  currentQueueLength: number;
  maxQueueCapacity: number;
  queueUtilizationPercentage: number;
  activeProcessingJobs: number;
  waitingJobs: number;
  oldestWaitingJobAgeSeconds: number | null;
  workerHealth: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';
  lastWorkerHeartbeat: string | null;
  protectionState: LoadProtectionState;
  isManuallyPaused: boolean;
  isEmergencyStopped: boolean;
  pauseReason: string | null;
}

export interface ServerResourceMetrics {
  cpuUsagePercentage: number;
  ramUsagePercentage: number;
  ramUsedMb: number;
  ramTotalMb: number;
  diskUsagePercentage: number;
  diskAvailableMb: number;
  processingStorageMb: number;
  isContainerCgroups: boolean;
  timestamp: string;
}

export interface SystemHealthOverview {
  platformUsers: PlatformUserMetrics;
  processingStats: ProcessingMetrics;
  liveQueue: LiveQueueStatus;
  serverResources: ServerResourceMetrics;
}

export interface MonitoringChartData {
  timeRange: 'today' | '7d' | '30d';
  jobsOverTime: Array<{ timestamp: string; submitted: number; completed: number; failed: number }>;
  queueSizeOverTime: Array<{ timestamp: string; queueSize: number }>;
  resourceUsageOverTime: Array<{ timestamp: string; cpu: number; ram: number }>;
  dailyProcessingMinutes: Array<{ date: string; minutes: number }>;
  userGrowth: Array<{ date: string; totalUsers: number; newUsers: number }>;
}

export interface AdminJobSummary {
  id: string;
  userId: string | null;
  userIdentifier: string;
  sourceType: MusicFreeSourceType;
  originalFilename: string | null;
  originalDurationSeconds: number | null;
  fileSizeBytes: string | null;
  status: MusicFreeJobStatus;
  progressPercent: number;
  progressStage: string | null;
  queuedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  queueWaitSeconds: number | null;
  processingDurationSeconds: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  retryCount: number;
}





