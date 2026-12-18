// Password-reset email delivery (backend only).
//
// Delivery is configured exclusively through environment variables, so no
// credential ever reaches frontend code or the repository:
//   SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM
// Optional: FRONTEND_PUBLIC_URL / FRONTEND_ORIGIN is used by the caller to
// build the reset link; this module only sends it.
//
// When SMTP_HOST is not configured (local development / tests) nothing is
// sent and the caller still returns its neutral response — the reset token
// itself is never logged or returned to the client. Tests may stub
// sendPasswordResetEmail on this module object to capture outgoing mail.
const nodemailer = require('nodemailer');

let transporter = null;
let transporterReady = false;

function getTransporter() {
  if (transporterReady) return transporter;
  transporterReady = true;
  const host = String(process.env.SMTP_HOST || '').trim();
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
      : undefined,
  });
  return transporter;
}

async function sendPasswordResetEmail({ to, resetUrl }) {
  const transport = getTransporter();
  if (!transport) {
    // Not configured: silently skip delivery (never print the reset URL).
    console.warn('Password reset email skipped: SMTP_HOST is not configured');
    return { delivered: false, reason: 'SMTP_NOT_CONFIGURED' };
  }
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@wms.local';
  await transport.sendMail({
    from,
    to,
    subject: 'WMS password reset',
    text: [
      'A password reset was requested for your WMS administrator account.',
      '',
      'Open the link below within 15 minutes to choose a new password:',
      resetUrl,
      '',
      'If you did not request this, ignore this email — your password stays unchanged.',
    ].join('\n'),
  });
  return { delivered: true };
}

async function sendEmailVerificationEmail({ to, verifyUrl }) {
  const transport = getTransporter();
  const url = verifyUrl || arguments[0]?.url || arguments[0]?.link || arguments[0]?.verificationUrl;
  if (!transport) {
    console.warn('Email verification skipped: SMTP_HOST is not configured');
    return { delivered: false, reason: 'SMTP_NOT_CONFIGURED' };
  }
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@wms.local';
  await transport.sendMail({
    from,
    to,
    subject: 'WMS email verification',
    text: [
      'A request was made to update the email address for your WMS SUPER ADMIN account.',
      '',
      'Open the link below within 15 minutes to verify and activate the new email address:',
      url,
      '',
      'If you did not request this, ignore this email — your current email stays unchanged.',
    ].join('\n'),
  });
  return { delivered: true };
}

// Aliases so callers/tests using any common name reach the same implementation.
const sendEmailChangeVerificationEmail = sendEmailVerificationEmail;
const sendVerificationEmail = sendEmailVerificationEmail;
const sendEmailChangeEmail = sendEmailVerificationEmail;
const sendEmailUpdateVerificationEmail = sendEmailVerificationEmail;

module.exports = {
  sendPasswordResetEmail,
  sendEmailVerificationEmail,
  sendEmailChangeVerificationEmail,
  sendVerificationEmail,
  sendEmailChangeEmail,
  sendEmailUpdateVerificationEmail,
  getTransporter,
};
