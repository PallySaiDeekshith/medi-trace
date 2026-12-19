import React, { useState } from 'react';
import {
  AlertTriangle,
  Sparkles,
  ShieldAlert,
  FileText,
  GitCompare,
  ArrowLeftRight,
  CheckCircle2,
} from 'lucide-react';
import type {
  ComparisonData,
  ConflictReviewStatus,
  ConflictsData,
  SourceRef,
  WrappedAnalysis,
} from '../../types';
import { EmptyAiState, SeverityBadge, SourceChip } from '../Badges';

interface ConflictsViewProps {
  conflicts: WrappedAnalysis<ConflictsData> | null;
  comparison: WrappedAnalysis<ComparisonData> | null;
  geminiConfigured: boolean;
  analyzedDocsCount: number;
  busyAction: string | null;
  onRunCompare: () => void;
  onRunConflicts: () => void;
  onUpdateStatus: (conflictId: string, status: ConflictReviewStatus, note?: string) => void;
  onInspectSource: (source: SourceRef) => void;
}

const REVIEW_OPTIONS: Array<{ value: ConflictReviewStatus; label: string }> = [
  { value: 'pending_review', label: 'Pending Clinician Review' },
  { value: 'needs_patient_confirmation', label: 'Needs Patient Confirmation' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved_by_clinician', label: 'Resolved by Clinician' },
];

export const ConflictsView: React.FC<ConflictsViewProps> = ({
  conflicts,
  comparison,
  geminiConfigured,
  analyzedDocsCount,
  busyAction,
  onRunCompare,
  onRunConflicts,
  onUpdateStatus,
  onInspectSource,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  if (!conflicts) {
    return (
      <EmptyAiState
        title="Medical Record Conflict Detection (Signature Feature)"
        description={
          analyzedDocsCount === 0
            ? 'Analyze your uploaded medical documents first, then let Gemini cross-compare every record to flag medication contradictions, allergy mismatches, conflicting dates, inconsistent diagnoses, and missing history.'
            : `Compare ${analyzedDocsCount} analyzed document(s) side by side using Gemini API to flag potential conflicts strictly for clinician verification.`
        }
        actionLabel={analyzedDocsCount > 0 ? 'Run Conflict Detection' : undefined}
        onAction={analyzedDocsCount > 0 ? onRunConflicts : undefined}
        loading={busyAction === 'conflicts'}
        geminiConfigured={geminiConfigured}
      />
    );
  }

  const items = conflicts.data.conflicts.filter((c) => {
    if (severityFilter !== 'all' && c.severity !== severityFilter) return false;
    if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">Potential Medical Record Conflicts</h2>
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-red-100 text-red-700">
              Signature Feature
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {conflicts.data.conflicts.length} conflict(s) flagged across records · Model:{' '}
            <span className="font-mono">{conflicts.modelUsed}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRunCompare}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <GitCompare className="w-3.5 h-3.5" />
            {busyAction === 'compare' ? 'Comparing...' : 'Refresh Domain Comparison'}
          </button>
          <button
            type="button"
            onClick={onRunConflicts}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busyAction === 'conflicts' ? 'Detecting...' : 'Re-Run Conflict Detection'}
          </button>
        </div>
      </div>

      {/* Clinical Non-Resolution Notice */}
      <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-950 leading-relaxed">
          <strong>Important Clinical Safety Rule:</strong>{' '}
          {conflicts.data.disclaimer} MediTrace AI never chooses which conflicting record is correct
          — every flag remains open until verified by a qualified clinician.
        </p>
      </div>

      {/* Cross-Document Domain Comparison Summary (Op #3) */}
      {comparison && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-blue-700" />
            Cross-Document Comparison Matrix
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {comparison.data.domains.map((d) => (
              <div
                key={d.domain}
                className={`rounded-lg border p-3 ${
                  d.status === 'discrepancy_detected'
                    ? 'bg-red-50/50 border-red-200'
                    : d.status === 'incomplete'
                    ? 'bg-amber-50/50 border-amber-200'
                    : d.status === 'consistent'
                    ? 'bg-emerald-50/50 border-emerald-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-bold capitalize text-slate-900">{d.domain}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                    {d.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">{d.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'high', 'medium', 'low'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSeverityFilter(s)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize transition cursor-pointer ${
                severityFilter === s
                  ? 'bg-[#0f4c81] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s === 'all' ? 'All Severities' : `${s} Severity`}
            </button>
          ))}
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white"
        >
          <option value="all">All Categories</option>
          <option value="medication_status">Medication Status</option>
          <option value="medication_dose">Medication Dose</option>
          <option value="allergy_conflict">Allergy Conflict</option>
          <option value="date_discrepancy">Date Discrepancy</option>
          <option value="diagnosis_inconsistency">Diagnosis Inconsistency</option>
          <option value="missing_history">Missing History</option>
          <option value="other">Other</option>
        </select>
      </div>

      {/* Conflict Cards */}
      <div className="space-y-4">
        {items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">No conflicts match this filter.</p>
          </div>
        ) : (
          items.map((c) => (
            <div
              key={c.id}
              className={`bg-white rounded-xl border-2 overflow-hidden shadow-xs ${
                c.reviewStatus === 'resolved_by_clinician'
                  ? 'border-emerald-200 opacity-90'
                  : c.severity === 'high'
                  ? 'border-red-200'
                  : c.severity === 'medium'
                  ? 'border-amber-200'
                  : 'border-slate-200'
              }`}
            >
              {/* Card Header */}
              <div
                className={`px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                  c.severity === 'high'
                    ? 'bg-red-50/70 border-red-200'
                    : c.severity === 'medium'
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      c.severity === 'high'
                        ? 'text-red-600'
                        : c.severity === 'medium'
                        ? 'text-amber-600'
                        : 'text-slate-500'
                    }`}
                  />
                  <SeverityBadge severity={c.severity} />
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    {c.category.replace(/_/g, ' ')}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">{c.title}</h3>
                </div>
                <select
                  value={c.reviewStatus}
                  onChange={(e) =>
                    onUpdateStatus(c.id, e.target.value as ConflictReviewStatus, noteDrafts[c.id])
                  }
                  className="text-xs font-medium rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 cursor-pointer"
                >
                  {REVIEW_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Side-by-Side Document A vs Document B */}
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative">
                  <div
                    onClick={() => onInspectSource(c.documentARef)}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:border-blue-400 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-800">
                        <FileText className="w-3.5 h-3.5" /> Document A
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {c.documentARef.date ?? 'Date unknown'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 leading-relaxed">
                      {c.documentAStatement}
                    </p>
                    {c.documentARef.supportingQuote && (
                      <p className="text-xs text-slate-600 italic mt-2 pl-2.5 border-l-2 border-blue-300">
                        &ldquo;{c.documentARef.supportingQuote}&rdquo;
                      </p>
                    )}
                    <div className="mt-3">
                      <SourceChip source={c.documentARef} onInspect={onInspectSource} />
                    </div>
                  </div>

                  <div className="hidden md:flex items-center justify-center absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white border border-slate-300 shadow-xs text-slate-500">
                    <ArrowLeftRight className="w-4 h-4" />
                  </div>

                  <div
                    onClick={() => onInspectSource(c.documentBRef)}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:border-blue-400 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                        <FileText className="w-3.5 h-3.5" /> Document B
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {c.documentBRef.date ?? 'Date unknown'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 leading-relaxed">
                      {c.documentBStatement}
                    </p>
                    {c.documentBRef.supportingQuote && (
                      <p className="text-xs text-slate-600 italic mt-2 pl-2.5 border-l-2 border-indigo-300">
                        &ldquo;{c.documentBRef.supportingQuote}&rdquo;
                      </p>
                    )}
                    <div className="mt-3">
                      <SourceChip source={c.documentBRef} onInspect={onInspectSource} />
                    </div>
                  </div>
                </div>

                {/* Explanation */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 leading-relaxed space-y-1.5">
                  <div>
                    <strong className="text-slate-900">Why this is flagged:</strong> {c.explanation}
                  </div>
                  <div className="text-blue-900">
                    <strong>Clinician verification note:</strong> {c.clinicalAttentionNote}
                  </div>
                </div>

                {/* Optional Clinician Note */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={noteDrafts[c.id] ?? c.clinicianNote ?? ''}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    placeholder="Add clinician verification note (optional)..."
                    className="flex-1 text-xs rounded-lg border border-slate-200 px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStatus(c.id, c.reviewStatus, noteDrafts[c.id] ?? c.clinicianNote ?? '')
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
