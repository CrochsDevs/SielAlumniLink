import { client } from "../../config/db.js";
import { sendInvitationEmail } from "../../utils/email.js";
import ActivityModel from "../activity/activity.models.js";
import { createUserInvitations } from "./user-invitations.js";
import { frontendOrigin } from "../../config/frontend-origin.js";
import { createUserImport } from "./user-import.js";
import { createDailyInvitationLimit } from "./invitation-daily-limit.js";

const invitations = createUserInvitations({
  db: client.db("SielAlumni"),
  sendEmail: sendInvitationEmail,
  frontendUrl: (requestOrigin) => frontendOrigin(process.env, requestOrigin),
  reserveDailyInvitation: createDailyInvitationLimit(client.db('SielAlumni')),
  transaction: async (operation) => {
    const session = client.startSession();
    try {
      return await session.withTransaction(() => operation(session));
    } finally {
      await session.endSession();
    }
  },
});

const handleError = (res, error) => {
  if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
  return res
    .status(error.status || 500)
    .json({
      success: false,
      ...(error.code === 'DAILY_INVITATION_LIMIT' ? { code: error.code, resetAt: error.resetAt } : {}),
      message: error.status
        ? error.message
        : "Unable to process the invitation. Please try again.",
    });
};

const runImport = createUserImport((body, actor) => invitations.register(body, actor));

export async function importUsers(req, res) {
  try {
    const results = await runImport(req.body.rows, req.user);
    const created = results.filter(row => row.status === 'created').length;
    // A logging failure must not hide the outcome of committed registrations.
    try {
      await ActivityModel.logAdmin(req.user, 'users_imported',
        { type: 'directory', label: 'User directory' },
        `Excel import: created ${created}; skipped/failed ${results.length - created}.`, req.ip);
    } catch (error) { console.error('[users] Import audit failed', error.message); }
    res.json({ success: true, data: { results } });
  } catch (error) { handleError(res, error); }
}

export async function registerInvitedUser(req, res) {
  try {
    const data = await invitations.register(
      req.body,
      req.user,
      req.headers?.origin,
    );
    await ActivityModel.logAdmin(
      req.user,
      "user_created",
      { type: "user", id: data.authId, label: data.name },
      `Registered without a password; invitation ${data.invitationDelivery}.`,
      req.ip,
    );
    res
      .status(201)
      .json({
        success: true,
        data,
        message:
          data.invitationError ? `User added. ${data.invitationError}` : data.invitationDelivery === "not_sent"
            ? "User added. No invitation was sent."
            : data.invitationDelivery === "accepted"
            ? "User registered. Invitation accepted for email delivery."
            : "User registered, but the invitation could not be sent. Please retry from the user list.",
      });
  } catch (error) {
    handleError(res, error);
  }
}

export async function resendUserInvitation(req, res) {
  try {
    const data = await invitations.resend(req.params.id, req.headers?.origin, req.user);
    await ActivityModel.logAdmin(
      req.user,
      "user_invitation_sent",
      { type: "user", id: req.params.id },
      `Invitation ${data.invitationDelivery}.`,
      req.ip,
    );
    res.json({
      success: true,
      data,
      message:
        data.invitationDelivery === "accepted"
          ? "Invitation accepted for email delivery."
          : "Invitation could not be sent. Check the email provider and try again.",
    });
  } catch (error) {
    handleError(res, error);
  }
}
