// Guards de autenticación basados en la sesión.
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  // API -> 401 JSON; navegación -> redirige al login.
  // OJO: req.path viene SIN el prefijo de montaje (app.use('/api',...)), usar originalUrl.
  if (req.originalUrl.startsWith('/api') || req.xhr) {
    return res.status(401).json({ error: 'No autenticado' });
  }
  return res.redirect('/login');
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.esAdmin) return next();
  return res.status(403).json({ error: 'Requiere administrador' });
}

function requireApiKey(req, res, next) {
  const key = req.get('x-api-key');
  if (process.env.API_KEY && key === process.env.API_KEY) return next();
  return res.status(401).json({ error: 'API key inválida' });
}

module.exports = { requireAuth, requireAdmin, requireApiKey };
