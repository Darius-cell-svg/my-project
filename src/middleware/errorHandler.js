class AppError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const notFound = (req, res, next) => {
  next(new AppError(404, `Route ${req.method} ${req.originalUrl} not found`));
};

const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message || 'Internal Server Error';
  let details = err.details || null;

  if (err.code === 'P2002') {
    status = 409;
    message = 'Unique constraint violation';
    details = err.meta;
  }
  if (err.code === 'P2025') {
    status = 404;
    message = 'Record not found';
  }
  if (err.name === 'ZodError') {
    status = 422;
    message = 'Validation failed';
    details = err.issues;
  }

  if (status >= 500) {
    console.error('[ERROR]', err);
  }

  res.status(status).json({
    success: false,
    error: {
      status,
      message,
      ...(details ? { details } : {}),
    },
    timestamp: new Date().toISOString(),
  });
};

module.exports = { AppError, errorHandler, notFound };