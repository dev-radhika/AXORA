import { Skill } from './skill.model.js';
import { SKILL_CATALOGUE } from './skills.data.js';

/**
 * Normalises a skill query or alias: trim, lowercase, collapse internal spaces.
 * Preserves '+', '#', and '.' so C, C++, C#, .NET, and Node.js remain distinct.
 */
export function normalizeSkillText(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function searchSkills({ q = '', limit = 10 }) {
  const normalized = normalizeSkillText(q);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));

  if (!normalized) {
    const items = await Skill.find({ isActive: true })
      .sort({ name: 1 })
      .limit(safeLimit)
      .lean();
    return items.map(formatSkill);
  }

  // Exact match on slug or alias first so "c" finds C and "js" finds JavaScript
  const exact = await Skill.find({
    isActive: true,
    $or: [{ slug: normalized }, { aliases: normalized }],
  })
    .limit(safeLimit)
    .lean();

  const exactIds = new Set(exact.map((s) => String(s._id)));
  const remaining = safeLimit - exact.length;

  let partial = [];
  if (remaining > 0) {
    const escaped = escapeRegex(normalized);
    const rx = new RegExp(escaped, 'i');
    partial = await Skill.find({
      isActive: true,
      _id: { $nin: Array.from(exactIds) },
      $or: [{ name: rx }, { slug: rx }, { aliases: rx }],
    })
      .sort({ name: 1 })
      .limit(remaining)
      .lean();
  }

  return [...exact, ...partial].map(formatSkill);
}

export function formatSkill(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    category: doc.category || null,
  };
}

/**
 * Idempotent skill seed per database_schema.md §3.3 and AC-PRO-2.4.
 */
export async function seedSkills(catalogue = SKILL_CATALOGUE) {
  let upserted = 0;
  let matched = 0;

  for (const item of catalogue) {
    const slug = normalizeSkillText(item.slug);
    const aliases = Array.from(
      new Set((item.aliases || []).map(normalizeSkillText).filter(Boolean))
    );

    const res = await Skill.updateOne(
      { slug },
      {
        $set: {
          name: item.name.trim(),
          slug,
          aliases,
          category: item.category || '',
          isActive: true,
        },
      },
      { upsert: true, runValidators: true }
    );

    if (res.upsertedCount > 0) upserted += 1;
    else if (res.matchedCount > 0) matched += 1;
  }

  return { total: catalogue.length, upserted, matched };
}
