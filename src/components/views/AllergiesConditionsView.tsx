import React from 'react';
import { ShieldAlert, Stethoscope, Scissors, FlaskConical } from 'lucide-react';
import type {
  ExtractedAllergy,
  ExtractedCondition,
  ExtractedLab,
  ExtractedProcedure,
  SourceRef,
} from '../../types';
import { ConfidenceBadge, EmptyAiState, SourceChip } from '../Badges';

interface AllergiesConditionsViewProps {
  allergies: ExtractedAllergy[];
  conditions: ExtractedCondition[];
  procedures: ExtractedProcedure[];
  labResults: ExtractedLab[];
  geminiConfigured: boolean;
  analyzedDocsCount: number;
  busyAction: string | null;
  onExtractAll: () => void;
  onInspectSource: (source: SourceRef) => void;
}

export const AllergiesConditionsView: React.FC<AllergiesConditionsViewProps> = ({
  allergies,
  conditions,
  procedures,
  labResults,
  geminiConfigured,
  analyzedDocsCount,
  busyAction,
  onExtractAll,
  onInspectSource,
}) => {
  if (analyzedDocsCount === 0) {
    return (
      <EmptyAiState
        title="No Allergies or Conditions Extracted Yet"
        description="Extract structured information from your patient's documents to review documented allergies (including NKDA discrepancies), medical conditions, procedures, and lab findings."
        actionLabel="Extract Documents with Gemini"
        onAction={onExtractAll}
        loading={busyAction === 'extract-all'}
        geminiConfigured={geminiConfigured}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Allergies, Conditions, Procedures & Labs</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          All entries are extracted directly from source records — click any item to inspect the original quote and page.
        </p>
      </div>

      {/* Allergies (High-Visibility Clinical Panel) */}
      <div className="bg-white border border-red-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-red-50/70 border-b border-red-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-red-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600" />
            Documented Allergies & NKDA Records ({allergies.length})
          </h3>
          <span className="text-[11px] font-medium text-red-700">
            Verify conflicting NKDA entries clinically
          </span>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {allergies.length === 0 ? (
            <p className="text-xs text-slate-500 italic">No allergy statements extracted.</p>
          ) : (
            allergies.map((a, i) => (
              <div
                key={`${a.substance}-${i}`}
                onClick={() => a.source && onInspectSource(a.source)}
                className={`p-3.5 rounded-lg border transition cursor-pointer ${
                  a.status === 'nkda'
                    ? 'border-amber-300 bg-amber-50/40'
                    : a.status === 'uncertain'
                    ? 'border-indigo-200 bg-indigo-50/30'
                    : 'border-red-200 bg-red-50/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="font-semibold text-sm text-slate-900">{a.substance}</div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                    {a.status === 'nkda' ? 'NKDA' : a.severity}
                  </span>
                </div>
                <p className="text-xs text-slate-700">
                  Reaction: {a.reaction ?? 'Not specified'} · Date: {a.date ?? 'Unknown'}
                </p>
                {a.uncertaintyNote && (
                  <p className="text-[11px] text-amber-800 mt-1">{a.uncertaintyNote}</p>
                )}
                <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                  <ConfidenceBadge level={a.confidence} note={a.uncertaintyNote} />
                  {a.source && <SourceChip source={a.source} onInspect={onInspectSource} compact />}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Conditions & Procedures */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <Stethoscope className="w-4 h-4 text-indigo-700" />
            Medical Conditions & Diagnoses ({conditions.length})
          </h3>
          <div className="space-y-2.5 max-h-[420px] overflow-auto pr-1">
            {conditions.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No conditions extracted.</p>
            ) : (
              conditions.map((c, i) => (
                <div
                  key={`${c.name}-${i}`}
                  onClick={() => c.source && onInspectSource(c.source)}
                  className="p-3 rounded-lg border border-slate-200 hover:border-blue-300 transition cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{c.name}</span>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {c.status}
                    </span>
                  </div>
                  {c.details && <p className="text-xs text-slate-600 mt-1">{c.details}</p>}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[11px] font-mono text-slate-500">{c.date ?? 'Date unknown'}</span>
                    <ConfidenceBadge level={c.confidence} note={c.uncertaintyNote} />
                    {c.source && <SourceChip source={c.source} onInspect={onInspectSource} compact />}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <Scissors className="w-4 h-4 text-purple-700" />
            Medical Procedures ({procedures.length})
          </h3>
          <div className="space-y-2.5 max-h-[420px] overflow-auto pr-1">
            {procedures.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No procedures extracted.</p>
            ) : (
              procedures.map((p, i) => (
                <div
                  key={`${p.name}-${i}`}
                  onClick={() => p.source && onInspectSource(p.source)}
                  className="p-3 rounded-lg border border-slate-200 hover:border-blue-300 transition cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{p.name}</span>
                    <span
                      className={`text-[11px] font-mono ${
                        !p.date || p.date.toLowerCase().includes('unknown')
                          ? 'text-amber-700 font-semibold'
                          : 'text-slate-500'
                      }`}
                    >
                      {p.date ?? 'Date unknown'}
                    </span>
                  </div>
                  {p.findings && <p className="text-xs text-slate-600 mt-1">{p.findings}</p>}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <ConfidenceBadge level={p.confidence} note={p.uncertaintyNote} />
                    {p.source && <SourceChip source={p.source} onInspect={onInspectSource} compact />}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Laboratory Results Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-cyan-700" />
          <h3 className="text-sm font-semibold text-slate-900">
            Laboratory Test Results ({labResults.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Test</th>
                <th className="py-2.5 px-4">Result</th>
                <th className="py-2.5 px-4">Ref Range</th>
                <th className="py-2.5 px-4">Flag</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {labResults.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No laboratory values extracted.
                  </td>
                </tr>
              ) : (
                labResults.map((l, i) => (
                  <tr
                    key={`${l.testName}-${i}`}
                    onClick={() => l.source && onInspectSource(l.source)}
                    className="hover:bg-blue-50/40 transition cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{l.testName}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-800">
                      {l.value} {l.unit ?? ''}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{l.referenceRange ?? '—'}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${
                          l.flag === 'high' || l.flag === 'critical' || l.flag === 'abnormal'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : l.flag === 'low'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : l.flag === 'normal'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {l.flag}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{l.date ?? 'Unknown'}</td>
                    <td className="py-2.5 px-4">
                      {l.source && <SourceChip source={l.source} onInspect={onInspectSource} compact />}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
