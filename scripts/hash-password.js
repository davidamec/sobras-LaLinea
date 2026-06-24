// Genera un hash bcrypt para una contraseña.
// Uso:  node scripts/hash-password.js "MiClaveSegura"
const bcrypt = require('bcryptjs');

const clave = process.argv[2];
if (!clave) {
  console.error('Uso: node scripts/hash-password.js "tu-contraseña"');
  process.exit(1);
}
const hash = bcrypt.hashSync(clave, 12);
console.log(hash);
