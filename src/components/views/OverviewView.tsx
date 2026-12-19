import React from 'react';
import {
  FileText,
  Clock,
  AlertTriangle,
  Calendar,
  Sparkles,
  ShieldAlert,
  ArrowRight,
  Upload,
  CheckCircle2,
  Activity,
  GitCompare,
  BookOpen,
} from 'lucide-react';
import type { NavSection, PatientWorkspace, SourceRef } from '../../types';
import { ConfidenceBadge, SourceChip } from '../Badges';

interface OverviewViewProps {
  workspace: PatientWorkspace;
  geminiConfigured: boolean;
  busyAction: string | null;
  onNavigate: (section: NavSection) => void;
  onOpenUpload: () => void;
  onRunPipeline: () => void;
  onInspectSource: (source: SourceRef) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  workspace,
  geminiConfigured,
  busyAction,
  onNavigate,
  onOpenUpload,
  onRunPipeline,
  onInspectSource,
}) => {
  const { patient, stats, analyses, auditLogs } = workspace;

  const kpis = [
    {
      label: 'Synthetic Patient ID',
      value: patient.syntheticId,
      sub: `Age ${patient.age} · ${patient.sex} · Blood ${patient.bloodType}`,
      icon: Activity,
      tone: 'text-blue-700 bg-blue-50 border-blue-100',
    },
    {
      label: 'Uploaded Documents',
      value: String(stats.documentCount),
      sub: `${stats.analyzedDocumentCount} analyzed · ${stats.pendingDocumentCount} pending`,
      icon: FileText,
      tone: 'text-sky-700 bg-sky-50 border-sky-100',
      action: () => onNavigate('documents'),
    },
    {
      label: 'Recorded Medical Events',
      value: String(stats.eventCount),
      sub:
        stats.eventCount > 0
          ? `${stats.missingDateCount} missing date · ${stats.duplicatePairsCount} possible dup`
          : 'Run Gemini timeline extraction',
      icon: Clock,
      tone: 'text-indigo-700 bg-indigo-50 border-indigo-100',
      action: () => onNavigate('timeline'),
    },
    {
      label: 'Potential Conflicts',
      value: String(stats.conflictCount),
      sub:
        stats.conflictCount > 0
          ? `${stats.highSeverityConflictCount} high severity · ${stats.pendingConflictCount} pending review`
          : 'Flagged for clinician verification',
      icon: AlertTriangle,
      tone:
        stats.highSeverityConflictCount > 0
          ? 'text-red-700 bg-red-50 border-red-200'
          : 'text-amber-700 bg-amber-50 border-amber-200',
      action: () => onNavigate('conflicts'),
    },
    {
      label: 'Last Recorded Event',
      value: stats.lastRecordedEvent ?? 'Unknown',
      sub: `${stats.totalExtractedFacts} traceable facts extracted`,
      icon: Calendar,
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-100',
      action: () => onNavigate('sources'),
    },
  ];

  const pipelineSteps = [
    {
      label: '1. Document Extraction (+ OCR)',
      done: stats.analyzedDocumentCount > 0 && stats.pendingDocumentCount === 0,
      partial: stats.analyzedDocumentCount > 0 && stats.pendingDocumentCount > 0,
      detail: `${stats.analyzedDocumentCount}/${stats.documentCount} docs extracted`,
    },
    {
      label: '2. Clinical Timeline',
      done: Boolean(analyses.timeline),
      detail: analyses.timeline ? `${stats.eventCount} events` : 'Pending',
    },
    {
      label: '3. Cross-Record Comparison',
      done: Boolean(analyses.comparison),
      detail: analyses.comparison ? `${analyses.comparison.data.domains.length} domains` : 'Pending',
    },
    {
      label: '4. Conflict Identification',
      done: Boolean(analyses.conflicts),
      detail: analyses.conflicts ? `${stats.conflictCount} flagged` : 'Pending',
    },
    {
      label: '5. 5-Minute Summary',
      done: Boolean(analyses.summary),
      detail: analyses.summary
        ? `~${analyses.summary.data.estimatedReadMinutes} min read`
        : 'Pending',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Safety Banner */}
      <div className="bg-blue-50/80 border border-blue-200 rounded-xl px-4 py-3 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-950 leading-relaxed">
          <strong className="font-semibold">Clinical Decision-Support Prototype (Synthetic Data Only):</strong>{' '}
          MediTrace AI organizes and cross-checks patient records using live Google Gemini API calls.
          It does <strong>not</strong> diagnose, prescribe, or resolve conflicting medical records automatically.
          Always verify critical facts against original source documents.
        </div>
      </div>

      {/* Patient Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
              {patient.syntheticId}
            </span>
            {patient.isDemo && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                Synthetic Demo Packet
              </span>
            )}
            <span className="text-xs text-slate-500">DOB: {patient.dob}</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">{patient.fullName}</h2>
          {patient.clinicalContext && (
            <p className="text-sm text-slate-600 mt-1 max-w-3xl leading-relaxed">
              {patient.clinicalContext}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload Records
          </button>
          <button
            type="button"
            onClick={onRunPipeline}
            disabled={Boolean(busyAction) || stats.documentCount === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white text-sm font-medium transition disabled:opacity-55 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {busyAction === 'full-pipeline' ? 'Running 5-Stage Pipeline...' : 'Run Full Gemini Pipeline'}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          const content = (
            <div className="flex flex-col h-full justify-between">
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <span className={`p-1.5 rounded-lg border ${kpi.tone}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div>
                <div className="text-xl font-bold text-slate-900 tracking-tight truncate">
                  {kpi.value}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
              </div>
            </div>
          );
          return kpi.action ? (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.action}
              className="text-left bg-white border border-slate-200 hover:border-blue-300 hover:shadow-sm rounded-xl p-4 transition cursor-pointer"
            >
              {content}
            </button>
          ) : (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
              {content}
            </div>
          );
        })}
      </div>

      {/* Pipeline Status Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              5-Stage Gemini Intelligence Pipeline
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Separate server-side Gemini API operations with strict JSON schema validation
            </p>
          </div>
          {!geminiConfigured && (
            <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
              Add GEMINI_API_KEY in .env to run
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {pipelineSteps.map((step) => (
            <div
              key={step.label}
              className={`rounded-lg border p-3 ${
                step.done
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : step.partial
                  ? 'bg-sky-50/60 border-sky-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-start gap-1.5 text-xs font-semibold text-slate-800 leading-snug">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                    step.done ? 'text-emerald-600' : step.partial ? 'text-sky-600' : 'text-slate-300'
                  }`}
                />
                <span>{step.label}</span>
              </div>
              <div className="text-[11px] text-slate-600 mt-1 pl-5">{step.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Split: 5-Min Briefing Preview + Priority Conflicts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-700" />
              5-Minute Doctor Briefing
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('summary')}
              className="text-xs font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
            >
              Full Summary <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {analyses.summary ? (
            <div className="space-y-4">
              <div className="bg-blue-50/50 border border-blue-100 rounded-lg p-4">
                <div className="text-xs font-semibold text-blue-800 mb-1">
                  {analyses.summary.data.headline}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {analyses.summary.data.fiveMinuteBriefing}
                </p>
              </div>
              {analyses.summary.data.recentDevelopments.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Recent Developments
                  </h4>
                  <ul className="space-y-2">
                    {analyses.summary.data.recentDevelopments.slice(0, 3).map((b, i) => (
                      <li key={i} className="text-sm text-slate-700 flex flex-col gap-1">
                        <span>• {b.text}</span>
                        <div className="flex flex-wrap items-center gap-1.5 pl-3">
                          <ConfidenceBadge level={b.confidence} note={b.uncertaintyNote} />
                          {b.citations.slice(0, 2).map((c, ci) => (
                            <SourceChip key={ci} source={c} onInspect={onInspectSource} compact />
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-sm text-slate-500">
              <p className="max-w-md mb-3">
                No AI clinical briefing generated yet. Click{' '}
                <strong className="text-slate-700">Run Full Gemini Pipeline</strong> to extract all
                documents, build the chronological timeline, detect conflicts, and generate a
                source-linked 5-minute summary.
              </p>
            </div>
          )}
        </div>

        {/* Priority Conflicts Preview */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-red-600" />
              Flagged Conflicts
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('conflicts')}
              className="text-xs font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
            >
              Inspect All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {analyses.conflicts && analyses.conflicts.data.conflicts.length > 0 ? (
            <div className="space-y-2.5">
              {analyses.conflicts.data.conflicts.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onNavigate('conflicts')}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50/30 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                      {c.severity} · {c.category.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 line-clamp-2">{c.title}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center py-8 text-center text-xs text-slate-500">
              {analyses.conflicts
                ? 'No cross-document conflicts flagged.'
                : 'Run conflict detection to compare medications, allergies, dates, and diagnoses across records.'}
            </div>
          )}
        </div>
      </div>

      {/* Recent Processing Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Processing Log</h3>
        <div className="divide-y divide-slate-100 max-h-56 overflow-auto">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">No processing events recorded yet.</p>
          ) : (
            auditLogs.slice(0, 10).map((log) => (
              <div key={log.id} className="py-2 flex items-start justify-between gap-4 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                      log.status === 'succeeded'
                        ? 'bg-emerald-500'
                        : log.status === 'failed'
                        ? 'bg-red-500'
                        : 'bg-blue-500 animate-pulse'
                    }`}
                  />
                  <span className="text-slate-700 leading-relaxed">{log.message}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
