import type {
  HealthStatus,
  PatientSummaryItem,
  PatientWorkspace,
  ConflictReviewStatus,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const contentType = res.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const errMsg =
      typeof body === 'object' && body && 'error' in body
        ? String((body as { error: unknown }).error)
        : `Request failed (${res.status})`;
    const err = new Error(errMsg) as Error & { code?: string; status?: number };
    err.status = res.status;
    if (typeof body === 'object' && body && 'code' in body) {
      err.code = String((body as { code: unknown }).code);
    }
    throw err;
  }
  return body as T;
}

export const api = {
  getHealth: () => request<HealthStatus>('/api/health'),

  listPatients: () => request<{ patients: PatientSummaryItem[] }>('/api/patients'),

  createPatient: (payload: {
    syntheticId?: string;
    fullName: string;
    age: string;
    sex: 'Female' | 'Male' | 'Other' | 'Unknown';
    dob?: string;
    bloodType?: string;
    clinicalContext?: string;
  }) =>
    request<{ patient: PatientSummaryItem }>('/api/patients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deletePatient: (patientId: string) =>
    request<{ deleted: boolean }>(`/api/patients/${patientId}`, { method: 'DELETE' }),

  getWorkspace: (patientId: string) =>
    request<PatientWorkspace>(`/api/patients/${patientId}/workspace`),

  uploadDocuments: (patientId: string, files: File[], documentTypes: string[]) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    form.append('documentTypes', JSON.stringify(documentTypes));
    return request<{ uploadedCount: number }>(`/api/patients/${patientId}/documents`, {
      method: 'POST',
      body: form,
    });
  },

  deleteDocument: (docId: string) =>
    request<{ deleted: boolean }>(`/api/documents/${docId}`, { method: 'DELETE' }),

  extractDocument: (docId: string) =>
    request<{ ok: boolean; modelUsed: string; ocrPerformed: boolean }>(
      `/api/documents/${docId}/extract`,
      { method: 'POST' }
    ),

  extractAll: (patientId: string, force = false) =>
    request<{ ok: boolean; extractedCount: number; failedCount?: number }>(
      `/api/patients/${patientId}/analyze/extract-all`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      }
    ),

  generateTimeline: (patientId: string) =>
    request<{ ok: boolean; modelUsed: string }>(
      `/api/patients/${patientId}/analyze/timeline`,
      { method: 'POST' }
    ),

  compareRecords: (patientId: string) =>
    request<{ ok: boolean; modelUsed: string }>(
      `/api/patients/${patientId}/analyze/compare`,
      { method: 'POST' }
    ),

  detectConflicts: (patientId: string) =>
    request<{ ok: boolean; modelUsed: string }>(
      `/api/patients/${patientId}/analyze/conflicts`,
      { method: 'POST' }
    ),

  generateSummary: (patientId: string) =>
    request<{ ok: boolean; modelUsed: string }>(
      `/api/patients/${patientId}/analyze/summary`,
      { method: 'POST' }
    ),

  runFullPipeline: (patientId: string, force = false) =>
    request<{
      ok: boolean;
      analyzedDocsCount: number;
      docErrors: string[];
      eventCount: number;
      conflictCount: number;
      modelUsed: string;
    }>(`/api/patients/${patientId}/analyze/full-pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force }),
    }),

  updateConflictStatus: (
    patientId: string,
    conflictId: string,
    reviewStatus: ConflictReviewStatus,
    clinicianNote?: string
  ) =>
    request<{ review: unknown }>(`/api/patients/${patientId}/conflicts/${conflictId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewStatus, clinicianNote }),
    }),

  exportUrl: (patientId: string, format: 'md' | 'json') =>
    `/api/patients/${patientId}/export?format=${format}`,
};
