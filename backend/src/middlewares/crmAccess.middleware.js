const ApiError = require('../utils/ApiError');
const { DEFAULT_PERMISSIONS, MODULES } = require('../utils/crm');

const LEVELS = { none: 0, read: 1, write: 2 };

// Effective level for a role in a module: the head's overrides first, then the defaults
const levelFor = (incubator, role, module) => {
  if (role === 'head') return 'write';
  const custom = incubator.settings?.permissions?.[role]?.[module];
  return LEVELS[custom] !== undefined ? custom : (DEFAULT_PERMISSIONS[role]?.[module] ?? 'none');
};

const permissionsFor = (incubator, role) => Object.fromEntries(MODULES.map((m) => [m, levelFor(incubator, role, m)]));

// requireModule('schemes') = read access (GET); writes need 'write'. Runs after requireIncubator.
const requireModule = (module, need) => (req, res, next) => {
  const required = need || (['GET', 'HEAD'].includes(req.method) ? 'read' : 'write');
  const level = levelFor(req.incubator, req.user.incubatorRole || 'member', module);
  if (LEVELS[level] < LEVELS[required]) {
    return next(ApiError.forbidden(required === 'write' && level === 'read'
      ? 'You have view-only access to this section'
      : 'Your role does not have access to this section'));
  }
  return next();
};

module.exports = { requireModule, levelFor, permissionsFor };
