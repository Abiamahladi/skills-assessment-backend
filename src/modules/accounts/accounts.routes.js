const express = require('express');

const controller = require('./accounts.controller');
const schemas = require('./accounts.validation');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const authRateLimiter = require('../../middleware/authRateLimiter');

const router = express.Router();

router.post(
  '/register',
  authRateLimiter,
  validate(schemas.registerSchema),
  controller.register
);

router.post(
  '/login',
  authRateLimiter,
  validate(schemas.loginSchema),
  controller.login
);

router.get('/profile', authenticate, controller.profile);

module.exports = router;
