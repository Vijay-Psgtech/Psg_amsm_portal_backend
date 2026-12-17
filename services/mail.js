import nodemailer from 'nodemailer';

export async function sendMentorDecisionEmail({ email, name, decision }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, MAIL_FROM } = process.env;
  if (!SMTP_HOST || !MAIL_FROM) {
    throw new Error('Email delivery is not configured. Set SMTP_HOST and MAIL_FROM.');
  }
  if (Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)) {
    throw new Error('Configure both SMTP_USER and SMTP_PASSWORD, or leave both empty.');
  }

  const port = Number(SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid port number.');
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: SMTP_SECURE === 'true',
    ...(SMTP_USER ? { auth: { user: SMTP_USER, pass: SMTP_PASSWORD } } : {}),
  });
  const text = decision === 'approved'
    ? 'Dear ' + name + ',\n\nThank you for accepting our invitation to be a mentor to the students of your almamatar. Your have successfully registered in the webportal. Student mentees will contact you through the portal.'
    : 'Dear ' + name + ',\n\nThank you for your interest to be a mentor to the students of your almamatar. We will contact you in due course regarding the same.';
  await transporter.sendMail({
    from: MAIL_FROM,
    to: email,
    subject: decision === 'approved'
      ? 'Your PSG Tech Mentorship profile is approved'
      : 'Update on your PSG Tech Mentorship profile',
    text,
  });
}
