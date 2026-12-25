// Browser traffic uses the same origin as the app, including on phones.
const apiHost = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
export const apiOrigin =
  typeof window !== 'undefined'
    ? ''
    : apiHost && /^https?:\/\//.test(apiHost)
      ? apiHost.replace(/\/(api\/?)?$/, '')
      : 'http://localhost:4000';
