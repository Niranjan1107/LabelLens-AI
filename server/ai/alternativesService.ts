import type { HealthierAlternative, IngredientFinding } from './types.ts';

interface SearchProduct {
  product_name?: string;
  brands?: string;
  nutriscore_grade?: string;
  image_small_url?: string;
  url?: string;
  code?: string;
  nutriments?: {
    sugars_100g?: number;
    sodium_100g?: number;
  };
}

export async function findHealthierAlternatives(params: {
  productName: string;
  findings: IngredientFinding[];
}): Promise<HealthierAlternative[]> {
  const { productName } = params;

  // Derive concise search term from product name (e.g., "oat bar", "biscuit", "cereal", "chocolate", "juice")
  const stopWords = new Set(['the', 'and', 'with', 'pack', 'food', 'packaged', 'scanned', 'bar', 'flavor', 'flavour']);
  const tokens = productName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  const queryTerm = tokens.slice(0, 2).join(' ') || 'oat snack';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      queryTerm
    )}&search_simple=1&action=process&json=1&page_size=12&sort_by=nutriscore_score`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'LabelLens/1.0 (food-awareness-project)' },
    });
    clearTimeout(timer);

    if (!res.ok) return [];
    const data = (await res.json()) as { products?: SearchProduct[] };
    const products = Array.isArray(data.products) ? data.products : [];

    const filtered = products
      .filter((p) => p.product_name && p.product_name.trim().length > 2)
      .filter((p) => {
        const grade = (p.nutriscore_grade || '').toLowerCase();
        return grade === 'a' || grade === 'b' || (p.nutriments?.sugars_100g ?? 99) < 8;
      })
      .slice(0, 4);

    return filtered.map((p) => {
      const sugars = typeof p.nutriments?.sugars_100g === 'number' ? Number(p.nutriments.sugars_100g.toFixed(1)) : null;
      const sodiumMg =
        typeof p.nutriments?.sodium_100g === 'number' ? Math.round(p.nutriments.sodium_100g * 1000) : null;
      const grade = (p.nutriscore_grade || 'b').toUpperCase();

      return {
        product_name: p.product_name!.trim(),
        brand: (p.brands || 'Open Food Facts Registry').split(',')[0].trim(),
        nutriscore_grade: grade,
        sugars_100g: sugars,
        sodium_mg_100g: sodiumMg,
        image_url: p.image_small_url || null,
        product_url: p.url || (p.code ? `https://world.openfoodfacts.org/product/${p.code}` : 'https://world.openfoodfacts.org'),
        reason_en: `Nutri-Score ${grade}${sugars !== null ? ` · ${sugars}g sugar/100g` : ''}${sodiumMg !== null ? ` · ${sodiumMg}mg sodium/100g` : ''}`,
        reason_ta: `Nutri-Score ${grade}${sugars !== null ? ` · 100g-ல் ${sugars}g சர்க்கரை` : ''}${sodiumMg !== null ? ` · ${sodiumMg}mg சோடியம்` : ''}`,
      };
    });
  } catch {
    return [];
  }
}
