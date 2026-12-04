// Encargo de sudaderas: vista previa según personaje y color, y envío a /api/encargo
(function () {
  const form = document.getElementById('sud-form');
  if (!form) return;
  const img = document.getElementById('sud-img'), resumen = document.getElementById('sud-resumen'), msg = document.getElementById('sud-msg');
  const NOMBRE = { hanna: 'Hanna', dogui: 'Dogui', sagu: 'Sagu', michiko: 'Michiko', huevito: 'Huevito' };
  const COLOR = { gris: 'Gris', marfil: 'Marfil', 'azul-oscuro': 'Azul oscuro', rosa: 'Rosa', vino: 'Vino' };
  const val = (n) => (form.querySelector(`[name="${n}"]:checked`) || form.elements[n] || {}).value;
  // Precarga las 25 vistas para que el cambio sea inmediato
  Object.keys(NOMBRE).forEach((p) => Object.keys(COLOR).forEach((c) => { new Image().src = `assets/sudaderas/${p}-${c}.jpg`; }));
  function vista() {
    const p = val('personaje'), c = val('color');
    img.src = `assets/sudaderas/${p}-${c}.jpg`;
    img.alt = `Diseño de ${NOMBRE[p]} en sudadera ${COLOR[c].toLowerCase()}`;
    resumen.textContent = `${NOMBRE[p]} · ${COLOR[c]}`;
  }
  const PRECIO = 800;
  const pesos = (n) => '$' + n.toLocaleString('es-MX');
  function cuenta() {
    const n = Math.min(20, Math.max(1, parseInt(form.elements.cantidad.value, 10) || 1));
    document.getElementById('sud-total').textContent = pesos(n * PRECIO);
    document.getElementById('sud-anticipo').textContent = pesos(n * PRECIO / 2);
  }
  form.addEventListener('input', (e) => { if (e.target.name === 'cantidad') cuenta(); });
  form.addEventListener('change', (e) => { if (e.target.name === 'personaje' || e.target.name === 'color') vista(); if (e.target.name === 'cantidad') cuenta(); });
  // Permite llegar con ?personaje=dogui&color=marfil
  const q = new URLSearchParams(location.search);
  ['personaje', 'color'].forEach((n) => { const r = form.querySelector(`[name="${n}"][value="${q.get(n)}"]`); if (r) r.checked = true; });
  vista(); cuenta();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'sud-msg'; msg.textContent = '';
    const d = Object.fromEntries(new FormData(form));
    if (!d.talla) { msg.className = 'sud-msg error'; msg.textContent = 'Elige la talla, por favor.'; form.elements.talla.focus(); return; }
    if (!d.nombre.trim()) { msg.className = 'sud-msg error'; msg.textContent = 'Escribe tu nombre, por favor.'; form.elements.nombre.focus(); return; }
    if (d.telefono.replace(/\D/g, '').length < 8) { msg.className = 'sud-msg error'; msg.textContent = 'Escribe tu WhatsApp para confirmarte el encargo.'; form.elements.telefono.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.email.trim())) { msg.className = 'sud-msg error'; msg.textContent = 'Escribe tu correo electrónico, por favor.'; form.elements.email.focus(); return; }
    d.promos = form.elements.promos.checked ? 'si' : 'no';
    const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = 'Enviando…';
    try {
      const r = await fetch('/api/encargo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'error');
      form.outerHTML = `<div class="sud-ok"><h2>¡Gracias, ${d.nombre.trim().split(' ')[0].replace(/[<>&"]/g, '')}! 💛</h2>
        <p>Recibimos tu encargo:</p><p><b>${NOMBRE[d.personaje]} · ${COLOR[d.color]} · talla ${d.talla.replace(/[<>&"]/g, '')} · ${Number(d.cantidad) || 1} pza.</b></p>
        <p>Total: <b>${pesos((Number(d.cantidad) || 1) * PRECIO)}</b>. Para apartarla, haz un depósito o una transferencia del 50 % (<b>${pesos((Number(d.cantidad) || 1) * PRECIO / 2)}</b>) a <b>HSBC</b>, cuenta <b>4070482641</b>, CLABE <b>021700040704826418</b>, y mándanos tu comprobante por WhatsApp.</p>
        <p class="sud-nota">Importante: si cancelas tu pedido, el dinero del anticipo no se devuelve.</p><br>
        <a class="sud-wa" target="_blank" rel="noopener" href="https://wa.me/13306235225?text=${encodeURIComponent(`Hola, les mando el comprobante del 50 % de mi encargo ${j.id}: ${NOMBRE[d.personaje]} · ${COLOR[d.color]} · talla ${d.talla}`)}">Enviar comprobante por WhatsApp</a></div>`;
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Enviar mi encargo';
      msg.className = 'sud-msg error'; msg.textContent = 'No se pudo enviar. Revisa tu conexión e inténtalo otra vez.';
    }
  });
})();
