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

validateProductionSecurity();
await connectDB();
await ensureAuthSecurityIndexes(client.db('SielAlumni'));
await ensureMagicLinkIndexes(client.db('SielAlumni'));
await ensureInvitationIndexes(client.db('SielAlumni'));
await ensureNotificationRetention(client.db('SielAlumni'));
await ensureSearchIndexes(client.db('SielAlumni'));
await ensureFeedIndexes(client.db('SielAlumni'));
await migrateLegacyPostReports(client.db('SielAlumni'));
await ensureCommunityIndexes(client.db('SielAlumni'));
await ensurePerformanceIndexes(client.db('SielAlumni'));
await AuthModel.markPasswordSetupRequiredForExistingUsers();
await AuthModel.normalizeLegacyRoles();
await startGoogleCalendarSync();

const server = createServer(app);
initSocket(server);
const PORT = process.env.PORT || 3002;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
