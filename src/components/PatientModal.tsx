import React, { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import { api } from '../api';

interface PatientModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (patientId: string) => void;
}

export const PatientModal: React.FC<PatientModalProps> = ({ open, onClose, onCreated }) => {
  const [fullName, setFullName] = useState('');
  const [syntheticId, setSyntheticId] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<'Female' | 'Male' | 'Other' | 'Unknown'>('Unknown');
  const [bloodType, setBloodType] = useState('Unknown');
  const [clinicalContext, setClinicalContext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !age.trim()) {
      setError('Full name (synthetic) and age are required.');
      return;
    }
    setSubmitting(true);
    try {
      const { patient } = await api.createPatient({
        syntheticId: syntheticId.trim() || undefined,
        fullName: fullName.trim().includes('Synthetic')
          ? fullName.trim()
          : `${fullName.trim()} (Synthetic)`,
        age: age.trim(),
        sex,
        bloodType: bloodType.trim() || 'Unknown',
        clinicalContext: clinicalContext.trim(),
      });
      setFullName('');
      setSyntheticId('');
      setAge('');
      setClinicalContext('');
      onCreated(patient.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create patient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-900 font-semibold">
            <UserPlus className="w-4 h-4 text-blue-700" />
            New Synthetic Patient
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
            Use synthetic/fictional patient information only. Never upload real patient data (PHI).
          </div>
          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Synthetic Patient Name *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Marcus Vance"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient ID (optional)</label>
              <input
                type="text"
                value={syntheticId}
                onChange={(e) => setSyntheticId(e.target.value)}
                placeholder="PT-2026-XXXX"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Age *</label>
              <input
                type="text"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g., 61"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sex</label>
              <select
                value={sex}
                onChange={(e) => setSex(e.target.value as typeof sex)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
                <option value="Unknown">Unknown</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Blood Type</label>
              <input
                type="text"
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
                placeholder="Unknown"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Brief Clinical Context</label>
            <textarea
              value={clinicalContext}
              onChange={(e) => setClinicalContext(e.target.value)}
              rows={2}
              placeholder="Optional summary of why these records are being assembled..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium bg-[#0f4c81] hover:bg-[#0b3a63] text-white rounded-lg transition disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Patient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
