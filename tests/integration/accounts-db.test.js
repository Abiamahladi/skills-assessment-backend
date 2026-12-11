const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test(
  'PostgreSQL account lifecycle and security',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const request = require('supertest');
    const bcrypt = require('bcrypt');
    const jwt = require('jsonwebtoken');
    const app = require('../../src/app');
    const db = require('../../src/config/database');
    const auth = require('../../src/config/auth');

    const email = `test-${crypto.randomUUID()}@example.com`;
    const password = 'SecureTestPassword2026!';
    const base = '/api/v1/accounts';

    try {
      const registration = await request(app).post(`${base}/register`).send({
        full_name: 'Integration Candidate',
        email,
        password,
      });

      assert.equal(registration.status, 201);
      assert.equal(registration.body.data.role, 'candidate');
      assert.equal(registration.body.data.password_hash, undefined);

      const userId = registration.body.data.id;

      const stored = await db('users').where({ id: userId }).first();

      assert.equal(await bcrypt.compare(password, stored.password_hash), true);

      const duplicate = await request(app).post(`${base}/register`).send({
        full_name: 'Duplicate Candidate',
        email,
        password,
      });

      assert.equal(duplicate.status, 409);

      const escalation = await request(app).post(`${base}/register`).send({
        full_name: 'Unauthorized Admin',
        email,
        password,
        role: 'admin',
      });

      assert.equal(escalation.status, 400);

      const login = await request(app)
        .post(`${base}/login`)
        .send({ email, password });

      assert.equal(login.status, 200);

      const token = login.body.data.access_token;
      assert.equal(typeof token, 'string');

      const profile = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${token}`);

      assert.equal(profile.status, 200);
      assert.equal(profile.body.data.id, userId);
      assert.equal(profile.body.data.password_hash, undefined);

      const anonymous = await request(app).get(`${base}/profile`);

      assert.equal(anonymous.status, 401);

      const forged = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${token}invalid`);

      assert.equal(forged.status, 401);

      const expiredToken = jwt.sign({}, auth.secret, {
        subject: userId,
        algorithm: auth.algorithm,
        issuer: auth.issuer,
        audience: auth.audience,
        expiresIn: -1,
      });

      const expired = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${expiredToken}`);

      assert.equal(expired.status, 401);

      const wrongPassword = await request(app)
        .post(`${base}/login`)
        .send({ email, password: 'IncorrectPassword!' });

      assert.equal(wrongPassword.status, 401);

      await db('users').where({ id: userId }).update({ is_active: false });

      const inactive = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${token}`);

      assert.equal(inactive.status, 401);
    } finally {
      try {
        await db('users').where({ email }).del();
      } finally {
        await db.destroy();
      }
    }
  }
);
