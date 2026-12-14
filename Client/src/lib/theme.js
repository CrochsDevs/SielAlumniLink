// Theme: 'light' | 'dark' | 'system' (persisted in localStorage).
// 'system' follows the OS preference and updates live.
const KEY = 'theme';
let mediaQuery = null;
let mediaHandler = null;
export const isLightThemePage = pathname => {
  const path = pathname.replace(/\/+$/, '') || '/';
  return /^\/(announcements|stories|survey-share)\/[^/]+$/.test(path) || [
    '/login', '/signup', '/forgot-password', '/verify-magic-link',
    '/setup-password', '/survey-invitations', '/success-stories', '/home', '/',
  ].includes(path);
};
// Workspace loading screens use the saved theme before session discovery.
let workspaceThemeEnabled = typeof window !== 'undefined' && !isLightThemePage(window.location.pathname);

const systemDark = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

export const getTheme = () => {
  try {
    return localStorage.getItem(KEY) || 'system';
  } catch {
    return 'system';
  }
};

export const isDarkActive = () => {
  const theme = getTheme();
  return theme === 'dark' || (theme === 'system' && systemDark());
};

export const applyTheme = () => {
  const dark = workspaceThemeEnabled && isDarkActive();
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  document.documentElement.style.backgroundColor = dark ? '#09090b' : '#ffffff';
};

export const setWorkspaceThemeEnabled = (enabled) => {
  workspaceThemeEnabled = enabled;
  applyTheme();
};

const stopSystemListener = () => {
  if (mediaQuery && mediaHandler) {
    mediaQuery.removeEventListener('change', mediaHandler);
    mediaQuery = null;
    mediaHandler = null;
  }
};

export const setTheme = (theme) => {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // ignore
  }
  stopSystemListener();
  if (theme === 'system' && typeof window !== 'undefined') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaHandler = () => applyTheme();
    mediaQuery.addEventListener('change', mediaHandler);
  }
  applyTheme();
  window.dispatchEvent(new Event('alumnilink:theme-change'));
};

// Call once at startup (main.jsx) so listeners attach for 'system'.
export const initTheme = () => {
  setTheme(getTheme());
};
