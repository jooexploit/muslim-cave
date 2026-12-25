const builtIn: Record<string, string> = {
  'tracks/al-fatihah': 'quran-recitations',
  'tracks/al-ikhlas': 'quranic-series',
  'tracks/al-falaq': 'dusk',
  'tracks/an-nas': 'ruqyah',
  'radio/cairo-quran-radio': 'islamic-radio',
  'series/murattal-hafs': 'quranic-series',
  'reciters/al-husary': 'dusk',
  'reciters/al-minshawi': 'quranic-series',
};
const categories = [
  'quran-recitations',
  'islamic-lectures',
  'islamic-podcasts',
  'quranic-series',
  'adhkar-duas',
  'ruqyah',
  'islamic-nasheeds',
  'islamic-radio',
];

export function cover(url: string) {
  const match = url.match(/^\/artwork\/(.+)\.(svg|webp)$/);
  if (!match) return url;
  const key = match[1].replace('tracks/surah-', 'tracks/');
  const slug = categories.find((name) => key === 'categories/' + name) || builtIn[key];
  return slug ? '/artwork/listening/' + slug + '.webp' : url;
}
