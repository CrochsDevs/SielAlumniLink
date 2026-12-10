export const Roles = Object.freeze({
  STUDENT: "student",
  ALUMNI: "alumni",
  ADMIN: "admin",
});

export const hasRole = (user, ...allowedRoles) =>
  !!user?.role && allowedRoles.includes(user.role);

export const isAdmin = (user) => user?.role === Roles.ADMIN;

export const roleDashboardPath = (role) => {
  if (role === Roles.ADMIN) return "/admin";
  if (role === Roles.STUDENT) return "/student";
  return "/alumni";
};
