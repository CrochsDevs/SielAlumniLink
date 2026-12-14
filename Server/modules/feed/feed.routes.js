import { community, errorData } from '../community/community.runtime.js';
import express from 'express';
import { client } from '../../config/db.js';
import { protect } from '../../middlewares/auth.middleware.js';
import { getIO, emitToUser } from '../../realtime/socket.js';
import { ConversationModel, MessageModel } from '../messages/messages.models.js';
import { createFeedService } from './feed.service.js';
import { createFeedMessaging } from './feed-messaging.js';
import { messageSenders } from '../messages/message-senders.js';
import { createFeedImageDownload } from './feed.images.js';
import NotificationModel from '../notifications/notifications.models.js';
import { createFeedNotifier } from './feed-notifications.js';

const router = express.Router();
// Invalidation carries no private content or IDs. Every client reloads using
// current server permissions; this also handles lost events on reconnect.
const feed = createFeedService(client.db('SielAlumni'), () => getIO()?.emit('feed:changed'),
  createFeedNotifier({ notifications: NotificationModel, emit: emitToUser }), community);
const messaging = createFeedMessaging({ feed, conversations: ConversationModel, messages: MessageModel,
  senders: messageSenders, emit: emitToUser, origin: process.env.FRONTEND_URL || 'http://localhost:5173' });
const action = (handler, status = 200) => async (req, res) => {
  try {
    req.body ??= {};
    res.status(status).json({ success: true, data: await handler(req) });
  }
  catch (error) { res.status(error.status || 500).json(errorData(error)); }
};

router.use('/stories/public', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.get('/stories/public', action(() => feed.listHomepageStories()));
router.get('/stories/public/:id', action(req => feed.getHomepageStory(req.params.id)));
router.get('/stories/public/:id/images/:imageId', createFeedImageDownload({ getImage: feed.getHomepageStoryImage }));
router.use(protect);
router.get('/status', action(req => feed.status(req.user)));
router.get('/stories', action(req => feed.listStories(req.user, req.query)));
router.get('/restrictions', action(req => feed.listRestrictions(req.user)));
router.put('/restrictions/:authId', action(req => feed.restrictAuthor(req.user, req.params.authId, req.body)));
router.get('/', action(req => feed.list(req.user, req.query)));
router.post('/', action(req => feed.create(req.user, req.body), 201));
router.get('/post-reports', action(req => feed.listReports(req.user, req.query)));
router.get('/post-reports/:reportId/images/:imageId', (req, res) => createFeedImageDownload({ getImage: (user, _id, imageId) => feed.getReportImage(user, req.params.reportId, imageId) })(req, res));
router.get('/post-reports/:reportId', action(req => feed.detail(req.user, req.params.reportId)));
router.patch('/post-reports/:reportId', action(req => feed.review(req.user, req.params.reportId, req.body)));
router.put('/:id/state', action(req => feed.setState(req.user, req.params.id, req.body)));
router.put('/:id/pin', action(req => feed.pin(req.user, req.params.id, req.body)));
router.post('/:id/report', action(req => feed.report(req.user, req.params.id, req.body), 201));
router.get('/:id', action(req => feed.get(req.user, req.params.id)));
router.put('/:id', action(req => feed.updatePost(req.user, req.params.id, req.body)));
router.get('/:id/images/:imageId', createFeedImageDownload(feed));
router.delete('/:id', action(req => feed.remove(req.user, req.params.id)));
router.put('/:id/moderation', action(req => feed.moderate(req.user, req.params.id, req.body)));
router.put('/:id/like', action(req => feed.setMembership(req.user, req.params.id, 'likedBy', req.body.liked)));
router.get('/:id/likes', action(req => feed.listLikes(req.user, req.params.id, req.query.before)));
router.put('/:id/rsvp', action(req => feed.setMembership(req.user, req.params.id, 'attending', req.body.attending)));
router.get('/:id/comments', action(req => feed.listComments(req.user, req.params.id, req.query.before, req.query.parentCommentId)));
router.post('/:id/comments', action(req => feed.comment(req.user, req.params.id, req.body.body, req.body.parentCommentId), 201));
router.delete('/:id/comments/:commentId', action(req => feed.removeComment(req.user, req.params.id, req.params.commentId)));
router.post('/:id/share', action(req => feed.share(req.user, req.params.id, req.body), 201));
router.get('/:id/recipients', action(req => messaging.recipients(req.user, req.params.id)));
router.post('/:id/send', action(req => messaging.send(req.user, req.params.id, req.body), 201));

export default router;
