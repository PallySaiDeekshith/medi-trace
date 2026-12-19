import React, { useState, useMemo } from 'react';
import { Search, FileText, Quote } from 'lucide-react';
import type { ConfidenceLevel, PatientWorkspace, SourceRef } from '../../types';
import { ConfidenceBadge, EmptyAiState, SourceChip } from '../Badges';

interface SourcesViewProps {
  workspace: PatientWorkspace;
  geminiConfigured: boolean;
  busyAction: string | null;
  onExtractAll: () => void;
  onInspectSource: (source: SourceRef) => void;
}

interface IndexedFact {
  id: string;
  kind: 'Condition' | 'Medication' | 'Allergy' | 'Procedure' | 'Lab' | 'Observation';
  fact: string;
  date: string | null;
  confidence: ConfidenceLevel;
  uncertaintyNote: string | null;
  source: SourceRef;
}

export const SourcesView: React.FC<SourcesViewProps> = ({
  workspace,
  geminiConfigured,
  busyAction,
  onExtractAll,
  onInspectSource,
}) => {
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('All');
  const [docFilter, setDocFilter] = useState('all');

  const facts = useMemo<IndexedFact[]>(() => {
    const list: IndexedFact[] = [];
    const { aggregated } = workspace;

    aggregated.conditions.forEach((c, i) => {
      if (!c.source) return;
      list.push({
        id: `c-${i}`,
        kind: 'Condition',
        fact: `${c.name} (${c.status})${c.details ? ` — ${c.details}` : ''}`,
        date: c.date ?? c.source.date,
        confidence: c.confidence,
        uncertaintyNote: c.uncertaintyNote,
        source: c.source,
      });
    });
    aggregated.medications.forEach((m, i) => {
      if (!m.source) return;
      list.push({
        id: `m-${i}`,
        kind: 'Medication',
        fact: `${m.name} ${m.dosage ?? ''} ${m.frequency ?? ''} [${m.status}]`.replace(/\s+/g, ' ').trim(),
        date: m.date ?? m.source.date,
        confidence: m.confidence,
        uncertaintyNote: m.uncertaintyNote,
        source: m.source,
      });
    });
    aggregated.allergies.forEach((a, i) => {
      if (!a.source) return;
      list.push({
        id: `a-${i}`,
        kind: 'Allergy',
        fact: `${a.substance} (${a.status})${a.reaction ? ` — ${a.reaction}` : ''}`,
        date: a.date ?? a.source.date,
        confidence: a.confidence,
        uncertaintyNote: a.uncertaintyNote,
        source: a.source,
      });
    });
    aggregated.procedures.forEach((p, i) => {
      if (!p.source) return;
      list.push({
        id: `p-${i}`,
        kind: 'Procedure',
        fact: `${p.name}${p.findings ? ` — ${p.findings}` : ''}`,
        date: p.date ?? p.source.date,
        confidence: p.confidence,
        uncertaintyNote: p.uncertaintyNote,
        source: p.source,
      });
    });
    aggregated.labResults.forEach((l, i) => {
      if (!l.source) return;
      list.push({
        id: `l-${i}`,
        kind: 'Lab',
        fact: `${l.testName}: ${l.value} ${l.unit ?? ''} (${l.flag})`.replace(/\s+/g, ' ').trim(),
        date: l.date ?? l.source.date,
        confidence: l.confidence,
        uncertaintyNote: l.uncertaintyNote,
        source: l.source,
      });
    });
    aggregated.observations.forEach((o, i) => {
      if (!o.source) return;
      list.push({
        id: `o-${i}`,
        kind: 'Observation',
        fact: `[${o.category}] ${o.observation}`,
        date: o.date ?? o.source.date,
        confidence: o.confidence,
        uncertaintyNote: o.uncertaintyNote,
        source: o.source,
      });
    });
    return list;
  }, [workspace]);

  if (workspace.stats.analyzedDocumentCount === 0) {
    return (
      <EmptyAiState
        title="Source Traceability Index Is Empty"
        description="Every extracted medical fact will appear here with its exact source document, page number, verbatim supporting quote, and confidence rating."
        actionLabel="Extract Documents with Gemini"
        onAction={onExtractAll}
        loading={busyAction === 'extract-all'}
        geminiConfigured={geminiConfigured}
      />
    );
  }

  const filtered = facts.filter((f) => {
    if (kindFilter !== 'All' && f.kind !== kindFilter) return false;
    if (docFilter !== 'all' && f.source.documentId !== docFilter) return false;
    if (
      query.trim() &&
      !`${f.fact} ${f.source.supportingQuote} ${f.source.documentName}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Source References & Audit Trail</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {facts.length} traceable medical fact(s) indexed across {workspace.stats.analyzedDocumentCount} analyzed document(s).
          Click any row to view the original document and highlighted quote.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search facts, quotes, or filenames..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white"
        >
          {['All', 'Condition', 'Medication', 'Allergy', 'Procedure', 'Lab', 'Observation'].map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select
          value={docFilter}
          onChange={(e) => setDocFilter(e.target.value)}
          className="text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white max-w-[240px]"
        >
          <option value="all">All Documents</option>
          {workspace.documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.originalName}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            <FileText className="w-6 h-6 text-slate-300 mx-auto mb-2" />
            No extracted facts match your filters.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => onInspectSource(item.source)}
              className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-4 transition cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-slate-100 text-slate-700">
                    {item.kind}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {item.date ?? 'Date unknown'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ConfidenceBadge level={item.confidence} note={item.uncertaintyNote} />
                  <SourceChip source={item.source} onInspect={onInspectSource} compact />
                </div>
              </div>
              <p className="text-sm font-medium text-slate-900">{item.fact}</p>
              {item.source.supportingQuote && (
                <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 bg-slate-50 rounded-md px-3 py-1.5 border border-slate-100">
                  <Quote className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span className="italic">&ldquo;{item.source.supportingQuote}&rdquo;</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
