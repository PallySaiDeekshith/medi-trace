import React, { useState, useEffect } from 'react';
import { X, FileText, Download, ExternalLink, Quote, Calendar, Building2, AlertCircle } from 'lucide-react';
import type { MedicalDocument, SourceRef } from '../types';

interface SourceDrawerProps {
  source: SourceRef | null;
  documents: MedicalDocument[];
  onClose: () => void;
}

function highlightQuote(text: string, quote: string): React.ReactNode {
  const clean = quote.trim();
  if (!clean || clean.length < 6) return text;
  const idx = text.toLowerCase().indexOf(clean.toLowerCase());
  if (idx !== -1) {
    return (
      <>
        {text.slice(0, idx)}
        <mark className="bg-amber-200/80 text-slate-900 rounded px-0.5 font-medium">
          {text.slice(idx, idx + clean.length)}
        </mark>
        {text.slice(idx + clean.length)}
      </>
    );
  }
  // Fallback: try first 35 chars snippet
  const snippet = clean.slice(0, 35).trim();
  const sIdx = snippet.length >= 10 ? text.toLowerCase().indexOf(snippet.toLowerCase()) : -1;
  if (sIdx !== -1) {
    return (
      <>
        {text.slice(0, sIdx)}
        <mark className="bg-amber-200/80 text-slate-900 rounded px-0.5 font-medium">
          {text.slice(sIdx, Math.min(text.length, sIdx + clean.length))}
        </mark>
        {text.slice(Math.min(text.length, sIdx + clean.length))}
      </>
    );
  }
  return text;
}

export const SourceDrawer: React.FC<SourceDrawerProps> = ({ source, documents, onClose }) => {
  const [tab, setTab] = useState<'text' | 'pdf'>('text');

  useEffect(() => {
    setTab('text');
  }, [source?.documentId, source?.pageNumber]);

  if (!source) return null;

  const doc =
    documents.find((d) => d.id === source.documentId) ??
    documents.find((d) => d.originalName === source.documentName) ??
    null;

  const pageNumber = source.pageNumber ?? 1;
  const activePage = doc?.pages.find((p) => p.pageNumber === pageNumber);
  const displayText = activePage?.text || doc?.extractedText || '';
  const isPdf = doc?.mimeType === 'application/pdf' || doc?.originalName.toLowerCase().endsWith('.pdf');
  const isImage = doc?.mimeType.startsWith('image/');

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 uppercase tracking-wider mb-1">
              <FileText className="w-3.5 h-3.5" />
              Source Traceability Inspector
            </div>
            <h2 className="text-base font-semibold text-slate-900 truncate">
              {doc?.originalName ?? source.documentName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-600">
              {doc?.documentType && (
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-medium text-slate-700">
                  {doc.documentType}
                </span>
              )}
              {(source.date || doc?.documentDate) && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {source.date || doc?.documentDate}
                </span>
              )}
              {doc?.facilityName && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  {doc.facilityName}
                </span>
              )}
              {source.pageNumber && (
                <span className="font-mono font-semibold text-blue-700">
                  Page {source.pageNumber}{doc ? ` of ${doc.pageCount}` : ''}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
            aria-label="Close source drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Supporting Quote */}
        {source.supportingQuote && (
          <div className="px-6 py-3.5 bg-amber-50/70 border-b border-amber-200/80">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 mb-1">
              <Quote className="w-3.5 h-3.5" />
              Supporting Extracted Evidence
            </div>
            <p className="text-sm text-slate-800 italic leading-relaxed">
              &ldquo;{source.supportingQuote}&rdquo;
            </p>
          </div>
        )}

        {/* View switcher */}
        <div className="px-6 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setTab('text')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition cursor-pointer ${
                tab === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Extracted Text {source.pageNumber ? `(Page ${source.pageNumber})` : ''}
            </button>
            {doc && (isPdf || isImage) && (
              <button
                type="button"
                onClick={() => setTab('pdf')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition cursor-pointer ${
                  tab === 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Original {isPdf ? 'PDF' : 'Image'}
              </button>
            )}
          </div>
          {doc && (
            <div className="flex items-center gap-2">
              <a
                href={doc.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open
              </a>
              <a
                href={`${doc.fileUrl}?download=1`}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
          {!doc ? (
            <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                The original document record (<code className="font-mono">{source.documentId}</code>)
                was not found in the current patient library. It may have been deleted.
              </div>
            </div>
          ) : tab === 'pdf' ? (
            isPdf ? (
              <iframe
                src={`${doc.fileUrl}#page=${pageNumber}&navpanes=0&view=FitH`}
                title={doc.originalName}
                className="w-full h-full min-h-[540px] rounded-lg border border-slate-200 bg-white"
              />
            ) : (
              <img
                src={doc.fileUrl}
                alt={doc.originalName}
                className="max-w-full rounded-lg border border-slate-200 shadow-sm mx-auto"
              />
            )
          ) : displayText ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-3 flex items-center justify-between">
                <span>
                  {activePage
                    ? `Extracted text — Page ${activePage.pageNumber} of ${doc.pageCount}`
                    : `Full extracted text (${doc.pageCount} page(s))`}
                </span>
                {doc.needsOcr && (
                  <span className="text-indigo-600 font-semibold">OCR Document</span>
                )}
              </div>
              <pre className="whitespace-pre-wrap font-mono text-xs leading-6 text-slate-800">
                {highlightQuote(displayText, source.supportingQuote)}
              </pre>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-600">
              <p className="mb-3">
                This document is a scanned PDF or image without embedded text.
                Switch to <strong>Original {isPdf ? 'PDF' : 'Image'}</strong> to view it directly.
              </p>
              {doc.aiExtraction?.ocrNotes && (
                <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-3 border border-slate-200 text-left">
                  <strong>Gemini OCR Notes:</strong> {doc.aiExtraction.ocrNotes}
                </p>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
