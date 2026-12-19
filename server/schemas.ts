import { z } from 'zod';

export const ConfidenceSchema = z.enum(['high', 'medium', 'low', 'uncertain']);

export const SourceRefSchema = z.object({
  documentId: z.string().min(1),
  documentName: z.string().min(1),
  pageNumber: z.number().int().positive().nullable().default(null),
  supportingQuote: z.string().default(''),
  date: z.string().nullable().default(null),
});

export const FactBaseSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(1),
  value: z.string().default('unknown'),
  date: z.string().nullable().default(null),
  confidence: ConfidenceSchema.default('medium'),
  uncertaintyNote: z.string().nullable().default(null),
  source: SourceRefSchema,
});

// 1. Document Extraction Schema (returned by Gemini Op #1)
export const DocumentExtractionSchema = z.object({
  patientInfo: z
    .object({
      name: z.string().nullable().default(null),
      age: z.string().nullable().default(null),
      sex: z.string().nullable().default(null),
      mrnOrId: z.string().nullable().default(null),
      dob: z.string().nullable().default(null),
      bloodType: z.string().nullable().default(null),
      facility: z.string().nullable().default(null),
    })
    .default({}),
  documentDate: z.string().nullable().default(null),
  facilityName: z.string().nullable().default(null),
  conditions: z
    .array(
      z.object({
        name: z.string().min(1),
        status: z
          .enum(['active', 'resolved', 'historical', 'suspected', 'unknown'])
          .default('unknown'),
        date: z.string().nullable().default(null),
        details: z.string().nullable().default(null),
        confidence: ConfidenceSchema.default('medium'),
        uncertaintyNote: z.string().nullable().default(null),
        pageNumber: z.number().int().positive().nullable().default(null),
        supportingQuote: z.string().default(''),
      })
    )
    .default([]),
  medications: z
    .array(
      z.object({
        name: z.string().min(1),
        dosage: z.string().nullable().default(null),
        frequency: z.string().nullable().default(null),
        route: z.string().nullable().default(null),
        status: z
          .enum(['active', 'previous', 'discontinued', 'prn', 'started', 'modified', 'unknown'])
          .default('unknown'),
        date: z.string().nullable().default(null),
        reasonOrNote: z.string().nullable().default(null),
        confidence: ConfidenceSchema.default('medium'),
        uncertaintyNote: z.string().nullable().default(null),
        pageNumber: z.number().int().positive().nullable().default(null),
        supportingQuote: z.string().default(''),
      })
    )
    .default([]),
  allergies: z
    .array(
      z.object({
        substance: z.string().min(1),
        reaction: z.string().nullable().default(null),
        severity: z
          .enum(['mild', 'moderate', 'severe', 'none_reported', 'unknown'])
          .default('unknown'),
        status: z
          .enum(['confirmed', 'reported', 'uncertain', 'nkda', 'unknown'])
          .default('unknown'),
        date: z.string().nullable().default(null),
        confidence: ConfidenceSchema.default('medium'),
        uncertaintyNote: z.string().nullable().default(null),
        pageNumber: z.number().int().positive().nullable().default(null),
        supportingQuote: z.string().default(''),
      })
    )
    .default([]),
  procedures: z
    .array(
      z.object({
        name: z.string().min(1),
        date: z.string().nullable().default(null),
        findings: z.string().nullable().default(null),
        confidence: ConfidenceSchema.default('medium'),
        uncertaintyNote: z.string().nullable().default(null),
        pageNumber: z.number().int().positive().nullable().default(null),
        supportingQuote: z.string().default(''),
      })
    )
    .default([]),
  labResults: z
    .array(
      z.object({
        testName: z.string().min(1),
        value: z.string().default('unknown'),
        unit: z.string().nullable().default(null),
        referenceRange: z.string().nullable().default(null),
        flag: z
          .enum(['normal', 'high', 'low', 'critical', 'abnormal', 'unknown'])
          .default('unknown'),
        date: z.string().nullable().default(null),
        confidence: ConfidenceSchema.default('medium'),
        uncertaintyNote: z.string().nullable().default(null),
        pageNumber: z.number().int().positive().nullable().default(null),
        supportingQuote: z.string().default(''),
      })
    )
    .default([]),
  importantDates: z
    .array(
      z.object({
        date: z.string().default('unknown'),
        event: z.string().min(1),
        pageNumber: z.number().int().positive().nullable().default(null),
        supportingQuote: z.string().default(''),
      })
    )
    .default([]),
  doctorObservations: z
    .array(
      z.object({
        observation: z.string().min(1),
        category: z
          .enum(['clinical_note', 'plan', 'follow_up', 'history', 'warning', 'unresolved', 'other'])
          .default('clinical_note'),
        date: z.string().nullable().default(null),
        confidence: ConfidenceSchema.default('medium'),
        uncertaintyNote: z.string().nullable().default(null),
        pageNumber: z.number().int().positive().nullable().default(null),
        supportingQuote: z.string().default(''),
      })
    )
    .default([]),
  ocrNotes: z.string().nullable().default(null),
});

export type DocumentExtraction = z.infer<typeof DocumentExtractionSchema>;

// 2. Clinical Timeline Generation Schema (returned by Gemini Op #2)
export const TimelineEventSchema = z.object({
  id: z.string().min(1),
  date: z.string().nullable().default(null), // ISO YYYY-MM-DD when known
  displayDate: z.string().min(1), // e.g., "2023-02-17" or "Date Unknown"
  missingDate: z.boolean().default(false),
  category: z.enum([
    'diagnosis',
    'hospital_visit',
    'prescription',
    'laboratory',
    'procedure',
    'observation',
    'allergy',
  ]),
  title: z.string().min(1),
  summary: z.string().min(1),
  facility: z.string().nullable().default(null),
  confidence: ConfidenceSchema.default('medium'),
  uncertaintyNote: z.string().nullable().default(null),
  possibleDuplicateOf: z.string().nullable().default(null),
  duplicateReason: z.string().nullable().default(null),
  source: SourceRefSchema,
});

export const TimelineOutputSchema = z.object({
  events: z.array(TimelineEventSchema).default([]),
  missingDateCount: z.number().int().nonnegative().default(0),
  duplicatePairsCount: z.number().int().nonnegative().default(0),
  dateSpan: z
    .object({
      earliest: z.string().nullable().default(null),
      latest: z.string().nullable().default(null),
    })
    .default({ earliest: null, latest: null }),
});

export type TimelineOutput = z.infer<typeof TimelineOutputSchema>;

// 3. Medical Record Comparison Schema (returned by Gemini Op #3)
export const RecordComparisonSchema = z.object({
  domains: z
    .array(
      z.object({
        domain: z.enum([
          'medications',
          'allergies',
          'diagnoses',
          'dates',
          'procedures',
          'labs',
          'completeness',
        ]),
        status: z.enum(['consistent', 'discrepancy_detected', 'incomplete', 'insufficient_data']),
        summary: z.string().min(1),
        documentsCompared: z.array(z.string()).default([]),
        notableFindings: z.array(z.string()).default([]),
      })
    )
    .default([]),
  missingHistoryGaps: z
    .array(
      z.object({
        gap: z.string().min(1),
        whyItMatters: z.string().min(1),
        mentionedInDocumentId: z.string().nullable().default(null),
        mentionedInDocumentName: z.string().nullable().default(null),
      })
    )
    .default([]),
  overallComparisonNote: z.string().default(''),
});

export type RecordComparison = z.infer<typeof RecordComparisonSchema>;

// 4. Conflict Detection Schema (returned by Gemini Op #4)
export const ConflictItemSchema = z.object({
  id: z.string().min(1),
  category: z.enum([
    'medication_status',
    'medication_dose',
    'allergy_conflict',
    'date_discrepancy',
    'diagnosis_inconsistency',
    'missing_history',
    'other',
  ]),
  severity: z.enum(['high', 'medium', 'low']).default('medium'),
  title: z.string().min(1),
  documentAStatement: z.string().min(1),
  documentARef: SourceRefSchema,
  documentBStatement: z.string().min(1),
  documentBRef: SourceRefSchema,
  explanation: z.string().min(1),
  clinicalAttentionNote: z.string().min(1),
  reviewStatus: z
    .enum(['pending_review', 'acknowledged', 'needs_patient_confirmation', 'resolved_by_clinician'])
    .default('pending_review'),
});

export const ConflictDetectionOutputSchema = z.object({
  conflicts: z.array(ConflictItemSchema).default([]),
  disclaimer: z
    .string()
    .default(
      'Flagged inconsistencies require qualified clinician verification. MediTrace AI does not determine which record is correct.'
    ),
});

export type ConflictDetectionOutput = z.infer<typeof ConflictDetectionOutputSchema>;

// 5. Medical History Summary Schema (returned by Gemini Op #5 — 5-minute doctor briefing)
export const SummaryBulletSchema = z.object({
  text: z.string().min(1),
  confidence: ConfidenceSchema.default('medium'),
  uncertaintyNote: z.string().nullable().default(null),
  citations: z.array(SourceRefSchema).default([]),
});

export const MedicalSummarySchema = z.object({
  headline: z.string().min(1),
  fiveMinuteBriefing: z.string().min(1),
  estimatedReadMinutes: z.number().min(1).max(15).default(3),
  importantConditions: z.array(SummaryBulletSchema).default([]),
  previousHospitalVisits: z.array(SummaryBulletSchema).default([]),
  currentAndPreviousMedications: z.array(SummaryBulletSchema).default([]),
  knownAllergies: z.array(SummaryBulletSchema).default([]),
  importantLabFindings: z.array(SummaryBulletSchema).default([]),
  recentDevelopments: z.array(SummaryBulletSchema).default([]),
  unresolvedInformation: z.array(SummaryBulletSchema).default([]),
  safetyDisclaimer: z
    .string()
    .default(
      'Clinical decision-support summary only. Verify all facts against original source documents. Not an independent diagnosis or treatment plan.'
    ),
});

export type MedicalSummary = z.infer<typeof MedicalSummarySchema>;

// API Input Schemas
export const CreatePatientSchema = z.object({
  syntheticId: z.string().trim().min(2).max(40).optional(),
  fullName: z.string().trim().min(2).max(120),
  age: z.string().trim().min(1).max(20),
  sex: z.enum(['Female', 'Male', 'Other', 'Unknown']).default('Unknown'),
  dob: z.string().trim().max(20).optional().default('Unknown'),
  bloodType: z.string().trim().max(10).optional().default('Unknown'),
  clinicalContext: z.string().trim().max(500).optional().default(''),
});

export const UpdateConflictStatusSchema = z.object({
  reviewStatus: z.enum([
    'pending_review',
    'acknowledged',
    'needs_patient_confirmation',
    'resolved_by_clinician',
  ]),
  clinicianNote: z.string().trim().max(500).optional(),
});
