const createdTime = user => {
  const timestamp = user.createdAt ? new Date(user.createdAt).getTime() : NaN;
  if (Number.isFinite(timestamp)) return timestamp;
  const id = String(user._id || '');
  return /^[a-f\d]{24}$/i.test(id) ? parseInt(id.slice(0, 8), 16) * 1000 : 0;
};

export const newestUsersFirst = (users) => [...users].sort((left, right) =>
  createdTime(right) - createdTime(left) || String(right._id || '').localeCompare(String(left._id || '')),
);
