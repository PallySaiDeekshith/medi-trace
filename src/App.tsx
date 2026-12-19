import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  FolderOpen,
  Clock,
  FileCheck2,
  Pill,
  ShieldAlert,
  AlertTriangle,
  Link2,
  Plus,
  Upload,
  Sparkles,
  Activity,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Menu,
  Download,
} from 'lucide-react';
import { api } from './api';
import type {
  ConflictReviewStatus,
  HealthStatus,
  NavSection,
  PatientSummaryItem,
  PatientWorkspace,
  SourceRef,
} from './types';
import { SourceDrawer } from './components/SourceDrawer';
import { PatientModal } from './components/PatientModal';
import { UploadModal } from './components/UploadModal';
import { OverviewView } from './components/views/OverviewView';
import { DocumentsView } from './components/views/DocumentsView';
import { TimelineView } from './components/views/TimelineView';
import { SummaryView } from './components/views/SummaryView';
import { MedicationsView } from './components/views/MedicationsView';
import { AllergiesConditionsView } from './components/views/AllergiesConditionsView';
import { ConflictsView } from './components/views/ConflictsView';
import { SourcesView } from './components/views/SourcesView';

interface ToastState {
  type: 'success' | 'error' | 'info';
  message: string;
}

export default function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [patients, setPatients] = useState<PatientSummaryItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<PatientWorkspace | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [inspectedSource, setInspectedSource] = useState<SourceRef | null>(null);
  const [patientModalOpen, setPatientModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const showToast = useCallback((type: ToastState['type'], message: string) => {
    setToast({ type, message });
  }, []);

  const loadHealthAndPatients = useCallback(async (keepPatientId?: string) => {
    try {
      const [h, p] = await Promise.all([api.getHealth(), api.listPatients()]);
      setHealth(h);
      setPatients(p.patients);
      const target = keepPatientId ?? p.patients[0]?.id ?? null;
      if (target) setSelectedPatientId(target);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to reach MediTrace AI backend.');
    }
  }, [showToast]);

  const loadWorkspace = useCallback(async (patientId: string) => {
    setLoadingWorkspace(true);
    try {
      const ws = await api.getWorkspace(patientId);
      setWorkspace(ws);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load patient workspace.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHealthAndPatients();
  }, [loadHealthAndPatients]);

  useEffect(() => {
    if (selectedPatientId) {
      loadWorkspace(selectedPatientId);
    }
  }, [selectedPatientId, loadWorkspace]);

  const runAction = async (key: string, infoMsg: string, fn: () => Promise<string>) => {
    if (!selectedPatientId) return;
    setBusyAction(key);
    showToast('info', infoMsg);
    try {
      const successMsg = await fn();
      showToast('success', successMsg);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gemini operation failed.');
    } finally {
      setBusyAction(null);
      await loadWorkspace(selectedPatientId);
      await loadHealthAndPatients(selectedPatientId);
    }
  };

  const handleExtractOne = (docId: string) =>
    runAction(`doc:${docId}`, 'Sending document to Gemini API for structured extraction...', async () => {
      const res = await api.extractDocument(docId);
      return `Extraction complete via ${res.modelUsed}${res.ocrPerformed ? ' (OCR mode)' : ''}.`;
    });

  const handleExtractAll = () =>
    runAction('extract-all', 'Extracting all pending documents via Gemini API...', async () => {
      const res = await api.extractAll(selectedPatientId!);
      return `Extracted ${res.extractedCount} document(s) via Gemini API.`;
    });

  const handleGenerateTimeline = () =>
    runAction('timeline', 'Synthesizing chronological clinical timeline via Gemini API...', async () => {
      const res = await api.generateTimeline(selectedPatientId!);
      return `Clinical timeline updated via ${res.modelUsed}.`;
    });

  const handleCompareRecords = () =>
    runAction('compare', 'Comparing medical domains across records via Gemini API...', async () => {
      const res = await api.compareRecords(selectedPatientId!);
      return `Cross-record comparison completed via ${res.modelUsed}.`;
    });

  const handleDetectConflicts = () =>
    runAction('conflicts', 'Scanning records for contradictions & missing history via Gemini API...', async () => {
      const res = await api.detectConflicts(selectedPatientId!);
      return `Conflict detection completed via ${res.modelUsed}.`;
    });

  const handleGenerateSummary = () =>
    runAction('summary', 'Generating 5-minute doctor briefing via Gemini API...', async () => {
      const res = await api.generateSummary(selectedPatientId!);
      return `5-minute clinical briefing generated via ${res.modelUsed}.`;
    });

  const handleRunFullPipeline = () =>
    runAction(
      'full-pipeline',
      'Running 5-stage Gemini pipeline (Extraction → Timeline → Comparison → Conflicts → Summary)...',
      async () => {
        const res = await api.runFullPipeline(selectedPatientId!);
        return `Full pipeline complete via ${res.modelUsed}: ${res.analyzedDocsCount} docs analyzed, ${res.eventCount} events, ${res.conflictCount} potential conflict(s).`;
      }
    );

  const handleDeleteDoc = async (docId: string) => {
    if (!selectedPatientId) return;
    try {
      await api.deleteDocument(docId);
      showToast('success', 'Document removed.');
      await loadWorkspace(selectedPatientId);
      await loadHealthAndPatients(selectedPatientId);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleUpdateConflictStatus = async (
    conflictId: string,
    reviewStatus: ConflictReviewStatus,
    note?: string
  ) => {
    if (!selectedPatientId) return;
    try {
      await api.updateConflictStatus(selectedPatientId, conflictId, reviewStatus, note);
      showToast('success', 'Conflict review status saved.');
      await loadWorkspace(selectedPatientId);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not update review status.');
    }
  };

  const geminiConfigured = Boolean(health?.geminiConfigured);

  const navItems: Array<{ id: NavSection; label: string; icon: React.FC<{ className?: string }>; badge?: number; badgeTone?: string }> = [
    { id: 'overview', label: 'Patient Overview', icon: LayoutDashboard },
    {
      id: 'documents',
      label: 'Document Library',
      icon: FolderOpen,
      badge: workspace?.stats.documentCount,
    },
    {
      id: 'timeline',
      label: 'Medical Timeline',
      icon: Clock,
      badge: workspace?.stats.eventCount || undefined,
    },
    { id: 'summary', label: 'AI Medical Summary', icon: FileCheck2 },
    {
      id: 'medications',
      label: 'Medication History',
      icon: Pill,
      badge: workspace?.aggregated.medications.length || undefined,
    },
    { id: 'allergies', label: 'Allergies & Conditions', icon: ShieldAlert },
    {
      id: 'conflicts',
      label: 'Potential Conflicts',
      icon: AlertTriangle,
      badge: workspace?.stats.conflictCount || undefined,
      badgeTone:
        (workspace?.stats.highSeverityConflictCount ?? 0) > 0
          ? 'bg-red-600 text-white'
          : 'bg-amber-500 text-white',
    },
    {
      id: 'sources',
      label: 'Source References',
      icon: Link2,
      badge: workspace?.stats.totalExtractedFacts || undefined,
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-slate-200 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#0f4c81] text-white flex items-center justify-center shadow-sm">
          <Activity className="w-5 h-5" />
        </div>
        <div>
          <div className="text-base font-bold tracking-tight text-slate-900 leading-none">
            MediTrace <span className="text-blue-700">AI</span>
          </div>
          <div className="text-[10px] font-medium text-slate-500 mt-1 uppercase tracking-wider">
            History Intelligence
          </div>
        </div>
      </div>

      {/* Patient Selector */}
      <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Active Synthetic Patient
          </span>
          <button
            type="button"
            onClick={() => setPatientModalOpen(true)}
            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> New
          </button>
        </div>
        <select
          value={selectedPatientId ?? ''}
          onChange={(e) => setSelectedPatientId(e.target.value)}
          className="w-full text-xs font-medium rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
        >
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.syntheticId} — {p.fullName.replace(' (Synthetic)', '')}
            </option>
          ))}
        </select>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSection(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                active
                  ? 'bg-blue-50 text-[#0f4c81] border border-blue-200/80'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#0f4c81]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    item.badgeTone ?? (active ? 'bg-blue-200/70 text-[#0f4c81]' : 'bg-slate-200 text-slate-600')
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer status */}
      <div className="px-4 py-3.5 border-t border-slate-200 bg-slate-50/70 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500">Gemini API</span>
          {geminiConfigured ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Live
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Key Needed
            </span>
          )}
        </div>
        <div className="text-[10px] font-mono text-slate-400 truncate">
          Model: {health?.model ?? 'gemini-3.5-flash-lite'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 bg-white border-r border-slate-200 h-screen sticky top-0 no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {navItems.find((n) => n.id === activeSection)?.label}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                Ten years of scattered medical records. One intelligent, traceable history.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {workspace && (
              <>
                <a
                  href={api.exportUrl(workspace.patient.id, 'md')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  title="Download Markdown briefing"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                </a>
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Upload</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunFullPipeline}
                  disabled={Boolean(busyAction) || workspace.stats.documentCount === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white text-xs font-semibold disabled:opacity-55 cursor-pointer"
                >
                  {busyAction ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">
                    {busyAction ? 'Analyzing...' : 'Analyze with Gemini'}
                  </span>
                  <span className="md:hidden">Analyze</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Live Status / Toast Banner */}
        {toast && (
          <div className="px-4 sm:px-6 pt-4 no-print">
            <div
              className={`rounded-xl border px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
                toast.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : toast.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : toast.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                ) : (
                  <Loader2 className="w-4 h-4 shrink-0 text-blue-600 animate-spin" />
                )}
                <span className="font-medium leading-relaxed">{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-current opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {loadingWorkspace && !workspace ? (
            <div className="flex items-center justify-center py-24 text-slate-500 text-sm gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
              Loading patient workspace...
            </div>
          ) : !workspace ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              Select or create a synthetic patient to begin.
            </div>
          ) : activeSection === 'overview' ? (
            <OverviewView
              workspace={workspace}
              geminiConfigured={geminiConfigured}
              busyAction={busyAction}
              onNavigate={setActiveSection}
              onOpenUpload={() => setUploadModalOpen(true)}
              onRunPipeline={handleRunFullPipeline}
              onInspectSource={setInspectedSource}
            />
          ) : activeSection === 'documents' ? (
            <DocumentsView
              documents={workspace.documents}
              busyAction={busyAction}
              onOpenUpload={() => setUploadModalOpen(true)}
              onExtractOne={handleExtractOne}
              onExtractAll={handleExtractAll}
              onDeleteDoc={handleDeleteDoc}
              onInspectSource={setInspectedSource}
            />
          ) : activeSection === 'timeline' ? (
            <TimelineView
              timeline={workspace.analyses.timeline}
              geminiConfigured={geminiConfigured}
              analyzedDocsCount={workspace.stats.analyzedDocumentCount}
              busyAction={busyAction}
              onGenerate={handleGenerateTimeline}
              onInspectSource={setInspectedSource}
            />
          ) : activeSection === 'summary' ? (
            <SummaryView
              patientId={workspace.patient.id}
              summary={workspace.analyses.summary}
              geminiConfigured={geminiConfigured}
              analyzedDocsCount={workspace.stats.analyzedDocumentCount}
              busyAction={busyAction}
              exportUrl={api.exportUrl}
              onGenerate={handleGenerateSummary}
              onInspectSource={setInspectedSource}
            />
          ) : activeSection === 'medications' ? (
            <MedicationsView
              medications={workspace.aggregated.medications}
              geminiConfigured={geminiConfigured}
              analyzedDocsCount={workspace.stats.analyzedDocumentCount}
              busyAction={busyAction}
              onExtractAll={handleExtractAll}
              onInspectSource={setInspectedSource}
            />
          ) : activeSection === 'allergies' ? (
            <AllergiesConditionsView
              allergies={workspace.aggregated.allergies}
              conditions={workspace.aggregated.conditions}
              procedures={workspace.aggregated.procedures}
              labResults={workspace.aggregated.labResults}
              geminiConfigured={geminiConfigured}
              analyzedDocsCount={workspace.stats.analyzedDocumentCount}
              busyAction={busyAction}
              onExtractAll={handleExtractAll}
              onInspectSource={setInspectedSource}
            />
          ) : activeSection === 'conflicts' ? (
            <ConflictsView
              conflicts={workspace.analyses.conflicts}
              comparison={workspace.analyses.comparison}
              geminiConfigured={geminiConfigured}
              analyzedDocsCount={workspace.stats.analyzedDocumentCount}
              busyAction={busyAction}
              onRunCompare={handleCompareRecords}
              onRunConflicts={handleDetectConflicts}
              onUpdateStatus={handleUpdateConflictStatus}
              onInspectSource={setInspectedSource}
            />
          ) : (
            <SourcesView
              workspace={workspace}
              geminiConfigured={geminiConfigured}
              busyAction={busyAction}
              onExtractAll={handleExtractAll}
              onInspectSource={setInspectedSource}
            />
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <SourceDrawer
        source={inspectedSource}
        documents={workspace?.documents ?? []}
        onClose={() => setInspectedSource(null)}
      />
      <PatientModal
        open={patientModalOpen}
        onClose={() => setPatientModalOpen(false)}
        onCreated={async (id) => {
          await loadHealthAndPatients(id);
          setActiveSection('documents');
          showToast('success', 'Created new synthetic patient. Upload medical records to begin.');
        }}
      />
      {workspace && (
        <UploadModal
          open={uploadModalOpen}
          patientId={workspace.patient.id}
          patientName={workspace.patient.fullName}
          onClose={() => setUploadModalOpen(false)}
          onUploaded={async (count) => {
            showToast('success', `Uploaded ${count} document(s). Ready for Gemini extraction.`);
            await loadWorkspace(workspace.patient.id);
            await loadHealthAndPatients(workspace.patient.id);
            setActiveSection('documents');
          }}
        />
      )}
    </div>
  );
}
