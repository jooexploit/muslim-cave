# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Global Muslim audience across Arabic and English speakers:
- **Quran Listeners (Primary):** Regular listeners of Quran recitations seeking specific Surahs, reciters, high audio quality, playback continuation, and personal recitation playlists.
- **Knowledge Seekers (Primary):** Learners following Islamic lectures, scholar series, and thematic educational audio; need structured episode sequence, scholar profiles, and topic-based discovery.
- **Islamic Podcast Listeners (Secondary):** Commuters and workers wanting conversational Islamic audio, episode tracking, and listening history.
- **Daily Worship Listeners (Secondary):** Daily practitioners seeking verified audio for morning/evening adhkar, situational duas, and ruqyah.
- **Global & Bilingual Muslims:** Listeners who navigate between Arabic and English content and interfaces.

## Product Purpose

Muslim Cave is an audio-first Islamic streaming platform designed to make authentic Islamic audio content accessible, organized, discoverable, and enjoyable in one unified place. Success means delivering a reliable, high-trust listening experience connecting users to authentic Quran recitations, lectures, podcasts, series, and adhkar without friction or fragmented services.

## Positioning

"One place. Every meaningful Islamic listen." Unlike standalone Quran apps or generic video/podcast platforms (YouTube, Spotify), Muslim Cave brings fragmented Islamic audio into a single, curated, authentic streaming platform with verified attribution, balanced core categories, and an audio-focused listening UX without unrelated distraction.

## Operating Context

- **Daily Listening Routines:** Commuting, work, study, chores, and quiet devotional moments (morning/evening remembrance, nocturnal recitations).
- **Multi-Device & Progressive Web Access:** Desktop web browsers, mobile web, and installed Progressive Web App (PWA) with reliable background audio playback.
- **Bilingual & Bidi Environment:** Full native support for Arabic (RTL) and English (LTR).

## Capabilities and Constraints

- **Core Capabilities:**
  - Audio streaming player with persistent playback bar, queue management, progress resumption, and playback speed controls.
  - Balanced audio catalog covering Quran recitations, Islamic lectures, podcasts, Quranic series, adhkar & duas, and ruqyah.
  - Content discovery with dynamic categories, search, filtering by reciter/speaker/topic, and curated collections.
  - Personal library managing favorites, custom playlists, and listening history.
  - Admin management portal for catalog verification, metadata review, publishing workflows, and audit logging.
- **Strict Constraints:**
  - **Audio-Only Platform:** Strictly no Quran text display, mushaf rendering, reading modes, or khatmah tracking. Quran is included exclusively as audio recitations and audio series.
  - **Authenticity & Attribution:** No unverified Quran recitations, no fabricated religious attribution, and no AI-generated religious rulings.
  - **No Forced Registration:** Basic catalog browsing and listening do not require account registration.
  - **No Autoplay or Intrusive Mechanics:** No autoplay of unrelated audio without explicit consent, and no intrusive engagement manipulation.
  - **Content Scope:** Music-free creative audio and nasheeds are post-MVP expansion items, not part of the MVP.

## Brand Commitments

- **Name:** Muslim Cave.
- **Visual Atmosphere & UX:** Spotify-inspired listening experience — content-first dark immersion (`#121212`–`#1f1f1f`) with functional Spotify green (`#1ed760`) accents, tactile pill buttons, and circular controls. Spotify serves strictly as a UX reference, not a brand or content identity.
- **Tone & Voice:** Reverent, clear, authentic, reliable, and unpretentious.

## Evidence on Hand

- **Product Discovery & Decision Log:** `docs/product/MuslimCave-ProductDiscovery.md` (cumulative product specifications and approved decisions SD-01 through SD-08).
- **Design System:** `docs/DESIGN.md` (Spotify-inspired visual system, color palette, typography rules, component patterns, and agent guidelines).
- **Incumbent Frontend:** `apps/web` (Next.js 14 App Router, React 18, Tailwind CSS, audio player context, catalog views, and admin portal).
- **Incumbent Backend:** `apps/api` (NestJS 11, Prisma ORM with PostgreSQL schema, seed data, and admin authentication).

## Product Principles

- **Trust & Authentic Attribution First:** Content metadata, licensing, and speaker/reciter attributions must be verified and transparent.
- **Audio-First Discipline:** Dedicated solely to the listening and streaming experience without cluttering the product with reading or lifestyle tools.
- **Balanced Core Representation:** Quran recitations, lectures, podcasts, series, and adhkar share balanced prominence in catalog architecture.
- **Frictionless & Privacy-Respecting:** Immediate access without barriers; user data, preferences, and listening habits are protected with privacy-first standards.
- **Restraint & Dignity:** The visual interface recedes into the background so that authentic recitation and knowledge lead the experience.

## Accessibility & Inclusion

- Native support for Right-to-Left (Arabic) and Left-to-Right (English) typography and layout flow.
- Full keyboard navigation and ARIA attributes for audio player controls.
- High-contrast text ratios conforming to WCAG 2.1 AA standards on dark surfaces.
