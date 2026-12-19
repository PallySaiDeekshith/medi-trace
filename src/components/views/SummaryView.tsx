import React from 'react';
import {
  Sparkles,
  Clock,
  Download,
  Printer,
  ShieldAlert,
  AlertTriangle,
  Stethoscope,
  Hospital,
  Pill,
  FlaskConical,
  TrendingUp,
  HelpCircle,
} from 'lucide-react';
import type { SourceRef, SummaryBullet, SummaryData, WrappedAnalysis } from '../../types';
import { ConfidenceBadge, EmptyAiState, SourceChip } from '../Badges';

interface SummaryViewProps {
  patientId: string;
  summary: WrappedAnalysis<SummaryData> | null;
  geminiConfigured: boolean;
  analyzedDocsCount: number;
  busyAction: string | null;
  exportUrl: (patientId: string, format: 'md' | 'json') => string;
  onGenerate: () => void;
  onInspectSource: (source: SourceRef) => void;
}

const BulletSection: React.FC<{
  title: string;
  icon: React.FC<{ className?: string }>;
  iconTone: string;
  bullets: SummaryBullet[];
  onInspectSource: (source: SourceRef) => void;
}> = ({ title, icon: Icon, iconTone, bullets, onInspectSource }) => (
  <div className="bg-white border border-slate-200 rounded-xl p-5">
    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
      <span className={`p-1.5 rounded-lg ${iconTone}`}>
        <Icon className="w-4 h-4" />
      </span>
      {title}
    </h3>
    {bullets.length === 0 ? (
      <p className="text-xs text-slate-500 italic">No documented items extracted.</p>
    ) : (
      <ul className="space-y-3">
        {bullets.map((b, i) => (
          <li key={i} className="text-sm text-slate-800 border-b border-slate-100 last:border-b-0 pb-3 last:pb-0">
            <p className="leading-relaxed">{b.text}</p>
            {b.uncertaintyNote && (
              <p className="text-[11px] text-amber-800 mt-1">Note: {b.uncertaintyNote}</p>
            )}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <ConfidenceBadge level={b.confidence} note={b.uncertaintyNote} />
              {b.citations.map((c, ci) => (
                <SourceChip key={ci} source={c} onInspect={onInspectSource} compact />
              ))}
            </div>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const SummaryView: React.FC<SummaryViewProps> = ({
  patientId,
  summary,
  geminiConfigured,
  analyzedDocsCount,
  busyAction,
  exportUrl,
  onGenerate,
  onInspectSource,
}) => {
  if (!summary) {
    return (
      <EmptyAiState
        title="No AI Medical History Summary Generated Yet"
        description={
          analyzedDocsCount === 0
            ? 'Analyze your uploaded medical documents first, then ask Gemini to compose a concise, source-cited 5-minute doctor briefing.'
            : `Generate a structured 5-minute clinical briefing from ${analyzedDocsCount} analyzed document(s) with clickable citations.`
        }
        actionLabel={analyzedDocsCount > 0 ? 'Generate 5-Minute Briefing' : undefined}
        onAction={analyzedDocsCount > 0 ? onGenerate : undefined}
        loading={busyAction === 'summary'}
        geminiConfigured={geminiConfigured}
      />
    );
  }

  const s = summary.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-bold text-slate-900">AI Medical History Summary</h2>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> ~{s.estimatedReadMinutes} min clinical read
            </span>
            <span>·</span>
            <span>
              Model: <span className="font-mono">{summary.modelUsed}</span>
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={exportUrl(patientId, 'md')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> Briefing (.md)
          </a>
          <a
            href={exportUrl(patientId, 'json')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button
            type="button"
            onClick={onGenerate}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busyAction === 'summary' ? 'Generating...' : 'Regenerate'}
          </button>
        </div>
      </div>

      {/* Executive 5-Minute Briefing Card */}
      <div className="bg-gradient-to-br from-[#0f4c81] to-[#1a5fb4] text-white rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-100 mb-2">
          <Clock className="w-4 h-4" />
          Five-Minute Doctor Briefing
        </div>
        <h3 className="text-xl font-bold leading-snug mb-3">{s.headline}</h3>
        <p className="text-sm text-blue-50 leading-relaxed whitespace-pre-line">{s.fiveMinuteBriefing}</p>
        <div className="mt-4 pt-3 border-t border-white/20 flex items-start gap-2 text-xs text-blue-100">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{s.safetyDisclaimer}</span>
        </div>
      </div>

      {/* Structured Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <BulletSection
          title="Important Medical Conditions"
          icon={Stethoscope}
          iconTone="bg-indigo-50 text-indigo-700"
          bullets={s.importantConditions}
          onInspectSource={onInspectSource}
        />
        <BulletSection
          title="Known & Reported Allergies"
          icon={AlertTriangle}
          iconTone="bg-red-50 text-red-700"
          bullets={s.knownAllergies}
          onInspectSource={onInspectSource}
        />
        <BulletSection
          title="Current & Previous Medications"
          icon={Pill}
          iconTone="bg-teal-50 text-teal-700"
          bullets={s.currentAndPreviousMedications}
          onInspectSource={onInspectSource}
        />
        <BulletSection
          title="Previous Hospital Visits"
          icon={Hospital}
          iconTone="bg-blue-50 text-blue-700"
          bullets={s.previousHospitalVisits}
          onInspectSource={onInspectSource}
        />
        <BulletSection
          title="Important Laboratory Findings"
          icon={FlaskConical}
          iconTone="bg-cyan-50 text-cyan-700"
          bullets={s.importantLabFindings}
          onInspectSource={onInspectSource}
        />
        <BulletSection
          title="Recent Medical Developments"
          icon={TrendingUp}
          iconTone="bg-emerald-50 text-emerald-700"
          bullets={s.recentDevelopments}
          onInspectSource={onInspectSource}
        />
      </div>

      <BulletSection
        title="Important Unresolved Information & Missing Details"
        icon={HelpCircle}
        iconTone="bg-amber-50 text-amber-700"
        bullets={s.unresolvedInformation}
        onInspectSource={onInspectSource}
      />
    </div>
  );
};
