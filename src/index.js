// Servidor Express endurecido (molde VPS).
require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const rateLimit = require('express-rate-limit');

const { pool } = require('./db');
const { requireAuth } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const sobrasRoutes = require('./routes/sobras');
const optimizarRoutes = require('./routes/optimizar');
const optimizarColoresRoutes = require('./routes/optimizar-colores');
const materialesRoutes = require('./routes/materiales');
const marcasRoutes = require('./routes/marcas');
const mueblesRoutes = require('./routes/muebles');
const ordenesRoutes = require('./routes/ordenes');
const sesionesRoutes = require('./routes/sesiones');
const tablerosRoutes = require('./routes/tableros');
const etiquetasRoutes = require('./routes/etiquetas');
const configRoutes = require('./routes/config');
const parametricosRoutes = require('./routes/parametricos');
const clientesRoutes = require('./routes/clientes');
const insumosRoutes = require('./routes/insumos');
const proyectosRoutes = require('./routes/proyectos');
const config = require('./config');

const app = express();
const PORT = parseInt(process.env.PORT || '3600', 10);
const PROD = process.env.NODE_ENV === 'production';
const PUBLIC = path.join(__dirname, 'public');

app.set('trust proxy', 1); // detrás de Nginx

// Seguridad: helmet + CSP sin scripts inline (todo el JS va en archivos .js).
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      manifestSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
    },
  },
}));

app.use(express.json({ limit: '2mb', type: 'application/json' }));
// Atrapar errores de parseo JSON y devolver JSON en vez de HTML
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'JSON inválido en la petición' });
  }
  next(err);
});
app.use(express.urlencoded({ extended: false }));

app.use(session({
  store: new PgSession({ pool, tableName: 'session' }),
  secret: process.env.SESSION_SECRET || 'cambiar-en-produccion',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: PROD,
    maxAge: 1000 * 60 * 60 * 24 * 30, // 30 días
  },
}));

// Rate limit: estricto en login, suave en API.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false,
  // Las fotos del Registro de trabajos no cuentan (una lista carga muchas miniaturas); igual piden sesión.
  skip: (req) => req.method === 'GET' && /^\/proyectos\/fotos\/\d+$/.test(req.path),
  handler: (req, res) => res.status(429).json({ error: 'Demasiadas peticiones, espera un momento' }),
});

// Estáticos públicos (css, js, manifest, sw, íconos). El login NO requiere sesión.
app.use('/css', express.static(path.join(PUBLIC, 'css')));
app.use('/js', express.static(path.join(PUBLIC, 'js')));
app.use('/img', express.static(path.join(PUBLIC, 'img')));
// Editor de texto de las cotizaciones (Quill, licencia BSD-3), servido desde node_modules: la CSP solo permite 'self'.
app.use('/vendor/quill', express.static(path.join(path.dirname(require.resolve('quill/package.json')), 'dist')));
app.get('/manifest.webmanifest', (req, res) => res.sendFile(path.join(PUBLIC, 'manifest.webmanifest')));
app.get('/sw.js', (req, res) => res.sendFile(path.join(PUBLIC, 'sw.js')));

app.get('/login', (req, res) => res.sendFile(path.join(PUBLIC, 'login.html')));
app.use('/auth', loginLimiter, authRoutes);

// A partir de aquí, todo requiere sesión.
app.use('/api', apiLimiter, requireAuth);
app.use('/api/sobras', sobrasRoutes);
app.use('/api/tableros', tablerosRoutes);
app.use('/api/optimizar', optimizarRoutes);
app.use('/api/optimizar/colores', optimizarColoresRoutes);
app.use('/api/materiales', materialesRoutes);
app.use('/api/marcas', marcasRoutes);
app.use('/api/muebles', mueblesRoutes);
app.use('/api/ordenes', ordenesRoutes);
app.use('/api/sesiones', sesionesRoutes);
app.use('/api/parametricos', parametricosRoutes);
app.use('/api/clientes', clientesRoutes);
app.use('/api/insumos', insumosRoutes);
app.use('/api/proyectos', proyectosRoutes);
app.use('/api/config', configRoutes);

// Página imprimible de etiquetas (requiere sesión).
app.use('/etiquetas', requireAuth, etiquetasRoutes);

// Detección de dispositivo -> sirve la vista correspondiente.
const MOBILE_RE = /Mobi|Android|iPhone|iPod|IEMobile|BlackBerry|Opera Mini/i;
app.get('/', requireAuth, (req, res) => {
  const forzar = req.query.vista;
  let movil;
  if (forzar === 'movil' || forzar === 'mobile') movil = true;
  else if (forzar === 'escritorio' || forzar === 'desktop') movil = false;
  else movil = MOBILE_RE.test(req.get('user-agent') || '');
  res.sendFile(path.join(PUBLIC, movil ? 'mobile.html' : 'desktop.html'));
});

// Manejador de errores: siempre devolver JSON en las rutas API
app.use('/api', (err, req, res, next) => {
  console.error('Error en API:', err.message || err);
  res.status(err.status || 500).json({ error: err.message || 'Error interno del servidor' });
});

config.load().finally(() => {
  app.listen(PORT, () => console.log(`Sobras escuchando en :${PORT}`));
});
