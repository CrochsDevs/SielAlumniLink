import { mapSyncedUser } from '../sync/user-schema.js';

export function adminUserUpdates(body, existing) {
  const fields = {};
  const limits = { name: 1024, firstName: 255, middleName: 255, lastName: 255,
    extensionName: 255, email: 254, studentId: 100, alumniId: 100, sex: 50,
    program: 255, yearLevel: 255, section: 255, academicStatus: 255,
    contactNumber: 60, address: 1000, birthday: 10, graduationAcademicYear: 9 };
  for (const [key, limit] of Object.entries(limits)) {
    if (!Object.hasOwn(body, key)) continue;
    if (typeof body[key] !== 'string' || body[key].trim().length > limit)
      throw new Error(`Invalid ${key}.`);
    fields[key] = body[key].trim();
  }
  if (Object.hasOwn(fields, 'email')) {
    fields.email = fields.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) throw new Error('Enter a valid email address.');
  }
  if (['firstName', 'middleName', 'lastName', 'extensionName'].some(key => Object.hasOwn(fields, key))) {
    const merged = { ...existing, ...fields };
    if (!merged.firstName || !merged.lastName) throw new Error('First name and last name are required.');
    fields.name = [merged.firstName, merged.middleName, merged.lastName, merged.extensionName].filter(Boolean).join(' ');
  }
  if (Object.hasOwn(fields, 'name') && !fields.name) throw new Error('Name is required.');
  const normalized = mapSyncedUser(fields);
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, key === 'name' ? value : normalized[key] ?? value]));
}
