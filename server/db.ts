import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { DB_PATH, ensureDataDirs } from './config.js';

export interface PatientRecord {
  id: string;
  syntheticId: string;
  fullName: string;
  age: string;
  sex: string;
  dob: string;
  bloodType: string;
  clinicalContext: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  patientId: string;
  fileName: string;
  originalName: string;
  documentType: string;
  mimeType: string;
  filePath: string;
  fileSize: number;
  pageCount: number;
  uploadDate: string;
  documentDate: string | null;
  facilityName: string | null;
  extractedText: string;
  pagesJson: string;
  extractionMethod: string;
  needsOcr: boolean;
  status: 'uploaded' | 'text_extracted' | 'analyzing' | 'analyzed' | 'failed';
  errorMessage: string | null;
  aiExtractionJson: string | null;
  analyzedAt: string | null;
  createdAt: string;
}

export interface AnalysisRecord {
  id: string;
  patientId: string;
  operation: 'timeline' | 'comparison' | 'conflicts' | 'summary';
  payloadJson: string;
  modelUsed: string;
  sourceDocIdsJson: string;
  createdAt: string;
}

export interface ConflictReviewRecord {
  patientId: string;
  conflictId: string;
  reviewStatus:
    | 'pending_review'
    | 'acknowledged'
    | 'needs_patient_confirmation'
    | 'resolved_by_clinician';
  clinicianNote: string | null;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  patientId: string | null;
  operation: string;
  status: 'started' | 'succeeded' | 'failed';
  message: string;
  detailsJson: string | null;
  createdAt: string;
}

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureDataDirs();
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      synthetic_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      age TEXT NOT NULL,
      sex TEXT NOT NULL,
      dob TEXT NOT NULL DEFAULT 'Unknown',
      blood_type TEXT NOT NULL DEFAULT 'Unknown',
      clinical_context TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      document_type TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      page_count INTEGER NOT NULL DEFAULT 1,
      upload_date TEXT NOT NULL,
      document_date TEXT,
      facility_name TEXT,
      extracted_text TEXT NOT NULL DEFAULT '',
      pages_json TEXT NOT NULL DEFAULT '[]',
      extraction_method TEXT NOT NULL DEFAULT 'pdf_text',
      needs_ocr INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'uploaded',
      error_message TEXT,
      ai_extraction_json TEXT,
      analyzed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS analyses (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      model_used TEXT NOT NULL,
      source_doc_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS conflict_reviews (
      patient_id TEXT NOT NULL,
      conflict_id TEXT NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'pending_review',
      clinician_note TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (patient_id, conflict_id),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      patient_id TEXT,
      operation TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      details_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_docs_patient ON documents(patient_id);
    CREATE INDEX IF NOT EXISTS idx_analyses_patient_op ON analyses(patient_id, operation, created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_patient ON audit_logs(patient_id, created_at);
  `);
}

function mapPatient(row: Record<string, unknown>): PatientRecord {
  return {
    id: String(row.id),
    syntheticId: String(row.synthetic_id),
    fullName: String(row.full_name),
    age: String(row.age),
    sex: String(row.sex),
    dob: String(row.dob ?? 'Unknown'),
    bloodType: String(row.blood_type ?? 'Unknown'),
    clinicalContext: String(row.clinical_context ?? ''),
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDocument(row: Record<string, unknown>): DocumentRecord {
  return {
    id: String(row.id),
    patientId: String(row.patient_id),
    fileName: String(row.file_name),
    originalName: String(row.original_name),
    documentType: String(row.document_type),
    mimeType: String(row.mime_type),
    filePath: String(row.file_path),
    fileSize: Number(row.file_size ?? 0),
    pageCount: Number(row.page_count ?? 1),
    uploadDate: String(row.upload_date),
    documentDate: row.document_date ? String(row.document_date) : null,
    facilityName: row.facility_name ? String(row.facility_name) : null,
    extractedText: String(row.extracted_text ?? ''),
    pagesJson: String(row.pages_json ?? '[]'),
    extractionMethod: String(row.extraction_method ?? 'pdf_text'),
    needsOcr: Boolean(row.needs_ocr),
    status: String(row.status) as DocumentRecord['status'],
    errorMessage: row.error_message ? String(row.error_message) : null,
    aiExtractionJson: row.ai_extraction_json ? String(row.ai_extraction_json) : null,
    analyzedAt: row.analyzed_at ? String(row.analyzed_at) : null,
    createdAt: String(row.created_at),
  };
}

function mapAnalysis(row: Record<string, unknown>): AnalysisRecord {
  return {
    id: String(row.id),
    patientId: String(row.patient_id),
    operation: String(row.operation) as AnalysisRecord['operation'],
    payloadJson: String(row.payload_json),
    modelUsed: String(row.model_used),
    sourceDocIdsJson: String(row.source_doc_ids_json ?? '[]'),
    createdAt: String(row.created_at),
  };
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

// Patients
export function listPatients(): PatientRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM patients ORDER BY is_demo DESC, created_at DESC')
    .all() as Record<string, unknown>[];
  return rows.map(mapPatient);
}

export function getPatientById(id: string): PatientRecord | null {
  const row = getDb()
    .prepare('SELECT * FROM patients WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapPatient(row) : null;
}

export function getPatientBySyntheticId(syntheticId: string): PatientRecord | null {
  const row = getDb()
    .prepare('SELECT * FROM patients WHERE synthetic_id = ?')
    .get(syntheticId) as Record<string, unknown> | undefined;
  return row ? mapPatient(row) : null;
}

export function createPatient(input: {
  id?: string;
  syntheticId: string;
  fullName: string;
  age: string;
  sex: string;
  dob?: string;
  bloodType?: string;
  clinicalContext?: string;
  isDemo?: boolean;
}): PatientRecord {
  const id = input.id ?? newId('pat');
  const ts = nowIso();
  getDb()
    .prepare(
      `INSERT INTO patients (id, synthetic_id, full_name, age, sex, dob, blood_type, clinical_context, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.syntheticId,
      input.fullName,
      input.age,
      input.sex,
      input.dob ?? 'Unknown',
      input.bloodType ?? 'Unknown',
      input.clinicalContext ?? '',
      input.isDemo ? 1 : 0,
      ts,
      ts
    );
  return getPatientById(id)!;
}

export function deletePatient(id: string): boolean {
  const result = getDb().prepare('DELETE FROM patients WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}

export function touchPatient(id: string): void {
  getDb().prepare('UPDATE patients SET updated_at = ? WHERE id = ?').run(nowIso(), id);
}

// Documents
export function listDocumentsByPatient(patientId: string): DocumentRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM documents WHERE patient_id = ? ORDER BY COALESCE(document_date, upload_date) ASC, created_at ASC')
    .all(patientId) as Record<string, unknown>[];
  return rows.map(mapDocument);
}

export function getDocumentById(id: string): DocumentRecord | null {
  const row = getDb()
    .prepare('SELECT * FROM documents WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapDocument(row) : null;
}

export function insertDocument(input: {
  id?: string;
  patientId: string;
  fileName: string;
  originalName: string;
  documentType: string;
  mimeType: string;
  filePath: string;
  fileSize: number;
  pageCount: number;
  uploadDate?: string;
  documentDate?: string | null;
  facilityName?: string | null;
  extractedText: string;
  pagesJson: string;
  extractionMethod: string;
  needsOcr: boolean;
  status: DocumentRecord['status'];
}): DocumentRecord {
  const id = input.id ?? newId('doc');
  const ts = nowIso();
  getDb()
    .prepare(
      `INSERT INTO documents (
        id, patient_id, file_name, original_name, document_type, mime_type, file_path,
        file_size, page_count, upload_date, document_date, facility_name, extracted_text,
        pages_json, extraction_method, needs_ocr, status, error_message, ai_extraction_json,
        analyzed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)`
    )
    .run(
      id,
      input.patientId,
      input.fileName,
      input.originalName,
      input.documentType,
      input.mimeType,
      input.filePath,
      input.fileSize,
      input.pageCount,
      input.uploadDate ?? ts,
      input.documentDate ?? null,
      input.facilityName ?? null,
      input.extractedText,
      input.pagesJson,
      input.extractionMethod,
      input.needsOcr ? 1 : 0,
      input.status,
      ts
    );
  touchPatient(input.patientId);
  return getDocumentById(id)!;
}

export function updateDocumentStatus(
  id: string,
  status: DocumentRecord['status'],
  errorMessage: string | null = null
): void {
  getDb()
    .prepare('UPDATE documents SET status = ?, error_message = ? WHERE id = ?')
    .run(status, errorMessage, id);
}

export function saveDocumentExtraction(
  id: string,
  extractionJson: string,
  documentDate: string | null,
  facilityName: string | null,
  updatedExtractedText?: string
): void {
  const ts = nowIso();
  if (updatedExtractedText !== undefined && updatedExtractedText.trim().length > 0) {
    getDb()
      .prepare(
        `UPDATE documents
         SET status = 'analyzed',
             error_message = NULL,
             ai_extraction_json = ?,
             document_date = COALESCE(?, document_date),
             facility_name = COALESCE(?, facility_name),
             extracted_text = ?,
             analyzed_at = ?
         WHERE id = ?`
      )
      .run(extractionJson, documentDate, facilityName, updatedExtractedText, ts, id);
  } else {
    getDb()
      .prepare(
        `UPDATE documents
         SET status = 'analyzed',
             error_message = NULL,
             ai_extraction_json = ?,
             document_date = COALESCE(?, document_date),
             facility_name = COALESCE(?, facility_name),
             analyzed_at = ?
         WHERE id = ?`
      )
      .run(extractionJson, documentDate, facilityName, ts, id);
  }
}

export function deleteDocument(id: string): boolean {
  const doc = getDocumentById(id);
  const res = getDb().prepare('DELETE FROM documents WHERE id = ?').run(id);
  if (doc) touchPatient(doc.patientId);
  return Number(res.changes) > 0;
}

// Analyses
export function saveAnalysis(input: {
  patientId: string;
  operation: AnalysisRecord['operation'];
  payload: unknown;
  modelUsed: string;
  sourceDocIds: string[];
}): AnalysisRecord {
  const id = newId('ana');
  const ts = nowIso();
  getDb()
    .prepare(
      `INSERT INTO analyses (id, patient_id, operation, payload_json, model_used, source_doc_ids_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.patientId,
      input.operation,
      JSON.stringify(input.payload),
      input.modelUsed,
      JSON.stringify(input.sourceDocIds),
      ts
    );
  touchPatient(input.patientId);
  return {
    id,
    patientId: input.patientId,
    operation: input.operation,
    payloadJson: JSON.stringify(input.payload),
    modelUsed: input.modelUsed,
    sourceDocIdsJson: JSON.stringify(input.sourceDocIds),
    createdAt: ts,
  };
}

export function getLatestAnalysis(
  patientId: string,
  operation: AnalysisRecord['operation']
): AnalysisRecord | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM analyses WHERE patient_id = ? AND operation = ? ORDER BY created_at DESC LIMIT 1`
    )
    .get(patientId, operation) as Record<string, unknown> | undefined;
  return row ? mapAnalysis(row) : null;
}

export function clearPatientAnalyses(patientId: string): void {
  getDb().prepare('DELETE FROM analyses WHERE patient_id = ?').run(patientId);
}

// Conflict Reviews
export function getConflictReviews(patientId: string): Record<string, ConflictReviewRecord> {
  const rows = getDb()
    .prepare('SELECT * FROM conflict_reviews WHERE patient_id = ?')
    .all(patientId) as Record<string, unknown>[];
  const map: Record<string, ConflictReviewRecord> = {};
  for (const r of rows) {
    const rec: ConflictReviewRecord = {
      patientId: String(r.patient_id),
      conflictId: String(r.conflict_id),
      reviewStatus: String(r.review_status) as ConflictReviewRecord['reviewStatus'],
      clinicianNote: r.clinician_note ? String(r.clinician_note) : null,
      updatedAt: String(r.updated_at),
    };
    map[rec.conflictId] = rec;
  }
  return map;
}

export function upsertConflictReview(input: {
  patientId: string;
  conflictId: string;
  reviewStatus: ConflictReviewRecord['reviewStatus'];
  clinicianNote?: string;
}): ConflictReviewRecord {
  const ts = nowIso();
  getDb()
    .prepare(
      `INSERT INTO conflict_reviews (patient_id, conflict_id, review_status, clinician_note, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(patient_id, conflict_id) DO UPDATE SET
         review_status = excluded.review_status,
         clinician_note = COALESCE(excluded.clinician_note, conflict_reviews.clinician_note),
         updated_at = excluded.updated_at`
    )
    .run(input.patientId, input.conflictId, input.reviewStatus, input.clinicianNote ?? null, ts);
  return {
    patientId: input.patientId,
    conflictId: input.conflictId,
    reviewStatus: input.reviewStatus,
    clinicianNote: input.clinicianNote ?? null,
    updatedAt: ts,
  };
}

// Audit Logs
export function logAudit(input: {
  patientId?: string | null;
  operation: string;
  status: AuditLogRecord['status'];
  message: string;
  details?: unknown;
}): void {
  getDb()
    .prepare(
      `INSERT INTO audit_logs (id, patient_id, operation, status, message, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      newId('log'),
      input.patientId ?? null,
      input.operation,
      input.status,
      input.message,
      input.details ? JSON.stringify(input.details) : null,
      nowIso()
    );
}

export function listAuditLogs(patientId: string, limit = 40): AuditLogRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM audit_logs WHERE patient_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(patientId, limit) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    patientId: r.patient_id ? String(r.patient_id) : null,
    operation: String(r.operation),
    status: String(r.status) as AuditLogRecord['status'],
    message: String(r.message),
    detailsJson: r.details_json ? String(r.details_json) : null,
    createdAt: String(r.created_at),
  }));
}
