export const listenerPages = [
  'home',
  'explore',
  'browse',
  'library',
  'music-free',
  'series',
  'creators',
  'surahs',
  'other',
] as const;
export const listenerDevices = ['phone', 'tablet', 'desktop'] as const;
export const listenerEvents = [
  'page_view',
  'track_start',
  'radio_start',
  'track_end',
  'favorite_added',
  'invite_accepted',
  'job_started',
  'job_completed',
  'prompt_shown',
  'prompt_dismissed',
  'donate_clicked',
  'script_error',
  'promise_error',
  'render_error',
  'image_error',
  'track_error',
  'radio_error',
  'job_error',
] as const;
export type ListenerEventName = (typeof listenerEvents)[number];
export const feedbackKinds = ['Bug', 'Idea', 'Comment'] as const;
export interface ListenerContext {
  page: (typeof listenerPages)[number];
  device: (typeof listenerDevices)[number];
}
export interface ListenerReport extends ListenerContext {
  id: string;
  createdAt: string;
  kind: (typeof feedbackKinds)[number];
  message: string;
  resolved: boolean;
}
export interface ListenerSummary {
  donationUrl: string;
  totals: Record<string, number>;
  views: Record<string, number>;
  devices: Record<string, number>;
  errors: Array<{
    event: string;
    page: string;
    device: string;
    detail: string | null;
    count: number;
    lastSeen: string;
  }>;
  reports: ListenerReport[];
  reportCount: number;
}
