import UserModel from '../users/users.models.js';
import AuthModel from '../auth/auth.models.js';
import { EmploymentModel } from './employment.models.js';
import { employmentState, recordEmploymentUpdate, addPastEmployment, employmentReport, assertEmploymentRevision, removePastEmployment } from './employment.policy.js';
import { employmentHistoryEntries } from '../../../Shared/employment-history.js';

async function ownProfile(req) {
  const profile = await UserModel.findByAuthId(req.user._id, { includeTracerHistory: true });
  if (!profile) throw Object.assign(new Error('Profile not found'), { status: 404 });
  return profile;
}
const handle = task => async (req, res) => {
  try { res.status(200).json({ success: true, data: await task(req) }); }
  catch (error) { res.status(error.status || 500).json({ success: false, message: error.message }); }
};
const ownEmploymentState = profile => {
  const state = employmentState(profile, { includeUpdates: true });
  const tracerSubmissions = profile.tracerSubmissions || [];
  const historyEntries = employmentHistoryEntries(state, tracerSubmissions);
  const latest = historyEntries.find(row => row.source !== 'role');
  const currentDetails = latest?.employmentStatus === state.employmentStatus ? latest : null;
  return { ...state, tracerSubmissions, historyEntries, currentDetails };
};
export const getEmployment = handle(async req => ownEmploymentState(await ownProfile(req)));
export const saveEmployment = handle(async req => {
  const profile = await ownProfile(req);
  assertEmploymentRevision(profile, req.body.revision);
  return ownEmploymentState(await EmploymentModel.updateProfile(profile, recordEmploymentUpdate(profile, req.body)));
});
export const addExperience = handle(async req => {
  const profile = await ownProfile(req);
  assertEmploymentRevision(profile, req.body.revision);
  return ownEmploymentState(await EmploymentModel.updateProfile(profile, addPastEmployment(profile, req.body)));
});
export const removeExperience = handle(async req => {
  const profile = await ownProfile(req);
  assertEmploymentRevision(profile, req.body.revision);
  const index = Number(req.params.index);
  return ownEmploymentState(await EmploymentModel.updateProfile(profile, removePastEmployment(profile, index)));
});
export const getReport = handle(async req => {
  for (const key of ['batch', 'program']) {
    if (req.query[key] !== undefined && (typeof req.query[key] !== 'string' || req.query[key].length > 200)) {
      throw Object.assign(new Error(`Invalid ${key} filter`), { status: 400 });
    }
  }
  return employmentReport(await EmploymentModel.alumniProfiles(), req.query);
});

export const getEmploymentHistory = handle(async req => {
  const account = await AuthModel.findById(req.params.authId);
  if (account?.role !== 'alumni') throw Object.assign(new Error('Alumni account not found'), { status: 404 });
  const profile = await UserModel.findByAuthId(req.params.authId, {
    includeTracerHistory: true,
    fallbackProfile: { authId: account._id },
  });
  if (!profile) throw Object.assign(new Error('Profile not found'), { status: 404 });
  return ownEmploymentState(profile);
});
