import { Router } from 'express';
import { db } from '../db/database.ts';
import { requireAdmin, requireAuth } from '../auth/auth.ts';
import { runModelEvaluation } from '../ai/evaluator.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/overview', (_req, res) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }).count;
  const totalScans = (db.prepare('SELECT COUNT(*) as count FROM scans').get() as { count: number }).count;
  const totalAliases = (db.prepare('SELECT COUNT(*) as count FROM alias_dictionary').get() as { count: number })
    .count;

  // Aggregate category stats only — zero individual health PII exposed
  const categoryStats = db
    .prepare(
      `SELECT category, COUNT(*) as count
       FROM scan_findings
       GROUP BY category
       ORDER BY count DESC`
    )
    .all() as Array<{ category: string; count: number }>;

  const verdictStats = db
    .prepare(
      `SELECT verdict, COUNT(*) as count
       FROM scans
       GROUP BY verdict`
    )
    .all() as Array<{ verdict: string; count: number }>;

  res.json({
    totalUsers,
    totalScans,
    totalAliases,
    categoryStats,
    verdictStats,
  });
});

adminRouter.get('/aliases', (_req, res) => {
  const aliases = db
    .prepare(
      'SELECT alias_id, alias, canonical_name, category, severity_weight, explanation, explanation_ta, created_at FROM alias_dictionary ORDER BY category ASC, alias ASC'
    )
    .all();
  res.json({ aliases });
});

adminRouter.post('/aliases', (req, res) => {
  const { alias, canonical_name, category, severity_weight, explanation, explanation_ta } = req.body ?? {};
  const cleanAlias = typeof alias === 'string' ? alias.trim().toLowerCase() : '';
  const cleanCanonical = typeof canonical_name === 'string' ? canonical_name.trim() : '';
  const validCategories = ['sugar', 'sodium', 'unhealthy_fats', 'allergens', 'artificial_additives'];

  if (cleanAlias.length < 2 || cleanCanonical.length < 2 || !validCategories.includes(category)) {
    res.status(400).json({ error: 'Valid alias, canonical name, and category are required.' });
    return;
  }

  const weight = Number.isFinite(Number(severity_weight)) ? Math.max(0.5, Math.min(2.0, Number(severity_weight))) : 1.1;
  const cleanExp = typeof explanation === 'string' && explanation.trim() ? explanation.trim() : cleanCanonical;
  const cleanExpTa = typeof explanation_ta === 'string' && explanation_ta.trim() ? explanation_ta.trim() : cleanExp;

  try {
    const result = db
      .prepare(
        'INSERT INTO alias_dictionary (alias, canonical_name, category, severity_weight, explanation, explanation_ta) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(cleanAlias, cleanCanonical, category, weight, cleanExp, cleanExpTa);

    res.status(201).json({
      alias_id: Number(result.lastInsertRowid),
      alias: cleanAlias,
      canonical_name: cleanCanonical,
      category,
      severity_weight: weight,
      explanation: cleanExp,
      explanation_ta: cleanExpTa,
    });
  } catch {
    res.status(409).json({ error: 'This alias already exists in the dictionary.' });
  }
});

adminRouter.delete('/aliases/:aliasId', (req, res) => {
  const aliasId = Number(req.params.aliasId);
  if (!Number.isInteger(aliasId) || aliasId <= 0) {
    res.status(400).json({ error: 'Invalid alias ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM alias_dictionary WHERE alias_id = ?').run(aliasId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Alias not found.' });
    return;
  }
  res.json({ ok: true });
});

adminRouter.get('/evaluation', (_req, res) => {
  const metrics = runModelEvaluation();
  res.json(metrics);
});
