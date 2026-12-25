export interface AudioProcessingJobData {
  jobType: 'HEALTH_PROBE' | 'METADATA_INSPECTION' | 'FORMAT_VALIDATION';
  audioSourceId: string;
  sourceType: 'DIRECT_UPLOAD' | 'EXTERNAL_URL';
  storageKey?: string;
  externalUrl?: string;
  enqueuedAt: string;
}

export interface AudioProcessingJobResult {
  success: boolean;
  technicalStatus: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' | 'UNCHECKED';
  format?: string;
  durationSeconds?: number;
  bitrateKbps?: number;
  fileSizeBytes?: string;
  acceptsRanges?: boolean;
  notes?: string;
}
