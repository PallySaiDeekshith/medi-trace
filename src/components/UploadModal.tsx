import React, { useState, useRef } from 'react';
import { X, UploadCloud, FileText, Trash2 } from 'lucide-react';
import { api } from '../api';

interface UploadModalProps {
  open: boolean;
  patientId: string;
  patientName: string;
  onClose: () => void;
  onUploaded: (count: number) => void;
}

const DOC_TYPES = [
  'Discharge Summary',
  'Laboratory Report',
  'Prescription',
  'Diagnostic Report',
  'Consultation Note',
  'Other',
];

function guessDocType(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.includes('discharge')) return 'Discharge Summary';
  if (lower.includes('lab') || lower.includes('panel') || lower.includes('blood')) return 'Laboratory Report';
  if (lower.includes('rx') || lower.includes('prescrip') || lower.includes('med')) return 'Prescription';
  if (lower.includes('diag') || lower.includes('echo') || lower.includes('ecg') || lower.includes('mri') || lower.includes('xray')) return 'Diagnostic Report';
  if (lower.includes('consult') || lower.includes('note')) return 'Consultation Note';
  return 'Other';
}

export const UploadModal: React.FC<UploadModalProps> = ({
  open,
  patientId,
  patientName,
  onClose,
  onUploaded,
}) => {
  const [items, setItems] = useState<Array<{ file: File; docType: string }>>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const addFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const added = Array.from(fileList).map((f) => ({ file: f, docType: guessDocType(f.name) }));
    setItems((prev) => [...prev, ...added]);
    setError(null);
  };

  const handleUpload = async () => {
    if (items.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const res = await api.uploadDocuments(
        patientId,
        items.map((i) => i.file),
        items.map((i) => i.docType)
      );
      setItems([]);
      onUploaded(res.uploadedCount);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Upload Medical Documents</h2>
            <p className="text-xs text-slate-500 mt-0.5">Patient: {patientName}</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition cursor-pointer ${
              dragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-blue-400'
            }`}
          >
            <UploadCloud className="w-9 h-9 text-blue-600 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-800">
              Drop multiple PDFs, scanned images, or text records here
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supports PDF (text + scanned OCR via Gemini), PNG, JPG, WEBP, TXT (up to 20 MB each)
            </p>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
              className="hidden"
              onChange={(e) => addFiles(e.target.files)}
            />
          </div>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {items.length > 0 && (
            <div className="space-y-2 max-h-56 overflow-auto pr-1">
              {items.map((item, idx) => (
                <div
                  key={`${item.file.name}-${idx}`}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-white"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">{item.file.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {(item.file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={item.docType}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, docType: val } : row))
                        );
                      }}
                      className="text-xs rounded-md border border-slate-300 px-2 py-1 bg-white"
                    >
                      {DOC_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              {items.length} file{items.length === 1 ? '' : 's'} queued
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={items.length === 0 || uploading}
                onClick={handleUpload}
                className="px-4 py-2 text-sm font-medium bg-[#0f4c81] hover:bg-[#0b3a63] text-white rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {uploading ? 'Uploading & extracting text...' : `Upload ${items.length || ''} Document${items.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
