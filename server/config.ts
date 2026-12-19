import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const IS_VERCEL = Boolean(process.env.VERCEL);
export const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'meditrace-data')
  : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const SAMPLE_PDFS_DIR = path.join(DATA_DIR, 'sample-pdfs');
export const DB_PATH = path.join(DATA_DIR, 'meditrace.db');

export const PORT = Number(process.env.PORT) || 3001;
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export function ensureDataDirs(): void {
  for (const dir of [DATA_DIR, UPLOADS_DIR, SAMPLE_PDFS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'your_api_key_here') return null;
  return key;
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || GEMINI_MODEL;
}

export const DOCUMENT_TYPES = [
  'Prescription',
  'Laboratory Report',
  'Discharge Summary',
  'Diagnostic Report',
  'Consultation Note',
  'Other',
] as const;

export const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB per file
