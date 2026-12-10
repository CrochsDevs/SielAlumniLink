import express from 'express';
import { listSurveys, getSurvey, createSurvey, updateSurvey, deleteSurvey, submitAnswers, getMyAnswers, getSurveyResults } from './surveys.controllers.js';
import { protect, authorize } from '../../middlewares/auth.middleware.js';
import Roles from '../../constant/roles.js';
import { addSurveyAudience, getSurveyParticipation } from './survey-participation.controllers.js';
import { createAuthLimiter } from '../auth/auth-limits.js';
import { listSurveyInvitations, sendSurveyInvitation, openPublicSurvey, submitPublicSurvey } from './survey-invitations.controllers.js';
import { createGoogleSurveyHandlers } from './survey-google.js';
import { client } from '../../config/db.js';

const router = express.Router();
const googleSurvey = createGoogleSurveyHandlers({ db: client.db('SielAlumni') });

router.post('/public/open', createAuthLimiter('surveyPublic'), openPublicSurvey);
router.post('/public/answers', createAuthLimiter('surveyPublic'), submitPublicSurvey);
router.get('/share/google/callback', createAuthLimiter('surveyPublic'), googleSurvey.callback);
router.get('/share/:id/google', createAuthLimiter('surveyPublic'), googleSurvey.start);
router.get('/share/:id', createAuthLimiter('surveyPublic'), googleSurvey.open);
router.post('/share/:id/answers', createAuthLimiter('surveyPublic'), googleSurvey.submit);

router.use(protect);

// Board: any logged-in role.
router.get('/', listSurveys);
router.get('/me/answers/:id', getMyAnswers);
router.get('/:id', getSurvey);
router.post('/:id/answers', submitAnswers);

// Management: admin only.
router.post('/:id/audience', authorize(Roles.ADMIN), addSurveyAudience);
router.get('/:id/participation', authorize(Roles.ADMIN), getSurveyParticipation);
router.get('/:id/invitations', authorize(Roles.ADMIN), listSurveyInvitations);
router.post('/:id/invitations', authorize(Roles.ADMIN), createAuthLimiter('surveyInvite'), sendSurveyInvitation);
router.post('/', authorize(Roles.ADMIN), createSurvey);
router.put('/:id', authorize(Roles.ADMIN), updateSurvey);
router.delete('/:id', authorize(Roles.ADMIN), deleteSurvey);
router.get('/:id/results', authorize(Roles.ADMIN), getSurveyResults);

export default router;
