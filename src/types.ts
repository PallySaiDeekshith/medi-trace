export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'uncertain';

export interface SourceRef {
  documentId: string;
  documentName: string;
  pageNumber: number | null;
  supportingQuote: string;
  date: string | null;
}

export interface HealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  model: string;
  nodeVersion: string;
  timestamp: string;
}

export interface PatientSummaryItem {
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
  documentCount: number;
  analyzedDocumentCount: number;
  conflictCount: number;
}

export interface ExtractedCondition {
  name: string;
  status: 'active' | 'resolved' | 'historical' | 'suspected' | 'unknown';
  date: string | null;
  details: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  pageNumber: number | null;
  supportingQuote: string;
  source?: SourceRef;
}

export interface ExtractedMedication {
  name: string;
  dosage: string | null;
  frequency: string | null;
  route: string | null;
  status: 'active' | 'previous' | 'discontinued' | 'prn' | 'started' | 'modified' | 'unknown';
  date: string | null;
  reasonOrNote: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  pageNumber: number | null;
  supportingQuote: string;
  source?: SourceRef;
}

export interface ExtractedAllergy {
  substance: string;
  reaction: string | null;
  severity: 'mild' | 'moderate' | 'severe' | 'none_reported' | 'unknown';
  status: 'confirmed' | 'reported' | 'uncertain' | 'nkda' | 'unknown';
  date: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  pageNumber: number | null;
  supportingQuote: string;
  source?: SourceRef;
}

export interface ExtractedProcedure {
  name: string;
  date: string | null;
  findings: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  pageNumber: number | null;
  supportingQuote: string;
  source?: SourceRef;
}

export interface ExtractedLab {
  testName: string;
  value: string;
  unit: string | null;
  referenceRange: string | null;
  flag: 'normal' | 'high' | 'low' | 'critical' | 'abnormal' | 'unknown';
  date: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  pageNumber: number | null;
  supportingQuote: string;
  source?: SourceRef;
}

export interface ExtractedObservation {
  observation: string;
  category: 'clinical_note' | 'plan' | 'follow_up' | 'history' | 'warning' | 'unresolved' | 'other';
  date: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  pageNumber: number | null;
  supportingQuote: string;
  source?: SourceRef;
}

export interface DocumentExtraction {
  patientInfo: {
    name: string | null;
    age: string | null;
    sex: string | null;
    mrnOrId: string | null;
    dob: string | null;
    bloodType: string | null;
    facility: string | null;
  };
  documentDate: string | null;
  facilityName: string | null;
  conditions: ExtractedCondition[];
  medications: ExtractedMedication[];
  allergies: ExtractedAllergy[];
  procedures: ExtractedProcedure[];
  labResults: ExtractedLab[];
  importantDates: Array<{
    date: string;
    event: string;
    pageNumber: number | null;
    supportingQuote: string;
  }>;
  doctorObservations: ExtractedObservation[];
  ocrNotes: string | null;
}

export interface MedicalDocument {
  id: string;
  patientId: string;
  fileName: string;
  originalName: string;
  documentType: string;
  mimeType: string;
  fileSize: number;
  pageCount: number;
  uploadDate: string;
  documentDate: string | null;
  facilityName: string | null;
  extractedText: string;
  pages: Array<{ pageNumber: number; text: string }>;
  extractionMethod: string;
  needsOcr: boolean;
  status: 'uploaded' | 'text_extracted' | 'analyzing' | 'analyzed' | 'failed';
  errorMessage: string | null;
  aiExtraction: DocumentExtraction | null;
  analyzedAt: string | null;
  fileUrl: string;
}

export interface TimelineEvent {
  id: string;
  date: string | null;
  displayDate: string;
  missingDate: boolean;
  category:
    | 'diagnosis'
    | 'hospital_visit'
    | 'prescription'
    | 'laboratory'
    | 'procedure'
    | 'observation'
    | 'allergy';
  title: string;
  summary: string;
  facility: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  possibleDuplicateOf: string | null;
  duplicateReason: string | null;
  source: SourceRef;
}

export interface TimelineData {
  events: TimelineEvent[];
  missingDateCount: number;
  duplicatePairsCount: number;
  dateSpan: { earliest: string | null; latest: string | null };
}

export interface ComparisonData {
  domains: Array<{
    domain: string;
    status: 'consistent' | 'discrepancy_detected' | 'incomplete' | 'insufficient_data';
    summary: string;
    documentsCompared: string[];
    notableFindings: string[];
  }>;
  missingHistoryGaps: Array<{
    gap: string;
    whyItMatters: string;
    mentionedInDocumentId: string | null;
    mentionedInDocumentName: string | null;
  }>;
  overallComparisonNote: string;
}

export type ConflictReviewStatus =
  | 'pending_review'
  | 'acknowledged'
  | 'needs_patient_confirmation'
  | 'resolved_by_clinician';

export interface ConflictItem {
  id: string;
  category:
    | 'medication_status'
    | 'medication_dose'
    | 'allergy_conflict'
    | 'date_discrepancy'
    | 'diagnosis_inconsistency'
    | 'missing_history'
    | 'other';
  severity: 'high' | 'medium' | 'low';
  title: string;
  documentAStatement: string;
  documentARef: SourceRef;
  documentBStatement: string;
  documentBRef: SourceRef;
  explanation: string;
  clinicalAttentionNote: string;
  reviewStatus: ConflictReviewStatus;
  clinicianNote?: string | null;
  reviewedAt?: string | null;
}

export interface ConflictsData {
  conflicts: ConflictItem[];
  disclaimer: string;
}

export interface SummaryBullet {
  text: string;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  citations: SourceRef[];
}

export interface SummaryData {
  headline: string;
  fiveMinuteBriefing: string;
  estimatedReadMinutes: number;
  importantConditions: SummaryBullet[];
  previousHospitalVisits: SummaryBullet[];
  currentAndPreviousMedications: SummaryBullet[];
  knownAllergies: SummaryBullet[];
  importantLabFindings: SummaryBullet[];
  recentDevelopments: SummaryBullet[];
  unresolvedInformation: SummaryBullet[];
  safetyDisclaimer: string;
}

export interface AuditLog {
  id: string;
  patientId: string | null;
  operation: string;
  status: 'started' | 'succeeded' | 'failed';
  message: string;
  createdAt: string;
}

export interface WrappedAnalysis<T> {
  data: T;
  modelUsed: string;
  createdAt: string;
}

export interface PatientWorkspace {
  patient: Omit<PatientSummaryItem, 'documentCount' | 'analyzedDocumentCount' | 'conflictCount'>;
  stats: {
    documentCount: number;
    analyzedDocumentCount: number;
    pendingDocumentCount: number;
    eventCount: number;
    conflictCount: number;
    pendingConflictCount: number;
    highSeverityConflictCount: number;
    lastRecordedEvent: string | null;
    totalExtractedFacts: number;
    missingDateCount: number;
    duplicatePairsCount: number;
  };
  documents: MedicalDocument[];
  aggregated: {
    conditions: ExtractedCondition[];
    medications: ExtractedMedication[];
    allergies: ExtractedAllergy[];
    procedures: ExtractedProcedure[];
    labResults: ExtractedLab[];
    observations: ExtractedObservation[];
  };
  analyses: {
    timeline: WrappedAnalysis<TimelineData> | null;
    comparison: WrappedAnalysis<ComparisonData> | null;
    conflicts: WrappedAnalysis<ConflictsData> | null;
    summary: WrappedAnalysis<SummaryData> | null;
  };
  auditLogs: AuditLog[];
}

export type NavSection =
  | 'overview'
  | 'documents'
  | 'timeline'
  | 'summary'
  | 'medications'
  | 'allergies'
  | 'conflicts'
  | 'sources';
