import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import {
  PORT,
  UPLOADS_DIR,
  MAX_UPLOAD_SIZE_BYTES,
  ensureDataDirs,
  isGeminiConfigured,
  getGeminiModel,
} from './config.js';
import {
  listPatients,
  getPatientById,
  createPatient,
  deletePatient,
  listDocumentsByPatient,
  getDocumentById,
  insertDocument,
  updateDocumentStatus,
  saveDocumentExtraction,
  deleteDocument,
  saveAnalysis,
  getLatestAnalysis,
  getConflictReviews,
  upsertConflictReview,
  logAudit,
  listAuditLogs,
  newId,
  type DocumentRecord,
} from './db.js';
import { extractTextFromFile } from './pdf.js';
import {
  extractDocumentInfo,
  generateClinicalTimeline,
  compareMedicalRecords,
  detectConflicts,
  generateMedicalSummary,
  GeminiConfigError,
  GeminiResponseError,
} from './gemini.js';
import {
  CreatePatientSchema,
  UpdateConflictStatusSchema,
  type DocumentExtraction,
  type TimelineOutput,
  type RecordComparison,
  type ConflictDetectionOutput,
  type MedicalSummary,
} from './schemas.js';
import { ensureDemoPatientSeeded } from './sampleData.js';

ensureDataDirs();

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Lazy one-time demo patient seeding (safe for serverless cold starts on Vercel)
let seedPromise: Promise<string> | null = null;
function ensureSeededOnce(): Promise<string> {
  if (!seedPromise) {
    seedPromise = ensureDemoPatientSeeded().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

app.use('/api', async (req: Request, _res: Response, next: NextFunction) => {
  if (req.path === '/health') {
    next();
    return;
  }
  try {
    await ensureSeededOnce();
    next();
  } catch (err) {
    next(err);
  }
});

// File upload storage (keeps original files on disk for preview & OCR)
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDataDirs();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES, files: 15 },
  fileFilter: (_req, file, cb) => {
    const allowedExt = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md'];
    const ext = path.extname(file.originalname).toLowerCase();
    const ok =
      allowedExt.includes(ext) ||
      file.mimetype === 'application/pdf' ||
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('text/');
    if (!ok) {
      cb(new Error(`Unsupported file type "${ext}". Upload PDF, PNG, JPG, WEBP, or TXT files.`));
      return;
    }
    cb(null, true);
  },
});

function formatApiError(err: unknown): { status: number; message: string; code: string; details?: string } {
  if (err instanceof GeminiConfigError) {
    return { status: 503, message: err.message, code: 'GEMINI_NOT_CONFIGURED' };
  }
  if (err instanceof GeminiResponseError) {
    return {
      status: 502,
      message: err.message,
      code: 'GEMINI_ERROR',
      details: err.rawOutput,
    };
  }
  if (err instanceof Error) {
    return { status: 500, message: err.message, code: 'INTERNAL_ERROR' };
  }
  return { status: 500, message: 'Unexpected server error.', code: 'INTERNAL_ERROR' };
}

function safeJsonParse<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function buildWorkspace(patientId: string) {
  const patient = getPatientById(patientId);
  if (!patient) return null;

  const rawDocs = listDocumentsByPatient(patientId);
  const documents = rawDocs.map((d) => ({
    id: d.id,
    patientId: d.patientId,
    fileName: d.fileName,
    originalName: d.originalName,
    documentType: d.documentType,
    mimeType: d.mimeType,
    fileSize: d.fileSize,
    pageCount: d.pageCount,
    uploadDate: d.uploadDate,
    documentDate: d.documentDate,
    facilityName: d.facilityName,
    extractedText: d.extractedText,
    pages: safeJsonParse<Array<{ pageNumber: number; text: string }>>(d.pagesJson) ?? [],
    extractionMethod: d.extractionMethod,
    needsOcr: d.needsOcr,
    status: d.status,
    errorMessage: d.errorMessage,
    aiExtraction: safeJsonParse<DocumentExtraction>(d.aiExtractionJson),
    analyzedAt: d.analyzedAt,
    fileUrl: `/api/documents/${d.id}/file`,
  }));

  const timelineRow = getLatestAnalysis(patientId, 'timeline');
  const comparisonRow = getLatestAnalysis(patientId, 'comparison');
  const conflictsRow = getLatestAnalysis(patientId, 'conflicts');
  const summaryRow = getLatestAnalysis(patientId, 'summary');

  const timeline = timelineRow ? safeJsonParse<TimelineOutput>(timelineRow.payloadJson) : null;
  const comparison = comparisonRow ? safeJsonParse<RecordComparison>(comparisonRow.payloadJson) : null;
  const rawConflicts = conflictsRow
    ? safeJsonParse<ConflictDetectionOutput>(conflictsRow.payloadJson)
    : null;
  const summary = summaryRow ? safeJsonParse<MedicalSummary>(summaryRow.payloadJson) : null;

  const reviews = getConflictReviews(patientId);
  const conflicts = rawConflicts
    ? {
        ...rawConflicts,
        conflicts: rawConflicts.conflicts.map((c) => {
          const rev = reviews[c.id];
          return rev
            ? {
                ...c,
                reviewStatus: rev.reviewStatus,
                clinicianNote: rev.clinicianNote,
                reviewedAt: rev.updatedAt,
              }
            : { ...c, clinicianNote: null, reviewedAt: null };
        }),
      }
    : null;

  // Build unified source facts index & aggregated clinical lists
  const allConditions: Array<Record<string, unknown>> = [];
  const allMedications: Array<Record<string, unknown>> = [];
  const allAllergies: Array<Record<string, unknown>> = [];
  const allProcedures: Array<Record<string, unknown>> = [];
  const allLabs: Array<Record<string, unknown>> = [];
  const allObservations: Array<Record<string, unknown>> = [];

  for (const d of documents) {
    const ex = d.aiExtraction;
    if (!ex) continue;
    const baseSource = {
      documentId: d.id,
      documentName: d.originalName,
      date: d.documentDate ?? ex.documentDate ?? null,
    };

    for (const c of ex.conditions) {
      allConditions.push({
        ...c,
        source: { ...baseSource, pageNumber: c.pageNumber, supportingQuote: c.supportingQuote, date: c.date ?? baseSource.date },
      });
    }
    for (const m of ex.medications) {
      allMedications.push({
        ...m,
        source: { ...baseSource, pageNumber: m.pageNumber, supportingQuote: m.supportingQuote, date: m.date ?? baseSource.date },
      });
    }
    for (const a of ex.allergies) {
      allAllergies.push({
        ...a,
        source: { ...baseSource, pageNumber: a.pageNumber, supportingQuote: a.supportingQuote, date: a.date ?? baseSource.date },
      });
    }
    for (const p of ex.procedures) {
      allProcedures.push({
        ...p,
        source: { ...baseSource, pageNumber: p.pageNumber, supportingQuote: p.supportingQuote, date: p.date ?? baseSource.date },
      });
    }
    for (const l of ex.labResults) {
      allLabs.push({
        ...l,
        source: { ...baseSource, pageNumber: l.pageNumber, supportingQuote: l.supportingQuote, date: l.date ?? baseSource.date },
      });
    }
    for (const o of ex.doctorObservations) {
      allObservations.push({
        ...o,
        source: { ...baseSource, pageNumber: o.pageNumber, supportingQuote: o.supportingQuote, date: o.date ?? baseSource.date },
      });
    }
  }

  // Last recorded medical event date
  const knownDates = [
    ...documents.map((d) => d.documentDate).filter(Boolean),
    ...(timeline?.events.filter((e) => e.date && !e.missingDate).map((e) => e.date) ?? []),
  ] as string[];
  knownDates.sort();
  const lastRecordedEvent = knownDates.length > 0 ? knownDates[knownDates.length - 1] : null;

  const analyzedDocsCount = documents.filter((d) => d.status === 'analyzed').length;
  const totalExtractedFacts =
    allConditions.length +
    allMedications.length +
    allAllergies.length +
    allProcedures.length +
    allLabs.length +
    allObservations.length;

  return {
    patient,
    stats: {
      documentCount: documents.length,
      analyzedDocumentCount: analyzedDocsCount,
      pendingDocumentCount: documents.length - analyzedDocsCount,
      eventCount: timeline?.events.length ?? 0,
      conflictCount: conflicts?.conflicts.length ?? 0,
      pendingConflictCount:
        conflicts?.conflicts.filter((c) => c.reviewStatus === 'pending_review').length ?? 0,
      highSeverityConflictCount:
        conflicts?.conflicts.filter((c) => c.severity === 'high').length ?? 0,
      lastRecordedEvent,
      totalExtractedFacts,
      missingDateCount: timeline?.missingDateCount ?? 0,
      duplicatePairsCount: timeline?.duplicatePairsCount ?? 0,
    },
    documents,
    aggregated: {
      conditions: allConditions,
      medications: allMedications,
      allergies: allAllergies,
      procedures: allProcedures,
      labResults: allLabs,
      observations: allObservations,
    },
    analyses: {
      timeline: timeline ? { data: timeline, modelUsed: timelineRow!.modelUsed, createdAt: timelineRow!.createdAt } : null,
      comparison: comparison ? { data: comparison, modelUsed: comparisonRow!.modelUsed, createdAt: comparisonRow!.createdAt } : null,
      conflicts: conflicts ? { data: conflicts, modelUsed: conflictsRow!.modelUsed, createdAt: conflictsRow!.createdAt } : null,
      summary: summary ? { data: summary, modelUsed: summaryRow!.modelUsed, createdAt: summaryRow!.createdAt } : null,
    },
    auditLogs: listAuditLogs(patientId, 30),
  };
}

// ============================================================
// Health & Configuration Route
// ============================================================
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    geminiConfigured: isGeminiConfigured(),
    model: getGeminiModel(),
    nodeVersion: process.version,
    timestamp: new Date().toISOString(),
  });
});

// ============================================================
// Patients Routes
// ============================================================
app.get('/api/patients', (_req: Request, res: Response) => {
  const patients = listPatients().map((p) => {
    const docs = listDocumentsByPatient(p.id);
    const conflictRow = getLatestAnalysis(p.id, 'conflicts');
    const conflictPayload = safeJsonParse<ConflictDetectionOutput>(conflictRow?.payloadJson);
    return {
      ...p,
      documentCount: docs.length,
      analyzedDocumentCount: docs.filter((d) => d.status === 'analyzed').length,
      conflictCount: conflictPayload?.conflicts.length ?? 0,
    };
  });
  res.json({ patients });
});

app.post('/api/patients', (req: Request, res: Response) => {
  const parsed = CreatePatientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid patient details', issues: parsed.error.issues });
    return;
  }
  const syntheticId =
    parsed.data.syntheticId ||
    `PT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  try {
    const patient = createPatient({
      syntheticId,
      fullName: parsed.data.fullName,
      age: parsed.data.age,
      sex: parsed.data.sex,
      dob: parsed.data.dob,
      bloodType: parsed.data.bloodType,
      clinicalContext: parsed.data.clinicalContext,
    });
    logAudit({
      patientId: patient.id,
      operation: 'create_patient',
      status: 'succeeded',
      message: `Created synthetic patient ${patient.syntheticId}.`,
    });
    res.status(201).json({ patient });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create patient.';
    res.status(400).json({ error: msg.includes('UNIQUE') ? 'Patient synthetic ID already exists.' : msg });
  }
});

app.delete('/api/patients/:patientId', (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const patient = getPatientById(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  // Remove uploaded files (keep sample PDFs intact for re-seeding)
  const docs = listDocumentsByPatient(patientId);
  for (const d of docs) {
    if (d.filePath.startsWith(UPLOADS_DIR) && fs.existsSync(d.filePath)) {
      fs.unlinkSync(d.filePath);
    }
  }
  deletePatient(patientId);
  res.json({ deleted: true });
});

app.get('/api/patients/:patientId/workspace', (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const workspace = buildWorkspace(patientId);
  if (!workspace) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  res.json(workspace);
});

// ============================================================
// Documents Routes
// ============================================================
app.post(
  '/api/patients/:patientId/documents',
  upload.array('files', 15),
  async (req: Request, res: Response) => {
    const patientId = String(req.params.patientId);
    const patient = getPatientById(patientId);
    if (!patient) {
      res.status(404).json({ error: 'Patient not found.' });
      return;
    }

    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: 'No files uploaded.' });
      return;
    }

    const defaultDocType = String(req.body.documentType || 'Other');
    const docTypesRaw = req.body.documentTypes;
    let docTypesList: string[] = [];
    if (typeof docTypesRaw === 'string') {
      try {
        docTypesList = JSON.parse(docTypesRaw);
      } catch {
        docTypesList = [docTypesRaw];
      }
    }

    const created: DocumentRecord[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const docType = docTypesList[i] || defaultDocType;
      try {
        const extracted = await extractTextFromFile(f.path, f.mimetype);
        const rec = insertDocument({
          patientId,
          fileName: f.filename,
          originalName: f.originalname,
          documentType: docType,
          mimeType: f.mimetype || 'application/octet-stream',
          filePath: f.path,
          fileSize: f.size,
          pageCount: extracted.pageCount,
          extractedText: extracted.fullText,
          pagesJson: JSON.stringify(extracted.pages),
          extractionMethod: extracted.extractionMethod,
          needsOcr: extracted.needsOcr,
          status: extracted.fullText.length > 0 ? 'text_extracted' : 'uploaded',
        });
        created.push(rec);
        logAudit({
          patientId,
          operation: 'upload_document',
          status: 'succeeded',
          message: `Uploaded "${f.originalname}" (${docType}, ${extracted.pageCount} page(s), ${
            extracted.needsOcr ? 'OCR required' : 'text extracted'
          }).`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to read document.';
        const rec = insertDocument({
          patientId,
          fileName: f.filename,
          originalName: f.originalname,
          documentType: docType,
          mimeType: f.mimetype || 'application/octet-stream',
          filePath: f.path,
          fileSize: f.size,
          pageCount: 1,
          extractedText: '',
          pagesJson: '[]',
          extractionMethod: 'pdf_requires_ocr',
          needsOcr: true,
          status: 'failed',
        });
        updateDocumentStatus(rec.id, 'failed', msg);
        created.push(getDocumentById(rec.id)!);
        logAudit({
          patientId,
          operation: 'upload_document',
          status: 'failed',
          message: `Text extraction error on "${f.originalname}": ${msg}`,
        });
      }
    }

    res.status(201).json({
      uploadedCount: created.length,
      documents: created,
    });
  }
);

app.get('/api/documents/:docId/file', (req: Request, res: Response) => {
  const doc = getDocumentById(String(req.params.docId));
  if (!doc || !fs.existsSync(doc.filePath)) {
    res.status(404).json({ error: 'Document file not found.' });
    return;
  }
  const download = req.query.download === '1';
  res.setHeader('Content-Type', doc.mimeType || 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${doc.originalName.replace(/"/g, '')}"`
  );
  fs.createReadStream(doc.filePath).pipe(res);
});

app.delete('/api/documents/:docId', (req: Request, res: Response) => {
  const doc = getDocumentById(String(req.params.docId));
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (doc.filePath.startsWith(UPLOADS_DIR) && fs.existsSync(doc.filePath)) {
    fs.unlinkSync(doc.filePath);
  }
  deleteDocument(doc.id);
  logAudit({
    patientId: doc.patientId,
    operation: 'delete_document',
    status: 'succeeded',
    message: `Removed document "${doc.originalName}".`,
  });
  res.json({ deleted: true });
});

// ============================================================
// Gemini AI Operations (Strictly Live, Server-Side, Validated)
// ============================================================

async function runSingleDocExtraction(doc: DocumentRecord) {
  updateDocumentStatus(doc.id, 'analyzing', null);
  logAudit({
    patientId: doc.patientId,
    operation: 'extract_document',
    status: 'started',
    message: `Sending "${doc.originalName}" to Gemini API for structured medical extraction${
      doc.needsOcr ? ' (multimodal OCR mode)' : ''
    }.`,
  });
  try {
    const result = await extractDocumentInfo(doc);
    saveDocumentExtraction(
      doc.id,
      JSON.stringify(result.data),
      result.data.documentDate,
      result.data.facilityName
    );
    logAudit({
      patientId: doc.patientId,
      operation: 'extract_document',
      status: 'succeeded',
      message: `Extracted facts from "${doc.originalName}" using ${result.modelUsed} (${result.data.conditions.length} conditions, ${result.data.medications.length} meds, ${result.data.allergies.length} allergies, ${result.data.labResults.length} labs).`,
    });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini extraction failed.';
    if (err instanceof GeminiConfigError) {
      updateDocumentStatus(
        doc.id,
        doc.extractedText.trim().length > 0 ? 'text_extracted' : 'uploaded',
        null
      );
    } else {
      updateDocumentStatus(doc.id, 'failed', msg);
    }
    logAudit({
      patientId: doc.patientId,
      operation: 'extract_document',
      status: 'failed',
      message: `Extraction failed for "${doc.originalName}": ${msg}`,
    });
    throw err;
  }
}

// Op #1 (Single doc)
app.post('/api/documents/:docId/extract', async (req: Request, res: Response) => {
  const doc = getDocumentById(String(req.params.docId));
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  try {
    const result = await runSingleDocExtraction(doc);
    res.json({ ok: true, modelUsed: result.modelUsed, ocrPerformed: result.ocrPerformed, extraction: result.data });
  } catch (err) {
    const e = formatApiError(err);
    res.status(e.status).json({ error: e.message, code: e.code, details: e.details });
  }
});

// Op #1 (All pending/failed documents for a patient)
app.post('/api/patients/:patientId/analyze/extract-all', async (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const patient = getPatientById(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const force = Boolean(req.body?.force);
  const docs = listDocumentsByPatient(patientId);
  const targets = force ? docs : docs.filter((d) => d.status !== 'analyzed');
  if (targets.length === 0) {
    res.json({ ok: true, extractedCount: 0, message: 'All documents are already analyzed.' });
    return;
  }

  const results: Array<{ documentId: string; fileName: string; ok: boolean; error?: string }> = [];
  for (const doc of targets) {
    try {
      await runSingleDocExtraction(doc);
      results.push({ documentId: doc.id, fileName: doc.originalName, ok: true });
    } catch (err) {
      if (err instanceof GeminiConfigError) {
        const e = formatApiError(err);
        res.status(e.status).json({ error: e.message, code: e.code });
        return;
      }
      results.push({
        documentId: doc.id,
        fileName: doc.originalName,
        ok: false,
        error: err instanceof Error ? err.message : 'Extraction failed.',
      });
    }
  }

  const failed = results.filter((r) => !r.ok);
  if (failed.length === results.length) {
    res.status(502).json({
      error: `All ${failed.length} document extractions failed. First error: ${failed[0].error}`,
      code: 'GEMINI_ERROR',
      results,
    });
    return;
  }

  res.json({
    ok: true,
    extractedCount: results.filter((r) => r.ok).length,
    failedCount: failed.length,
    results,
  });
});

// Op #2: Clinical Timeline
app.post('/api/patients/:patientId/analyze/timeline', async (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const patient = getPatientById(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const analyzedDocs = listDocumentsByPatient(patientId).filter((d) => d.aiExtractionJson);
  if (analyzedDocs.length === 0) {
    res.status(400).json({ error: 'Analyze at least one document with Gemini before generating the timeline.' });
    return;
  }
  try {
    logAudit({ patientId, operation: 'generate_timeline', status: 'started', message: `Generating timeline from ${analyzedDocs.length} analyzed document(s).` });
    const result = await generateClinicalTimeline(patient, analyzedDocs);
    saveAnalysis({
      patientId,
      operation: 'timeline',
      payload: result.data,
      modelUsed: result.modelUsed,
      sourceDocIds: analyzedDocs.map((d) => d.id),
    });
    logAudit({
      patientId,
      operation: 'generate_timeline',
      status: 'succeeded',
      message: `Generated timeline with ${result.data.events.length} events (${result.data.missingDateCount} missing dates, ${result.data.duplicatePairsCount} potential duplicates).`,
    });
    res.json({ ok: true, modelUsed: result.modelUsed, timeline: result.data });
  } catch (err) {
    const e = formatApiError(err);
    logAudit({ patientId, operation: 'generate_timeline', status: 'failed', message: e.message });
    res.status(e.status).json({ error: e.message, code: e.code, details: e.details });
  }
});

// Op #3: Record Comparison
app.post('/api/patients/:patientId/analyze/compare', async (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const patient = getPatientById(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const analyzedDocs = listDocumentsByPatient(patientId).filter((d) => d.aiExtractionJson);
  if (analyzedDocs.length === 0) {
    res.status(400).json({ error: 'Analyze at least one document with Gemini before comparing records.' });
    return;
  }
  try {
    logAudit({ patientId, operation: 'compare_records', status: 'started', message: `Comparing ${analyzedDocs.length} analyzed document(s).` });
    const result = await compareMedicalRecords(patient, analyzedDocs);
    saveAnalysis({
      patientId,
      operation: 'comparison',
      payload: result.data,
      modelUsed: result.modelUsed,
      sourceDocIds: analyzedDocs.map((d) => d.id),
    });
    logAudit({ patientId, operation: 'compare_records', status: 'succeeded', message: `Compared ${result.data.domains.length} clinical domains across records.` });
    res.json({ ok: true, modelUsed: result.modelUsed, comparison: result.data });
  } catch (err) {
    const e = formatApiError(err);
    logAudit({ patientId, operation: 'compare_records', status: 'failed', message: e.message });
    res.status(e.status).json({ error: e.message, code: e.code, details: e.details });
  }
});

// Op #4: Conflict Detection (SIGNATURE)
app.post('/api/patients/:patientId/analyze/conflicts', async (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const patient = getPatientById(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const analyzedDocs = listDocumentsByPatient(patientId).filter((d) => d.aiExtractionJson);
  if (analyzedDocs.length === 0) {
    res.status(400).json({ error: 'Analyze at least one document with Gemini before running conflict detection.' });
    return;
  }
  try {
    const compRow = getLatestAnalysis(patientId, 'comparison');
    const comp = compRow ? safeJsonParse<RecordComparison>(compRow.payloadJson) : null;
    logAudit({ patientId, operation: 'detect_conflicts', status: 'started', message: `Running conflict detection across ${analyzedDocs.length} analyzed document(s).` });
    const result = await detectConflicts(patient, analyzedDocs, comp);
    saveAnalysis({
      patientId,
      operation: 'conflicts',
      payload: result.data,
      modelUsed: result.modelUsed,
      sourceDocIds: analyzedDocs.map((d) => d.id),
    });
    logAudit({
      patientId,
      operation: 'detect_conflicts',
      status: 'succeeded',
      message: `Identified ${result.data.conflicts.length} potential record conflict(s) for clinician verification.`,
    });
    res.json({ ok: true, modelUsed: result.modelUsed, conflicts: result.data });
  } catch (err) {
    const e = formatApiError(err);
    logAudit({ patientId, operation: 'detect_conflicts', status: 'failed', message: e.message });
    res.status(e.status).json({ error: e.message, code: e.code, details: e.details });
  }
});

// Op #5: 5-Minute Clinical History Summary
app.post('/api/patients/:patientId/analyze/summary', async (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const patient = getPatientById(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const analyzedDocs = listDocumentsByPatient(patientId).filter((d) => d.aiExtractionJson);
  if (analyzedDocs.length === 0) {
    res.status(400).json({ error: 'Analyze at least one document with Gemini before generating the summary.' });
    return;
  }
  try {
    const conflictRow = getLatestAnalysis(patientId, 'conflicts');
    const conflicts = conflictRow
      ? safeJsonParse<ConflictDetectionOutput>(conflictRow.payloadJson)
      : null;
    logAudit({ patientId, operation: 'generate_summary', status: 'started', message: `Generating 5-minute doctor briefing from ${analyzedDocs.length} document(s).` });
    const result = await generateMedicalSummary(patient, analyzedDocs, conflicts);
    saveAnalysis({
      patientId,
      operation: 'summary',
      payload: result.data,
      modelUsed: result.modelUsed,
      sourceDocIds: analyzedDocs.map((d) => d.id),
    });
    logAudit({ patientId, operation: 'generate_summary', status: 'succeeded', message: `Generated AI clinical summary (${result.data.estimatedReadMinutes} min read).` });
    res.json({ ok: true, modelUsed: result.modelUsed, summary: result.data });
  } catch (err) {
    const e = formatApiError(err);
    logAudit({ patientId, operation: 'generate_summary', status: 'failed', message: e.message });
    res.status(e.status).json({ error: e.message, code: e.code, details: e.details });
  }
});

// Full End-to-End Orchestrator (runs all 5 Gemini operations sequentially)
app.post('/api/patients/:patientId/analyze/full-pipeline', async (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const patient = getPatientById(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const docs = listDocumentsByPatient(patientId);
  if (docs.length === 0) {
    res.status(400).json({ error: 'Upload at least one medical document first.' });
    return;
  }

  try {
    const force = Boolean(req.body?.force);
    const toExtract = force ? docs : docs.filter((d) => d.status !== 'analyzed');
    const docErrors: string[] = [];

    for (const d of toExtract) {
      try {
        await runSingleDocExtraction(d);
      } catch (err) {
        if (err instanceof GeminiConfigError) throw err;
        docErrors.push(`${d.originalName}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }

    const analyzedDocs = listDocumentsByPatient(patientId).filter((d) => d.aiExtractionJson);
    if (analyzedDocs.length === 0) {
      throw new GeminiResponseError(
        `No documents could be extracted. ${docErrors.join(' | ')}`
      );
    }

    const docIds = analyzedDocs.map((d) => d.id);

    const timelineRes = await generateClinicalTimeline(patient, analyzedDocs);
    saveAnalysis({ patientId, operation: 'timeline', payload: timelineRes.data, modelUsed: timelineRes.modelUsed, sourceDocIds: docIds });

    const comparisonRes = await compareMedicalRecords(patient, analyzedDocs);
    saveAnalysis({ patientId, operation: 'comparison', payload: comparisonRes.data, modelUsed: comparisonRes.modelUsed, sourceDocIds: docIds });

    const conflictsRes = await detectConflicts(patient, analyzedDocs, comparisonRes.data);
    saveAnalysis({ patientId, operation: 'conflicts', payload: conflictsRes.data, modelUsed: conflictsRes.modelUsed, sourceDocIds: docIds });

    const summaryRes = await generateMedicalSummary(patient, analyzedDocs, conflictsRes.data);
    saveAnalysis({ patientId, operation: 'summary', payload: summaryRes.data, modelUsed: summaryRes.modelUsed, sourceDocIds: docIds });

    logAudit({
      patientId,
      operation: 'full_pipeline',
      status: 'succeeded',
      message: `Full 5-stage Gemini pipeline completed across ${analyzedDocs.length} document(s). Found ${timelineRes.data.events.length} timeline events and ${conflictsRes.data.conflicts.length} potential conflict(s).`,
    });

    res.json({
      ok: true,
      analyzedDocsCount: analyzedDocs.length,
      docErrors,
      eventCount: timelineRes.data.events.length,
      conflictCount: conflictsRes.data.conflicts.length,
      modelUsed: summaryRes.modelUsed,
    });
  } catch (err) {
    const e = formatApiError(err);
    logAudit({ patientId, operation: 'full_pipeline', status: 'failed', message: e.message });
    res.status(e.status).json({ error: e.message, code: e.code, details: e.details });
  }
});

// ============================================================
// Conflict Review Status Update (Clinician Controlled)
// ============================================================
app.patch('/api/patients/:patientId/conflicts/:conflictId', (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const conflictId = String(req.params.conflictId);
  const parsed = UpdateConflictStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid conflict review status.', issues: parsed.error.issues });
    return;
  }
  const updated = upsertConflictReview({
    patientId,
    conflictId,
    reviewStatus: parsed.data.reviewStatus,
    clinicianNote: parsed.data.clinicianNote,
  });
  logAudit({
    patientId,
    operation: 'update_conflict_review',
    status: 'succeeded',
    message: `Clinician updated conflict ${conflictId} status to "${parsed.data.reviewStatus}".`,
  });
  res.json({ review: updated });
});

// ============================================================
// Downloadable Patient History Summary Export
// ============================================================
app.get('/api/patients/:patientId/export', (req: Request, res: Response) => {
  const patientId = String(req.params.patientId);
  const format = String(req.query.format || 'md').toLowerCase();
  const ws = buildWorkspace(patientId);
  if (!ws) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="MediTrace_${ws.patient.syntheticId}_Summary.json"`
    );
    res.send(JSON.stringify(ws, null, 2));
    return;
  }

  // Markdown Clinical Briefing Export
  const lines: string[] = [];
  lines.push(`# MediTrace AI — Patient Medical History Briefing`);
  lines.push(`**Generated:** ${new Date().toISOString()}`);
  lines.push(`**Patient ID (Synthetic):** ${ws.patient.syntheticId}`);
  lines.push(`**Patient:** ${ws.patient.fullName} | Age: ${ws.patient.age} | Sex: ${ws.patient.sex} | Blood Type: ${ws.patient.bloodType}`);
  lines.push(`**Documents:** ${ws.stats.documentCount} total (${ws.stats.analyzedDocumentCount} analyzed by Gemini)`);
  lines.push(`**Timeline Events:** ${ws.stats.eventCount} | **Flagged Conflicts:** ${ws.stats.conflictCount}`);
  lines.push('');
  lines.push('> **CLINICAL SAFETY NOTICE:** Synthetic demonstration prototype for clinical decision support only. Not an independent diagnosis or treatment recommendation. Conflicts require qualified clinician verification.');
  lines.push('');

  if (ws.analyses.summary) {
    const s = ws.analyses.summary.data;
    lines.push(`## Five-Minute Doctor Briefing`);
    lines.push(`**${s.headline}** (~${s.estimatedReadMinutes} min read)`);
    lines.push('');
    lines.push(s.fiveMinuteBriefing);
    lines.push('');
    const addSection = (title: string, items: typeof s.importantConditions) => {
      if (items.length === 0) return;
      lines.push(`### ${title}`);
      for (const item of items) {
        const cites = item.citations
          .map((c) => `${c.documentName}${c.pageNumber ? ` p.${c.pageNumber}` : ''}`)
          .join('; ');
        lines.push(`- ${item.text} *(confidence: ${item.confidence}${cites ? ` | Source: ${cites}` : ''})*`);
      }
      lines.push('');
    };
    addSection('Important Conditions', s.importantConditions);
    addSection('Known Allergies', s.knownAllergies);
    addSection('Current & Previous Medications', s.currentAndPreviousMedications);
    addSection('Previous Hospital Visits', s.previousHospitalVisits);
    addSection('Important Lab Findings', s.importantLabFindings);
    addSection('Recent Developments', s.recentDevelopments);
    addSection('Unresolved Information & Missing Details', s.unresolvedInformation);
  } else {
    lines.push(`## Five-Minute Doctor Briefing`);
    lines.push(`_Not yet generated. Run Gemini AI analysis to generate the clinical summary._`);
    lines.push('');
  }

  if (ws.analyses.conflicts && ws.analyses.conflicts.data.conflicts.length > 0) {
    lines.push(`## Flagged Medical Record Conflicts (${ws.analyses.conflicts.data.conflicts.length})`);
    for (const c of ws.analyses.conflicts.data.conflicts) {
      lines.push(`### [${c.severity.toUpperCase()}] ${c.title} (${c.category})`);
      lines.push(`- **Document A (${c.documentARef.documentName}${c.documentARef.pageNumber ? ` p.${c.documentARef.pageNumber}` : ''}):** ${c.documentAStatement}`);
      lines.push(`- **Document B (${c.documentBRef.documentName}${c.documentBRef.pageNumber ? ` p.${c.documentBRef.pageNumber}` : ''}):** ${c.documentBStatement}`);
      lines.push(`- **Explanation:** ${c.explanation}`);
      lines.push(`- **Review Status:** ${c.reviewStatus}`);
      lines.push('');
    }
  }

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="MediTrace_${ws.patient.syntheticId}_Briefing.md"`
  );
  res.send(lines.join('\n'));
});

// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Express error handler (including multer upload errors)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({ error: err.message || 'Request failed.' });
});

// Bootstrap synthetic demo patient + PDFs, then start listening (skipped on Vercel serverless)
async function start() {
  try {
    const demoId = await ensureSeededOnce();
    console.log(`[MediTrace AI] Synthetic demo patient ready (id: ${demoId})`);
  } catch (err) {
    console.error('[MediTrace AI] Demo seeding warning:', err);
  }

  app.listen(PORT, () => {
    console.log(`[MediTrace AI] Backend API listening on http://localhost:${PORT}`);
    console.log(
      `[MediTrace AI] Gemini API configured: ${isGeminiConfigured() ? `YES (${getGeminiModel()})` : 'NO — set GEMINI_API_KEY in .env'}`
    );
  });
}

// Silence unused import lint
void newId;
if (!process.env.VERCEL) {
  start();
}

export default app;
