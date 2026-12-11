const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

const repository = require('./accounts.repository');
const auth = require('../../config/auth');
const AppError = require('../../utils/AppError');

const dummyHash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 12);

async function register(data) {
  const passwordHash = await bcrypt.hash(data.password, 12);

  try {
    return await repository.createUser({
      full_name: data.full_name,
      email: data.email,
      password_hash: passwordHash,
      role: 'candidate',
      is_active: true,
    });
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError(
        'Email is already registered',
        409,
        'EMAIL_ALREADY_REGISTERED'
      );
    }
    throw error;
  }
}

async function login(data) {
  const user = await repository.findByEmail(data.email);

  const validLength = Buffer.byteLength(data.password, 'utf8') <= 72;

  const validPassword = await bcrypt.compare(
    validLength ? data.password : 'invalid-password',
    user ? user.password_hash : dummyHash
  );

  if (!user || !validLength || !validPassword || !user.is_active) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const updated = await repository.updateLastLogin(user.id);

  if (!updated) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const accessToken = jwt.sign({}, auth.secret, {
    subject: user.id,
    algorithm: auth.algorithm,
    expiresIn: auth.expiresIn,
    issuer: auth.issuer,
    audience: auth.audience,
    jwtid: crypto.randomUUID(),
  });

  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: auth.expiresIn,
    user: await repository.findById(user.id),
  };
}

module.exports = { register, login };
