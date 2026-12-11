const crypto = require('crypto');
const nodemailer = require('nodemailer');
const User = require('../models/userModel');
const Coupon = require('../models/couponModel');
const EmailVerification = require('../models/emailVerificationModel');
const PasswordReset = require('../models/passwordResetModel');
const { createPassword, createSession, hashToken, verifyPassword } = require('../utils/auth');
const { isGmailAddress, normalizeAccountEmail } = require('../utils/email');
const { hasGmailApiSettings, isGmailApiConfigured, sendGmailApiEmail } = require('../utils/gmailApi');

const maxProfileImageBytes = 1024 * 1024;
const profileImagePattern = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const otpLifetimeMs = 10 * 60 * 1000;
const otpResendDelayMs = 60 * 1000;
const hashOtp = (email, code) =>
  crypto.createHmac('sha256', process.env.OTP_HASH_SECRET || process.env.SMTP_APP_PASSWORD || process.env.GMAIL_OAUTH_REFRESH_TOKEN)
    .update(`${email}:${code}`)
    .digest('hex');
const isSmtpConfigured = () => Boolean(process.env.SMTP_USER && process.env.SMTP_APP_PASSWORD);
const isEmailConfigured = () =>
  hasGmailApiSettings() ? isGmailApiConfigured() : isSmtpConfigured();

const sendOtpEmail = async (email, code, subject, purpose) => {
  const text = `Your PHONE KH ${purpose} code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`;
  if (hasGmailApiSettings()) {
    await sendGmailApiEmail({ email, subject, text });
    return;
  }

  const port = Number(process.env.SMTP_PORT || 465);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_APP_PASSWORD },
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject,
    text,
  });
};

const publicUser = async (user) => {
  const welcomeCoupon = user.welcomeCouponCode
    ? await Coupon.findOne({
      code: user.welcomeCouponCode,
      owner: user._id,
      active: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    }).select('maxUses usedCount').lean()
    : null;
  const welcomeCouponAvailable = welcomeCoupon
    && (welcomeCoupon.maxUses == null || welcomeCoupon.usedCount < welcomeCoupon.maxUses);

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    profileImage: user.profileImage || '',
    welcomeCouponCode: welcomeCouponAvailable ? user.welcomeCouponCode : '',
  };
};

const register = async (req, res) => {
  const { name, email, phone = '', password, verificationToken } = req.body;
  if (typeof name !== 'string' || !name.trim() || !isGmailAddress(email)) {
    return res.status(400).json({ message: 'Enter a valid Gmail address and name.' });
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return res.status(400).json({ message: 'Password must be between 6 and 128 characters.' });
  }
  if (typeof verificationToken !== 'string' || !verificationToken) {
    return res.status(400).json({ message: 'Verify your Gmail address before creating an account.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const emailKey = normalizeAccountEmail(email);
  const verification = await EmailVerification.findOne({
    email: emailKey,
    verificationTokenHash: hashToken(verificationToken),
    verifiedAt: { $ne: null },
    expiresAt: { $gt: new Date() },
  });
  if (!verification) {
    return res.status(400).json({ message: 'Gmail verification is invalid or has expired. Request a new code.' });
  }
  const credentials = await createPassword(password);
  let user;
  try {
    const couponCode = `WELCOME-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      emailKey,
      phone: String(phone).trim(),
      passwordHash: credentials.hash,
      passwordSalt: credentials.salt,
      welcomeCouponCode: couponCode,
    });
    await Coupon.create({
      code: couponCode,
      discountAmount: 50,
      minimumSubtotal: 500,
      owner: user._id,
      maxUses: 2,
      active: true,
    });
    const token = await createSession(user);
    const responseUser = await publicUser(user);
    await EmailVerification.deleteOne({ _id: verification._id });
    res.status(201).json({ token, user: responseUser });
  } catch (error) {
    if (user) {
      await Promise.all([
        Coupon.deleteOne({ owner: user._id }),
        User.deleteOne({ _id: user._id }),
      ]);
    }
    if (error.code === 11000) return res.status(409).json({ message: 'An account with this email already exists.' });
    throw error;
  }
};

const sendEmailOtp = async (req, res) => {
  const { email } = req.body;
  if (!isGmailAddress(email)) {
    return res.status(400).json({ message: 'Enter a valid Gmail address.' });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Email verification is not configured. Please contact the store administrator.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const emailKey = normalizeAccountEmail(email);
  if (await User.exists({ emailKey })) {
    return res.status(409).json({ message: 'An account with this email already exists.' });
  }

  const now = new Date();
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const otpHash = hashOtp(emailKey, code);
  let verification;
  try {
    verification = await EmailVerification.findOneAndUpdate(
      {
        email: emailKey,
        $or: [{ sentAt: { $lte: new Date(now.getTime() - otpResendDelayMs) } }, { sentAt: { $exists: false } }],
      },
      {
        $set: {
          email: emailKey,
          otpHash,
          attempts: 0,
          sentAt: now,
          expiresAt: new Date(now.getTime() + otpLifetimeMs),
          verificationTokenHash: '',
          verifiedAt: null,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code === 11000) {
      return res.status(429).json({ message: 'Please wait one minute before requesting another verification code.' });
    }
    throw error;
  }

  try {
    await sendOtpEmail(normalizedEmail, code, 'PHONE KH Gmail verification code', 'Gmail verification');
  } catch (error) {
    await EmailVerification.deleteOne({ _id: verification._id, otpHash });
    console.error('Unable to send Gmail verification code:', error);
    return res.status(503).json({ message: 'Unable to send the verification email. Check your Gmail address or try again later.' });
  }

  res.json({ message: 'A verification code has been sent to your Gmail address.' });
};

const verifyEmailOtp = async (req, res) => {
  const { email, code } = req.body;
  if (!isGmailAddress(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ message: 'Enter a valid Gmail address and the 6-digit code.' });
  }
  const emailKey = normalizeAccountEmail(email);
  const verification = await EmailVerification.findOneAndUpdate(
    { email: emailKey, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } },
    { $inc: { attempts: 1 } },
    { new: true }
  );
  if (!verification || verification.otpHash !== hashOtp(emailKey, code)) {
    return res.status(400).json({ message: 'The verification code is incorrect or expired. Request a new code.' });
  }

  const verificationToken = crypto.randomBytes(32).toString('hex');
  const verifiedAt = new Date();
  const claimedVerification = await EmailVerification.findOneAndUpdate(
    {
      _id: verification._id,
      otpHash: verification.otpHash,
      verifiedAt: null,
      expiresAt: { $gt: verifiedAt },
    },
    {
      $set: {
        verificationTokenHash: hashToken(verificationToken),
        verifiedAt,
        otpHash: '',
      },
    },
    { new: true }
  );
  if (!claimedVerification) {
    return res.status(400).json({ message: 'The verification code is incorrect or expired. Request a new code.' });
  }
  res.json({ verificationToken });
};

const requestPasswordReset = async (req, res) => {
  const { email } = req.body;
  if (!isGmailAddress(email)) {
    return res.status(400).json({ message: 'Enter a valid Gmail address.' });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Email verification is not configured. Please contact the store administrator.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const emailKey = normalizeAccountEmail(email);
  const message = 'If an account exists for this Gmail address, a password reset code has been sent.';
  if (!await User.exists({ emailKey })) return res.json({ message });

  const now = new Date();
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const otpHash = hashOtp(emailKey, code);
  let reset;
  try {
    reset = await PasswordReset.findOneAndUpdate(
      {
        email: emailKey,
        $or: [{ sentAt: { $lte: new Date(now.getTime() - otpResendDelayMs) } }, { sentAt: { $exists: false } }],
      },
      {
        $set: {
          email: emailKey,
          otpHash,
          attempts: 0,
          sentAt: now,
          expiresAt: new Date(now.getTime() + otpLifetimeMs),
          resetTokenHash: '',
          verifiedAt: null,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code === 11000) return res.json({ message });
    throw error;
  }

  try {
    await sendOtpEmail(normalizedEmail, code, 'PHONE KH password reset code', 'password reset');
  } catch (error) {
    await PasswordReset.deleteOne({ _id: reset._id, otpHash });
    console.error('Unable to send password reset code:', error);
    return res.status(503).json({ message: 'Unable to send the reset email. Please try again later.' });
  }
  res.json({ message });
};

const verifyPasswordResetOtp = async (req, res) => {
  const { email, code } = req.body;
  if (!isGmailAddress(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ message: 'Enter a valid Gmail address and the 6-digit code.' });
  }
  const emailKey = normalizeAccountEmail(email);
  const reset = await PasswordReset.findOneAndUpdate(
    { email: emailKey, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } },
    { $inc: { attempts: 1 } },
    { new: true }
  );
  if (!reset || reset.otpHash !== hashOtp(emailKey, code)) {
    return res.status(400).json({ message: 'The reset code is incorrect or expired. Request a new code.' });
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  const verifiedAt = new Date();
  const claimedReset = await PasswordReset.findOneAndUpdate(
    { _id: reset._id, otpHash: reset.otpHash, verifiedAt: null, expiresAt: { $gt: verifiedAt } },
    {
      $set: {
        resetTokenHash: hashToken(resetToken),
        verifiedAt,
        otpHash: '',
      },
    },
    { new: true }
  );
  if (!claimedReset) {
    return res.status(400).json({ message: 'The reset code is incorrect or expired. Request a new code.' });
  }
  res.json({ resetToken });
};

const resetPassword = async (req, res) => {
  const { email, resetToken, newPassword } = req.body;
  if (!isGmailAddress(email) || typeof resetToken !== 'string' || !resetToken) {
    return res.status(400).json({ message: 'Verify the Gmail address before resetting the password.' });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ message: 'Password must be between 6 and 128 characters.' });
  }
  const emailKey = normalizeAccountEmail(email);
  const now = new Date();
  const reset = await PasswordReset.findOneAndUpdate(
    {
      email: emailKey,
      resetTokenHash: hashToken(resetToken),
      verifiedAt: { $ne: null },
      expiresAt: { $gt: now },
    },
    { $set: { resetTokenHash: '' } },
    { new: true }
  );
  if (!reset) {
    return res.status(400).json({ message: 'Password reset verification is invalid or expired. Request a new code.' });
  }

  const user = await User.findOne({ emailKey }).select('+sessions');
  if (!user) {
    return res.status(400).json({ message: 'Password reset verification is invalid or expired. Request a new code.' });
  }
  const credentials = await createPassword(newPassword);
  user.passwordHash = credentials.hash;
  user.passwordSalt = credentials.salt;
  user.sessions = [];
  await user.save();
  await PasswordReset.deleteOne({ _id: reset._id });
  res.json({ message: 'Password reset successfully. Sign in with your new password.' });
};

const login = async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ message: 'Email and password are required.' });
  }
  const user = await User.findOne({ emailKey: normalizeAccountEmail(email) })
    .select('+passwordHash +passwordSalt +sessions');
  if (!user || !(await verifyPassword(password, user.passwordSalt, user.passwordHash))) {
    return res.status(401).json({ message: 'Email or password is incorrect.' });
  }
  const token = await createSession(user);
  res.json({ token, user: await publicUser(user) });
};

const getMe = async (req, res) => {
  res.json({ user: await publicUser(req.user) });
};

const updateProfile = async (req, res) => {
  const { profileImage } = req.body;
  if (typeof profileImage !== 'string') {
    return res.status(400).json({ message: 'A profile image value is required.' });
  }
  if (profileImage) {
    const match = profileImagePattern.exec(profileImage);
    if (!match || Buffer.from(match[2], 'base64').length > maxProfileImageBytes) {
      return res.status(400).json({ message: 'Upload a JPEG, PNG, or WebP profile image no larger than 1 MB.' });
    }
  }
  req.user.profileImage = profileImage;
  await req.user.save();
  res.json({ user: await publicUser(req.user) });
};

const logout = async (req, res) => {
  req.user.sessions = req.user.sessions.filter((session) => session.tokenHash !== req.sessionTokenHash);
  await req.user.save();
  res.json({ message: 'Signed out.' });
};

const seedAdmin = async () => {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters long.');
  const emailKey = normalizeAccountEmail(email);
  let admin = await User.findOne({ emailKey });
  if (!admin) {
    const credentials = await createPassword(password);
    admin = await User.create({
      name: process.env.ADMIN_NAME || 'PHONE KH Admin',
      email,
      emailKey,
      passwordHash: credentials.hash,
      passwordSalt: credentials.salt,
      role: 'admin',
    });
    console.log(`Initial administrator created: ${email}`);
  } else if (admin.role !== 'admin') {
    throw new Error(
      `ADMIN_EMAIL ${email} already belongs to a customer. Promote that user directly in MongoDB or configure an unused ADMIN_EMAIL.`
    );
  }
};

const migrateUserEmailKeys = async () => {
  await User.init();
  const usersWithoutKeys = await User.find({ emailKey: { $exists: false } }).select('email').lean();
  if (!usersWithoutKeys.length) return;

  const existingKeys = new Set(await User.distinct('emailKey', { emailKey: { $exists: true } }));
  const updates = usersWithoutKeys.map((user) => {
    const emailKey = normalizeAccountEmail(user.email);
    if (existingKeys.has(emailKey)) {
      throw new Error('Existing accounts contain Gmail aliases for the same mailbox. Resolve those duplicate accounts before starting the API.');
    }
    existingKeys.add(emailKey);
    return {
      updateOne: {
        filter: { _id: user._id, emailKey: { $exists: false } },
        update: { $set: { emailKey } },
      },
    };
  });
  await User.bulkWrite(updates);
};

module.exports = {
  getMe,
  login,
  logout,
  migrateUserEmailKeys,
  publicUser,
  register,
  requestPasswordReset,
  resetPassword,
  seedAdmin,
  sendEmailOtp,
  updateProfile,
  verifyEmailOtp,
  verifyPasswordResetOtp,
};
