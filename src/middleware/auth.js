const { verifyAccess } = require('../utils/jwt');
const { AppError } = require('./errorHandler');

module.exports = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError(401, 'Missing or invalid Authorization header'));
  }
  try {
    const payload = verifyAccess(header.slice(7));
    req.user = {
      id: payload.sub,
      role: payload.role,
      email: payload.email,
    };
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired token'));
  }
};