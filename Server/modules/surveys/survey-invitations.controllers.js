import { createSurveyParticipation } from './survey-participation.js';
import { client } from '../../config/db.js';
import { frontendOrigin } from '../../config/frontend-origin.js';
import { sendSurveyInvitationEmail } from '../../utils/email.js';
import { createSurveyInvitations } from './survey-invitations.js';

const participation = createSurveyParticipation(client.db('SielAlumni'));
const service = createSurveyInvitations({ db: client.db('SielAlumni'), sendEmail: sendSurveyInvitationEmail,
  frontendUrl: origin => frontendOrigin(process.env, origin) });
const handle = operation => async (req, res) => {
  try { res.json({ success: true, data: await operation(req) }); }
  catch (error) { res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Unable to process the survey invitation. Please try again.' }); }
};
export const listSurveyInvitations = handle(req => service.list(req.params.id));
export const sendSurveyInvitation = handle(async req => {
  await participation.add(req.params.id, [req.body.authId]);
  return service.send(req.params.id, req.body.authId, { resend: req.body.resend === true, origin: req.headers.origin });
});
export const openPublicSurvey = handle(req => service.open(req.body.token));
export const submitPublicSurvey = handle(req => service.submit(req.body.token, req.body.email, req.body.answers));
