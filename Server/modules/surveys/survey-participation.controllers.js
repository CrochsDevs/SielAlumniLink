import { client } from '../../config/db.js';
import { createSurveyParticipation } from './survey-participation.js';
const service = createSurveyParticipation(client.db('SielAlumni'));
const handle = operation => async (req, res) => {
  try { res.json({ success: true, data: await operation(req) }); }
  catch (error) { res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Unable to load or save questionnaire audience. Please retry.' }); }
};
export const addSurveyAudience = handle(req => service.add(req.params.id, req.body.authIds));
export const getSurveyParticipation = handle(req => service.report(req.params.id));
