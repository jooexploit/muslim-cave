import { apiOrigin } from './api-origin';
import type {
  ApiResponse,
  SystemHealthOverview,
  MonitoringChartData,
  AdminJobSummary,
  PaginatedResponse,
} from '@muslim-cave/types';

function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return '';
  }
  return apiOrigin;
}

export async function getAdminMonitoringOverview(): Promise<SystemHealthOverview> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/overview`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to load monitoring overview: HTTP ${res.status}`);
  }

  const json: ApiResponse<SystemHealthOverview> = await res.json();
  if (!json.success || !json.data) {
    throw new Error(json.error || 'Failed to parse monitoring overview data.');
  }

  return json.data;
}

export async function getAdminMonitoringCharts(
  range: 'today' | '7d' | '30d' = '7d',
): Promise<MonitoringChartData> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/charts?range=${range}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to load monitoring charts: HTTP ${res.status}`);
  }

  const json: ApiResponse<MonitoringChartData> = await res.json();
  if (!json.success || !json.data) {
    throw new Error(json.error || 'Failed to parse chart metrics data.');
  }

  return json.data;
}

export async function getAdminMonitoringJobs(params: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}): Promise<PaginatedResponse<AdminJobSummary>> {
  const baseUrl = getApiBaseUrl();
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);

  const res = await fetch(`${baseUrl}/api/admin/monitoring/jobs?${query.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to load jobs: HTTP ${res.status}`);
  }

  const json: ApiResponse<PaginatedResponse<AdminJobSummary>> = await res.json();
  if (!json.success || !json.data) {
    throw new Error(json.error || 'Failed to parse job list data.');
  }

  return json.data;
}

export async function adminPauseProcessing(reason?: string): Promise<boolean> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/controls/pause`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ reason }),
  });

  if (!res.ok) {
    throw new Error(`Failed to pause processing: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ paused: boolean }> = await res.json();
  return json.data?.paused ?? false;
}

export async function adminResumeProcessing(): Promise<boolean> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/controls/resume`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Failed to resume processing: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ resumed: boolean }> = await res.json();
  return json.data?.resumed ?? false;
}

export async function adminToggleEmergencyStop(
  enabled: boolean,
  reason?: string,
): Promise<boolean> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/controls/emergency-stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ enabled, reason }),
  });

  if (!res.ok) {
    throw new Error(`Failed to update emergency stop: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ emergencyStop: boolean }> = await res.json();
  return json.data?.emergencyStop ?? false;
}

export async function adminToggleAutoProtection(enabled: boolean): Promise<boolean> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/controls/toggle-auto-protection`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ enabled }),
  });

  if (!res.ok) {
    throw new Error(`Failed to toggle auto protection: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ autoProtectionEnabled: boolean }> = await res.json();
  return json.data?.autoProtectionEnabled ?? false;
}

export async function adminTriggerStorageCleanup(): Promise<any> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/controls/run-cleanup`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Failed to trigger storage cleanup: HTTP ${res.status}`);
  }

  const json: ApiResponse<any> = await res.json();
  return json.data;
}

export async function adminCancelJob(jobId: string): Promise<boolean> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/jobs/${jobId}/cancel`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Failed to cancel job: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ cancelled: boolean }> = await res.json();
  return json.data?.cancelled ?? false;
}

export async function adminRetryJob(jobId: string): Promise<boolean> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/admin/monitoring/jobs/${jobId}/retry`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`Failed to retry job: HTTP ${res.status}`);
  }

  const json: ApiResponse<{ retried: boolean }> = await res.json();
  return json.data?.retried ?? false;
}
