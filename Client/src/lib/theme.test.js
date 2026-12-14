import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function browser(pathname, theme, systemDark = false, blockedStorage = false) {
  const classes = new Set();
  const media = { matches: systemDark, addEventListener() {}, removeEventListener() {} };
  const context = {
    location: { pathname },
    localStorage: {
      getItem() { if (blockedStorage) throw new Error('Storage blocked'); return theme; },
      setItem() {},
    },
    matchMedia: () => media,
    document: { documentElement: { style: {}, classList: {
      toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
      contains: name => classes.has(name),
    } } },
    dispatchEvent() {},
  };
  return { context, dark: () => classes.has('dark') };
}

test('saved theme is applied before React paints, including trailing-slash routes', () => {
  for (const [path, theme, systemDark, expected] of [
    ['/admin/users', 'dark', false, true],
    ['/logout/', 'dark', false, true],
    ['/logout', 'light', true, false],
    ['/logout', 'system', true, true],
    ['/alumni/', 'dark', false, true],
    ['/student', 'light', true, false],
    ['/admin', 'system', true, true],
    ['/admin', null, true, true],
    ['/', 'dark', true, false],
    ['/success-stories/', 'dark', true, false],
    ['/stories/story-id', 'system', true, false],
    ['/announcements/news-id/', 'dark', true, false],
    ['/survey-share/survey-id/', 'dark', true, false],
    ['/stories', 'dark', false, true],
    ...['login', 'signup', 'forgot-password', 'verify-magic-link', 'setup-password', 'survey-invitations']
      .map(path => [`/${path}/`, 'dark', true, false]),
  ]) {
    const { context, dark } = browser(path, theme, systemDark);
    vm.runInNewContext(bootstrap, context);
    assert.equal(dark(), expected, path);
    assert.equal(context.document.documentElement.style.colorScheme, expected ? 'dark' : 'light');
  }
  const { context, dark } = browser('/admin', null, true, true);
  vm.runInNewContext(bootstrap, context);
  assert.equal(dark(), true, 'blocked storage falls back to system theme');
});

test('startup and session/loading gates preserve dark theme until an explicit light page', async () => {
  const { context, dark } = browser('/admin/users', 'dark');
  const previous = Object.fromEntries(['window', 'document', 'localStorage'].map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: context, document: context.document, localStorage: context.localStorage });
  try {
    vm.runInNewContext(bootstrap, context);
    const theme = await import('./theme.js');
    for (const path of ['/', '/success-stories/', '/stories/story-id', '/announcements/news-id', '/survey-share/survey-id']) {
      assert.equal(theme.isLightThemePage(path), true, path);
    }
    assert.equal(theme.isLightThemePage('/stories'), false, 'member stories use the workspace theme');
    theme.initTheme();
    assert.equal(dark(), true, 'startup must not clear the prepaint theme');
    theme.setWorkspaceThemeEnabled(true);
    assert.equal(dark(), true, 'session and guard skeletons stay dark');
    theme.setWorkspaceThemeEnabled(false);
    assert.equal(dark(), false, 'sign-in pages remain light');
    theme.setWorkspaceThemeEnabled(true);
    assert.equal(dark(), true, 'returning to the workspace restores the preference');
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});
