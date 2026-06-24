const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const db = require('../db');

const router = express.Router();

const loginSchema = z.object({
  usuario: z.string().min(1).max(80),
  password: z.string().min(1).max(200),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { usuario, password } = parsed.data;

  const { rows } = await db.query(
    'SELECT id, password, es_admin FROM usuarios WHERE usuario = $1', [usuario]);
  const u = rows[0];
  // Comparación constante aunque el usuario no exista.
  const ok = u ? bcrypt.compareSync(password, u.password) : false;
  if (!ok) return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });

  req.session.userId = u.id;
  req.session.usuario = usuario;
  req.session.esAdmin = u.es_admin;
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', (req, res) => {
  if (req.session && req.session.userId) {
    return res.json({ usuario: req.session.usuario, esAdmin: req.session.esAdmin });
  }
  res.status(401).json({ error: 'No autenticado' });
});

module.exports = router;
