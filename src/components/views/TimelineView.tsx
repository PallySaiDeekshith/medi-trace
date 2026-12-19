import React, { useState } from 'react';
import {
  Sparkles,
  Calendar,
  Building2,
  AlertCircle,
  Copy,
  Stethoscope,
  Pill,
  FlaskConical,
  Scissors,
  Hospital,
  MessageSquareText,
  ShieldAlert,
} from 'lucide-react';
import type { SourceRef, TimelineData, TimelineEvent, WrappedAnalysis } from '../../types';
import { ConfidenceBadge, EmptyAiState, SourceChip } from '../Badges';

interface TimelineViewProps {
  timeline: WrappedAnalysis<TimelineData> | null;
  geminiConfigured: boolean;
  analyzedDocsCount: number;
  busyAction: string | null;
  onGenerate: () => void;
  onInspectSource: (source: SourceRef) => void;
}

const CATEGORIES: Array<{ id: string; label: string; color: string }> = [
  { id: 'all', label: 'All Events', color: 'bg-slate-800 text-white' },
  { id: 'hospital_visit', label: 'Hospital Visits', color: 'bg-blue-100 text-blue-800' },
  { id: 'diagnosis', label: 'Diagnoses', color: 'bg-indigo-100 text-indigo-800' },
  { id: 'prescription', label: 'Prescriptions', color: 'bg-teal-100 text-teal-800' },
  { id: 'laboratory', label: 'Lab Results', color: 'bg-cyan-100 text-cyan-800' },
  { id: 'procedure', label: 'Procedures', color: 'bg-purple-100 text-purple-800' },
  { id: 'allergy', label: 'Allergies', color: 'bg-red-100 text-red-800' },
  { id: 'observation', label: 'Observations', color: 'bg-amber-100 text-amber-800' },
];

const CATEGORY_ICON: Record<TimelineEvent['category'], React.FC<{ className?: string }>> = {
  hospital_visit: Hospital,
  diagnosis: Stethoscope,
  prescription: Pill,
  laboratory: FlaskConical,
  procedure: Scissors,
  allergy: ShieldAlert,
  observation: MessageSquareText,
};

const CATEGORY_STYLE: Record<TimelineEvent['category'], string> = {
  hospital_visit: 'bg-blue-600 text-white ring-blue-100',
  diagnosis: 'bg-indigo-600 text-white ring-indigo-100',
  prescription: 'bg-teal-600 text-white ring-teal-100',
  laboratory: 'bg-cyan-600 text-white ring-cyan-100',
  procedure: 'bg-purple-600 text-white ring-purple-100',
  allergy: 'bg-red-600 text-white ring-red-100',
  observation: 'bg-amber-500 text-white ring-amber-100',
};

export const TimelineView: React.FC<TimelineViewProps> = ({
  timeline,
  geminiConfigured,
  analyzedDocsCount,
  busyAction,
  onGenerate,
  onInspectSource,
}) => {
  const [filter, setFilter] = useState('all');
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  if (!timeline) {
    return (
      <EmptyAiState
        title="No Chronological Medical Timeline Yet"
        description={
          analyzedDocsCount === 0
            ? 'First extract medical facts from your uploaded documents with Gemini, then synthesize a unified chronological timeline with missing-date and duplicate-event detection.'
            : `Ready to build a chronological clinical timeline across ${analyzedDocsCount} analyzed document(s) using Gemini API.`
        }
        actionLabel={analyzedDocsCount > 0 ? 'Generate Timeline with Gemini' : undefined}
        onAction={analyzedDocsCount > 0 ? onGenerate : undefined}
        loading={busyAction === 'timeline'}
        geminiConfigured={geminiConfigured}
      />
    );
  }

  const events = timeline.data.events.filter((e) => {
    if (filter !== 'all' && e.category !== filter) return false;
    if (onlyFlagged && !e.missingDate && !e.possibleDuplicateOf && e.confidence !== 'uncertain') {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Chronological Medical Timeline</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {timeline.data.events.length} event(s) · Span:{' '}
            {timeline.data.dateSpan.earliest ?? '?'} to {timeline.data.dateSpan.latest ?? '?'} ·{' '}
            {timeline.data.missingDateCount} missing date · {timeline.data.duplicatePairsCount} possible duplicate(s) · Model:{' '}
            <span className="font-mono">{timeline.modelUsed}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={Boolean(busyAction)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer self-start"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {busyAction === 'timeline' ? 'Rebuilding...' : 'Regenerate Timeline'}
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                filter === cat.id
                  ? 'bg-[#0f4c81] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pr-1">
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(e) => setOnlyFlagged(e.target.checked)}
            className="rounded border-slate-300 text-blue-700"
          />
          Only missing-date / duplicate / uncertain
        </label>
      </div>

      {/* Timeline Track */}
      <div className="relative pl-8 sm:pl-36 space-y-4">
        <div className="absolute left-3.5 sm:left-31 top-2 bottom-2 w-0.5 bg-slate-200" />
        {events.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
            No timeline events match the current filter.
          </div>
        ) : (
          events.map((evt) => {
            const Icon = CATEGORY_ICON[evt.category] ?? Calendar;
            return (
              <div key={evt.id} className="relative">
                {/* Date column (desktop) */}
                <div className="hidden sm:block absolute -left-36 top-3 w-26 text-right pr-2">
                  <div
                    className={`text-xs font-mono font-semibold ${
                      evt.missingDate ? 'text-amber-700' : 'text-slate-700'
                    }`}
                  >
                    {evt.displayDate}
                  </div>
                </div>

                {/* Node */}
                <div
                  className={`absolute -left-8 sm:-left-8.5 top-2.5 w-7 h-7 rounded-full flex items-center justify-center ring-4 ${CATEGORY_STYLE[evt.category]}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>

                {/* Event Card */}
                <div
                  onClick={() => onInspectSource(evt.source)}
                  className={`bg-white border rounded-xl p-4 hover:shadow-md transition cursor-pointer ${
                    evt.missingDate
                      ? 'border-amber-300 bg-amber-50/20'
                      : evt.possibleDuplicateOf
                      ? 'border-indigo-200'
                      : 'border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="sm:hidden text-xs font-mono font-semibold text-slate-700">
                        {evt.displayDate}
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {evt.category.replace(/_/g, ' ')}
                      </span>
                      {evt.missingDate && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                          <AlertCircle className="w-3 h-3" /> Missing Date
                        </span>
                      )}
                      {evt.possibleDuplicateOf && (
                        <span
                          title={evt.duplicateReason ?? 'Possible duplicate event'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-800"
                        >
                          <Copy className="w-3 h-3" /> Possible Duplicate
                        </span>
                      )}
                    </div>
                    <ConfidenceBadge level={evt.confidence} note={evt.uncertaintyNote} />
                  </div>

                  <h3 className="text-sm font-semibold text-slate-900">{evt.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{evt.summary}</p>

                  {evt.possibleDuplicateOf && evt.duplicateReason && (
                    <div className="mt-2 text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-100 rounded-md px-2.5 py-1.5">
                      <strong>Duplicate check:</strong> {evt.duplicateReason}
                    </div>
                  )}
                  {evt.uncertaintyNote && (
                    <div className="mt-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-2.5 py-1.5">
                      <strong>Uncertainty:</strong> {evt.uncertaintyNote}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      {evt.facility && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3" /> {evt.facility}
                        </span>
                      )}
                    </div>
                    <SourceChip source={evt.source} onInspect={onInspectSource} compact />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
