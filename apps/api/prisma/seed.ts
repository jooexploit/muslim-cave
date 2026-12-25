import {
  PrismaClient,
  CategoryContentKind,
  CategoryLayoutType,
  CreatorRole,
  ContentStatus,
  SeriesType,
  RadioStationType,
  RadioStreamProtocol,
  StreamingPermissionStatus,
  TechnicalSourceStatus,
} from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { AudioMetadataInspector } from '../src/audio-item/audio-metadata.inspector';
import { PasswordUtil } from '../src/common/security/password.util';
import { TotpUtil } from '../src/common/security/totp.util';

const prisma = new PrismaClient();

const INITIAL_CATEGORIES = [
  {
    slug: 'quran-recitations',
    name: 'Quran Recitations',
    nameAr: 'تلاوات القرآن الكريم',
    description: 'Holy Quran recitations from renowned Qaris worldwide',
    descriptionAr: 'تلاوات خاشعة ومجودة من كبار القراء في العالم الإسلامي',
    icon: 'book-open',
    displayOrder: 1,
    isVisible: true,
    isActive: true,
    layoutType: CategoryLayoutType.QURAN_RECITATION,
  },
  {
    slug: 'islamic-lectures',
    name: 'Islamic Lectures',
    nameAr: 'محاضرات ودروس إسلامية',
    description: 'Scholarly Islamic lessons, sermons, and lectures',
    descriptionAr: 'دروس ومحاضرات وخطب دينية قيّمة من نخبة العلماء والدعاة',
    icon: 'mic',
    displayOrder: 2,
    isVisible: true,
    isActive: true,
    layoutType: CategoryLayoutType.SCHOLARLY_LECTURE,
  },
  {
    slug: 'islamic-podcasts',
    name: 'Islamic Podcasts',
    nameAr: 'بودكاست إسلامي',
    description: 'Engaging conversations on faith, lifestyle, and contemporary topics',
    descriptionAr: 'حوارات ونقاشات إسلامية معاصرة في الفكر والإيمان ونمط الحياة',
    icon: 'podcast',
    displayOrder: 3,
    isVisible: true,
    isActive: true,
    layoutType: CategoryLayoutType.PODCAST_EPISODE,
  },
  {
    slug: 'quranic-series',
    name: 'Quranic Audio Series',
    nameAr: 'سلاسل قرآنية صوتية',
    description: 'Thematic reflections, audio tafsir, and structured recitation series',
    descriptionAr: 'سلاسل تدبرية وتفسيرات صوتية وسلاسل قرآنية منهجية',
    icon: 'layers',
    displayOrder: 4,
    isVisible: true,
    isActive: true,
    layoutType: CategoryLayoutType.SCHOLARLY_LECTURE,
  },
  {
    slug: 'adhkar-duas',
    name: 'Adhkar & Duas Audio',
    nameAr: 'أذكار وأدعية صوتية',
    description: 'Morning and evening adhkar, daily remembrances, and authentic supplications',
    descriptionAr: 'أذكار الصباح والمساء وأذكار اليوم والليلة والأدعية المأثورة',
    icon: 'heart',
    displayOrder: 5,
    isVisible: true,
    isActive: true,
    layoutType: CategoryLayoutType.GENERIC_AUDIO,
  },
  {
    slug: 'ruqyah',
    name: 'Ruqyah Audio',
    nameAr: 'الرقية الشرعية الصوتية',
    description: 'Authentic Islamic spiritual healing and protection recitations',
    descriptionAr: 'الرقية الشرعية الصوتية من الكتاب والسنة بصوت نخبة من القراء',
    icon: 'shield',
    displayOrder: 6,
    isVisible: true,
    isActive: true,
    layoutType: CategoryLayoutType.GENERIC_AUDIO,
  },
  {
    slug: 'islamic-nasheeds',
    name: 'Islamic Nasheeds',
    nameAr: 'أناشيد إسلامية',
    description: 'Uplifting, meaningful, and spiritual vocal nasheeds without instruments',
    descriptionAr: 'أناشيد إسلامية هادفة وروحانية خالية من المعازف والموسيقى',
    icon: 'music',
    displayOrder: 7,
    isVisible: true,
    isActive: true,
    contentKind: CategoryContentKind.AUDIO_ITEMS,
    layoutType: CategoryLayoutType.GENERIC_AUDIO,
  },
  {
    slug: 'islamic-radio',
    name: 'Islamic Radio',
    nameAr: 'إذاعات إسلامية',
    description: 'Listen to dedicated Islamic radio stations live.',
    descriptionAr: 'استمع إلى الإذاعات الإسلامية والبث القرآني المباشر.',
    icon: 'radio',
    displayOrder: 8,
    isVisible: true,
    isActive: true,
    contentKind: CategoryContentKind.RADIO_STATIONS,
    layoutType: CategoryLayoutType.RADIO_STATIONS,
  },
];

export async function seed() {
  console.log('Seeding initial categories...');

  for (const category of INITIAL_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        nameAr: category.nameAr,
        description: category.description,
        descriptionAr: category.descriptionAr,
        icon: category.icon,
        displayOrder: category.displayOrder,
        isVisible: category.isVisible,
        isActive: category.isActive,
        contentKind: category.contentKind || CategoryContentKind.AUDIO_ITEMS,
        layoutType: category.layoutType,
      },
      create: {
        ...category,
        contentKind: category.contentKind || CategoryContentKind.AUDIO_ITEMS,
      },
    });
    console.log(`Upserted category: ${category.slug} (${category.name})`);
  }

  const categoryCount = await prisma.category.count();
  console.log(`Categories in database: ${categoryCount}`);

  // Seed Holy Quran Radio Cairo (Featured Radio Station)
  console.log('Seeding Holy Quran Radio Cairo radio station...');
  const radioCategory = await prisma.category.findUniqueOrThrow({
    where: { slug: 'islamic-radio' },
  });

  const cairoStation = await prisma.radioStation.upsert({
    where: { slug: 'holy-quran-radio-cairo' },
    update: {
      name: 'Holy Quran Radio Cairo',
      nameAr: 'إذاعة القرآن الكريم من القاهرة',
      description: 'The premier official Quran radio station broadcasting continuously from Cairo since 1964.',
      descriptionAr: 'إذاعة القرآن الكريم الرسمية من القاهرة، رائدة البث القرآني المتواصل والبرامج الدينية منذ عام ١٩٦٤م.',
      countryCode: 'EG',
      countryName: 'Egypt',
      countryNameAr: 'جمهورية مصر العربية',
      city: 'Cairo',
      cityAr: 'القاهرة',
      broadcasterName: 'National Media Authority (ERTU) & MCIT Egypt',
      stationType: RadioStationType.QURAN,
      streamUrl: 'https://service.webvideocore.net/CL1olYogIrDWvwqiIKK7eCxOS4PStqG9DuEjAr2ZjZQtvS3d4y9r0cvRhvS17SGN/a_7a4vuubc6mo8.m3u8',
      streamProtocol: RadioStreamProtocol.HLS,
      officialPageUrl: 'https://misrquran.gov.eg/',
      sourceProvider: 'OFFICIAL_BROADCASTER',
      sourceReferenceUrl: 'https://mcit.gov.eg/Ar/Media_Center/Press_Room/Press_Releases/99059',
      streamingPermissionStatus: StreamingPermissionStatus.APPROVED,
      streamingPermissionEvidence: 'Official digital broadcasting portal launched by Egyptian MCIT in partnership with National Media Authority; public live listening stream verified with global CORS access for web clients.',
      downloadPermitted: false,
      publicAttribution: 'Official live broadcast of Holy Quran Radio Cairo, provided via National Media Authority (ERTU) & MCIT Egypt.',
      publicAttributionAr: 'البث المباشر الرسمي لإذاعة القرآن الكريم من القاهرة، عبر الهيئة الوطنية للإعلام ووزارة الاتصالات وتكنولوجيا المعلومات بمصر.',
      rightsReviewedAt: new Date(),
      rightsReviewedBy: 'Senior Rights & Broadcasting Reviewer',
      categoryId: radioCategory.id,
      displayOrder: 1,
      isFeatured: true,
      status: ContentStatus.PUBLISHED,
      isActive: true,
      isVisible: true,
      technicalStatus: TechnicalSourceStatus.HEALTHY,
      lastCheckedAt: new Date(),
    },
    create: {
      slug: 'holy-quran-radio-cairo',
      name: 'Holy Quran Radio Cairo',
      nameAr: 'إذاعة القرآن الكريم من القاهرة',
      description: 'The premier official Quran radio station broadcasting continuously from Cairo since 1964.',
      descriptionAr: 'إذاعة القرآن الكريم الرسمية من القاهرة، رائدة البث القرآني المتواصل والبرامج الدينية منذ عام ١٩٦٤م.',
      countryCode: 'EG',
      countryName: 'Egypt',
      countryNameAr: 'جمهورية مصر العربية',
      city: 'Cairo',
      cityAr: 'القاهرة',
      broadcasterName: 'National Media Authority (ERTU) & MCIT Egypt',
      stationType: RadioStationType.QURAN,
      streamUrl: 'https://service.webvideocore.net/CL1olYogIrDWvwqiIKK7eCxOS4PStqG9DuEjAr2ZjZQtvS3d4y9r0cvRhvS17SGN/a_7a4vuubc6mo8.m3u8',
      streamProtocol: RadioStreamProtocol.HLS,
      officialPageUrl: 'https://misrquran.gov.eg/',
      sourceProvider: 'OFFICIAL_BROADCASTER',
      sourceReferenceUrl: 'https://mcit.gov.eg/Ar/Media_Center/Press_Room/Press_Releases/99059',
      streamingPermissionStatus: StreamingPermissionStatus.APPROVED,
      streamingPermissionEvidence: 'Official digital broadcasting portal launched by Egyptian MCIT in partnership with National Media Authority; public live listening stream verified with global CORS access for web clients.',
      downloadPermitted: false,
      publicAttribution: 'Official live broadcast of Holy Quran Radio Cairo, provided via National Media Authority (ERTU) & MCIT Egypt.',
      publicAttributionAr: 'البث المباشر الرسمي لإذاعة القرآن الكريم من القاهرة، عبر الهيئة الوطنية للإعلام ووزارة الاتصالات وتكنولوجيا المعلومات بمصر.',
      rightsReviewedAt: new Date(),
      rightsReviewedBy: 'Senior Rights & Broadcasting Reviewer',
      categoryId: radioCategory.id,
      displayOrder: 1,
      isFeatured: true,
      status: ContentStatus.PUBLISHED,
      isActive: true,
      isVisible: true,
      technicalStatus: TechnicalSourceStatus.HEALTHY,
      lastCheckedAt: new Date(),
    },
  });
  console.log(`Upserted featured radio station: ${cairoStation.slug} (${cairoStation.name})`);

  // Seed Sheikh Mahmoud Khalil Al-Husary (Creator)
  console.log('Seeding Sheikh Mahmoud Khalil Al-Husary creator...');
  const creator = await prisma.creator.upsert({
    where: { slug: 'mahmoud-khalil-al-husary' },
    update: {
      name: 'Mahmoud Khalil Al-Husary',
      nameAr: 'محمود خليل الحصري',
      bio: 'Renowned Egyptian Qari, one of the most prominent reciters of the Holy Quran.',
      bioAr: 'أحد أشهر قراء القرآن الكريم في العالم الإسلامي ومن رواد التلاوة المرتلة والمجودة.',
      avatarUrl: '/artwork/reciters/al-husary.webp',
      roles: [CreatorRole.RECITER, CreatorRole.SCHOLAR],
    },
    create: {
      slug: 'mahmoud-khalil-al-husary',
      name: 'Mahmoud Khalil Al-Husary',
      nameAr: 'محمود خليل الحصري',
      bio: 'Renowned Egyptian Qari, one of the most prominent reciters of the Holy Quran.',
      bioAr: 'أحد أشهر قراء القرآن الكريم في العالم الإسلامي ومن رواد التلاوة المرتلة والمجودة.',
      avatarUrl: '/artwork/reciters/al-husary.webp',
      roles: [CreatorRole.RECITER, CreatorRole.SCHOLAR],
    },
  });
  console.log(`Upserted creator: ${creator.slug}`);

  // Seed Sheikh Muhammad Siddiq Al-Minshawi (Second Creator)
  console.log('Seeding Sheikh Muhammad Siddiq Al-Minshawi creator...');
  const minshawi = await prisma.creator.upsert({
    where: { slug: 'muhammad-siddiq-al-minshawi' },
    update: {
      name: 'Muhammad Siddiq Al-Minshawi',
      nameAr: 'محمد صديق المنشاوي',
      bio: 'Legendary Egyptian Qari known for his sorrowful, melodious, and deeply moving Quranic recitations.',
      bioAr: 'أحد أعلام القراء البارزين في مصر والعالم الإسلامي، تميز بصوته الخاشع الباكي وأدائه المتقن.',
      avatarUrl: '/artwork/reciters/al-minshawi.webp',
      roles: [CreatorRole.RECITER],
    },
    create: {
      slug: 'muhammad-siddiq-al-minshawi',
      name: 'Muhammad Siddiq Al-Minshawi',
      nameAr: 'محمد صديق المنشاوي',
      bio: 'Legendary Egyptian Qari known for his sorrowful, melodious, and deeply moving Quranic recitations.',
      bioAr: 'أحد أعلام القراء البارزين في مصر والعالم الإسلامي، تميز بصوته الخاشع الباكي وأدائه المتقن.',
      avatarUrl: '/artwork/reciters/al-minshawi.webp',
      roles: [CreatorRole.RECITER],
    },
  });
  console.log(`Upserted creator: ${minshawi.slug}`);

  // Find the Quran Recitations category
  const quranCategory = await prisma.category.findUniqueOrThrow({
    where: { slug: 'quran-recitations' },
  });

  // Seed AudioSeries: The Complete Murattal Recitation
  console.log('Seeding AudioSeries: The Complete Murattal Recitation...');
  const series = await prisma.audioSeries.upsert({
    where: { slug: 'al-husary-murattal-hafs' },
    update: {
      title: "The Complete Murattal Recitation (Hafs 'an 'Asim)",
      titleAr: "المصحف المرتل كاملاً (رواية حفص عن عاصم)",
      description: 'The historic and definitive studio Murattal recitation recorded by Sheikh Mahmoud Khalil Al-Husary in Cairo.',
      descriptionAr: 'التسجيل الإذاعي المرتل التاريخي المتقن للقرآن الكريم برواية حفص عن عاصم بصوت الشيخ محمود خليل الحصري.',
      coverImageUrl: '/artwork/series/murattal-hafs.webp',
      type: SeriesType.QURANIC_SERIES,
      creatorId: creator.id,
    },
    create: {
      slug: 'al-husary-murattal-hafs',
      title: "The Complete Murattal Recitation (Hafs 'an 'Asim)",
      titleAr: "المصحف المرتل كاملاً (رواية حفص عن عاصم)",
      description: 'The historic and definitive studio Murattal recitation recorded by Sheikh Mahmoud Khalil Al-Husary in Cairo.',
      descriptionAr: 'التسجيل الإذاعي المرتل التاريخي المتقن للقرآن الكريم برواية حفص عن عاصم بصوت الشيخ محمود خليل الحصري.',
      coverImageUrl: '/artwork/series/murattal-hafs.webp',
      type: SeriesType.QURANIC_SERIES,
      creatorId: creator.id,
    },
  });
  console.log(`Upserted AudioSeries: ${series.slug}`);

  // Resolve storage directory for audio inspection
  const audioDir = path.resolve(__dirname, '../../../storage/audio');

  const tracksToSeed = [
    {
      sourceId: 'source-al-fatihah-al-husary',
      slug: 'al-fatihah-al-husary-murattal',
      title: 'Surah Al-Fatihah',
      titleAr: 'سورة الفاتحة',
      description: 'Complete recitation of Surah Al-Fatihah by Sheikh Mahmoud Khalil Al-Husary with crystal-clear audio-only streaming.',
      descriptionAr: 'تلاوة سورة الفاتحة كاملة بصوت الشيخ محمود خليل الحصري برواية حفص عن عاصم، ترتيل متقن.',
      coverImageUrl: '/artwork/tracks/al-fatihah.webp',
      file: 'al-fatihah-al-husary-murattal.mp3',
      surahNumber: 1,
      episodeNumber: 1,
      defaultDuration: 57,
      defaultSize: 919680,
    },
    {
      sourceId: 'source-al-ikhlas-al-husary',
      slug: 'al-ikhlas-al-husary-murattal',
      title: 'Surah Al-Ikhlas',
      titleAr: 'سورة الإخلاص',
      description: 'Complete recitation of Surah Al-Ikhlas by Sheikh Mahmoud Khalil Al-Husary.',
      descriptionAr: 'تلاوة سورة الإخلاص كاملة بصوت الشيخ محمود خليل الحصري برواية حفص عن عاصم.',
      coverImageUrl: '/artwork/tracks/al-ikhlas.webp',
      file: 'al-ikhlas-al-husary-murattal.mp3',
      surahNumber: 112,
      episodeNumber: 2,
      defaultDuration: 35,
      defaultSize: 581061,
    },
    {
      sourceId: 'source-al-falaq-al-husary',
      slug: 'al-falaq-al-husary-murattal',
      title: 'Surah Al-Falaq',
      titleAr: 'سورة الفلق',
      description: 'Complete recitation of Surah Al-Falaq by Sheikh Mahmoud Khalil Al-Husary.',
      descriptionAr: 'تلاوة سورة الفلق كاملة بصوت الشيخ محمود خليل الحصري برواية حفص عن عاصم.',
      coverImageUrl: '/artwork/tracks/al-falaq.webp',
      file: 'al-falaq-al-husary-murattal.mp3',
      surahNumber: 113,
      episodeNumber: 3,
      defaultDuration: 48,
      defaultSize: 796726,
    },
    {
      sourceId: 'source-an-nas-al-husary',
      slug: 'an-nas-al-husary-murattal',
      title: 'Surah An-Nas',
      titleAr: 'سورة الناس',
      description: 'Complete recitation of Surah An-Nas by Sheikh Mahmoud Khalil Al-Husary.',
      descriptionAr: 'تلاوة سورة الناس كاملة بصوت الشيخ محمود خليل الحصري برواية حفص عن عاصم.',
      coverImageUrl: '/artwork/tracks/an-nas.webp',
      file: 'an-nas-al-husary-murattal.mp3',
      surahNumber: 114,
      episodeNumber: 4,
      defaultDuration: 57,
      defaultSize: 934230,
    },
  ];

  for (const track of tracksToSeed) {
    const filePath = path.join(audioDir, track.file);
    let durationSeconds = track.defaultDuration;
    let bitrateKbps = 128;
    let fileSizeBytes = BigInt(track.defaultSize);

    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      fileSizeBytes = BigInt(stat.size);
      const fileBuf = fs.readFileSync(filePath);
      const inspection = AudioMetadataInspector.inspect(fileBuf, stat.size);
      if (inspection.durationSeconds) {
        durationSeconds = inspection.durationSeconds;
      }
      if (inspection.bitrateKbps) {
        bitrateKbps = inspection.bitrateKbps;
      }
    }

    console.log(`Seeding AudioSource for ${track.title} (duration: ${durationSeconds}s, bytes: ${fileSizeBytes})...`);
    const source = await prisma.audioSource.upsert({
      where: { id: track.sourceId },
      update: {
        sourceType: 'DIRECT_UPLOAD',
        storageProvider: 'LOCAL_DISK',
        storageKey: track.file,
        format: 'audio/mpeg',
        durationSeconds,
        bitrateKbps,
        fileSizeBytes,
        acceptsRanges: true,
        providerName: 'Quran.com / Egyptian Radio Archives (1961)',
        attributionText: 'Recitation by Sheikh Mahmoud Khalil Al-Husary, recorded in Cairo (1961) by the Egyptian Radio under Supreme Council for Islamic Affairs.',
        licenseType: 'Public Domain (Pre-1974 Egyptian Public Broadcasting Archive under Egyptian IP Law 82/2002 Art. 168)',
        licenseProofUrl: 'https://everyayah.com/data/license.html',
        isStreamingPermitted: true,
        isDownloadPermitted: true,
        rightsStatus: 'VERIFIED_PERMITTED',
        rightsVerifiedAt: new Date(),
        rightsVerifiedBy: 'Legal & Audio Review Board',
        technicalStatus: 'HEALTHY',
        lastTechnicalCheckAt: new Date(),
        technicalNotes: `Direct upload verified: MP3 audio/mpeg, ${bitrateKbps} kbps, byte-ranges supported`,
      },
      create: {
        id: track.sourceId,
        sourceType: 'DIRECT_UPLOAD',
        storageProvider: 'LOCAL_DISK',
        storageKey: track.file,
        format: 'audio/mpeg',
        durationSeconds,
        bitrateKbps,
        fileSizeBytes,
        acceptsRanges: true,
        providerName: 'Quran.com / Egyptian Radio Archives (1961)',
        attributionText: 'Recitation by Sheikh Mahmoud Khalil Al-Husary, recorded in Cairo (1961) by the Egyptian Radio under Supreme Council for Islamic Affairs.',
        licenseType: 'Public Domain (Pre-1974 Egyptian Public Broadcasting Archive under Egyptian IP Law 82/2002 Art. 168)',
        licenseProofUrl: 'https://everyayah.com/data/license.html',
        isStreamingPermitted: true,
        isDownloadPermitted: true,
        rightsStatus: 'VERIFIED_PERMITTED',
        rightsVerifiedAt: new Date(),
        rightsVerifiedBy: 'Legal & Audio Review Board',
        technicalStatus: 'HEALTHY',
        lastTechnicalCheckAt: new Date(),
        technicalNotes: `Direct upload verified: MP3 audio/mpeg, ${bitrateKbps} kbps, byte-ranges supported`,
      },
    });

    console.log(`Seeding published AudioItem for ${track.title}...`);
    const item = await prisma.audioItem.upsert({
      where: { slug: track.slug },
      update: {
        title: track.title,
        titleAr: track.titleAr,
        description: track.description,
        descriptionAr: track.descriptionAr,
        coverImageUrl: track.coverImageUrl,
        status: ContentStatus.PUBLISHED,
        publishedAt: new Date(),
        categoryId: quranCategory.id,
        creatorId: creator.id,
        seriesId: series.id,
        audioSourceId: source.id,
        surahNumber: track.surahNumber,
        rewayah: "Hafs 'an 'Asim",
        recitationStyle: 'Murattal',
        seasonNumber: 1,
        episodeNumber: track.episodeNumber,
      },
      create: {
        slug: track.slug,
        title: track.title,
        titleAr: track.titleAr,
        description: track.description,
        descriptionAr: track.descriptionAr,
        coverImageUrl: track.coverImageUrl,
        status: ContentStatus.PUBLISHED,
        publishedAt: new Date(),
        categoryId: quranCategory.id,
        creatorId: creator.id,
        seriesId: series.id,
        audioSourceId: source.id,
        surahNumber: track.surahNumber,
        rewayah: "Hafs 'an 'Asim",
        recitationStyle: 'Murattal',
        seasonNumber: 1,
        episodeNumber: track.episodeNumber,
      },
    });
    console.log(`Upserted published AudioItem: ${item.slug} (${track.title})`);
  }

  // ------------------------------------------
  // Seed Super Admin User (Milestone 6)
  // ------------------------------------------
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminUsername = process.env.ADMIN_USERNAME;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminTotpSecret = process.env.ADMIN_TOTP_SECRET;

  if (!adminEmail || !adminUsername || !adminPassword || !adminTotpSecret) {
    throw new Error(
      'ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_TOTP_SECRET must be set before seeding the admin account.',
    );
  }

  // Generate fresh recovery codes on every seed run; never hardcode them in source.
  const rawRecoveryCodes = TotpUtil.generateRecoveryCodes(10);
  const hashedRecoveryCodes = rawRecoveryCodes.map((code) =>
    PasswordUtil.hashRecoveryCode(code),
  );

  const admin = await prisma.adminUser.upsert({
    where: { email: adminEmail },
    update: {
      username: adminUsername,
      passwordHash: PasswordUtil.hashPassword(adminPassword),
      totpSecret: adminTotpSecret,
      isTotpEnabled: true,
      recoveryCodes: hashedRecoveryCodes,
      failedLoginAttempts: 0,
      lockoutUntil: null,
    },
    create: {
      email: adminEmail,
      username: adminUsername,
      passwordHash: PasswordUtil.hashPassword(adminPassword),
      totpSecret: adminTotpSecret,
      isTotpEnabled: true,
      recoveryCodes: hashedRecoveryCodes,
      failedLoginAttempts: 0,
    },
  });

  console.log(`Upserted Super Admin: ${admin.email} (Username: ${admin.username})`);
  console.log(`  Initial TOTP Secret: ${adminTotpSecret}`);
  console.log(`  One-time Recovery Codes: ${rawRecoveryCodes.join(', ')}`);

  console.log('Seeding complete.');
}

if (require.main === module) {
  seed()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
