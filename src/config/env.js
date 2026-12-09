const dotenv = require('dotenv');
const Joi = require('joi');

dotenv.config({ quiet: true });

const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),

  PORT: Joi.number().integer().min(1).max(65535).default(5000),

  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),

  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().integer().min(1).max(65535).default(5432),
  DB_NAME: Joi.string().required(),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().min(12).required(),
  DB_SSL: Joi.boolean().default(false),

  SUPABASE_URL: Joi.string().uri({ scheme: ['https'] })
    .allow('').default(''),

  SUPABASE_SERVICE_ROLE_KEY: Joi.string()
    .allow('').default(''),

  SUPABASE_STORAGE_BUCKET: Joi.string()
    .default('submissions'),

  CORS_ORIGINS: Joi.string()
    .default('http://localhost:3000'),

  RATE_LIMIT_WINDOW_MS: Joi.number()
    .integer().positive().default(900000),

  RATE_LIMIT_MAX: Joi.number()
    .integer().positive().default(100),
}).unknown(true);

const { value, error } = envSchema.validate(process.env, {
  abortEarly: false,
  convert: true,
});

if (error) {
  const messages = error.details
    .map((detail) => detail.message)
    .join('; ');

  throw new Error(`Environment validation failed: ${messages}`);
}

if (
  value.NODE_ENV === 'production' &&
  (!value.SUPABASE_URL || !value.SUPABASE_SERVICE_ROLE_KEY)
) {
  throw new Error(
    'Supabase credentials are required in production'
  );
}

module.exports = Object.freeze({
  nodeEnv: value.NODE_ENV,
  port: value.PORT,
  logLevel: value.LOG_LEVEL,

  database: Object.freeze({
    host: value.DB_HOST,
    port: value.DB_PORT,
    name: value.DB_NAME,
    user: value.DB_USER,
    password: value.DB_PASSWORD,
    ssl: value.DB_SSL,
  }),

  storage: Object.freeze({
    url: value.SUPABASE_URL,
    serviceRoleKey: value.SUPABASE_SERVICE_ROLE_KEY,
    bucket: value.SUPABASE_STORAGE_BUCKET,
  }),

  cors: Object.freeze({
    origins: Object.freeze(
      value.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    ),
  }),

  rateLimit: Object.freeze({
    windowMs: value.RATE_LIMIT_WINDOW_MS,
    max: value.RATE_LIMIT_MAX,
  }),
});
