const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailKey: { type: String, lowercase: true, trim: true, select: false },
    phone: { type: String, default: '', trim: true },
    profileImage: { type: String, default: '', maxlength: 1400000 },
    welcomeCouponCode: { type: String, default: '', maxlength: 40 },
    passwordHash: { type: String, required: true, select: false },
    passwordSalt: { type: String, required: true, select: false },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    sessions: { type: [sessionSchema], select: false, default: [] },
  },
  { timestamps: true }
);

userSchema.index({ emailKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('User', userSchema);
