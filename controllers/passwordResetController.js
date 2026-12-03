import { createHash, randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { sendPasswordResetEmail } from '../config/mailer.js';

const OTP_LIFETIME_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RESET_TOKEN_LIFETIME_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const GENERIC_REQUEST_MESSAGE = 'If an account matches that email, a verification code has been sent.';
const INVALID_OTP_MESSAGE = 'The verification code is invalid or expired. Request a new code and try again.';
const INVALID_RESET_MESSAGE = 'This password reset authorization is invalid or expired. Start again.';
const isValidEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const hashResetToken = (token) => createHash('sha256').update(token).digest('hex');
const clearResetState = {
  passwordResetOtpHash: null,
  passwordResetOtpExpiresAt: null,
  passwordResetOtpAttempts: 0,
  passwordResetTokenHash: null,
  passwordResetTokenExpiresAt: null,
};

export async function requestPasswordReset(req, res, next) {
  try {
    const rawEmail = req.body?.email;
    if (typeof rawEmail !== 'string') {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }

    const email = rawEmail.trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }

    const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const otpHash = await bcrypt.hash(otp, 12);
    const now = new Date();
    const user = await User.findOneAndUpdate(
      {
        email,
        $or: [
          { passwordResetResendAvailableAt: { $exists: false } },
          { passwordResetResendAvailableAt: null },
          { passwordResetResendAvailableAt: { $lte: now } },
        ],
      },
      {
        $set: {
          passwordResetOtpHash: otpHash,
          passwordResetOtpExpiresAt: new Date(now.getTime() + OTP_LIFETIME_MS),
          passwordResetOtpAttempts: 0,
          passwordResetResendAvailableAt: new Date(now.getTime() + RESEND_COOLDOWN_MS),
          passwordResetTokenHash: null,
          passwordResetTokenExpiresAt: null,
        },
      },
      { new: true }
    ).select('name email');

    if (user) {
      void sendPasswordResetEmail({ to: user.email, name: user.name, otp }).catch((error) => {
        console.error('Password reset email delivery failed:', error.message);
      });
    }

    return res.status(202).json({ message: GENERIC_REQUEST_MESSAGE });
  } catch (error) {
    return next(error);
  }
}

export async function verifyPasswordResetOtp(req, res, next) {
  try {
    const rawEmail = req.body?.email;
    const { otp } = req.body || {};
    if (typeof rawEmail !== 'string' || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: INVALID_OTP_MESSAGE });
    }

    const email = rawEmail.trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: INVALID_OTP_MESSAGE });
    }

    const now = new Date();
    const user = await User.findOne({ email }).select('+passwordResetOtpHash +passwordResetOtpAttempts');
    if (
      !user ||
      !user.passwordResetOtpHash ||
      !user.passwordResetOtpExpiresAt ||
      user.passwordResetOtpExpiresAt <= now ||
      user.passwordResetOtpAttempts >= MAX_OTP_ATTEMPTS
    ) {
      return res.status(400).json({ message: INVALID_OTP_MESSAGE });
    }

    const matches = await bcrypt.compare(otp, user.passwordResetOtpHash);
    if (!matches) {
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: user._id,
          passwordResetOtpHash: user.passwordResetOtpHash,
          passwordResetOtpExpiresAt: { $gt: now },
          passwordResetOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
        },
        { $inc: { passwordResetOtpAttempts: 1 } },
        { new: true }
      ).select('+passwordResetOtpAttempts');

      if (updatedUser?.passwordResetOtpAttempts >= MAX_OTP_ATTEMPTS) {
        await User.updateOne(
          { _id: user._id, passwordResetOtpHash: user.passwordResetOtpHash },
          { $set: { passwordResetOtpHash: null, passwordResetOtpExpiresAt: null } }
        );
      }
      return res.status(400).json({ message: INVALID_OTP_MESSAGE });
    }

    const resetToken = randomBytes(32).toString('hex');
    const authorizedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        passwordResetOtpHash: user.passwordResetOtpHash,
        passwordResetOtpExpiresAt: { $gt: now },
        passwordResetOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      {
        $set: {
          passwordResetOtpHash: null,
          passwordResetOtpExpiresAt: null,
          passwordResetOtpAttempts: 0,
          passwordResetTokenHash: hashResetToken(resetToken),
          passwordResetTokenExpiresAt: new Date(now.getTime() + RESET_TOKEN_LIFETIME_MS),
        },
      },
      { new: true }
    ).select('_id');

    if (!authorizedUser) {
      return res.status(400).json({ message: INVALID_OTP_MESSAGE });
    }

    return res.json({ resetToken, expiresInSeconds: RESET_TOKEN_LIFETIME_MS / 1000 });
  } catch (error) {
    return next(error);
  }
}

export async function completePasswordReset(req, res, next) {
  try {
    const { resetToken, password, confirmPassword } = req.body || {};
    if (typeof resetToken !== 'string' || !/^[a-f\d]{64}$/i.test(resetToken)) {
      return res.status(400).json({ message: INVALID_RESET_MESSAGE });
    }
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({ message: 'Password must be at least 8 characters and no more than 72 bytes.' });
    }
    if (typeof confirmPassword !== 'string' || password !== confirmPassword) {
      return res.status(400).json({ message: 'The passwords do not match.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();
    const user = await User.findOneAndUpdate(
      {
        passwordResetTokenHash: hashResetToken(resetToken),
        passwordResetTokenExpiresAt: { $gt: now },
      },
      {
        $set: {
          passwordHash,
          ...clearResetState,
          passwordResetResendAvailableAt: null,
        },
      },
      { new: true }
    ).select('_id');

    if (!user) {
      return res.status(400).json({ message: INVALID_RESET_MESSAGE });
    }

    return res.json({ message: 'Your password has been reset. Sign in with your new password.' });
  } catch (error) {
    return next(error);
  }
}
