document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('err');
  err.textContent = '';
  const usuario = document.getElementById('usuario').value.trim();
  const password = document.getElementById('password').value;
  const r = await fetch('/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, password }),
  });
  if (r.ok) { location.href = '/'; }
  else if (r.status === 429) { err.textContent = 'Demasiados intentos. Espera unos minutos.'; }
  else { err.textContent = 'Usuario o contraseña incorrectos'; }
});
