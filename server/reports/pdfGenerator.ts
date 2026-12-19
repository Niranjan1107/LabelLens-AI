import PDFDocument from 'pdfkit';
import type {
  AuthenticityResult,
  HealthierAlternative,
  IngredientFinding,
  NutritionPer100g,
  PersonalWarning,
  SplittingGroupResult,
} from '../ai/types.ts';

export interface ScanReportData {
  scan_id: number;
  product_name: string;
  brand: string;
  barcode: string;
  created_at: string;
  risk_score: number;
  verdict: string;
  authenticity_score: number;
  explanation_en: string;
  explanation_ta: string;
  ingredients: string[];
  findings: IngredientFinding[];
  splitting_groups: SplittingGroupResult[];
  nutrition: NutritionPer100g;
  warnings: PersonalWarning[];
  authenticity: AuthenticityResult;
  alternatives: HealthierAlternative[];
}

export function generateScanPdfBuffer(scan: ScanReportData, lang: 'en' | 'ta' = 'en'): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const forest = '#176B45';
    const charcoal = '#17251E';
    const muted = '#52635B';
    const verdictColor =
      scan.verdict === 'SAFE' ? '#16A34A' : scan.verdict === 'CAUTION' ? '#D97706' : '#DC2626';

    // Header
    doc.rect(0, 0, doc.page.width, 84).fill(forest);
    doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text('LabelLens', 48, 24);
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor('#B8E986')
      .text('Food Label Awareness & Hidden Ingredient Report', 48, 50);

    doc.moveDown(3);

    // Product Meta
    doc.fillColor(charcoal).fontSize(16).font('Helvetica-Bold').text(scan.product_name, 48, 106);
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor(muted)
      .text(
        `Brand: ${scan.brand || 'Not specified'}  |  Barcode: ${scan.barcode || 'N/A'}  |  Scanned: ${scan.created_at}`,
        48,
        128
      );

    // Score Box
    doc.roundedRect(48, 152, doc.page.width - 96, 82, 8).fill('#F8FAF5');
    doc.fillColor(verdictColor).fontSize(26).font('Helvetica-Bold').text(`${scan.risk_score}/100`, 66, 168);
    doc.fontSize(12).text(`VERDICT: ${scan.verdict}`, 66, 202);
    doc
      .fillColor(charcoal)
      .fontSize(10)
      .font('Helvetica')
      .text(scan.explanation_en, 210, 168, { width: doc.page.width - 274 });

    let y = 252;

    // Tamil note if requested (PDFKit standard Helvetica doesn't embed Tamil glyphs without custom TTF, so note clearly)
    if (lang === 'ta') {
      doc
        .fillColor(muted)
        .fontSize(9)
        .text(
          'Note: Tamil UI summaries are displayed in the LabelLens web/mobile app; standard ASCII/English details are formatted below for universal PDF compatibility.',
          48,
          y,
          { width: doc.page.width - 96 }
        );
      y += 28;
    }

    // Personal Health Warnings
    if (scan.warnings.length > 0) {
      doc.fillColor(forest).fontSize(12).font('Helvetica-Bold').text('Personal Health Warnings', 48, y);
      y += 18;
      for (const w of scan.warnings) {
        doc
          .fillColor(w.severity === 'critical' ? '#DC2626' : '#D97706')
          .fontSize(10)
          .font('Helvetica-Bold')
          .text(`- ${w.title_en}`, 56, y);
        y += 14;
        doc.fillColor(charcoal).fontSize(9).font('Helvetica').text(w.message_en, 66, y, {
          width: doc.page.width - 118,
        });
        y = doc.y + 8;
      }
      y += 6;
    }

    // Hidden / Flagged Ingredients
    const flagged = scan.findings.filter((f) => f.category !== 'unrecognized');
    doc.fillColor(forest).fontSize(12).font('Helvetica-Bold').text('Flagged Ingredients & Aliases', 48, y);
    y += 18;
    if (flagged.length === 0) {
      doc.fillColor(muted).fontSize(10).font('Helvetica').text('No hidden harmful aliases detected.', 56, y);
      y += 18;
    } else {
      for (const f of flagged) {
        if (y > doc.page.height - 100) {
          doc.addPage();
          y = 48;
        }
        doc
          .fillColor(charcoal)
          .fontSize(10)
          .font('Helvetica-Bold')
          .text(
            `#${f.position_index} ${f.ingredient_text} -> ${f.canonical_name} (${f.category.replace('_', ' ')}, ${Math.round(
              f.confidence * 100
            )}% via ${f.match_method})`,
            56,
            y,
            { width: doc.page.width - 104 }
          );
        y = doc.y + 2;
        doc.fillColor(muted).fontSize(9).font('Helvetica').text(f.explanation_en, 64, y, {
          width: doc.page.width - 112,
        });
        y = doc.y + 6;
      }
    }

    // Splitting Analysis
    const flaggedSplits = scan.splitting_groups.filter((g) => g.flagged);
    if (flaggedSplits.length > 0) {
      if (y > doc.page.height - 120) {
        doc.addPage();
        y = 48;
      }
      y += 8;
      doc.fillColor(forest).fontSize(12).font('Helvetica-Bold').text('Ingredient Splitting Patterns', 48, y);
      y += 18;
      for (const s of flaggedSplits) {
        doc
          .fillColor(charcoal)
          .fontSize(10)
          .font('Helvetica-Bold')
          .text(
            `${s.category_label_en}: ${s.alias_count} aliases (Effective Rank #${s.effective_rank}, Combined Weight ${s.combined_weight.toFixed(
              2
            )})`,
            56,
            y
          );
        y = doc.y + 2;
        doc.fillColor(muted).fontSize(9).font('Helvetica').text(s.explanation_en, 64, y, {
          width: doc.page.width - 112,
        });
        y = doc.y + 8;
      }
    }

    // Nutrition Summary
    if (y > doc.page.height - 140) {
      doc.addPage();
      y = 48;
    }
    y += 8;
    doc.fillColor(forest).fontSize(12).font('Helvetica-Bold').text('Nutrition Per 100g', 48, y);
    y += 18;
    const n = scan.nutrition;
    const nutLines = [
      `Calories: ${n.calories_kcal ?? 'N/A'} kcal`,
      `Total Sugars: ${n.total_sugars_g ?? 'N/A'} g`,
      `Carbohydrates: ${n.carbohydrates_g ?? 'N/A'} g`,
      `Total Fat: ${n.total_fat_g ?? 'N/A'} g (Saturated: ${n.saturated_fat_g ?? 'N/A'} g, Trans: ${n.trans_fat_g ?? 'N/A'} g)`,
      `Protein: ${n.protein_g ?? 'N/A'} g`,
      `Sodium: ${n.sodium_mg ?? 'N/A'} mg`,
    ];
    doc.fillColor(charcoal).fontSize(9.5).font('Helvetica');
    for (const line of nutLines) {
      doc.text(`• ${line}`, 56, y);
      y += 14;
    }

    // Authenticity Checks
    if (y > doc.page.height - 140) {
      doc.addPage();
      y = 48;
    }
    y += 10;
    doc
      .fillColor(forest)
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(`Label Authenticity & Consistency (Inconsistency Risk: ${scan.authenticity_score}/100)`, 48, y);
    y += 18;
    for (const c of scan.authenticity.checks) {
      if (y > doc.page.height - 80) {
        doc.addPage();
        y = 48;
      }
      const badge = c.status === 'passed' ? '[PASS]' : c.status === 'failed' ? '[CHECK]' : '[N/A]';
      doc
        .fillColor(c.status === 'failed' ? '#DC2626' : charcoal)
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .text(`${badge} ${c.name_en}`, 56, y);
      y = doc.y + 1;
      doc.fillColor(muted).fontSize(9).font('Helvetica').text(c.detail_en, 66, y, {
        width: doc.page.width - 114,
      });
      y = doc.y + 5;
    }

    // Disclaimer Footer
    if (y > doc.page.height - 70) {
      doc.addPage();
      y = 48;
    }
    y += 14;
    doc
      .fillColor(muted)
      .fontSize(8.5)
      .font('Helvetica-Oblique')
      .text(
        'Disclaimer: LabelLens is an educational food-awareness and ingredient transparency tool. It is not a medical diagnosis system and does not replace advice from a qualified clinician or registered dietitian.',
        48,
        y,
        { width: doc.page.width - 96 }
      );

    doc.end();
  });
}
