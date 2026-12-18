// Vista previa de los links de Taqui (WhatsApp y otras apps leen las etiquetas og:).
// Vercel envía acá /i/<token> (inscripción de organizadores) y /e/<link> (entrada del invitado) (vercel.json);
// se devuelve la misma app con el título, la fecha, el lugar y el flyer del evento.
// Base según la dirección: producción solo en la de producción; cualquier otra (pruebas) usa Pool Manager
const BASES = { prod: { host: "taquientradas.vercel.app", sb: "https://yxtxegzpwhhcdodvmnyl.supabase.co", anon: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl4dHhlZ3pwd2hoY2RvZHZtbnlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MTk1MTMsImV4cCI6MjA5NzI5NTUxM30.hWAokkfd-sEjrHXLcff2MQx3rMTrliZmtNA9GFFF59s" }, dev: { sb: "https://zvvcodeqfscqvunogppg.supabase.co", anon: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp2dmNvZGVxZnNjcXZ1bm9ncHBnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA1NTgxMTksImV4cCI6MjA5NjEzNDExOX0.CrmSFILnBGoLcpzMW9QeAI_QUqbxwRWB-CTdB4Au11Y" } };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function fechaLarga(iso) {   // hora de Argentina (UTC−3)
  const d = new Date(new Date(iso).getTime() - 3 * 3600e3);
  const m = d.getUTCMinutes();
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} · ${d.getUTCHours()}${m ? ":" + String(m).padStart(2, "0") : ""} h`;
}
module.exports = async (req, res) => {
  const q = req.query || {}, esEntrada = !!q.e;
  const t = String(q.e || q.t || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 64);
  const host = req.headers.host;
  const { sb: SB, anon: ANON } = host === BASES.prod.host ? BASES.prod : BASES.dev;
  let html = "";
  try { html = await (await fetch(`https://${host}/index.html`)).text(); } catch (e) {}
  let ev = null;
  if (t) {
    try {
      const r = await fetch(`${SB}/rest/v1/rpc/${esEntrada ? "tk_a_entrada_info" : "tk_a_inscripcion_info"}`, {
        method: "POST",
        headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
        body: JSON.stringify(esEntrada ? { p_link: t } : { p_token: t }),
      });
      const j = await r.json();
      if (j && j.ok) { ev = j.evento; if (esEntrada) ev.pila = j.pila; }
    } catch (e) {}
  }
  if (ev && ev.imagen_url) {   // WhatsApp no muestra imágenes de más de ~300 KB: si el flyer tiene su copia chica («-og.jpg»), va esa
    const og = String(ev.imagen_url).replace(/\.[a-z0-9]+$/i, "-og.jpg");
    try { const r = await fetch(og, { method: "HEAD" }); if (r.ok) ev.imagen_url = og; } catch (e) {}
  }
  // og:url = el link tal cual se compartió (con ?v=… o ?f=…): si apuntara al link «limpio», WhatsApp reusa la vista previa vieja guardada
  const extra = Object.keys(q).filter((k) => k !== "t" && k !== "e").map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(String(q[k]).slice(0, 40))).join("&");
  const propia = `https://${host}/${esEntrada ? "e" : "i"}/${t}` + (extra ? "?" + extra : "");
  if (ev && html) {
    const titulo = ev.titulo || "Taqui";
    const datos = [ev.fecha ? fechaLarga(ev.fecha) : "", ev.lugar || ""].filter(Boolean).join(" · ");
    const desc = (datos ? datos + ". " : "") + (esEntrada ? (ev.pila ? `Invitación para ${ev.pila}` : "Tu invitación") + (ev.productora ? ` · Te invita ${ev.productora}.` : ".")
      : ev.productora ? `Te invita ${ev.productora} a organizar.` : "Te invitan a organizar: anotate para cargar a tus invitados.");
    const meta = `<meta property="og:type" content="website"><meta property="og:site_name" content="Taqui"><meta property="og:title" content="${esc(titulo)}">` +
      `<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(propia)}">` +
      (ev.imagen_url ? `<meta property="og:image" content="${esc(ev.imagen_url)}"><meta property="og:image:secure_url" content="${esc(ev.imagen_url)}">` +
        `<meta property="og:image:type" content="${/\.jpe?g$/i.test(ev.imagen_url) ? "image/jpeg" : "image/png"}"><meta name="twitter:card" content="summary_large_image">` : "");
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(titulo)} · Taqui</title>`)
      .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}">`)
      .replace("</head>", meta + "</head>");
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300");
  res.status(200).send(html || "<!doctype html><title>Taqui</title>");
};



