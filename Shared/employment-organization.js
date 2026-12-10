export const employmentOrganizationName = value => (
  typeof value === 'string' && /^clsu$/i.test(value.trim()) ? 'Central Luzon State University' : value
);
