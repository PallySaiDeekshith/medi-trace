# MediTrace AI — Patient Medical History Intelligence System

> **Ten years of scattered medical records. One intelligent, traceable medical history. Five minutes for the doctor to understand what matters.**

MediTrace AI solves the problem of fragmented patient medical histories. Patients often visit multiple hospitals over years, scattering prescriptions, lab reports, discharge summaries, and diagnostic notes across disconnected PDFs and scans. Using live **Google Gemini API** intelligence, MediTrace AI extracts structured clinical facts, builds a chronological timeline, generates a concise 5-minute doctor briefing, and **detects cross-document record conflicts** — with every single fact traceable back to its exact source document, page number, and verbatim quote.

---

## Key Features

- **Multi-Document Ingestion + OCR Fallback** — Upload multiple PDFs, scanned images (`PNG`, `JPG`, `WEBP`), or text files. Extracts per-page text with `pdfjs-dist` and automatically switches to **Gemini multimodal OCR** when a PDF or image has sparse/no embedded text.
- **5 Separate Live Gemini API Operations** — Server-side `@google/genai` integration with `responseMimeType: "application/json"`, automatic malformed-JSON retry, and strict **Zod** schema validation before persistence.
- **Medical Record Conflict Detection *(Signature Feature)*** — Side-by-side **Document A vs. Document B** comparison flagging medication status/dose conflicts, allergy vs. NKDA contradictions, date discrepancies, diagnosis inconsistencies, and missing history — **never auto-resolved**, always flagged for clinician verification.
- **Interactive Chronological Timeline** — Sorts diagnoses, hospital visits, prescriptions, labs, procedures, allergies, and observations by document date, explicitly flagging **missing dates** and **possible duplicate events**.
- **5-Minute Doctor Briefing** — Source-cited executive clinical summary exportable as **Markdown (`.md`)**, **JSON (`.json`)**, or printable report.
- **Complete Source Traceability Inspector** — Click any fact, timeline event, summary citation, or conflict card to inspect the original PDF page or extracted text with the exact verbatim supporting quote highlighted.
- **Clinical Safety First** — Synthetic patient data only; never diagnoses independently, prescribes changes, or hides uncertainty.

---

## Architecture

```mermaid
flowchart LR
    U["Clinician Browser (React + Vite + Tailwind)"] --> API["Express 5 API (Node 24 / Vercel Function)"]
    API --> PDF["pdfjs-dist Text Extractor"]
    API --> DB["SQLite (node:sqlite)"]
    API --> G["Google Gemini API (@google/genai)"]
    G --> Z["Zod Schema Validation"]
    Z --> DB
    API --> PDFGEN["pdf-lib Synthetic Demo Generator"]
```

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons |
| Backend | Express 5, TypeScript, Node.js 24 (`node:sqlite`), Multer |
| AI Engine | Google Gemini API via `@google/genai` (`gemini-3.5-flash-lite`) |
| Validation | Zod (`server/schemas.ts`) |
| Document Processing | `pdfjs-dist` (extraction) + Gemini multimodal OCR + `pdf-lib` (demo PDFs) |
| Deployment | Vercel (`api/index.ts` + `dist/`) or standalone Node server |

---

## Five Live Gemini API Operations

All AI endpoints live in [`server/gemini.ts`](server/gemini.ts) and execute strictly on the server:

| # | Operation | Endpoint | Output |
| --- | --- | --- | --- |
| 1 | **Document Information Extraction (+ OCR)** | `POST /api/documents/:docId/extract` | Patient info, diagnoses, medications, allergies (including NKDA), procedures, labs, dates & doctor observations with quotes & page numbers |
| 2 | **Clinical Timeline Generation** | `POST /api/patients/:patientId/analyze/timeline` | Chronological events with missing-date flags & possible duplicate detection |
| 3 | **Cross-Record Comparison** | `POST /api/patients/:patientId/analyze/compare` | 7-domain consistency matrix across medications, allergies, diagnoses, dates, procedures, labs & completeness |
| 4 | **Conflict Identification** | `POST /api/patients/:patientId/analyze/conflicts` | Side-by-side Document A vs. B conflicts with severity, quotes, explanation & clinician review status |
| 5 | **5-Minute Clinical Summary** | `POST /api/patients/:patientId/analyze/summary` | Concise doctor briefing with clickable citation chips & uncertainty notes |

Run all 5 stages sequentially in one click via `POST /api/patients/:patientId/analyze/full-pipeline`.

> **No simulated AI:** If `GEMINI_API_KEY` is missing or an API request fails, the API returns HTTP `503`/`502` and the UI surfaces the real error message. MediTrace AI never substitutes hardcoded AI outputs.

---

## Environment Variables & API Keys

Copy [`.env.example`](.env.example) to `.env` (never commit `.env`):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | **Yes** | — | Server-side Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). Never exposed to the browser. |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model ID used for all 5 AI operations. |
| `PORT` | No | `3001` | Port for the local Express API server. |

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
PORT=3001
```

---

## Quick Start (Local)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Add your GEMINI_API_KEY inside .env

# 3. Run in development mode (Vite :5173 + Express API :3001)
npm run dev

# Or build & run production bundle on http://localhost:3001
npm run build
npm start
```

---

## Deploying to Vercel

This repo is Vercel-ready with [`vercel.json`](vercel.json) and [`api/index.ts`](api/index.ts):

1. Import this repository into Vercel (or run `npx vercel deploy --prod`).
2. Add environment variables in **Vercel Project Settings → Environment Variables**:
   - `GEMINI_API_KEY` *(Encrypted / Sensitive)*
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
3. Deploy. On serverless cold starts, data and generated synthetic PDFs live in `os.tmpdir()/meditrace-data` so the demo boots immediately with zero external database setup.

> **Persistence note:** Vercel's `/tmp` directory is ephemeral across cold starts. For permanent multi-session storage in production, replace the SQLite/disk adapter in `server/db.ts` with a managed database (e.g., Postgres/Neon) and object storage (e.g., Vercel Blob).

---

## Pre-Loaded Synthetic Demo Patient (`PT-2026-0418`)

On first startup, [`server/sampleData.ts`](server/sampleData.ts) generates **6 real multi-page synthetic PDFs** for **Elena R. Mercer (Synthetic)** spanning **2016–2025** across 5 clinics/hospitals:

1. `2016-05-12_StJude_Discharge_Summary.pdf` — Pneumonia admission (May 2016), **Penicillin allergy (urticaria)**, new T2DM + HTN, started Metformin & Lisinopril 10 mg.
2. `2019-11-04_MetroLab_Comprehensive_Panel.pdf` — HbA1c 7.9%, LDL 142, Vitamin D 19, eGFR 68, unverified *"possible Sulfa reaction"*.
3. `2021-08-22_Harborview_Cardiology_Consult.pdf` — Echo (EF 58%, mild LVH), Lisinopril 20 mg, Atorvastatin started, **NKDA on intake form** *(conflicts with Penicillin allergy)*.
4. `2023-02-17_Oakridge_Outpatient_Rx.pdf` — **Lisinopril discontinued** (dry cough), **Losartan 50 mg started**, Metformin ER 1000 mg, **appendectomy date unknown**.
5. `2024-09-10_CityGeneral_ER_Discharge.pdf` — Atypical chest pain / GERD, Troponin negative, **erroneously lists Lisinopril 10 mg as ACTIVE & omits Losartan**, reports pneumonia as **July 2016**, labels renal function *"normal"*.
6. `2025-11-03_PacificDiag_FollowUp_Labs_Note.pdf` — HbA1c 7.1%, LDL 92, eGFR 61, urine ACR 42, **CKD Stage 2 (suspected/mild)**, duplicate ECG note, pending retinal exam.

---

## Project Structure

```text
├── api/
│   └── index.ts                 # Vercel serverless function entrypoint
├── server/
│   ├── config.ts                # Server env loading & local/Vercel storage paths
│   ├── db.ts                    # Node built-in SQLite schema & CRUD helpers
│   ├── gemini.ts                # 5 live Gemini API operations + JSON retry
│   ├── index.ts                 # Express 5 API routes & export endpoints
│   ├── pdf.ts                   # Per-page PDF text extraction + OCR detection
│   ├── sampleData.ts            # Real synthetic PDF packet generator (pdf-lib)
│   └── schemas.ts               # Zod validation schemas for all AI outputs
├── src/
│   ├── App.tsx                  # Dashboard shell, navigation & pipeline orchestrator
│   ├── api.ts                   # Typed frontend API client
│   ├── types.ts                 # Shared TypeScript interfaces
│   └── components/
│       ├── Badges.tsx           # Confidence, severity, empty state & source chip UI
│       ├── PatientModal.tsx     # Create synthetic patient modal
│       ├── SourceDrawer.tsx     # Traceability drawer (PDF viewer + quote highlight)
│       ├── UploadModal.tsx      # Multi-PDF / scan upload modal
│       └── views/               # All 8 clinical dashboard sections
├── .env.example                 # Template showing required/optional API keys
└── vercel.json                  # Vercel build & API rewrite configuration
```

---

## Safety & Privacy Notice

MediTrace AI is a **clinical decision-support prototype** developed for an AI hackathon.
- Use **synthetic patient records only** — never upload real protected health information (PHI).
- Does **not** independently diagnose conditions or recommend treatment/medication changes.
- Does **not** automatically resolve conflicting medical records — all clinical decisions remain with qualified healthcare professionals.
