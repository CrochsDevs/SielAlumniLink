import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express from '../../Server/node_modules/express/index.js';
import { serveClient } from '../../Server/config/client-app.js';
import { chromium, firefox, webkit } from '../node_modules/.search-validation/node_modules/playwright/index.mjs';

// Test the actual production build and first-party cookie jar, without live accounts.
const user = { _id: 'fixture-profile', authId: 'fixture-auth', role: 'student', name: 'Safari Fixture', email: 'fixture@example.test', passwordSetupRequired: false };
const app = express();
app.use(express.json());
let saveCookie = true, discoveryGate = Promise.resolve();
let magicUsed = false, verificationRequests = 0;
let sendStatus = 200;
let recoveryRequests = 0;
app.post('/api/auth/forgot-password', (_req, res) => {
  recoveryRequests++;
  res.json({ success: true, message: 'If the account is eligible, a reset code has been sent.' });
});
app.post('/api/auth/magic-link/send', (_req, res) => {
  if (sendStatus === 429) return res.set('Retry-After', '3').status(429).json({ success: false });
  res.json({ success: true, message: 'If an account exists, a login link has been sent.' });
});
app.get('/api/auth/magic-link/verify', (req, res) => {
  verificationRequests++;
  if (req.query.token === 'c'.repeat(64)) return res.json({ success: false, message: 'This login link has expired' });
  if (magicUsed) return res.json({ success: false, message: 'This login link has already been used' });
  magicUsed = true;
  const setup = req.query.token === 'b'.repeat(64);
  if (saveCookie) res.cookie('fixture-session', setup ? 'setup' : 'signed-in', { httpOnly: true, sameSite: 'lax' });
  res.json({ success: true, data: { user: { ...user, passwordSetupRequired: setup } } });
});
app.post('/api/auth/login', (_req, res) => {
  if (saveCookie) res.cookie('fixture-session', 'signed-in', { httpOnly: true, sameSite: 'lax' });
  res.json({ success: true, data: { user } });
});
app.use('/api', async (req, res) => {
  if (req.path === '/auth/me') await discoveryGate;
  const signedIn = /fixture-session=(signed-in|setup)/.test(req.headers.cookie || '');
  const sessionUser = { ...user, passwordSetupRequired: req.headers.cookie?.includes('fixture-session=setup') || false };
  let data = [];
  if (['/auth/me', '/users/me'].includes(req.path)) data = signedIn ? sessionUser : null;
  else if (!signedIn) return res.status(401).json({ success: false });
  else if (req.path === '/development/me') data = { portfolio: {}, internships: [] };
  else if (['/feed', '/feed/stories'].includes(req.path)) data = { posts: [], nextCursor: null };
  else if (req.path === '/feed/status') data = { restricted: false };
  else if (req.path === '/notifications/unread-count') data = { count: 0 };
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data });
});
// For combined-hosting checks, build with VITE_API_URL=/api and VITE_SOCKET_URL=/.
serveClient(app, process.env.CLIENT_BUILD_DIR ? path.resolve(process.env.CLIENT_BUILD_DIR) : undefined);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const engines = [['Edge', chromium, { channel: 'msedge' }]];
if (existsSync(chromium.executablePath())) engines.push(['Chromium', chromium, {}]);
if (existsSync(firefox.executablePath())) engines.push(['Firefox', firefox, {}]);
else console.log('Firefox runtime unavailable; Firefox verification remains a deployment check.');
if (existsSync(webkit.executablePath())) engines.push(['WebKit', webkit, {}]);
else console.log('WebKit runtime unavailable; real Safari verification remains a deployment check.');

try {
  for (const [name, engine, options] of engines) {
    const browser = await engine.launch({ headless: true, ...options });
    const errors = [];
    try {
      const recoveryContext = await browser.newContext();
      try {
        const page = await recoveryContext.newPage();
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin + '/forgot-password');
        await page.locator('input[type="email"]').fill(user.email);
        await page.getByRole('button', { name: 'Send reset code', exact: true }).click();
        await page.getByText('If your account is eligible, a reset code has been sent. Check Inbox and Spam; the code expires in 10 minutes.', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Verify code', exact: true }).waitFor();
        assert.equal(recoveryRequests, engines.findIndex(entry => entry[0] === name) + 1);
        assert.equal(await page.getByRole('button', { name: /Resend code \(/ }).isDisabled(), true);
        console.log(`PASS ${name}: password recovery submits once and preserves private eligibility feedback`);
      } finally { await recoveryContext.close(); }
      for (const initialPath of ['/', '/login']) {
        let release;
        discoveryGate = new Promise(resolve => { release = resolve; });
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await context.routeWebSocket('**/socket.io/**', socket => socket.close());
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        try {
          await page.goto(origin + initialPath);
          if (initialPath === '/') {
            await page.getByRole('heading', { name: /Welcome home, CLSU alumni/i }).waitFor();
            assert.equal(new URL(page.url()).pathname, '/');
            await page.getByRole('link', { name: 'Sign in', exact: true }).click();
          }
          await page.locator('input[name="email"]').waitFor();
          assert.equal(await page.locator('.siel-page-skeleton').count(), 0);
          release();
          await page.waitForURL('**/login');
          await page.locator('input[name="email"]').waitFor();
          assert.equal(await page.locator('.siel-page-skeleton').count(), 0);
          console.log(`PASS ${name}: ${initialPath} -> login without dashboard skeleton`);
        } finally { release(); await context.close(); }
      }
      discoveryGate = Promise.resolve();
      for (const retainsCookie of [true, false]) {
        saveCookie = retainsCookie;
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await context.routeWebSocket('**/socket.io/**', socket => socket.close());
        const page = await context.newPage();
        const requests = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => { if (request.url().includes('/api/')) requests.push(request.url()); });
        try {
          await page.goto(origin + '/login');
          await page.getByRole('button', { name: 'Use password instead', exact: true }).click();
          await page.locator('input[name="email"]').fill(user.email);
          await page.locator('input[name="password"]').fill('Fixture-password');
          await page.getByRole('button', { name: 'Log in with email', exact: true }).click();
          if (retainsCookie) {
            await page.waitForURL('**/student');
            await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
            assert.equal((await context.cookies()).find(cookie => cookie.name === 'fixture-session')?.httpOnly, true);
            await page.reload();
            await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
            assert.equal(new URL(page.url()).pathname, '/student');
            console.log(`PASS ${name}: same-origin login reaches dashboard and survives refresh`);
          } else {
            await page.getByText('Your sign-in session could not be saved. Please reload the page and try again.', { exact: true }).first().waitFor();
            assert.equal(new URL(page.url()).pathname, '/login');
            assert.equal(await page.locator('.member-workspace').count(), 0);
            console.log(`PASS ${name}: missing cookie shows an error without dashboard/login loop`);
          }
          assert.ok(requests.length > 0);
          assert.ok(requests.every(url => new URL(url).origin === origin));
        } finally { await context.close(); }
      }
      saveCookie = true;
      for (const kind of ['existing', 'setup', 'expired', 'missing-cookie']) {
        magicUsed = false;
        verificationRequests = 0;
        saveCookie = kind !== 'missing-cookie';
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await context.routeWebSocket('**/socket.io/**', socket => socket.close());
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        try {
          await page.goto(origin + '/login');
          await page.locator('input[name="email"]').fill(user.email);
          await page.getByRole('button', { name: 'Send single-use link', exact: true }).click();
          await page.getByText(/If an account exists, a login link has been sent/).waitFor();
          assert.equal(await page.getByRole('button', { name: /Try again in \d+s/ }).isDisabled(), true);
          const token = (kind === 'setup' ? 'b' : kind === 'expired' ? 'c' : 'a').repeat(64);
          await page.goto(origin + '/verify-magic-link?token=' + token);
          if (kind === 'existing') {
            await page.waitForURL('**/student');
            await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
          } else if (kind === 'setup') {
            await page.waitForURL('**/setup-password');
            await page.getByRole('heading', { name: 'Set your password', exact: true }).waitFor();
          } else {
            const message = kind === 'expired' ? 'This login link has expired' : 'Your sign-in session could not be saved. Please reload the page and try again.';
            await page.getByText(message, { exact: true }).waitFor();
            assert.equal(new URL(page.url()).searchParams.has('token'), false);
            assert.equal(await page.locator('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
            await page.locator('a[href="/login"]').click();
            await page.locator('input[name="email"]').waitFor();
            assert.equal(await page.locator('.graduation-cap-loader').count(), 0);
          }
          assert.equal(verificationRequests, 1, 'a single-use link must be verified only once');
          console.log(`PASS ${name}: single-use link send -> ${kind}`);
        } finally { await context.close(); }
      }
      for (const kind of ['limited', 'network']) {
        sendStatus = kind === 'limited' ? 429 : 200;
        const context = await browser.newContext();
        await context.routeWebSocket('**/socket.io/**', socket => socket.close());
        if (kind === 'network') await context.route('**/api/auth/magic-link/send', route => route.abort('failed'));
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        try {
          await page.goto(origin + '/login');
          await page.locator('input[name="email"]').fill(user.email);
          await page.getByRole('button', { name: 'Send single-use link', exact: true }).click();
          const message = kind === 'limited'
            ? 'Too many login-link requests. Please wait 3 seconds and try again.'
            : 'The email request could not be completed. Please wait a minute and try again.';
          await page.getByText(message, { exact: true }).first().waitFor();
          assert.equal(await page.getByRole('button', { name: /Try again in \d+s/ }).isDisabled(), true);
          if (kind === 'limited') {
            await page.getByRole('button', { name: 'Send single-use link', exact: true }).waitFor();
            sendStatus = 200;
            await page.getByRole('button', { name: 'Send single-use link', exact: true }).click();
            await page.getByText(/If an account exists, a login link has been sent/).waitFor();
          }
          console.log(`PASS ${name}: ${kind} send response shows a cooldown and appropriate feedback`);
        } finally { await context.close(); }
      }
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  }
} finally { await new Promise(resolve => server.close(resolve)); }
