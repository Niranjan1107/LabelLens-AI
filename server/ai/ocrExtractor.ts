import { GoogleGenAI, Type } from '@google/genai';
import type { OcrExtractionResult } from './types.ts';

export class OcrServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'OcrServiceError';
    this.statusCode = statusCode;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey === 'YOUR_GEMINI_API_KEY') {
    throw new OcrServiceError(
      'Food label OCR is not configured on this server (missing GEMINI_API_KEY).',
      503
    );
  }
  return new GoogleGenAI({ apiKey });
}

export interface ImageMetadataCheck {
  valid: boolean;
  mimeType: 'image/jpeg' | 'image/png' | null;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  lowResolution: boolean;
  error?: string;
}

export function inspectImageBuffer(buffer: Buffer, claimedMime: string): ImageMetadataCheck {
  const sizeBytes = buffer.length;
  if (sizeBytes < 100) {
    return {
      valid: false,
      mimeType: null,
      width: null,
      height: null,
      sizeBytes,
      lowResolution: true,
      error: 'Uploaded image file is empty or corrupted.',
    };
  }

  // Verify PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return {
      valid: true,
      mimeType: 'image/png',
      width,
      height,
      sizeBytes,
      lowResolution: width < 320 || height < 240,
    };
  }

  // Verify JPEG magic bytes: FF D8 FF
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    let width: number | null = null;
    let height: number | null = null;
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      if (marker === 0xc0 || marker === 0xc2) {
        height = buffer.readUInt16BE(offset + 5);
        width = buffer.readUInt16BE(offset + 7);
        break;
      }
      const len = buffer.readUInt16BE(offset + 2);
      if (len < 2) break;
      offset += 2 + len;
    }
    const lowRes = width !== null && height !== null ? width < 320 || height < 240 : false;
    return {
      valid: true,
      mimeType: 'image/jpeg',
      width,
      height,
      sizeBytes,
      lowResolution: lowRes,
    };
  }

  return {
    valid: false,
    mimeType: claimedMime === 'image/png' ? 'image/png' : null,
    width: null,
    height: null,
    sizeBytes,
    lowResolution: true,
    error: 'Invalid image signature. Please upload a valid JPG, JPEG, or PNG photo.',
  };
}

export function cleanIngredientTokens(rawList: string[]): string[] {
  const cleaned: string[] = [];
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    // Strip trailing footnotes, percentages, asterisk notes, and extra whitespace
    const normalized = item
      .replace(/^ingredients\s*:\s*/i, '')
      .replace(/\s*\(\s*\d+(\.\d+)?%\s*\)/g, '')
      .replace(/\s*\d+(\.\d+)?%\s*$/g, '')
      .replace(/[*†‡]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[.,;:]+|[.,;:]+$/g, '');

    if (normalized.length >= 2 && normalized.length <= 140) {
      // If an item contains nested parenthetical sub-ingredients like "Choco chips (sugar, palm oil, cocoa)",
      // keep both the main phrase or flatten sub-items if it's a compound group
      const parenMatch = normalized.match(/^([^(]+)\(([^)]+)\)(.*)$/);
      if (parenMatch && parenMatch[2].includes(',')) {
        const prefix = parenMatch[1].trim();
        if (prefix.length >= 2) cleaned.push(prefix);
        const subItems = parenMatch[2]
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length >= 2);
        cleaned.push(...subItems);
      } else {
        cleaned.push(normalized);
      }
    }
  }
  return cleaned;
}

export async function extractFoodLabelWithOCR(
  imageBuffer: Buffer,
  mimeType: 'image/jpeg' | 'image/png',
  userBarcodeOverride?: string
): Promise<OcrExtractionResult> {
  const ai = getGeminiClient();

  const imagePart = {
    inlineData: {
      mimeType,
      data: imageBuffer.toString('base64'),
    },
  };

  const prompt = `You are a precision optical character recognition (OCR) and food packaging parser.
Examine the uploaded image carefully.
1. Determine if this image actually shows a packaged food label, ingredient list, or nutrition facts panel. If it does NOT show readable food label text (or is completely blurry/blank/unrelated), set has_ingredient_label to false and explain why in failure_reason. Do NOT invent or guess ingredients that are not visibly printed on the packaging.
2. Perform verbatim OCR of the visible text into raw_ocr_text.
3. Extract the ordered ingredients list EXACTLY in the order printed on the package (from first ingredient to last). Split top-level comma/semicolon-separated items cleanly.
4. Extract nutrition values normalized per 100g (if the table shows per serving and serving_size_g is given, convert accurately to per 100g; if a nutrient is not shown, return null).
5. Extract visible barcode digits, 14-digit FSSAI license number (if present), manufacturing date, expiry/best-before date, product name, and brand if printed.
6. Assess image sharpness, lighting, and print legibility honestly in image_quality_notes and ocr_confidence (0.0 to 1.0).`;

  let response;
  try {
    response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen',
      contents: { parts: [imagePart, { text: prompt }] },
      config: {
        systemInstruction:
          'Extract only text and nutritional figures genuinely visible in the provided packaged food label photograph. Never fabricate missing numbers or ingredients.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            has_ingredient_label: { type: Type.BOOLEAN },
            failure_reason: { type: Type.STRING },
            raw_ocr_text: { type: Type.STRING },
            ocr_confidence: { type: Type.NUMBER },
            image_quality_notes: { type: Type.STRING },
            product_name: { type: Type.STRING },
            brand: { type: Type.STRING },
            barcode: { type: Type.STRING },
            fssai_number: { type: Type.STRING },
            mfg_date: { type: Type.STRING },
            exp_date: { type: Type.STRING },
            ingredients_list: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            nutrition_per_100g: {
              type: Type.OBJECT,
              properties: {
                calories_kcal: { type: Type.NUMBER, nullable: true },
                total_fat_g: { type: Type.NUMBER, nullable: true },
                saturated_fat_g: { type: Type.NUMBER, nullable: true },
                trans_fat_g: { type: Type.NUMBER, nullable: true },
                carbohydrates_g: { type: Type.NUMBER, nullable: true },
                total_sugars_g: { type: Type.NUMBER, nullable: true },
                added_sugars_g: { type: Type.NUMBER, nullable: true },
                protein_g: { type: Type.NUMBER, nullable: true },
                sodium_mg: { type: Type.NUMBER, nullable: true },
                salt_g: { type: Type.NUMBER, nullable: true },
                serving_size_g: { type: Type.NUMBER, nullable: true },
              },
            },
          },
          required: [
            'has_ingredient_label',
            'raw_ocr_text',
            'ocr_confidence',
            'image_quality_notes',
            'product_name',
            'ingredients_list',
            'nutrition_per_100g',
          ],
        },
      },
    });
  } catch (err) {
    if (err instanceof OcrServiceError) throw err;
    const msg = err instanceof Error ? err.message : '';
    if (/429|rate.?limit|quota|resource.?exhausted/i.test(msg)) {
      throw new OcrServiceError(
        'AI OCR service is temporarily rate-limited. Please wait a moment and try again.',
        429
      );
    }
    if (/api.?key|unauthorized|permission|401|403/i.test(msg)) {
      throw new OcrServiceError(
        'AI OCR service authentication failed. Please check the server GEMINI_API_KEY.',
        503
      );
    }
    throw new OcrServiceError(
      'Unable to reach the AI OCR service right now. Please try again shortly.',
      502
    );
  }

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new OcrServiceError('OCR service returned an empty response. Please try another clearer photo.', 502);
  }

  let parsed: OcrExtractionResult;
  try {
    parsed = JSON.parse(rawJson) as OcrExtractionResult;
  } catch {
    throw new OcrServiceError('OCR service returned an unreadable response. Please retry with a clearer photo.', 502);
  }
  const cleanedIngredients = cleanIngredientTokens(parsed.ingredients_list || []);

  if (!parsed.has_ingredient_label || cleanedIngredients.length === 0) {
    return {
      ...parsed,
      has_ingredient_label: false,
      failure_reason:
        parsed.failure_reason ||
        'No readable ingredient list could be detected in this photo. Please upload a clearer, well-lit photo focused on the Ingredients & Nutrition Facts panel.',
      ingredients_list: [],
    };
  }

  const finalBarcode =
    userBarcodeOverride && userBarcodeOverride.trim().length >= 8
      ? userBarcodeOverride.trim()
      : (parsed.barcode || '').replace(/[^0-9]/g, '');

  return {
    ...parsed,
    barcode: finalBarcode,
    product_name: parsed.product_name?.trim() || 'Scanned Packaged Food',
    brand: parsed.brand?.trim() || '',
    fssai_number: (parsed.fssai_number || '').replace(/[^0-9]/g, ''),
    mfg_date: parsed.mfg_date?.trim() || '',
    exp_date: parsed.exp_date?.trim() || '',
    ingredients_list: cleanedIngredients,
    ocr_confidence: Math.max(0, Math.min(1, Number(parsed.ocr_confidence) || 0.8)),
  };
}
