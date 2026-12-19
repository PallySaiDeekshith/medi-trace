import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { SAMPLE_PDFS_DIR, ensureDataDirs } from './config.js';
import {
  createPatient,
  getPatientBySyntheticId,
  insertDocument,
  listDocumentsByPatient,
  logAudit,
} from './db.js';
import { extractTextFromFile } from './pdf.js';

interface SyntheticDocSpec {
  fileName: string;
  documentType: string;
  documentDate: string;
  facilityName: string;
  title: string;
  subtitle: string;
  pages: Array<{
    heading: string;
    lines: string[];
  }>;
}

const DEMO_PATIENT = {
  syntheticId: 'PT-2026-0418',
  fullName: 'Elena R. Mercer (Synthetic)',
  age: '54',
  sex: 'Female',
  dob: '1972-03-14',
  bloodType: 'O+',
  clinicalContext:
    'SYNTHETIC DEMO PATIENT ONLY. 10-year fragmented medical packet (2016–2025) spanning 5 clinics/hospitals containing intentional medication, allergy, date, and diagnosis discrepancies for Gemini conflict-detection verification.',
};

const SYNTHETIC_DOCS: SyntheticDocSpec[] = [
  {
    fileName: '2016-05-12_StJude_Discharge_Summary.pdf',
    documentType: 'Discharge Summary',
    documentDate: '2016-05-12',
    facilityName: 'St. Jude Regional Medical Center',
    title: 'ST. JUDE REGIONAL MEDICAL CENTER',
    subtitle: 'INPATIENT HOSPITAL DISCHARGE SUMMARY — SYNTHETIC RECORD',
    pages: [
      {
        heading: 'Admission & Patient Information',
        lines: [
          'Patient Name: Elena R. Mercer (SYNTHETIC)   |   MRN: SJ-882410',
          'DOB: 1972-03-14 (Age 44 at visit)   |   Sex: Female',
          'Admission Date: 2016-05-08   |   Discharge Date: 2016-05-12',
          'Attending Physician: Dr. Hannah Sato, MD (Internal Medicine)',
          '',
          'Primary Diagnosis:',
          '  - Acute Community-Acquired Pneumonia (right lower lobe), resolved on discharge.',
          '',
          'Secondary / New Diagnoses:',
          '  - Type 2 Diabetes Mellitus (newly diagnosed during admission; random glucose 268 mg/dL, HbA1c 8.4%).',
          '  - Essential Hypertension (elevated BP readings 148/92 to 156/96 mmHg throughout stay).',
          '',
          'Documented Allergies:',
          '  - PENICILLIN: Urticaria and generalized rash (moderate reaction, confirmed via prior clinic note).',
          '    Avoid beta-lactam penicillin agents; treated with azithromycin + levofloxacin.',
        ],
      },
      {
        heading: 'Discharge Medications & Follow-Up Plan',
        lines: [
          'Hospital Course:',
          '  Patient admitted with fever (38.9 C), productive cough, and mild hypoxia (SpO2 92% on room air).',
          '  Chest X-ray showed right lower lobe infiltrate. Improved rapidly after IV antibiotics.',
          '  Blood cultures negative at 48 hours. Discharged home in stable condition.',
          '',
          'Discharge Medications Started:',
          '  1. Metformin 500 mg PO twice daily (START - new diagnosis of Type 2 Diabetes Mellitus).',
          '  2. Lisinopril 10 mg PO once daily (START - hypertension).',
          '  3. Levofloxacin 500 mg PO once daily x 3 additional days (complete antibiotic course).',
          '',
          'Doctor Observations & Follow-Up:',
          '  - Patient counseled on diabetes diet, home blood glucose monitoring, and blood pressure log.',
          '  - Follow up with primary care physician in 2 weeks for repeat BMP and glucose review.',
          '  - Signed: Dr. Hannah Sato, MD — 2016-05-12',
        ],
      },
    ],
  },
  {
    fileName: '2019-11-04_MetroLab_Comprehensive_Panel.pdf',
    documentType: 'Laboratory Report',
    documentDate: '2019-11-04',
    facilityName: 'MetroLab Diagnostics',
    title: 'METROLAB DIAGNOSTICS',
    subtitle: 'COMPREHENSIVE METABOLIC & LIPID PANEL — SYNTHETIC RECORD',
    pages: [
      {
        heading: 'Laboratory Test Results — Collection Date: 2019-11-04',
        lines: [
          'Patient Name: Elena R. Mercer (SYNTHETIC)   |   Lab ID: ML-2019-44901',
          'DOB: 1972-03-14 (Age 47)   |   Ordering Provider: Dr. Martin Brooks, MD',
          'Report Date: 2019-11-04',
          '',
          'TEST                          RESULT       UNIT       REF RANGE       FLAG',
          '---------------------------------------------------------------------------',
          'HbA1c                         7.9          %          4.0 - 5.6       HIGH',
          'Fasting Glucose               164          mg/dL      70 - 99         HIGH',
          'Creatinine                    1.02         mg/dL      0.60 - 1.10     NORMAL',
          'eGFR (CKD-EPI)                68           mL/min     >= 60           NORMAL',
          'Potassium                     4.5          mEq/L      3.5 - 5.1       NORMAL',
          'Total Cholesterol             224          mg/dL      < 200           HIGH',
          'LDL Cholesterol               142          mg/dL      < 100           HIGH',
          'HDL Cholesterol               48           mg/dL      >= 50           LOW',
          'Triglycerides                 170          mg/dL      < 150           HIGH',
          '25-Hydroxy Vitamin D          19           ng/mL      30 - 100        LOW',
          '',
          'Intake Note / Additional Remarks:',
          '  - Patient self-reported "possible Sulfa reaction years ago" — details and severity unknown.',
          '  - Patient advised to share results with PCP regarding elevated LDL and HbA1c.',
          '  - Prior medication list not attached to laboratory requisition.',
        ],
      },
    ],
  },
  {
    fileName: '2021-08-22_Harborview_Cardiology_Consult.pdf',
    documentType: 'Diagnostic Report',
    documentDate: '2021-08-22',
    facilityName: 'Harborview Heart & Vascular Clinic',
    title: 'HARBORVIEW HEART & VASCULAR CLINIC',
    subtitle: 'CARDIOLOGY CONSULTATION & DIAGNOSTIC REPORT — SYNTHETIC RECORD',
    pages: [
      {
        heading: 'Consultation Summary & Intake Sheet',
        lines: [
          'Patient Name: Elena R. Mercer (SYNTHETIC)   |   Clinic ID: HV-77312',
          'DOB: 1972-03-14 (Age 49)   |   Date of Visit: 2021-08-22',
          'Cardiologist: Dr. Priya Nair, MD, FACC',
          '',
          'Reason for Consultation:',
          '  Outpatient evaluation for persistently elevated blood pressure (146/90 mmHg) and hyperlipidemia.',
          '',
          'Allergies (Intake Form):',
          '  - NO KNOWN DRUG ALLERGIES (NKDA).',
          '    [Note: Intake checkbox marked NKDA; prior hospital records were not available electronically.]',
          '',
          'Medications Reviewed / Updated:',
          '  - Lisinopril 20 mg PO once daily (MODIFIED: increased from 10 mg daily for BP control).',
          '  - Atorvastatin 20 mg PO nightly (STARTED: elevated LDL 142 mg/dL, diabetes risk profile).',
          '  - Metformin 500 mg PO twice daily (ACTIVE - continued).',
        ],
      },
      {
        heading: 'Diagnostic Findings: ECG & Echocardiogram',
        lines: [
          '12-Lead Electrocardiogram (ECG) — 2021-08-22:',
          '  - Normal sinus rhythm, heart rate 74 bpm. No acute ST-T wave changes. Normal axis.',
          '',
          'Transthoracic Echocardiogram — 2021-08-22:',
          '  - Left ventricular ejection fraction (LVEF): 58% (normal systolic function).',
          '  - Mild concentric left ventricular hypertrophy (LVH), consistent with chronic hypertension.',
          '  - No significant valvular stenosis or regurgitation.',
          '  - Normal right ventricular size and function.',
          '',
          'Clinical Impression & Plan:',
          '  - Hypertension with mild LVH; titrated Lisinopril to 20 mg daily.',
          '  - Hyperlipidemia; initiated Atorvastatin 20 mg nightly.',
          '  - Repeat lipid panel and basic metabolic panel in 3 months.',
          '  - Signed: Dr. Priya Nair, MD — 2021-08-22',
        ],
      },
    ],
  },
  {
    fileName: '2023-02-17_Oakridge_Outpatient_Rx.pdf',
    documentType: 'Prescription',
    documentDate: '2023-02-17',
    facilityName: 'Oakridge Primary Care Partners',
    title: 'OAKRIDGE PRIMARY CARE PARTNERS',
    subtitle: 'OUTPATIENT PRESCRIPTION & MEDICATION UPDATE — SYNTHETIC RECORD',
    pages: [
      {
        heading: 'Active Prescriptions & Medication Discontinuation Notice',
        lines: [
          'Patient Name: Elena R. Mercer (SYNTHETIC)   |   Chart #: OR-50291',
          'DOB: 1972-03-14 (Age 50)   |   Encounter Date: 2023-02-17',
          'Prescriber: Dr. Daniel Cho, MD (Family Medicine)',
          '',
          'ALLERGIES: Penicillin (documented rash); possible Sulfa sensitivity (unverified).',
          '',
          'DISCONTINUED MEDICATION:',
          '  - Lisinopril 20 mg PO daily — DISCONTINUED on 2023-02-17 due to persistent dry ACE-inhibitor cough.',
          '',
          'ACTIVE PRESCRIPTIONS ISSUED:',
          '  1. Losartan 50 mg PO once daily (STARTED - replaces discontinued Lisinopril for hypertension).',
          '  2. Metformin ER 1000 mg PO once daily with evening meal (MODIFIED from IR 500 mg BID).',
          '  3. Atorvastatin 20 mg PO nightly (ACTIVE - continue for hyperlipidemia).',
          '  4. Ibuprofen 400 mg PO every 8 hours PRN knee pain (PRN - mild right knee osteoarthritis).',
          '',
          'Historical Note:',
          '  - Patient reports previous appendectomy (exact surgery date unknown — no operative report on file).',
          '  - Signed: Dr. Daniel Cho, MD — 2023-02-17',
        ],
      },
    ],
  },
  {
    fileName: '2024-09-10_CityGeneral_ER_Discharge.pdf',
    documentType: 'Discharge Summary',
    documentDate: '2024-09-10',
    facilityName: 'City General Hospital Emergency Dept',
    title: 'CITY GENERAL HOSPITAL',
    subtitle: 'EMERGENCY DEPARTMENT DISCHARGE SUMMARY — SYNTHETIC RECORD',
    pages: [
      {
        heading: 'ED Presentation, Workup & Diagnosis',
        lines: [
          'Patient Name: Elena R. Mercer (SYNTHETIC)   |   Visit ID: CG-ED-90341',
          'DOB: 1972-03-14 (Age 52)   |   ED Visit Date: 2024-09-10',
          'ED Physician: Dr. Robert Alvarez, MD',
          '',
          'Chief Complaint: Intermittent chest tightness and mild lightheadedness for 6 hours.',
          '',
          'Key Workup Results:',
          '  - High-sensitivity Troponin I (0h and 2h): NEGATIVE (< 0.01 ng/mL).',
          '  - 12-Lead ECG (2024-09-10): Normal sinus rhythm, HR 78 bpm, no ischemic changes.',
          '  - Serum Creatinine: 1.05 mg/dL (reported by ED summary as "normal renal function").',
          '  - Chest X-ray: Clear lungs, no acute cardiopulmonary process.',
          '',
          'ED Discharge Diagnosis:',
          '  - Atypical chest pain, likely gastroesophageal reflux disease (GERD) and mild dehydration.',
          '',
          'Past Medical History (per verbal report in ED):',
          '  - Type 2 Diabetes Mellitus, Hypertension, Hyperlipidemia.',
          '  - Prior hospitalization for pneumonia reported as July 2016.',
        ],
      },
      {
        heading: 'ED Medication Reconciliation & Allergies',
        lines: [
          'Documented Allergies:',
          '  - Penicillin (hives / urticaria).',
          '',
          'Medication List Recorded at ED Discharge:',
          '  - Metformin ER 1000 mg PO daily (ACTIVE).',
          '  - Atorvastatin 20 mg PO nightly (ACTIVE).',
          '  - Lisinopril 10 mg PO once daily (ACTIVE — per legacy EHR medication list pulled into ED chart).',
          '  - Omeprazole 20 mg PO daily x 14 days (STARTED for suspected GERD).',
          '  [Note: Losartan was NOT listed on the ED reconciliation form.]',
          '',
          'Discharge Instructions:',
          '  - Rehydrated with 1L IV normal saline in ED; symptoms resolved.',
          '  - Follow up with primary care within 7 days for medication reconciliation and persistent symptoms.',
          '  - Return immediately for worsening chest pain, shortness of breath, or syncope.',
          '  - Signed: Dr. Robert Alvarez, MD — 2024-09-10',
        ],
      },
    ],
  },
  {
    fileName: '2025-11-03_PacificDiag_FollowUp_Labs_Note.pdf',
    documentType: 'Laboratory Report',
    documentDate: '2025-11-03',
    facilityName: 'Pacific Diagnostic Center',
    title: 'PACIFIC DIAGNOSTIC CENTER',
    subtitle: 'ANNUAL FOLLOW-UP LABS & CLINICAL NOTE — SYNTHETIC RECORD',
    pages: [
      {
        heading: 'Laboratory Results — Collection Date: 2025-11-03',
        lines: [
          'Patient Name: Elena R. Mercer (SYNTHETIC)   |   Account: PD-2025-11982',
          'DOB: 1972-03-14 (Age 53)   |   Physician: Dr. Daniel Cho, MD',
          'Report Date: 2025-11-03',
          '',
          'TEST                          RESULT       UNIT       REF RANGE       FLAG',
          '---------------------------------------------------------------------------',
          'HbA1c                         7.1          %          4.0 - 5.6       HIGH',
          'Fasting Glucose               138          mg/dL      70 - 99         HIGH',
          'Creatinine                    1.14         mg/dL      0.60 - 1.10     HIGH',
          'eGFR (CKD-EPI)                61           mL/min     >= 60           NORMAL',
          'Urine Albumin/Creatinine      42           mg/g       < 30            HIGH',
          'LDL Cholesterol               92           mg/dL      < 100           NORMAL',
          'Potassium                     4.6          mEq/L      3.5 - 5.1       NORMAL',
          '25-Hydroxy Vitamin D          31           ng/mL      30 - 100        NORMAL',
        ],
      },
      {
        heading: 'Physician Follow-Up Note & Pending Items',
        lines: [
          'Clinical Assessment:',
          '  - Type 2 Diabetes Mellitus: Improving glycemic control (HbA1c down from 7.9% in 2019 to 7.1%).',
          '  - Hyperlipidemia: At goal on statin therapy (LDL 92 mg/dL, improved from 142 mg/dL).',
          '  - Chronic Kidney Disease Stage 2 (suspected/mild): Elevated urine ACR (42 mg/g) with borderline',
          '    declining eGFR (68 in 2019 -> 61 in 2025). Monitor renal function closely.',
          '  - Prior ECG noted as normal sinus rhythm (duplicate reference to 2024-09-10 ED ECG).',
          '',
          'Active Medications Confirmed with Patient:',
          '  - Losartan 50 mg PO once daily (ACTIVE).',
          '  - Metformin ER 1000 mg PO once daily (ACTIVE).',
          '  - Atorvastatin 20 mg PO nightly (ACTIVE).',
          '  - Ibuprofen 400 mg PO PRN (ACTIVE - cautioned regarding kidney health and PRN use).',
          '',
          'Unresolved / Pending Follow-Up Items:',
          '  - Annual diabetic retinal eye exam: PENDING (not yet completed or report missing).',
          '  - Repeat urine albumin/creatinine ratio and BMP in 3 months.',
          '  - Confirm surgical date of prior appendectomy (still undocumented).',
          '  - Signed: Dr. Daniel Cho, MD — 2025-11-03',
        ],
      },
    ],
  },
];

async function generateSyntheticPdf(spec: SyntheticDocSpec, outPath: string): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 48;

  spec.pages.forEach((p, idx) => {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);

    // Top clinical blue bar
    page.drawRectangle({
      x: 0,
      y: pageHeight - 66,
      width: pageWidth,
      height: 66,
      color: rgb(0.06, 0.28, 0.56),
    });

    page.drawText(spec.title, {
      x: marginX,
      y: pageHeight - 32,
      size: 13,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    page.drawText(spec.subtitle, {
      x: marginX,
      y: pageHeight - 50,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.84, 0.91, 1),
    });

    // Heading
    let y = pageHeight - 102;
    page.drawText(p.heading, {
      x: marginX,
      y,
      size: 12,
      font: fontBold,
      color: rgb(0.08, 0.24, 0.45),
    });

    y -= 8;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: 1,
      color: rgb(0.82, 0.87, 0.94),
    });

    y -= 22;
    for (const line of p.lines) {
      if (y < 60) break;
      const isTableLine =
        line.includes('----') ||
        line.startsWith('TEST   ') ||
        /^(HbA1c|Fasting Glucose|Creatinine|eGFR|Potassium|Total Chol|LDL Chol|HDL Chol|Triglycerides|25-Hydroxy|Urine Albumin)/.test(
          line
        );
      page.drawText(line, {
        x: marginX,
        y,
        size: isTableLine ? 8.5 : 9.8,
        font: isTableLine ? fontMono : fontRegular,
        color: rgb(0.14, 0.18, 0.24),
      });
      y -= isTableLine ? 15 : 16;
    }

    // Footer
    page.drawLine({
      start: { x: marginX, y: 42 },
      end: { x: pageWidth - marginX, y: 42 },
      thickness: 0.6,
      color: rgb(0.84, 0.88, 0.93),
    });
    page.drawText(
      `MediTrace AI Synthetic Demo Document  |  Facility: ${spec.facilityName}  |  Date: ${spec.documentDate}`,
      {
        x: marginX,
        y: 28,
        size: 7.5,
        font: fontRegular,
        color: rgb(0.45, 0.51, 0.58),
      }
    );
    page.drawText(`Page ${idx + 1} of ${spec.pages.length}`, {
      x: pageWidth - marginX - 58,
      y: 28,
      size: 7.5,
      font: fontBold,
      color: rgb(0.35, 0.42, 0.5),
    });
  });

  const bytes = await pdfDoc.save();
  fs.writeFileSync(outPath, bytes);
}

/**
 * Seeds the synthetic demo patient and real generated PDF files on disk.
 * IMPORTANT: Does NOT seed fake/hardcoded AI extractions, summaries, or conflicts!
 * All AI outputs are strictly generated on-demand via the live Gemini API.
 */
export async function ensureDemoPatientSeeded(): Promise<string> {
  ensureDataDirs();

  let patient = getPatientBySyntheticId(DEMO_PATIENT.syntheticId);
  if (!patient) {
    patient = createPatient({
      ...DEMO_PATIENT,
      isDemo: true,
    });
    logAudit({
      patientId: patient.id,
      operation: 'seed_demo_patient',
      status: 'succeeded',
      message: `Created synthetic demo patient ${patient.syntheticId} with ${SYNTHETIC_DOCS.length} PDF documents.`,
    });
  }

  const existingDocs = listDocumentsByPatient(patient.id);
  const existingNames = new Set(existingDocs.map((d) => d.originalName));

  for (const spec of SYNTHETIC_DOCS) {
    const outPath = path.join(SAMPLE_PDFS_DIR, spec.fileName);
    if (!fs.existsSync(outPath)) {
      await generateSyntheticPdf(spec, outPath);
    }

    if (!existingNames.has(spec.fileName)) {
      const stats = fs.statSync(outPath);
      const extracted = await extractTextFromFile(outPath, 'application/pdf');
      // If pdfjs worker is unavailable in a serverless runtime, fall back to the exact generated PDF text
      const fallbackPages = spec.pages.map((p, idx) => ({
        pageNumber: idx + 1,
        text: `${p.heading}\n${p.lines.join('\n')}`.trim(),
      }));
      const useFallback = extracted.fullText.trim().length === 0;
      const pages = useFallback ? fallbackPages : extracted.pages;
      const fullText = useFallback
        ? fallbackPages.map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text}`).join('\n\n')
        : extracted.fullText;
      const pageCount = useFallback ? fallbackPages.length : extracted.pageCount;

      insertDocument({
        patientId: patient.id,
        fileName: spec.fileName,
        originalName: spec.fileName,
        documentType: spec.documentType,
        mimeType: 'application/pdf',
        filePath: outPath,
        fileSize: stats.size,
        pageCount,
        uploadDate: new Date().toISOString(),
        documentDate: spec.documentDate,
        facilityName: spec.facilityName,
        extractedText: fullText,
        pagesJson: JSON.stringify(pages),
        extractionMethod: useFallback ? 'pdf_text' : extracted.extractionMethod,
        needsOcr: useFallback ? false : extracted.needsOcr,
        status: fullText.length > 0 ? 'text_extracted' : 'uploaded',
      });
    }
  }

  return patient.id;
}
