const service = require('./accounts.service');
const { successResponse } = require('../../utils/apiResponse');

async function register(req, res) {
  const user = await service.register(req.validated.body);

  return successResponse(res, {
    statusCode: 201,
    message: 'Account created successfully',
    data: user,
  });
}

async function login(req, res) {
  const result = await service.login(req.validated.body);

  res.set('Cache-Control', 'no-store');

  return successResponse(res, {
    message: 'Login successful',
    data: result,
  });
}

function profile(req, res) {
  res.set('Cache-Control', 'no-store');

  return successResponse(res, {
    message: 'Profile retrieved successfully',
    data: req.user,
  });
}

module.exports = { register, login, profile };
