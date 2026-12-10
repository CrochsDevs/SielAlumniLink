import { ensureCommunityIndexes } from '../modules/community/community.service.js';
import 'dotenv/config';
import { connectDB, client } from "../config/db.js";
import { ensureSearchIndexes } from "../modules/search/search.indexes.js";
import AuthModel from "../modules/auth/auth.models.js";
import { initSocket } from "../realtime/socket.js";
import { createServer } from "http";
import app from "./app.js";
import { ensureFeedIndexes } from '../modules/feed/feed.service.js';
import { migrateLegacyPostReports } from '../modules/feed/post-actions.js';
import { ensureNotificationRetention } from '../modules/notifications/notifications.retention.js';
import { ensureAuthSecurityIndexes } from '../modules/auth/auth-limits.js';
import { ensurePerformanceIndexes } from '../config/performance-indexes.js';
import { validateProductionSecurity } from '../config/runtime-security.js';
import { ensureMagicLinkIndexes } from '../modules/magic/magic.models.js';
import { ensureInvitationIndexes } from '../modules/users/user-invitations.js';
import { startGoogleCalendarSync } from '../modules/events/google-calendar.js';

const PORT = process.env.PORT || 3002;

async function startServer() {
  validateProductionSecurity();

  app.locals.starting = true;
  const server = createServer(app);

  // Bind the port before running migrations or opening a database connection.
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(PORT, () => {
        server.off('error', reject);
        resolve();
      });
    });
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`Port ${PORT} is already in use. Use the running server or stop it before starting another instance.`);
    process.exitCode = 1;
    return;
  }

  try {
    await connectDB();
    const db = client.db('SielAlumni');
    await ensureAuthSecurityIndexes(db);
    await ensureMagicLinkIndexes(db);
    await ensureInvitationIndexes(db);
    await ensureNotificationRetention(db);
    await ensureSearchIndexes(db);
    await ensureFeedIndexes(db);
    await migrateLegacyPostReports(db);
    await ensureCommunityIndexes(db);
    await ensurePerformanceIndexes(db);
    await AuthModel.markPasswordSetupRequiredForExistingUsers();
    await AuthModel.normalizeLegacyRoles();
    await startGoogleCalendarSync();
    initSocket(server);
    app.locals.starting = false;
    console.log(`Server running at http://localhost:${PORT}`);
  } catch (error) {
    server.close();
    await client.close().catch(() => {});
    throw error;
  }
}

await startServer();
