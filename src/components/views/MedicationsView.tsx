import React, { useState } from 'react';
import { Pill, Search } from 'lucide-react';
import type { ExtractedMedication, SourceRef } from '../../types';
import { ConfidenceBadge, EmptyAiState, SourceChip } from '../Badges';

interface MedicationsViewProps {
  medications: ExtractedMedication[];
  geminiConfigured: boolean;
  analyzedDocsCount: number;
  busyAction: string | null;
  onExtractAll: () => void;
  onInspectSource: (source: SourceRef) => void;
}

const STATUS_STYLE: Record<ExtractedMedication['status'], string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  started: 'bg-sky-50 text-sky-700 border-sky-200',
  modified: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  prn: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  previous: 'bg-slate-100 text-slate-600 border-slate-200',
  discontinued: 'bg-red-50 text-red-700 border-red-200',
  unknown: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const MedicationsView: React.FC<MedicationsViewProps> = ({
  medications,
  geminiConfigured,
  analyzedDocsCount,
  busyAction,
  onExtractAll,
  onInspectSource,
}) => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');

  if (analyzedDocsCount === 0) {
    return (
      <EmptyAiState
        title="No Medication History Extracted Yet"
        description="Run Gemini document extraction to assemble every active, started, modified, PRN, previous, and discontinued medication with full source references."
        actionLabel="Extract Documents with Gemini"
        onAction={onExtractAll}
        loading={busyAction === 'extract-all'}
        geminiConfigured={geminiConfigured}
      />
    );
  }

  const filtered = medications.filter((m) => {
    if (statusFilter !== 'all' && m.status !== statusFilter) return false;
    if (
      query.trim() &&
      !`${m.name} ${m.dosage ?? ''} ${m.reasonOrNote ?? ''}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  // Group counts
  const discontinuedCount = medications.filter((m) => m.status === 'discontinued').length;
  const activeCount = medications.filter((m) => m.status === 'active' || m.status === 'started').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Medication History</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {medications.length} medication entry(ies) extracted across records · {activeCount} active/started ·{' '}
            {discontinuedCount} discontinued · Never substitutes or prescribes changes
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['all', 'active', 'started', 'modified', 'discontinued', 'prn', 'previous', 'unknown'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize transition cursor-pointer ${
                statusFilter === s
                  ? 'bg-[#0f4c81] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter medication..."
            className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Medication</th>
                <th className="py-3 px-4">Dosage / Freq</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Clinical Note</th>
                <th className="py-3 px-4">Confidence</th>
                <th className="py-3 px-4">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    <Pill className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    No medication records match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((m, i) => (
                  <tr
                    key={`${m.name}-${i}`}
                    onClick={() => m.source && onInspectSource(m.source)}
                    className="hover:bg-blue-50/40 transition cursor-pointer"
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900">{m.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {[m.dosage, m.route, m.frequency].filter(Boolean).join(' · ') || 'Unknown'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${STATUS_STYLE[m.status]}`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {m.date ?? 'Unknown'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                      {m.reasonOrNote ?? '—'}
                      {m.uncertaintyNote && (
                        <div className="text-[11px] text-amber-700 mt-0.5">{m.uncertaintyNote}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <ConfidenceBadge level={m.confidence} note={m.uncertaintyNote} />
                    </td>
                    <td className="py-3 px-4">
                      {m.source && (
                        <SourceChip source={m.source} onInspect={onInspectSource} compact />
                      )}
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
