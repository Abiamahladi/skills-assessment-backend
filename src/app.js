const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const pinoHttp = require('pino-http');

const config = require('./config/env');
const logger = require('./config/logger');
const apiRoutes = require('./routes');

const app = express();

app.disable('x-powered-by');

// HTTP request logging
app.use(pinoHttp({ logger }));

// Security headers
app.use(helmet());

// Cross-origin access control
app.use(cors({
  origin(origin, callback) {
    if (!origin || config.cors.origins.includes(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },
}));

// Request body parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({
  extended: false,
  limit: '1mb',
}));

// Root endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Skills Assessment Platform Backend',
  });
});

// Versioned API routes
app.use('/api/v1', apiRoutes);

// Temporary 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Temporary error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  req.log.error({ err }, 'Request failed');

  const status =
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status <= 599
      ? err.status
      : 500;

  return res.status(status).json({
    success: false,
    message: status >= 500
      ? 'Internal server error'
      : 'Invalid request',
  });
});

module.exports = app;
