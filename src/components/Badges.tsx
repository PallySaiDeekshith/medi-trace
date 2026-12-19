import React from 'react';
import { FileText, HelpCircle, AlertTriangle, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import type { ConfidenceLevel, SourceRef } from '../types';

export const ConfidenceBadge: React.FC<{ level: ConfidenceLevel; note?: string | null }> = ({
  level,
  note,
}) => {
  const styles: Record<ConfidenceLevel, { cls: string; label: string }> = {
    high: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'High confidence' },
    medium: { cls: 'bg-sky-50 text-sky-700 border-sky-200', label: 'Medium confidence' },
    low: { cls: 'bg-amber-50 text-amber-800 border-amber-200', label: 'Low confidence' },
    uncertain: { cls: 'bg-indigo-50 text-indigo-700 border-indigo-200', label: 'Uncertain' },
  };
  const cfg = styles[level] ?? styles.medium;
  return (
    <span
      title={note || cfg.label}
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full border ${cfg.cls}`}
    >
      {level === 'uncertain' || level === 'low' ? (
        <HelpCircle className="w-3 h-3" />
      ) : (
        <CheckCircle2 className="w-3 h-3" />
      )}
      {cfg.label}
    </span>
  );
};

export const SourceChip: React.FC<{
  source: SourceRef;
  onInspect: (source: SourceRef) => void;
  compact?: boolean;
}> = ({ source, onInspect, compact = false }) => {
  const shortName = source.documentName
    .replace(/\.pdf$/i, '')
    .replace(/^\d{4}-\d{2}-\d{2}_/, '')
    .replace(/_/g, ' ');
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onInspect(source);
      }}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-blue-200 bg-blue-50/70 text-blue-800 hover:bg-blue-100 hover:border-blue-300 transition text-[11px] font-medium cursor-pointer max-w-[260px]"
      title={`Inspect source: ${source.documentName}${source.pageNumber ? ` (Page ${source.pageNumber})` : ''}`}
    >
      <FileText className="w-3 h-3 shrink-0 text-blue-600" />
      <span className="truncate">{compact ? shortName : source.documentName}</span>
      {source.pageNumber && (
        <span className="shrink-0 font-mono text-[10px] text-blue-600">p.{source.pageNumber}</span>
      )}
    </button>
  );
};

export const EmptyAiState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  loading?: boolean;
  geminiConfigured: boolean;
}> = ({ title, description, actionLabel, onAction, loading, geminiConfigured }) => (
  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto">
    <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center mx-auto mb-4">
      {loading ? <Clock className="w-6 h-6 animate-spin" /> : <Sparkles className="w-6 h-6" />}
    </div>
    <h3 className="text-base font-semibold text-slate-900 mb-1.5">{title}</h3>
    <p className="text-sm text-slate-600 leading-relaxed mb-5">{description}</p>
    {!geminiConfigured && (
      <div className="inline-flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2 mb-5 text-left">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          <strong>GEMINI_API_KEY</strong> is not set on the server. Add your key to{' '}
          <code className="font-mono bg-amber-100 px-1 rounded">.env</code> and restart the server.
          MediTrace AI never uses fake or hardcoded AI responses.
        </span>
      </div>
    )}
    {actionLabel && onAction && (
      <div>
        <button
          type="button"
          onClick={onAction}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] disabled:opacity-60 text-white text-sm font-medium transition cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          {loading ? 'Calling Gemini API...' : actionLabel}
        </button>
      </div>
    )}
  </div>
);

export const SeverityBadge: React.FC<{ severity: 'high' | 'medium' | 'low' }> = ({ severity }) => {
  const map = {
    high: 'bg-red-50 text-red-700 border-red-200',
    medium: 'bg-amber-50 text-amber-800 border-amber-200',
    low: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide rounded-full border ${map[severity]}`}>
      {severity}
    </span>
  );
};
