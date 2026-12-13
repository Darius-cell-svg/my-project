const { AppError } = require('./errorHandler');

const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      path: i.path.join('.') || source,
      message: i.message,
    }));
    return next(new AppError(422, 'Validation failed', details));
  }
  req[source] = result.data;
  next();
};

module.exports = { validate };