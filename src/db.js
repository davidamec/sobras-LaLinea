// Pool de PostgreSQL. Fija la zona horaria de la sesión a Ecuador desde
// la conexión (lección del molde: evita que el "día de hoy" se adelante).
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.PGHOST,
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  database: process.env.PGDATABASE,
});

pool.on('connect', (client) => {
  client.query("SET TIME ZONE 'America/Guayaquil'");
});

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
