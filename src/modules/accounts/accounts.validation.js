const Joi = require('joi');

const password = Joi.string()
  .min(12)
  .max(72)
  .custom((value, helpers) => {
    if (Buffer.byteLength(value, 'utf8') > 72) {
      return helpers.error('string.max', { limit: 72 });
    }
    return value;
  });

const registerSchema = Joi.object({
  full_name: Joi.string().trim().min(2).max(150).required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: password.required(),
}).required();

const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().max(72).required(),
}).required();

module.exports = { registerSchema, loginSchema };
