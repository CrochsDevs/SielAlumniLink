import { ObjectId } from 'mongodb';
import { academicYearFromBatch } from '../../../Shared/academic-year.js';

export async function withGraduationCohorts(db, profiles) {
  const missingIds = [...new Set(profiles.filter(profile => !academicYearFromBatch(profile.batch) && profile.authId)
    .map(profile => String(profile.authId)))];
  const values = missingIds.flatMap(value => ObjectId.isValid(value) ? [value, new ObjectId(value)] : [value]);
  const tracer = values.length ? await db.collection('tracer_responses').find({ authId: { $in: values } },
    { projection: { authId: 1, batch: 1, updatedAt: 1, respondedAt: 1, _id: 1 } }).toArray() : [];
  tracer.sort((a, b) => (Date.parse(b.updatedAt || b.respondedAt) || 0) - (Date.parse(a.updatedAt || a.respondedAt) || 0)
    || String(b._id || '').localeCompare(String(a._id || '')));
  const byId = new Map();
  for (const row of tracer) if (!byId.has(String(row.authId)) && academicYearFromBatch(row.batch)) byId.set(String(row.authId), row.batch);
  return profiles.map(profile => {
    const batch = academicYearFromBatch(profile.batch) ? profile.batch : byId.get(String(profile.authId));
    const year = academicYearFromBatch(batch);
    return { ...profile, ...(year ? { batch, graduationAcademicYear: year, graduationYearSource: 'batch' } : {}) };
  });
}
