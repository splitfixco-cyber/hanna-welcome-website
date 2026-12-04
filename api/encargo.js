// POST /api/encargo  (página /sudaderas -> nosotros)
// Guarda el encargo en el Blob privado (encargos/<fecha>-<id>.json) y avisa por correo a Hanna's Universe
// (ENCARGOS_TO, o MAIL_REPLY_TO si no está) y le manda la confirmación a la persona.
// Si marcó «Quiero recibir las promociones», también queda en la lista: suscriptores/<correo>.json (origen sudaderas).
// El encargo se guarda aunque el correo falle.
import nodemailer from 'nodemailer';
import { put } from '@vercel/blob';
import { json } from '../lib/ebooks.js';

const PERSONAJES = { hanna: 'Hanna', dogui: 'Dogui', sagu: 'Sagu', michiko: 'Michiko', huevito: 'Huevito (Tiny Egg)' };
const COLORES = { gris: 'Gris', marfil: 'Marfil', 'azul-oscuro': 'Azul oscuro', rosa: 'Rosa', vino: 'Vino' };
const TALLAS = ['CH', 'M', 'G', 'XG'];   // tallas de adulto
const PRECIO = 800;   // MXN por sudadera (antes $1,000)
const pesos = (n) => '$' + n.toLocaleString('en-US') + ' MXN';
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
const limpio = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function POST(request) {
  let d;
  try {
    const type = request.headers.get('content-type') || '';
    d = type.includes('application/json') ? await request.json() : Object.fromEntries(await request.formData());
  } catch {
    return json({ ok: false, error: 'bad_body' }, 400);
  }
  if (d.empresa) return json({ ok: true });   // trampa para bots

  const personaje = PERSONAJES[d.personaje], color = COLORES[d.color], talla = TALLAS.includes(d.talla) ? d.talla : null;
  const cantidad = Math.min(20, Math.max(1, parseInt(d.cantidad, 10) || 1));
  const nombre = limpio(d.nombre, 80), telefono = limpio(d.telefono, 30), notas = limpio(d.notas, 500);
  const email = limpio(d.email, 120).toLowerCase();
  if (!personaje || !color || !talla) return json({ ok: false, error: 'bad_choice' }, 400);
  if (!nombre || telefono.replace(/\D/g, '').length < 8) return json({ ok: false, error: 'missing_contact' }, 400);
  if (!EMAIL.test(email)) return json({ ok: false, error: 'bad_email' }, 400);
  const promos = d.promos === 'si' || d.promos === 'on' || d.promos === true;

  const fecha = new Date().toISOString();
  const id = Math.random().toString(36).slice(2, 8).toUpperCase();
  const encargo = { id, fecha, personaje, color, talla, cantidad, nombre, telefono, email, promos, notas };
  try {
    await put(`encargos/${fecha.slice(0, 19).replace(/:/g, '-')}-${id}.json`, JSON.stringify(encargo, null, 2), {
      access: 'private', addRandomSuffix: false, contentType: 'application/json',
    });
  } catch (err) {
    console.error('could not save order', err);
    return json({ ok: false, error: 'storage_error' }, 502);
  }

  if (promos) {
    try {
      await put(`suscriptores/${email.replace(/[^a-z0-9@._+-]/g, '_')}.json`, JSON.stringify({ email, lang: 'es', origen: 'sudaderas', fecha }), {
        access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
      });
    } catch (err) {
      console.error('could not save subscriber from order', err);
    }
  }

  const wa = telefono.replace(/\D/g, '');
  const filas = [['Personaje', personaje], ['Color', color], ['Talla', `${talla} (adulto)`], ['Cantidad', String(cantidad)], ['Total', pesos(cantidad * PRECIO)], ['Anticipo 50 %', pesos(cantidad * PRECIO / 2)],
    ['Nombre', nombre], ['WhatsApp', telefono], ['Correo', email], ['Promociones', promos ? 'Sí quiere recibirlas' : 'No'], ['Notas', notas || '—']];
  const aviso = {
    subject: `Nuevo encargo de sudadera: ${personaje} · ${color} · ${talla} (${id})`,
    text: filas.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\nEscríbele: https://wa.me/${wa}`,
    html: `<h2 style="color:#14264a">Nuevo encargo de sudadera</h2><table cellpadding="6">${filas
      .map(([k, v]) => `<tr><td><b>${k}</b></td><td>${esc(v)}</td></tr>`).join('')}</table>
      <p><a href="https://wa.me/${wa}">Escribirle por WhatsApp</a> · Encargo ${id}</p>`,
  };
  try {
    const to = process.env.ENCARGOS_TO || process.env.MAIL_REPLY_TO || process.env.MAIL_FROM;
    await transport().sendMail({ from: process.env.MAIL_FROM, to, replyTo: email, ...aviso });
    {
      await transport().sendMail({
        from: process.env.MAIL_FROM, replyTo: process.env.MAIL_REPLY_TO || undefined, to: email,
        subject: '¡Recibimos tu encargo! · Hanna\'s Universe',
        text: `Hola, ${nombre}:\n\nRecibimos tu encargo: ${personaje} · ${color} · ${talla} · ${cantidad} pza.\nTe escribimos por WhatsApp para confirmarlo.\n\nTotal: ${pesos(cantidad * PRECIO)}. Para apartarla, haz un depósito o una transferencia del 50 % (${pesos(cantidad * PRECIO / 2)}) a:\nHSBC · Cuenta 4070482641 · CLABE 021700040704826418\nY mándanos tu comprobante por WhatsApp al +1 (330) 623-5225 (https://wa.me/13306235225). El otro 50 % se paga al recibir tu sudadera.\n\nImportante: si cancelas tu pedido, el dinero del anticipo no se devuelve.\n\nCon cariño,\nRosalina Rangel · Hanna's Universe`,
        html: `<p>Hola, ${esc(nombre)}:</p><p>Recibimos tu encargo: <b>${personaje} · ${color} · ${talla} · ${cantidad} pza.</b></p>
          <p>Te escribimos por WhatsApp para confirmarlo.</p><p>Total: <b>${pesos(cantidad * PRECIO)}</b>. Para apartarla, haz un depósito o una transferencia del 50 % (<b>${pesos(cantidad * PRECIO / 2)}</b>) a:</p><p><b>HSBC</b><br>Cuenta: <b>4070482641</b><br>CLABE: <b>021700040704826418</b></p><p>Y mándanos tu comprobante por WhatsApp al <a href="https://wa.me/13306235225">+1 (330) 623-5225</a>. El otro 50 % se paga al recibir tu sudadera.</p><p style="color:#8a1f17"><b>Importante: si cancelas tu pedido, el dinero del anticipo no se devuelve.</b></p><p>Con cariño,<br>Rosalina Rangel · Hanna's Universe</p>`,
      });
    }
  } catch (err) {
    console.error('order email failed', err);
  }
  return json({ ok: true, id });
}

let transportInstance;
function transport() {
  if (!transportInstance) {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) throw new Error('SMTP_HOST, SMTP_USER and SMTP_PASS must be set');
    const port = Number(SMTP_PORT || 465);
    transportInstance = nodemailer.createTransport({
      host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return transportInstance;
}
