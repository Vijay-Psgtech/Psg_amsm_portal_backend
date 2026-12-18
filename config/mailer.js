import nodemailer from "nodemailer";

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

function createTransporter() {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASS,
    MAIL_FROM,
    EMAIL_USER,
    EMAIL_PASS,
  } = process.env;
  const smtpUser = SMTP_USER || EMAIL_USER;
  const smtpPass = SMTP_PASS || EMAIL_PASS;
  const host = SMTP_HOST || (EMAIL_USER && EMAIL_PASS ? "smtp.gmail.com" : "");
  const port = Number(SMTP_PORT || (host === "smtp.gmail.com" ? 465 : 587));
  const secure =
    SMTP_SECURE === undefined
      ? port === 465
      : SMTP_SECURE.toLowerCase() === "true";
  if (
    !host ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !smtpUser ||
    !smtpPass
  ) {
    throw new Error(
      "Configure SMTP_HOST, SMTP_USER, SMTP_PASS, and a valid SMTP_PORT to send email.",
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user: smtpUser, pass: smtpPass },
  });
  return { transporter, from: MAIL_FROM || smtpUser };
}

export async function sendPasswordResetEmail({ to, name, otp }) {
  const { transporter, from } = createTransporter();
  const safeName = escapeHtml(name || "there");

  await transporter.sendMail({
    from,
    to,
    subject: "Your PSG Tech Mentorship password reset code",
    text: `Hello ${name || "there"},\n\nYour password reset code is ${otp}. It expires in 5 minutes. If you did not request this, you can ignore this email.`,
    html: `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#1b2a4a">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;background:#f4f6fa">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
          <tr><td style="padding:24px 32px;background:#1b2a4a;color:#fff;font-size:18px;font-weight:bold">PSG Tech Mentorship</td></tr>
          <tr><td style="padding:32px">
            <h1 style="margin:0 0 16px;font-size:24px">Reset your password</h1>
            <p style="margin:0 0 20px;line-height:1.6">Hello ${safeName}, use this one-time code to verify your password reset request:</p>
            <p style="margin:0 0 20px;padding:16px;text-align:center;background:#f4f6fa;border-radius:10px;font-size:32px;font-weight:bold;letter-spacing:8px">${otp}</p>
            <p style="margin:0 0 12px;line-height:1.6">This code expires in <strong>5 minutes</strong>. You can request another code after 60 seconds.</p>
            <p style="margin:0;color:#58657a;line-height:1.6">If you did not request a password reset, ignore this email. Your password will not change.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
  });
}

export async function sendMentorReviewEmail({ to, name, status, message = "" }) {
  const { transporter, from } = createTransporter();
  const approved = status === "approved";
  const subject = approved
    ? "Your PSG Tech Mentorship profile is approved"
    : "Update on your PSG Tech Mentorship profile";
  const statusText = approved ? "Approved" : "On Hold";
  const text = approved
    ? `Dear ${name},\n\nThank you for accepting our invitation to be a mentor to the students of your almamatar. Your have successfully registered in the webportal. Student mentees will contact you through the portal.`
    : `Dear ${name},\n\nThank you for your interest to be a mentor to the students of your almamatar. We will contact you in due course regarding the same.`;
  const messageHtml = approved
    ? "<p style=\"margin:0 0 20px;line-height:1.6\">Dear " + name + ",</p><p style=\"margin:0;line-height:1.6\">Thank you for accepting our invitation to be a mentor to the students of your almamatar. Your have successfully registered in the webportal. Student mentees will contact you through the portal.<br/>You can sign in to the portal at <a href=\"https://amsm.psgtech.ac.in/login\">here</a>.</p>"
    : "<p style=\"margin:0 0 20px;line-height:1.6\">Dear " + name + ",</p><p style=\"margin:0;line-height:1.6\">Thank you for your interest to be a mentor to the students of your almamatar. We will contact you in due course regarding the same.</p>";

  await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html: `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#1b2a4a">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;background:#f4f6fa">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
          <tr><td style="padding:24px 32px;background:#1b2a4a;color:#fff;font-size:18px;font-weight:bold">PSG Tech Mentorship</td></tr>
          <tr><td style="padding:32px">
            <h1 style="margin:0 0 16px;font-size:24px">Mentor profile ${statusText}</h1>
            ${messageHtml}
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
  });
}
