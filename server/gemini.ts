import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { getGeminiApiKey, getGeminiModel } from './config.js';
import {
  DocumentExtractionSchema,
  TimelineOutputSchema,
  RecordComparisonSchema,
  ConflictDetectionOutputSchema,
  MedicalSummarySchema,
  type DocumentExtraction,
  type TimelineOutput,
  type RecordComparison,
  type ConflictDetectionOutput,
  type MedicalSummary,
} from './schemas.js';
import type { DocumentRecord, PatientRecord } from './db.js';

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
  }
}

export class GeminiResponseError extends Error {
  constructor(message: string, public rawOutput?: string) {
    super(message);
    this.name = 'GeminiResponseError';
  }
}

function getClient(): { ai: GoogleGenAI; model: string } {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured on the server. Add it to your .env file and restart the backend to enable real Gemini AI analysis.'
    );
  }
  return {
    ai: new GoogleGenAI({ apiKey }),
    model: getGeminiModel(),
  };
}

function parseJsonStrict(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new GeminiResponseError('Gemini returned an empty response.');
  }
  // Strip accidental markdown fences if any
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    // Attempt extracting outermost JSON object
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new GeminiResponseError(
      'Gemini returned invalid JSON that could not be parsed.',
      trimmed.slice(0, 800)
    );
  }
}

async function generateValidatedJson<T>(options: {
  operationName: string;
  systemInstruction: string;
  contents: Array<Record<string, unknown>> | string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  temperature?: number;
}): Promise<{ data: T; modelUsed: string }> {
  const { ai, model } = getClient();
  const maxAttempts = 2;
  let lastError: GeminiResponseError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let rawText = '';
    try {
      const response = await ai.models.generateContent({
        model,
        contents: options.contents as never,
        config: {
          systemInstruction:
            attempt === 1
              ? options.systemInstruction
              : `${options.systemInstruction}\nCRITICAL: Output strictly valid RFC 8259 JSON. Every property name MUST be wrapped in double quotes with no trailing commas.`,
          responseMimeType: 'application/json',
          temperature: attempt === 1 ? (options.temperature ?? 0.1) : 0,
        },
      });
      rawText = response.text ?? '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new GeminiResponseError(
        `Gemini API call failed during ${options.operationName}: ${msg}`
      );
    }

    let parsed: unknown;
    try {
      parsed = parseJsonStrict(rawText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON';
      lastError = new GeminiResponseError(
        `Failed to parse JSON from Gemini during ${options.operationName}: ${msg}`,
        rawText.slice(0, 1000)
      );
      if (attempt < maxAttempts) continue;
      throw lastError;
    }

    const validation = options.schema.safeParse(parsed);
    if (!validation.success) {
      const issues = validation.error.issues
        .slice(0, 6)
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; ');
      lastError = new GeminiResponseError(
        `Gemini JSON failed schema validation during ${options.operationName}: ${issues}`,
        rawText.slice(0, 1000)
      );
      if (attempt < maxAttempts) continue;
      throw lastError;
    }

    return { data: validation.data, modelUsed: model };
  }

  throw lastError ?? new GeminiResponseError(`Gemini failed during ${options.operationName}.`);
}

/**
 * Helper to build a structured bundle of extracted facts across all analyzed docs.
 */
function buildCorpusContext(docs: DocumentRecord[]) {
  return docs
    .filter((d) => d.aiExtractionJson)
    .map((d) => ({
      documentId: d.id,
      documentName: d.originalName,
      documentType: d.documentType,
      documentDate: d.documentDate ?? 'unknown',
      facilityName: d.facilityName ?? 'unknown',
      pageCount: d.pageCount,
      extraction: JSON.parse(d.aiExtractionJson!),
    }));
}

function getValidDocLookup(docs: DocumentRecord[]) {
  const byId = new Map<string, DocumentRecord>();
  for (const d of docs) byId.set(d.id, d);
  return byId;
}

function sanitizeSourceRef(
  ref: { documentId: string; documentName: string; pageNumber: number | null; supportingQuote: string; date: string | null },
  docById: Map<string, DocumentRecord>,
  fallbackDoc?: DocumentRecord
) {
  const matched = docById.get(ref.documentId) ?? fallbackDoc;
  if (!matched) return ref;
  return {
    documentId: matched.id,
    documentName: matched.originalName,
    pageNumber: ref.pageNumber ?? null,
    supportingQuote: ref.supportingQuote ?? '',
    date: ref.date ?? matched.documentDate ?? null,
  };
}

// ============================================================
// OPERATION 1: Medical Document Information Extraction (+ OCR)
// ============================================================
export async function extractDocumentInfo(
  doc: DocumentRecord
): Promise<{ data: DocumentExtraction; modelUsed: string; ocrPerformed: boolean }> {
  const useMultimodal = doc.needsOcr || doc.extractedText.trim().length < 40;
  const parts: Array<Record<string, unknown>> = [];

  const systemInstruction = `You are MediTrace AI, a clinical document information extraction system.
STRICT SAFETY & ACCURACY RULES:
1. Extract ONLY facts explicitly present in the provided medical document.
2. NEVER invent, infer, or fabricate missing information. Use null or "unknown" when missing.
3. Do NOT diagnose independently or recommend treatment/medication changes.
4. For EVERY extracted item, include the exact pageNumber (1-based integer if visible/marked, else null) and a verbatim supportingQuote from the document text.
5. Assign honest confidence: "high" (explicitly stated and clear), "medium" (implied by phrasing or slightly ambiguous), "low" (poor scan/partial text), or "uncertain" (explicitly hedged e.g. "possible", "patient reports", "unverified", "date unknown").
6. Include any clinically relevant uncertaintyNote (e.g., "Patient-reported, unverified", "Date not specified in record").
7. Return ONLY valid JSON matching the exact schema requested.`;

  const schemaPrompt = `Document metadata:
- documentName: "${doc.originalName}"
- documentType: "${doc.documentType}"
- pageCount: ${doc.pageCount}

Extract structured JSON with these exact top-level keys:
{
  "patientInfo": { "name": string|null, "age": string|null, "sex": string|null, "mrnOrId": string|null, "dob": string|null, "bloodType": string|null, "facility": string|null },
  "documentDate": "YYYY-MM-DD" | string | null,
  "facilityName": string | null,
  "conditions": [{ "name": string, "status": "active"|"resolved"|"historical"|"suspected"|"unknown", "date": string|null, "details": string|null, "confidence": "high"|"medium"|"low"|"uncertain", "uncertaintyNote": string|null, "pageNumber": number|null, "supportingQuote": string }],
  "medications": [{ "name": string, "dosage": string|null, "frequency": string|null, "route": string|null, "status": "active"|"previous"|"discontinued"|"prn"|"started"|"modified"|"unknown", "date": string|null, "reasonOrNote": string|null, "confidence": "high"|"medium"|"low"|"uncertain", "uncertaintyNote": string|null, "pageNumber": number|null, "supportingQuote": string }],
  "allergies": [{ "substance": string, "reaction": string|null, "severity": "mild"|"moderate"|"severe"|"none_reported"|"unknown", "status": "confirmed"|"reported"|"uncertain"|"nkda"|"unknown", "date": string|null, "confidence": "high"|"medium"|"low"|"uncertain", "uncertaintyNote": string|null, "pageNumber": number|null, "supportingQuote": string }],
  "procedures": [{ "name": string, "date": string|null, "findings": string|null, "confidence": "high"|"medium"|"low"|"uncertain", "uncertaintyNote": string|null, "pageNumber": number|null, "supportingQuote": string }],
  "labResults": [{ "testName": string, "value": string, "unit": string|null, "referenceRange": string|null, "flag": "normal"|"high"|"low"|"critical"|"abnormal"|"unknown", "date": string|null, "confidence": "high"|"medium"|"low"|"uncertain", "uncertaintyNote": string|null, "pageNumber": number|null, "supportingQuote": string }],
  "importantDates": [{ "date": string, "event": string, "pageNumber": number|null, "supportingQuote": string }],
  "doctorObservations": [{ "observation": string, "category": "clinical_note"|"plan"|"follow_up"|"history"|"warning"|"unresolved"|"other", "date": string|null, "confidence": "high"|"medium"|"low"|"uncertain", "uncertaintyNote": string|null, "pageNumber": number|null, "supportingQuote": string }],
  "ocrNotes": string | null
}
Note: Capture ALL allergies including "No Known Drug Allergies" / "NKDA" entries with status "nkda" and severity "none_reported", as well as any uncertain patient-reported reactions. Capture discontinued medications accurately with status "discontinued". Capture missing/unknown dates and pending follow-ups in doctorObservations (category "unresolved").`;

  let ocrPerformed = false;
  if (useMultimodal && fs.existsSync(doc.filePath)) {
    const fileBytes = fs.readFileSync(doc.filePath);
    const mime = doc.mimeType || 'application/pdf';
    parts.push({
      role: 'user',
      parts: [
        {
          inlineData: {
            mimeType: mime,
            data: fileBytes.toString('base64'),
          },
        },
        {
          text: `${schemaPrompt}\n\nPerform OCR / visual reading on this uploaded medical document and populate "ocrNotes" summarizing readability or handwriting uncertainty.`,
        },
      ],
    });
    ocrPerformed = true;
  } else {
    parts.push({
      role: 'user',
      parts: [
        {
          text: `${schemaPrompt}\n\nDOCUMENT TEXT (with page markers):\n${doc.extractedText}`,
        },
      ],
    });
  }

  const { data, modelUsed } = await generateValidatedJson({
    operationName: `extractDocumentInfo (${doc.originalName})`,
    systemInstruction,
    contents: parts,
    schema: DocumentExtractionSchema,
    temperature: 0.1,
  });

  return { data, modelUsed, ocrPerformed };
}

// ============================================================
// OPERATION 2: Structured Clinical Timeline Generation
// ============================================================
export async function generateClinicalTimeline(
  patient: PatientRecord,
  docs: DocumentRecord[]
): Promise<{ data: TimelineOutput; modelUsed: string }> {
  const corpus = buildCorpusContext(docs);
  if (corpus.length === 0) {
    throw new GeminiResponseError('No analyzed documents available to build a timeline.');
  }

  const systemInstruction = `You are MediTrace AI's clinical timeline synthesis engine.
Rules:
1. Consolidate extracted medical facts across all provided documents into a single chronological timeline.
2. Sort events chronologically from earliest known date to latest known date. Place events with missing/unknown dates at the end with missingDate: true and displayDate: "Date Unknown".
3. Do NOT fabricate dates. If a source says "date unknown" or omits the date, set date: null and missingDate: true.
4. Detect likely duplicate events reported across multiple documents: set possibleDuplicateOf to the earlier event id and explain in duplicateReason. Do NOT silently drop them — preserve full traceability!
5. Every event MUST reference an exact documentId and documentName from the provided corpus, plus pageNumber and supportingQuote.
6. Return ONLY valid JSON.`;

  const prompt = `Patient: ${patient.fullName} (Synthetic ID: ${patient.syntheticId}, Age: ${patient.age}, Sex: ${patient.sex})

Extracted document corpus (JSON):
${JSON.stringify(corpus)}

Generate JSON with this exact schema:
{
  "events": [
    {
      "id": "evt_1",
      "date": "YYYY-MM-DD" | null,
      "displayDate": "YYYY-MM-DD" | "May 2016" | "Date Unknown",
      "missingDate": boolean,
      "category": "diagnosis"|"hospital_visit"|"prescription"|"laboratory"|"procedure"|"observation"|"allergy",
      "title": string,
      "summary": string,
      "facility": string | null,
      "confidence": "high"|"medium"|"low"|"uncertain",
      "uncertaintyNote": string | null,
      "possibleDuplicateOf": string | null,
      "duplicateReason": string | null,
      "source": {
        "documentId": string,
        "documentName": string,
        "pageNumber": number | null,
        "supportingQuote": string,
        "date": string | null
      }
    }
  ],
  "missingDateCount": number,
  "duplicatePairsCount": number,
  "dateSpan": { "earliest": string | null, "latest": string | null }
}
Aim for comprehensive, high-signal clinical events (hospital visits, key diagnoses, medication starts/stops/changes, allergy notations, lab panels/notable values, procedures including unknown-date procedures, pending/unresolved items).`;

  const { data, modelUsed } = await generateValidatedJson({
    operationName: 'generateClinicalTimeline',
    systemInstruction,
    contents: prompt,
    schema: TimelineOutputSchema,
    temperature: 0.1,
  });

  const docById = getValidDocLookup(docs);
  const events = data.events.map((e, idx) => ({
    ...e,
    id: e.id || `evt_${idx + 1}`,
    source: sanitizeSourceRef(e.source, docById),
  }));

  // Ensure deterministic chronological sorting while keeping missing-date events at the bottom
  events.sort((a, b) => {
    if (a.missingDate && !b.missingDate) return 1;
    if (!a.missingDate && b.missingDate) return -1;
    const da = a.date ?? a.displayDate;
    const db = b.date ?? b.displayDate;
    return da.localeCompare(db);
  });

  const missingDateCount = events.filter((e) => e.missingDate || !e.date).length;
  const duplicatePairsCount = events.filter((e) => Boolean(e.possibleDuplicateOf)).length;

  return {
    data: { ...data, events, missingDateCount, duplicatePairsCount },
    modelUsed,
  };
}

// ============================================================
// OPERATION 3: Medical Record Comparison
// ============================================================
export async function compareMedicalRecords(
  patient: PatientRecord,
  docs: DocumentRecord[]
): Promise<{ data: RecordComparison; modelUsed: string }> {
  const corpus = buildCorpusContext(docs);
  if (corpus.length === 0) {
    throw new GeminiResponseError('No analyzed documents available to compare.');
  }

  const systemInstruction = `You are MediTrace AI's cross-document medical record comparison engine.
Compare extracted medical records across hospitals, prescriptions, lab reports, and discharge summaries.
Rules:
1. Evaluate each clinical domain objectively: medications, allergies, diagnoses, dates, procedures, labs, completeness.
2. NEVER decide which hospital/document is correct when records disagree. Simply describe the comparison neutrally.
3. Explicitly identify missing medical history gaps and unresolved follow-ups.
4. Ground all document names in the provided corpus.
5. Return ONLY valid JSON.`;

  const prompt = `Patient: ${patient.fullName} (Synthetic ID: ${patient.syntheticId})

Extracted document corpus (JSON):
${JSON.stringify(corpus)}

Return JSON with this exact schema:
{
  "domains": [
    {
      "domain": "medications"|"allergies"|"diagnoses"|"dates"|"procedures"|"labs"|"completeness",
      "status": "consistent"|"discrepancy_detected"|"incomplete"|"insufficient_data",
      "summary": string,
      "documentsCompared": [string],
      "notableFindings": [string]
    }
  ],
  "missingHistoryGaps": [
    {
      "gap": string,
      "whyItMatters": string,
      "mentionedInDocumentId": string | null,
      "mentionedInDocumentName": string | null
    }
  ],
  "overallComparisonNote": string
}`;

  return generateValidatedJson({
    operationName: 'compareMedicalRecords',
    systemInstruction,
    contents: prompt,
    schema: RecordComparisonSchema,
    temperature: 0.1,
  });
}

// ============================================================
// OPERATION 4: Medical Record Conflict Identification (SIGNATURE)
// ============================================================
export async function detectConflicts(
  patient: PatientRecord,
  docs: DocumentRecord[],
  comparison?: RecordComparison | null
): Promise<{ data: ConflictDetectionOutput; modelUsed: string }> {
  const corpus = buildCorpusContext(docs);
  if (corpus.length === 0) {
    throw new GeminiResponseError('No analyzed documents available for conflict detection.');
  }

  const systemInstruction = `You are MediTrace AI's signature Medical Record Conflict Detection engine.
CRITICAL CLINICAL SAFETY MANDATE:
1. Compare all documents carefully to detect EVERY clinically meaningful conflict or inconsistency:
   - medication_status: Active in one document vs discontinued/stopped in another (or omitted during reconciliation).
   - medication_dose: Conflicting doses/frequencies for the same medication without documented titration.
   - allergy_conflict: Recorded drug allergy (e.g., Penicillin) in one record vs "No Known Drug Allergies / NKDA" or unverified conflicting allergy in another.
   - date_discrepancy: Different dates reported for the same hospitalization, surgery, diagnosis, or event.
   - diagnosis_inconsistency: Contradictory clinical statements/diagnoses (e.g., "CKD Stage 2" vs "normal renal function").
   - missing_history: Critical missing dates (e.g., prior surgery date unknown) or incomplete follow-ups referenced across records.
2. NEVER decide which document is right! NEVER resolve a conflict automatically!
3. Every conflict MUST cite Document A and Document B with exact documentId, documentName, pageNumber, supportingQuote, and date. (For missing_history from a single record, documentBRef may reference the most relevant corroborating/omitting record or same record explaining the omission.)
4. Set reviewStatus to "pending_review" on every newly detected conflict.
5. Assign severity: "high" (allergy conflicts, active-vs-discontinued high-risk meds, major contradictory diagnoses), "medium" (date discrepancies, dose mismatches, unclear substitutions), "low" (minor missing details).
6. Return ONLY valid JSON.`;

  const prompt = `Patient: ${patient.fullName} (Synthetic ID: ${patient.syntheticId})

Cross-document comparison context (may be null):
${JSON.stringify(comparison ?? null)}

Extracted document corpus (JSON):
${JSON.stringify(corpus)}

Return JSON with this exact schema:
{
  "conflicts": [
    {
      "id": "cnf_1",
      "category": "medication_status"|"medication_dose"|"allergy_conflict"|"date_discrepancy"|"diagnosis_inconsistency"|"missing_history"|"other",
      "severity": "high"|"medium"|"low",
      "title": string,
      "documentAStatement": string,
      "documentARef": {
        "documentId": string,
        "documentName": string,
        "pageNumber": number | null,
        "supportingQuote": string,
        "date": string | null
      },
      "documentBStatement": string,
      "documentBRef": {
        "documentId": string,
        "documentName": string,
        "pageNumber": number | null,
        "supportingQuote": string,
        "date": string | null
      },
      "explanation": string,
      "clinicalAttentionNote": string,
      "reviewStatus": "pending_review"
    }
  ],
  "disclaimer": "Flagged inconsistencies require qualified clinician verification. MediTrace AI does not determine which record is correct."
}`;

  const { data, modelUsed } = await generateValidatedJson({
    operationName: 'detectConflicts',
    systemInstruction,
    contents: prompt,
    schema: ConflictDetectionOutputSchema,
    temperature: 0.1,
  });

  const docById = getValidDocLookup(docs);
  const conflicts = data.conflicts.map((c, idx) => ({
    ...c,
    id: c.id || `cnf_${idx + 1}`,
    reviewStatus: 'pending_review' as const,
    documentARef: sanitizeSourceRef(c.documentARef, docById),
    documentBRef: sanitizeSourceRef(c.documentBRef, docById),
  }));

  // Sort high -> medium -> low
  const rank = { high: 0, medium: 1, low: 2 };
  conflicts.sort((a, b) => rank[a.severity] - rank[b.severity]);

  return { data: { ...data, conflicts }, modelUsed };
}

// ============================================================
// OPERATION 5: AI Medical History Summary (5-Minute Briefing)
// ============================================================
export async function generateMedicalSummary(
  patient: PatientRecord,
  docs: DocumentRecord[],
  conflicts?: ConflictDetectionOutput | null
): Promise<{ data: MedicalSummary; modelUsed: string }> {
  const corpus = buildCorpusContext(docs);
  if (corpus.length === 0) {
    throw new GeminiResponseError('No analyzed documents available to generate a summary.');
  }

  const systemInstruction = `You are MediTrace AI's clinical briefing generator.
Your mission: help a busy physician accurately understand a patient's fragmented multi-year medical history within 5 minutes.
STRICT RULES:
1. Every factual bullet MUST contain at least one citation referencing the exact documentId, documentName, pageNumber, supportingQuote, and date from the provided corpus.
2. NEVER invent facts, diagnoses, or recommendations. Do NOT prescribe or suggest changing medications.
3. Explicitly call out conflicting records (referencing conflict count/items) as "Requires clinician verification" rather than choosing one version.
4. Clearly mark uncertain/patient-reported/unverified items with confidence "uncertain" or "low" and an uncertaintyNote.
5. Keep language crisp, clinical, objective, and scannable.
6. Return ONLY valid JSON.`;

  const prompt = `Patient: ${patient.fullName} (Synthetic ID: ${patient.syntheticId}, Age: ${patient.age}, Sex: ${patient.sex})

Detected conflicts (for neutral flagging only — do NOT resolve them):
${JSON.stringify(conflicts?.conflicts ?? [])}

Extracted document corpus (JSON):
${JSON.stringify(corpus)}

Return JSON with this exact schema:
{
  "headline": string,
  "fiveMinuteBriefing": string (concise 1-2 paragraph executive clinical briefing designed to be read in under 5 minutes, noting key conditions, meds, allergies, lab trends, and any flagged record conflicts),
  "estimatedReadMinutes": number (1 to 5),
  "importantConditions": [{ "text": string, "confidence": "high"|"medium"|"low"|"uncertain", "uncertaintyNote": string|null, "citations": [{ "documentId": string, "documentName": string, "pageNumber": number|null, "supportingQuote": string, "date": string|null }] }],
  "previousHospitalVisits": [same bullet schema],
  "currentAndPreviousMedications": [same bullet schema],
  "knownAllergies": [same bullet schema],
  "importantLabFindings": [same bullet schema],
  "recentDevelopments": [same bullet schema],
  "unresolvedInformation": [same bullet schema],
  "safetyDisclaimer": "Clinical decision-support summary only. Verify all facts against original source documents. Not an independent diagnosis or treatment plan."
}`;

  const { data, modelUsed } = await generateValidatedJson({
    operationName: 'generateMedicalSummary',
    systemInstruction,
    contents: prompt,
    schema: MedicalSummarySchema,
    temperature: 0.15,
  });

  const docById = getValidDocLookup(docs);
  const sanitizeBullets = (bullets: MedicalSummary['importantConditions']) =>
    bullets.map((b) => ({
      ...b,
      citations: b.citations.map((c) => sanitizeSourceRef(c, docById)),
    }));

  return {
    data: {
      ...data,
      importantConditions: sanitizeBullets(data.importantConditions),
      previousHospitalVisits: sanitizeBullets(data.previousHospitalVisits),
      currentAndPreviousMedications: sanitizeBullets(data.currentAndPreviousMedications),
      knownAllergies: sanitizeBullets(data.knownAllergies),
      importantLabFindings: sanitizeBullets(data.importantLabFindings),
      recentDevelopments: sanitizeBullets(data.recentDevelopments),
      unresolvedInformation: sanitizeBullets(data.unresolvedInformation),
    },
    modelUsed,
  };
}
