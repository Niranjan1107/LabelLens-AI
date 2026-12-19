import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { db } from '../db/database.ts';
import { AuthenticatedRequest, requireAuth } from '../auth/auth.ts';
import { extractFoodLabelWithOCR, inspectImageBuffer, OcrServiceError } from '../ai/ocrExtractor.ts';
import { detectIngredientAliases } from '../ai/aliasEngine.ts';
import { detectIngredientSplitting } from '../ai/splittingDetector.ts';
import { calculatePersonalizedRiskScore } from '../ai/riskScorer.ts';
import { analyzeLabelAuthenticity } from '../ai/authenticityChecker.ts';
import { findHealthierAlternatives } from '../ai/alternativesService.ts';
import { generateScanPdfBuffer } from '../reports/pdfGenerator.ts';
import type {
  AuthenticityResult,
  HealthierAlternative,
  HealthProfileInput,
  IngredientFinding,
  NutritionPer100g,
  PersonalWarning,
  SplittingGroupResult,
} from '../ai/types.ts';

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_ROOT)) {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png'];
    if (allowed.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, and PNG images are supported.'));
    }
  },
});

export const scanRouter = Router();

function getUserHealthProfile(userId: number): HealthProfileInput {
  const row = db
    .prepare('SELECT age, weight, health_conditions, allergies FROM health_profiles WHERE user_id = ?')
    .get(userId) as
    | { age: number | null; weight: number | null; health_conditions: string; allergies: string }
    | undefined;
  if (!row) {
    return { age: null, weight: null, healthConditions: [], allergies: [] };
  }
  return {
    age: row.age,
    weight: row.weight,
    healthConditions: JSON.parse(row.health_conditions || '[]') as string[],
    allergies: JSON.parse(row.allergies || '[]') as string[],
  };
}

scanRouter.post('/analyze', requireAuth, (req: AuthenticatedRequest, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Image upload failed.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please upload a packaged food label photo (JPG or PNG).' });
      return;
    }

    const userId = req.authUser!.userId;
    const imgCheck = inspectImageBuffer(req.file.buffer, req.file.mimetype);
    if (!imgCheck.valid || !imgCheck.mimeType) {
      res.status(400).json({ error: imgCheck.error || 'Invalid image file.' });
      return;
    }

    try {
      const userBarcode = typeof req.body?.barcode === 'string' ? req.body.barcode.trim() : '';
      const userProductName = typeof req.body?.productName === 'string' ? req.body.productName.trim() : '';

      // 1. Real OCR & Structured Extraction
      const ocr = await extractFoodLabelWithOCR(req.file.buffer, imgCheck.mimeType, userBarcode);
      if (!ocr.has_ingredient_label) {
        res.status(422).json({
          error:
            ocr.failure_reason ||
            'Could not detect a readable packaged food ingredient list in this image. Please capture a sharper, well-lit photo of the ingredient panel.',
          raw_ocr_text: ocr.raw_ocr_text,
        });
        return;
      }

      // 2. Save image safely inside user upload directory
      const userDir = path.resolve(UPLOADS_ROOT, String(userId));
      if (!userDir.startsWith(UPLOADS_ROOT + path.sep)) {
        res.status(400).json({ error: 'Invalid user directory path.' });
        return;
      }
      if (!fs.existsSync(userDir)) {
        fs.mkdirSync(userDir, { recursive: true });
      }
      const ext = imgCheck.mimeType === 'image/png' ? 'png' : 'jpg';
      const filename = `${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(userDir, filename);
      if (!targetPath.startsWith(userDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload file path.' });
        return;
      }
      fs.writeFileSync(targetPath, req.file.buffer);
      const imagePublicPath = `/api/scans/image/${userId}/${filename}`;

      // 3. Alias-Aware Ingredient Detection
      const rawFindings = detectIngredientAliases(ocr.ingredients_list);

      // 4. Position-Weighted Ingredient Splitting Detection
      const { groups: splittingGroups, updatedFindings } = detectIngredientSplitting(rawFindings);

      // 5. Personalized Health Risk Scoring
      const healthProfile = getUserHealthProfile(userId);
      const riskResult = calculatePersonalizedRiskScore({
        nutrition: ocr.nutrition_per_100g,
        findings: updatedFindings,
        splittingGroups,
        profile: healthProfile,
      });

      // 6. Label Authenticity & Consistency Analysis + Open Food Facts Barcode Check
      const authenticity = await analyzeLabelAuthenticity({
        nutrition: ocr.nutrition_per_100g,
        findings: updatedFindings,
        barcode: ocr.barcode,
        fssaiNumber: ocr.fssai_number,
        mfgDate: ocr.mfg_date,
        expDate: ocr.exp_date,
        ocrConfidence: ocr.ocr_confidence,
        lowResolution: imgCheck.lowResolution,
        imageQualityNotes: ocr.image_quality_notes,
      });

      const finalProductName = userProductName || ocr.product_name || 'Scanned Packaged Food';

      // 7. Healthier Alternatives via Open Food Facts
      const alternatives = await findHealthierAlternatives({
        productName: finalProductName,
        findings: updatedFindings,
      });

      // 8. Persist Scan + Scan Findings in SQLite
      const insertScan = db.prepare(`
        INSERT INTO scans (
          user_id, product_name, brand, image_path, barcode, extracted_text,
          ingredients_json, nutrition_json, risk_score, verdict,
          authenticity_score, authenticity_json, splitting_json, warnings_json,
          explanation_en, explanation_ta, alternatives_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const scanInsertRes = insertScan.run(
        userId,
        finalProductName,
        ocr.brand || '',
        imagePublicPath,
        ocr.barcode || '',
        ocr.raw_ocr_text,
        JSON.stringify(ocr.ingredients_list),
        JSON.stringify(ocr.nutrition_per_100g),
        riskResult.risk_score,
        riskResult.verdict,
        authenticity.authenticity_score,
        JSON.stringify(authenticity),
        JSON.stringify(splittingGroups),
        JSON.stringify({ warnings: riskResult.warnings, factors: riskResult.factors }),
        riskResult.explanation_en,
        riskResult.explanation_ta,
        JSON.stringify(alternatives)
      );

      const scanId = Number(scanInsertRes.lastInsertRowid);
      const insertFinding = db.prepare(`
        INSERT INTO scan_findings (
          scan_id, ingredient_text, canonical_name, category, confidence,
          match_method, splitting_flag, position_index, position_weight,
          explanation_en, explanation_ta
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const f of updatedFindings) {
        insertFinding.run(
          scanId,
          f.ingredient_text,
          f.canonical_name,
          f.category,
          f.confidence,
          f.match_method,
          f.splitting_flag ? 1 : 0,
          f.position_index,
          f.position_weight,
          f.explanation_en,
          f.explanation_ta
        );
      }

      // Create user-scoped notifications respecting user notification preferences
      try {
        const userPrefsRow = db
          .prepare('SELECT notification_prefs_json FROM users WHERE user_id = ?')
          .get(userId) as { notification_prefs_json: string | null } | undefined;
        const prefs = userPrefsRow?.notification_prefs_json
          ? (JSON.parse(userPrefsRow.notification_prefs_json) as {
              scanCompleted?: boolean;
              allergenAlert?: boolean;
              reportAvailable?: boolean;
            })
          : { scanCompleted: true, allergenAlert: true, reportAvailable: true };

        const insertNotif = db.prepare(
          `INSERT INTO notifications (user_id, type, title_en, title_ta, message_en, message_ta, link_path)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );

        if (prefs.scanCompleted !== false) {
          insertNotif.run(
            userId,
            'scan_completed',
            `Scan Completed: ${finalProductName}`,
            `ஆய்வு நிறைவடைந்தது: ${finalProductName}`,
            `Verdict: ${riskResult.verdict} (${riskResult.risk_score}/100 awareness score).`,
            `முடிவு: ${riskResult.verdict} (${riskResult.risk_score}/100 மதிப்பெண்).`,
            `/results/${scanId}`
          );
        }

        const allergenWarning = riskResult.warnings.find(
          (w) => w.severity === 'critical' && w.title_en.toUpperCase().includes('ALLERGEN')
        );
        if (allergenWarning && prefs.allergenAlert !== false) {
          insertNotif.run(
            userId,
            'allergen_alert',
            allergenWarning.title_en,
            allergenWarning.title_ta,
            `${finalProductName}: ${allergenWarning.message_en}`,
            `${finalProductName}: ${allergenWarning.message_ta}`,
            `/results/${scanId}`
          );
        } else if (prefs.reportAvailable !== false) {
          insertNotif.run(
            userId,
            'report_available',
            `PDF & Full Report Ready: ${finalProductName}`,
            `முழு அறிக்கை தயார்: ${finalProductName}`,
            'View hidden aliases, splitting detection, and label consistency details.',
            'மறைமுக பொருட்கள் மற்றும் லேபிள் நம்பகத்தன்மை விவரங்களைப் பார்க்கவும்.',
            `/results/${scanId}`
          );
        }
      } catch {
        // notification insertion should never break scan analysis
      }

      res.status(201).json({
        scan_id: scanId,
        product_name: finalProductName,
        brand: ocr.brand || '',
        image_path: imagePublicPath,
        barcode: ocr.barcode || '',
        extracted_text: ocr.raw_ocr_text,
        ocr_confidence: ocr.ocr_confidence,
        ingredients: ocr.ingredients_list,
        findings: updatedFindings,
        splitting_groups: splittingGroups,
        nutrition: ocr.nutrition_per_100g,
        risk_score: riskResult.risk_score,
        verdict: riskResult.verdict,
        score_factors: riskResult.factors,
        warnings: riskResult.warnings,
        authenticity_score: authenticity.authenticity_score,
        authenticity,
        alternatives,
        explanation_en: riskResult.explanation_en,
        explanation_ta: riskResult.explanation_ta,
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof OcrServiceError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unexpected error analyzing food label.';
      res.status(500).json({ error: msg });
    }
  });
});

scanRouter.get('/', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const verdict = typeof req.query.verdict === 'string' ? req.query.verdict.toUpperCase() : '';

  const rows = db
    .prepare(
      `SELECT scan_id, product_name, brand, image_path, barcode, risk_score, verdict, authenticity_score, created_at
       FROM scans WHERE user_id = ? ORDER BY datetime(created_at) DESC, scan_id DESC`
    )
    .all(userId) as Array<{
    scan_id: number;
    product_name: string;
    brand: string;
    image_path: string;
    barcode: string;
    risk_score: number;
    verdict: string;
    authenticity_score: number;
    created_at: string;
  }>;

  const filtered = rows.filter((r) => {
    const matchesSearch =
      !search ||
      r.product_name.toLowerCase().includes(search) ||
      r.brand.toLowerCase().includes(search) ||
      r.barcode.includes(search);
    const matchesVerdict = !verdict || verdict === 'ALL' || r.verdict === verdict;
    return matchesSearch && matchesVerdict;
  });

  res.json({ scans: filtered });
});

scanRouter.get('/analytics', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const scans = db
    .prepare(
      `SELECT scan_id, product_name, brand, image_path, risk_score, verdict, authenticity_score, warnings_json, alternatives_json, created_at
       FROM scans WHERE user_id = ? ORDER BY datetime(created_at) DESC`
    )
    .all(userId) as Array<{
    scan_id: number;
    product_name: string;
    brand: string;
    image_path: string;
    risk_score: number;
    verdict: string;
    authenticity_score: number;
    warnings_json: string;
    alternatives_json: string;
    created_at: string;
  }>;

  const totalScans = scans.length;
  const safeCount = scans.filter((s) => s.verdict === 'SAFE').length;
  const cautionCount = scans.filter((s) => s.verdict === 'CAUTION').length;
  const avoidCount = scans.filter((s) => s.verdict === 'AVOID').length;
  const avgRiskScore =
    totalScans > 0 ? Math.round(scans.reduce((acc, s) => acc + s.risk_score, 0) / totalScans) : 0;

  // Build last 7 days activity
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyMap = new Map<string, { day: string; date: string; scans: number; avgRisk: number; riskSum: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    weeklyMap.set(key, {
      day: dayNames[d.getDay()],
      date: key,
      scans: 0,
      avgRisk: 0,
      riskSum: 0,
    });
  }

  for (const s of scans) {
    const dateKey = s.created_at.slice(0, 10);
    const bucket = weeklyMap.get(dateKey);
    if (bucket) {
      bucket.scans += 1;
      bucket.riskSum += s.risk_score;
      bucket.avgRisk = Math.round(bucket.riskSum / bucket.scans);
    }
  }

  const weeklyActivity = Array.from(weeklyMap.values()).map(({ day, date, scans: count, avgRisk }) => ({
    day,
    date,
    scans: count,
    avgRisk,
  }));

  // Frequently detected categories across user's scans
  const categoryCounts = db
    .prepare(
      `SELECT sf.category, COUNT(*) as count
       FROM scan_findings sf
       INNER JOIN scans s ON s.scan_id = sf.scan_id
       WHERE s.user_id = ? AND sf.category != 'unrecognized'
       GROUP BY sf.category
       ORDER BY count DESC`
    )
    .all(userId) as Array<{ category: string; count: number }>;

  // Personal alerts from recent scans
  const recentAlerts: Array<{
    scan_id: number;
    product_name: string;
    created_at: string;
    severity: string;
    title_en: string;
    title_ta: string;
    message_en: string;
    message_ta: string;
  }> = [];

  const recommendedAlternatives: Array<
    HealthierAlternative & { for_product_name: string; for_scan_id: number }
  > = [];

  for (const s of scans.slice(0, 8)) {
    try {
      const parsed = JSON.parse(s.warnings_json || '{}') as { warnings?: PersonalWarning[] };
      for (const w of parsed.warnings || []) {
        if (w.severity === 'critical' || w.severity === 'warning') {
          recentAlerts.push({
            scan_id: s.scan_id,
            product_name: s.product_name,
            created_at: s.created_at,
            severity: w.severity,
            title_en: w.title_en,
            title_ta: w.title_ta,
            message_en: w.message_en,
            message_ta: w.message_ta,
          });
        }
      }
    } catch {
      // ignore malformed JSON
    }

    try {
      const alts = JSON.parse(s.alternatives_json || '[]') as HealthierAlternative[];
      for (const a of alts.slice(0, 2)) {
        if (recommendedAlternatives.length < 6) {
          recommendedAlternatives.push({
            ...a,
            image_url: a.image_url || '/src/assets/images/food_nuts_healthy_1797094215757.jpg',
            for_product_name: s.product_name,
            for_scan_id: s.scan_id,
          });
        }
      }
    } catch {
      // ignore
    }
  }

  res.json({
    summary: {
      totalScans,
      safeCount,
      cautionCount,
      avoidCount,
      avgRiskScore,
    },
    weeklyActivity,
    verdictDistribution: [
      { name: 'SAFE', value: safeCount, color: '#16A34A' },
      { name: 'CAUTION', value: cautionCount, color: '#D97706' },
      { name: 'AVOID', value: avoidCount, color: '#DC2626' },
    ],
    categoryCounts,
    recentScans: scans.slice(0, 5).map(({ scan_id, product_name, brand, image_path, risk_score, verdict, created_at }) => ({
      scan_id,
      product_name,
      brand,
      image_path,
      risk_score,
      verdict,
      created_at,
    })),
    recentAlerts: recentAlerts.slice(0, 6),
    recommendedAlternatives,
  });
});

scanRouter.get('/insights', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const range = req.query.range === 'monthly' ? 'monthly' : 'weekly';
  const days = range === 'monthly' ? 30 : 7;

  const scans = db
    .prepare(
      `SELECT scan_id, product_name, nutrition_json, risk_score, verdict, created_at
       FROM scans WHERE user_id = ? ORDER BY datetime(created_at) ASC`
    )
    .all(userId) as Array<{
    scan_id: number;
    product_name: string;
    nutrition_json: string;
    risk_score: number;
    verdict: 'SAFE' | 'CAUTION' | 'AVOID';
    created_at: string;
  }>;

  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
  const periodScans = scans.filter((s) => Date.parse(s.created_at) >= cutoffMs);

  // Build daily trend series for the chosen window
  const bucketMap = new Map<
    string,
    { label: string; date: string; scans: number; sugarSum: number; sugarCount: number; sodiumSum: number; sodiumCount: number; riskSum: number }
  >();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label =
      days === 7
        ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]
        : `${d.getMonth() + 1}/${d.getDate()}`;
    bucketMap.set(key, {
      label,
      date: key,
      scans: 0,
      sugarSum: 0,
      sugarCount: 0,
      sodiumSum: 0,
      sodiumCount: 0,
      riskSum: 0,
    });
  }

  for (const s of periodScans) {
    const key = s.created_at.slice(0, 10);
    const b = bucketMap.get(key);
    if (!b) continue;
    b.scans += 1;
    b.riskSum += s.risk_score;
    try {
      const n = JSON.parse(s.nutrition_json || '{}') as NutritionPer100g;
      if (typeof n.total_sugars_g === 'number') {
        b.sugarSum += n.total_sugars_g;
        b.sugarCount += 1;
      }
      if (typeof n.sodium_mg === 'number') {
        b.sodiumSum += n.sodium_mg;
        b.sodiumCount += 1;
      }
    } catch {
      // ignore
    }
  }

  const trendSeries = Array.from(bucketMap.values()).map((b) => ({
    label: b.label,
    date: b.date,
    scans: b.scans,
    avgRisk: b.scans > 0 ? Math.round(b.riskSum / b.scans) : 0,
    avgSugarG: b.sugarCount > 0 ? Number((b.sugarSum / b.sugarCount).toFixed(1)) : 0,
    avgSodiumMg: b.sodiumCount > 0 ? Math.round(b.sodiumSum / b.sodiumCount) : 0,
  }));

  const topIngredients = db
    .prepare(
      `SELECT sf.canonical_name, sf.category, COUNT(*) as count
       FROM scan_findings sf
       INNER JOIN scans s ON s.scan_id = sf.scan_id
       WHERE s.user_id = ? AND sf.category != 'unrecognized'
       GROUP BY sf.canonical_name, sf.category
       ORDER BY count DESC
       LIMIT 10`
    )
    .all(userId) as Array<{ canonical_name: string; category: string; count: number }>;

  const totalScans = periodScans.length;
  const safeCount = periodScans.filter((s) => s.verdict === 'SAFE').length;
  const cautionCount = periodScans.filter((s) => s.verdict === 'CAUTION').length;
  const avoidCount = periodScans.filter((s) => s.verdict === 'AVOID').length;
  const avgRiskScore =
    totalScans > 0 ? Math.round(periodScans.reduce((acc, s) => acc + s.risk_score, 0) / totalScans) : 0;

  let totalSugarSum = 0;
  let totalSugarCnt = 0;
  let totalSodiumSum = 0;
  let totalSodiumCnt = 0;
  for (const s of periodScans) {
    try {
      const n = JSON.parse(s.nutrition_json || '{}') as NutritionPer100g;
      if (typeof n.total_sugars_g === 'number') {
        totalSugarSum += n.total_sugars_g;
        totalSugarCnt += 1;
      }
      if (typeof n.sodium_mg === 'number') {
        totalSodiumSum += n.sodium_mg;
        totalSodiumCnt += 1;
      }
    } catch {
      // ignore
    }
  }

  res.json({
    range,
    summary: {
      totalScans,
      allTimeScans: scans.length,
      safeCount,
      cautionCount,
      avoidCount,
      avgRiskScore,
      avgSugarG: totalSugarCnt > 0 ? Number((totalSugarSum / totalSugarCnt).toFixed(1)) : 0,
      avgSodiumMg: totalSodiumCnt > 0 ? Math.round(totalSodiumSum / totalSodiumCnt) : 0,
    },
    verdictDistribution: [
      { name: 'SAFE', value: safeCount, color: '#16A34A' },
      { name: 'CAUTION', value: cautionCount, color: '#D97706' },
      { name: 'AVOID', value: avoidCount, color: '#DC2626' },
    ],
    trendSeries,
    topIngredients,
  });
});

scanRouter.get('/image/:userId/:filename', requireAuth, (req: AuthenticatedRequest, res) => {
  const paramUserId = Number(req.params.userId);
  if (paramUserId !== req.authUser!.userId && req.authUser!.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const safeName = path.basename(req.params.filename);
  const userDir = path.resolve(UPLOADS_ROOT, String(paramUserId));
  const resolved = path.resolve(userDir, safeName);
  if (!resolved.startsWith(userDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  res.sendFile(resolved);
});

function loadFullScan(scanId: number, userId: number) {
  const row = db
    .prepare('SELECT * FROM scans WHERE scan_id = ? AND user_id = ?')
    .get(scanId, userId) as
    | {
        scan_id: number;
        user_id: number;
        product_name: string;
        brand: string;
        image_path: string;
        barcode: string;
        extracted_text: string;
        ingredients_json: string;
        nutrition_json: string;
        risk_score: number;
        verdict: string;
        authenticity_score: number;
        authenticity_json: string;
        splitting_json: string;
        warnings_json: string;
        explanation_en: string;
        explanation_ta: string;
        alternatives_json: string;
        created_at: string;
      }
    | undefined;

  if (!row) return null;

  const findingsRows = db
    .prepare('SELECT * FROM scan_findings WHERE scan_id = ? ORDER BY position_index ASC')
    .all(scanId) as Array<{
    ingredient_text: string;
    canonical_name: string;
    category: IngredientFinding['category'];
    confidence: number;
    match_method: IngredientFinding['match_method'];
    splitting_flag: number;
    position_index: number;
    position_weight: number;
    explanation_en: string;
    explanation_ta: string;
  }>;

  const warningsData = JSON.parse(row.warnings_json || '{}') as {
    warnings?: PersonalWarning[];
    factors?: Array<{ factor: string; points: number; detail_en: string; detail_ta: string }>;
  };

  return {
    scan_id: row.scan_id,
    product_name: row.product_name,
    brand: row.brand,
    image_path: row.image_path,
    barcode: row.barcode,
    extracted_text: row.extracted_text,
    ingredients: JSON.parse(row.ingredients_json || '[]') as string[],
    nutrition: JSON.parse(row.nutrition_json || '{}') as NutritionPer100g,
    risk_score: row.risk_score,
    verdict: row.verdict,
    authenticity_score: row.authenticity_score,
    authenticity: JSON.parse(row.authenticity_json || '{}') as AuthenticityResult,
    splitting_groups: JSON.parse(row.splitting_json || '[]') as SplittingGroupResult[],
    warnings: warningsData.warnings ?? [],
    score_factors: warningsData.factors ?? [],
    explanation_en: row.explanation_en,
    explanation_ta: row.explanation_ta,
    alternatives: JSON.parse(row.alternatives_json || '[]') as HealthierAlternative[],
    findings: findingsRows.map((f) => ({
      ingredient_text: f.ingredient_text,
      canonical_name: f.canonical_name,
      category: f.category,
      confidence: f.confidence,
      match_method: f.match_method,
      splitting_flag: Boolean(f.splitting_flag),
      position_index: f.position_index,
      position_weight: f.position_weight,
      severity_weight: 1,
      explanation_en: f.explanation_en,
      explanation_ta: f.explanation_ta,
    })),
    created_at: row.created_at,
  };
}

scanRouter.get('/:scanId', requireAuth, (req: AuthenticatedRequest, res) => {
  const scanId = Number(req.params.scanId);
  if (!Number.isInteger(scanId) || scanId <= 0) {
    res.status(400).json({ error: 'Invalid scan ID.' });
    return;
  }
  const scan = loadFullScan(scanId, req.authUser!.userId);
  if (!scan) {
    res.status(404).json({ error: 'Scan report not found.' });
    return;
  }
  res.json(scan);
});

scanRouter.get('/:scanId/pdf', requireAuth, async (req: AuthenticatedRequest, res) => {
  const scanId = Number(req.params.scanId);
  if (!Number.isInteger(scanId) || scanId <= 0) {
    res.status(400).json({ error: 'Invalid scan ID.' });
    return;
  }
  const scan = loadFullScan(scanId, req.authUser!.userId);
  if (!scan) {
    res.status(404).json({ error: 'Scan report not found.' });
    return;
  }

  const lang = req.query.lang === 'ta' ? 'ta' : 'en';
  try {
    const pdfBuffer = await generateScanPdfBuffer(scan, lang);
    const safeFilename = scan.product_name.replace(/[^a-z0-9]/gi, '_').toLowerCase().slice(0, 40) || 'report';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="labellens_${safeFilename}_${scanId}.pdf"`);
    res.send(pdfBuffer);
  } catch {
    res.status(500).json({ error: 'Failed to generate PDF report.' });
  }
});

scanRouter.delete('/:scanId', requireAuth, (req: AuthenticatedRequest, res) => {
  const scanId = Number(req.params.scanId);
  if (!Number.isInteger(scanId) || scanId <= 0) {
    res.status(400).json({ error: 'Invalid scan ID.' });
    return;
  }
  const row = db
    .prepare('SELECT image_path FROM scans WHERE scan_id = ? AND user_id = ?')
    .get(scanId, req.authUser!.userId) as { image_path: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }

  db.prepare('DELETE FROM scans WHERE scan_id = ? AND user_id = ?').run(scanId, req.authUser!.userId);

  // Clean up local image file safely
  const parts = row.image_path.split('/');
  const filename = parts[parts.length - 1];
  const userDir = path.resolve(UPLOADS_ROOT, String(req.authUser!.userId));
  const resolved = path.resolve(userDir, path.basename(filename));
  if (resolved.startsWith(userDir + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }

  res.json({ ok: true });
});
