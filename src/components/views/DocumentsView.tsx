import React, { useState } from 'react';
import {
  Upload,
  FileText,
  Sparkles,
  Trash2,
  Eye,
  AlertCircle,
  CheckCircle2,
  Clock,
  ScanLine,
  Download,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { MedicalDocument, SourceRef } from '../../types';

interface DocumentsViewProps {
  documents: MedicalDocument[];
  busyAction: string | null;
  onOpenUpload: () => void;
  onExtractOne: (docId: string) => void;
  onExtractAll: () => void;
  onDeleteDoc: (docId: string) => void;
  onInspectSource: (source: SourceRef) => void;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  documents,
  busyAction,
  onOpenUpload,
  onExtractOne,
  onExtractAll,
  onDeleteDoc,
  onInspectSource,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const statusBadge = (doc: MedicalDocument) => {
    switch (doc.status) {
      case 'analyzed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" /> Analyzed
          </span>
        );
      case 'analyzing':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
            <Clock className="w-3 h-3 animate-spin" /> Analyzing...
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
            <AlertCircle className="w-3 h-3" /> Failed
          </span>
        );
      case 'text_extracted':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
            Text Ready
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {doc.needsOcr ? 'OCR Pending' : 'Uploaded'}
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Document Library</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {documents.length} medical document(s) · PDF text extraction + Gemini multimodal OCR for scanned files
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExtractAll}
            disabled={Boolean(busyAction) || documents.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busyAction === 'extract-all' ? 'Extracting All...' : 'Extract Pending with Gemini'}
          </button>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white text-xs font-semibold transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload PDFs / Scans
          </button>
        </div>
      </div>

      {documents.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-800">No medical documents uploaded</h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Upload prescriptions, lab reports, discharge summaries, or diagnostic PDFs/images to begin.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f4c81] text-white text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Upload Documents
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {documents.map((doc) => {
            const ex = doc.aiExtraction;
            const isExpanded = expandedId === doc.id;
            const isExtracting = busyAction === `doc:${doc.id}` || doc.status === 'analyzing';
            return (
              <div
                key={doc.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs"
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">
                          {doc.originalName}
                        </h3>
                        {statusBadge(doc)}
                        {doc.needsOcr && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <ScanLine className="w-3 h-3" /> OCR Mode
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{doc.documentType}</span>
                        <span>Doc date: {doc.documentDate ?? 'Unknown'}</span>
                        {doc.facilityName && <span>{doc.facilityName}</span>}
                        <span>{doc.pageCount} page(s)</span>
                        <span>{(doc.fileSize / 1024).toFixed(1)} KB</span>
                        <span>Uploaded {new Date(doc.uploadDate).toLocaleDateString()}</span>
                      </div>
                      {doc.errorMessage && (
                        <div className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 flex items-start gap-2">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{doc.errorMessage}</span>
                        </div>
                      )}
                      {ex && (
                        <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                          <span className="px-2 py-0.5 rounded bg-slate-100">
                            {ex.conditions.length} condition(s)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100">
                            {ex.medications.length} medication(s)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100">
                            {ex.allergies.length} allergy note(s)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100">
                            {ex.labResults.length} lab(s)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100">
                            {ex.procedures.length} procedure(s)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100">
                            {ex.doctorObservations.length} observation(s)
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onInspectSource({
                          documentId: doc.id,
                          documentName: doc.originalName,
                          pageNumber: 1,
                          supportingQuote: '',
                          date: doc.documentDate,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </button>
                    <a
                      href={`${doc.fileUrl}?download=1`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onExtractOne(doc.id)}
                      disabled={Boolean(busyAction)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {isExtracting ? 'Analyzing...' : doc.status === 'analyzed' ? 'Re-Extract' : 'Extract'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : doc.id)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs text-slate-600 cursor-pointer"
                      title="Toggle structured JSON / extracted text"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Delete "${doc.originalName}"?`)) onDeleteDoc(doc.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                      title="Delete document"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50 p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                        Extracted Raw Text ({doc.extractionMethod})
                      </div>
                      <pre className="bg-white border border-slate-200 rounded-lg p-3 text-[11px] font-mono text-slate-700 max-h-64 overflow-auto whitespace-pre-wrap">
                        {doc.extractedText || 'No embedded text detected. Gemini multimodal OCR will read this file directly.'}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                        Gemini Structured JSON Output
                      </div>
                      <pre className="bg-white border border-slate-200 rounded-lg p-3 text-[11px] font-mono text-slate-700 max-h-64 overflow-auto whitespace-pre-wrap">
                        {ex ? JSON.stringify(ex, null, 2) : 'Not yet extracted by Gemini API.'}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
