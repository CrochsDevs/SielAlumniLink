import express from 'express';
import { listPublicEvents, listEvents, getEvent, createEvent, updateEvent, deleteEvent } from './events.controllers.js';
import { protect, authorize } from '../../middlewares/auth.middleware.js';
import Roles from '../../constant/roles.js';
import { client } from '../../config/db.js';
import { createActivityService } from './events.registration.js';
import { beginGoogleCalendar, finishGoogleCalendar, googleCalendarStatus } from './google-calendar.js';
import { createEvaluationService } from './evaluations.service.js';

const router = express.Router();
const activities = createActivityService(client.db('SielAlumni'));
const evaluations = createEvaluationService(client.db('SielAlumni'));
const action = handler => async (req, res) => {
  try { res.json({ success: true, data: await handler(req) }); }
  catch (error) { res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Unable to process the activity. Please try again.' }); }
};

router.get('/public', listPublicEvents);
router.use(protect);

router.get('/google-calendar', authorize(Roles.ADMIN), action(googleCalendarStatus));
router.post('/google-calendar/connect', authorize(Roles.ADMIN), action(req => beginGoogleCalendar(req.user)));
router.post('/google-calendar/complete', authorize(Roles.ADMIN), action(req => finishGoogleCalendar(req.user, req.body || {})));
router.get('/evaluations/mine', action(req => evaluations.listMine(req.user)));
router.get('/:id/evaluation/mine', action(req => evaluations.getMine(req.user, req.params.id)));
router.get('/:id/evaluation', authorize(Roles.ADMIN), action(req => evaluations.review(req.user, req.params.id)));
router.post('/:id/evaluation', authorize(Roles.ADMIN), action(req => evaluations.publish(req.user, req.params.id, req.body)));
router.post('/:id/evaluation/submit', action(req => evaluations.submit(req.user, req.params.id, req.body?.answers)));

// Calendar: any logged-in role.
router.get('/', listEvents);
router.get('/:id', getEvent);
router.post('/:id/register', action(req => activities.register(req.user, req.params.id)));
router.get('/:id/participants', authorize(Roles.ADMIN), action(req => activities.roster(req.user, req.params.id)));
router.post('/:id/participants/:authId/check-in', authorize(Roles.ADMIN), action(req => activities.checkIn(req.user, req.params.id, req.params.authId)));
router.post('/:id/participants/:authId/certificate', authorize(Roles.ADMIN), action(req => activities.certifyParticipation(req.user, req.params.id, req.params.authId)));

// Management: admin only.
router.post('/', authorize(Roles.ADMIN), createEvent);
router.put('/:id', authorize(Roles.ADMIN), updateEvent);
router.delete('/:id', authorize(Roles.ADMIN), deleteEvent);

export default router;
