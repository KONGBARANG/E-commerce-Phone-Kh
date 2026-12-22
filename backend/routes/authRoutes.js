const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  getMe,
  login,
  logout,
  register,
  requestPasswordReset,
  resetPassword,
  sendEmailOtp,
  updateProfile,
  verifyEmailOtp,
  verifyPasswordResetOtp,
} = require('../controllers/authController');
const { requireAuth } = require('../utils/auth');
const validateObjectBody = require('../middleware/validateObjectBody');

const router = express.Router();
const emailOtpRequestLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many verification requests. Please try again later.' },
});
const emailOtpVerifyLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many verification attempts. Please try again later.' },
});
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { message: 'Too many login attempts. Please try again later.' },
});

router.post('/email-otp', emailOtpRequestLimit, validateObjectBody, sendEmailOtp);
router.post('/email-otp/verify', emailOtpVerifyLimit, validateObjectBody, verifyEmailOtp);
router.post('/password-reset/request', emailOtpRequestLimit, validateObjectBody, requestPasswordReset);
router.post('/password-reset/verify', emailOtpVerifyLimit, validateObjectBody, verifyPasswordResetOtp);
router.post('/password-reset/confirm', emailOtpVerifyLimit, validateObjectBody, resetPassword);
router.post('/register', validateObjectBody, register);
router.post('/login', loginLimit, validateObjectBody, login);
router.get('/me', requireAuth, getMe);
router.patch('/profile', requireAuth, validateObjectBody, updateProfile);
router.post('/logout', requireAuth, logout);

module.exports = router;
