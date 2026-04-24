const nodemailer = require('nodemailer');
const crypto = require('crypto');

const port = process.env.PORT || 3000;
const appUrl = process.env.APP_URL || process.env.BASE_URL || `http://localhost:${port}`;
const smtpHost = process.env.SMTP_HOST;
const smtpPort = process.env.SMTP_PORT || 587;
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;

let transporter = null;
if (smtpHost && smtpUser && smtpPass) {
  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: parseInt(smtpPort, 10),
    secure: smtpPort === '465',
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });
}

function generateRandomToken() {
  return crypto.randomBytes(20).toString('hex');
}

function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function sendVerificationEmail(email, token, otp) {
  const link = `${appUrl}/api/verify-email?token=${token}`;
  const subject = 'Verify your voting account email';
  const text = `Please confirm your email address for the voting system by clicking the link below:\n\n${link}\n\nYour verification code is: ${otp}`;
  const html = `<p>Please confirm your email address for the voting system by clicking the link below:</p><p><a href="${link}">${link}</a></p><p>Your email verification code is: <strong>${otp}</strong></p>`;
  const result = { sent: false, link, otp, email };

  if (transporter) {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'no-reply@voting.gov',
      to: email,
      subject,
      text,
      html,
    });
    result.sent = true;
  } else {
    console.log('Verification email not sent; SMTP not configured.');
    console.log(`Email confirmation link for ${email}: ${link}`);
    console.log(`Email verification OTP for ${email}: ${otp}`);
  }

  return result;
}

async function sendSmsOtp(phone, otp) {
  const result = { sent: false, otp, phone };
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM) {
    try {
      const Twilio = require('twilio');
      const client = Twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
      await client.messages.create({
        body: `Your voting verification code is ${otp}`,
        from: process.env.TWILIO_FROM,
        to: phone,
      });
      result.sent = true;
      return result;
    } catch (error) {
      console.warn('Twilio configured but package not installed or failed to send SMS:', error.message);
    }
  }
  console.log('SMS not sent; Twilio not configured or unavailable.');
  console.log(`SMS OTP for ${phone}: ${otp}`);
  return result;
}

module.exports = {
  generateRandomToken,
  generateOtp,
  sendVerificationEmail,
  sendSmsOtp,
};
