const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const httpError = require('../utils/httpError');

function signToken(user) {
  return jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email });

async function register({ name, email, password }) {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) throw httpError(400, 'Email already registered');
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash });
  return { token: signToken(user), user: publicUser(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase() });
  // Same message for unknown email and wrong password: don't reveal which accounts exist.
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw httpError(401, 'Invalid email or password');
  return { token: signToken(user), user: publicUser(user) };
}

async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) throw httpError(401, 'User no longer exists');
  return publicUser(user);
}

module.exports = { register, login, getMe };
