const { AppError } = require('./errorHandler');

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError(401, 'Unauthenticated'));
  }
  if (!roles.includes(req.user.role)) {
    return next(new AppError(403, 'Forbidden: insufficient role'));
  }
  next();
};

const requireOwner = (getResource, ownerField = 'ownerId') => async (req, res, next) => {
  try {
    const resource = await getResource(req);
    if (!resource) {
      return next(new AppError(404, 'Resource not found'));
    }
    if (resource[ownerField] !== req.user.id && req.user.role !== 'ADMIN') {
      return next(new AppError(403, 'Forbidden: not the owner'));
    }
    req.resource = resource;
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { requireRole, requireOwner };