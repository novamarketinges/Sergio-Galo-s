/* sergiogalos.es · datos de Google Maps para los listados de agencias.

   Busca cada agencia en Google Places API (New) y guarda en su campo "maps"
   el nombre, la dirección, el teléfono y la web tal cual aparecen en la ficha,
   además del enlace a la ficha. Las fichas con "manual": true no se tocan. Después hay que regenerar el blog (npm run blog).

   Uso:
     GOOGLE_MAPS_API_KEY=xxxx node scripts/google-maps.js            solo las que no tienen datos o tienen más de 30 días
     GOOGLE_MAPS_API_KEY=xxxx node scripts/google-maps.js --todas    todas
     GOOGLE_MAPS_API_KEY=xxxx node scripts/google-maps.js --solo seo-valencia

   La clave necesita la API "Places API (New)" activada en Google Cloud.
   Si el resultado no coincide con la web de la agencia se marca "coincide": false
   y no se publica, para revisarlo a mano (se puede fijar "maps": {"id": "..."}). */

const fs = require("fs");
const path = require("path");

const KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!KEY) { console.error("Falta GOOGLE_MAPS_API_KEY"); process.exit(1); }

const ROOT = path.resolve(__dirname, "..");
const DIR = path.join(ROOT, "contenido", "rankings");
const SPONSORS = path.join(ROOT, "contenido", "patrocinadores.json");
const TODAS = process.argv.includes("--todas");
const SOLO = process.argv.includes("--solo") ? process.argv[process.argv.indexOf("--solo") + 1] : null;
const HOY = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
const MAX_DIAS = 30;

const FIELDS = [
  "id", "displayName", "formattedAddress", "googleMapsUri", "websiteUri", "rating", "userRatingCount",
  "nationalPhoneNumber", "regularOpeningHours.weekdayDescriptions", "primaryTypeDisplayName", "businessStatus"
];

const host = (u) => String(u || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dias = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

async function api(url, opts, mask) {
  const res = await fetch(url, {
    ...opts,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": mask, ...(opts.headers || {}) }
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${body.error ? body.error.message : ""}`);
  return body;
}

function guardar(p, cosa) {
  const nl = fs.readFileSync(p, "utf8").includes("\r\n") ? "\r\n" : "\n";
  fs.writeFileSync(p, JSON.stringify(cosa, null, 2).replace(/\n/g, nl) + nl);
}

function aDatos(pl, coincide) {
  return {
    id: pl.id,
    nombre: pl.displayName ? pl.displayName.text : "",
    direccion: String(pl.formattedAddress || "").replace(/,\s*(España|Spain)$/i, ""),
    url: pl.googleMapsUri || "",
    web: String(pl.websiteUri || "").replace(/[?#].*$/, ""),
    valoracion: pl.rating || null,
    resenas: pl.userRatingCount || 0,
    telefono: pl.nationalPhoneNumber || "",
    horario: (pl.regularOpeningHours && pl.regularOpeningHours.weekdayDescriptions) || [],
    categoria: pl.primaryTypeDisplayName ? pl.primaryTypeDisplayName.text : "",
    estado: pl.businessStatus || "",
    coincide,
    consultado: HOY
  };
}

async function buscar(nombre, web, donde, actual) {
  // si ya hay un id fijado a mano, se consulta directamente
  if (actual && actual.id && actual.coincide !== false) {
    const pl = await api(`https://places.googleapis.com/v1/places/${actual.id}?languageCode=es&regionCode=ES`, { method: "GET" }, FIELDS.join(","));
    return aDatos(pl, true);
  }
  const r = await api("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    body: JSON.stringify({ textQuery: `${nombre} ${donde}`, languageCode: "es", regionCode: "ES", pageSize: 5 })
  }, FIELDS.map((f) => "places." + f).join(","));
  const places = r.places || [];
  if (!places.length) return { encontrado: false, consultado: HOY };
  const h = host(web);
  const porWeb = places.find((p) => host(p.websiteUri) && (host(p.websiteUri) === h || host(p.websiteUri).endsWith("." + h) || h.endsWith("." + host(p.websiteUri))));
  if (porWeb) return aDatos(porWeb, true);
  const porNombre = places.find((p) => p.displayName && (norm(p.displayName.text).includes(norm(nombre)) || norm(nombre).includes(norm(p.displayName.text))));
  return aDatos(porNombre || places[0], false);
}

function toca(m) {
  if (m && m.manual) return false; // datos puestos a mano, no se tocan
  if (TODAS || !m || !m.consultado) return true;
  return dias(m.consultado, HOY) >= MAX_DIAS;
}

(async () => {
  const revisar = [];
  let hechas = 0;

  // agencias de los listados
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()) {
    if (SOLO && !f.includes(SOLO)) continue;
    const p = path.join(DIR, f);
    const d = JSON.parse(fs.readFileSync(p, "utf8"));
    let cambios = false;
    for (const a of d.agencias) {
      if (!toca(a.maps)) continue;
      try {
        a.maps = await buscar(a.nombre, a.web, a.direccion || d.ciudad, a.maps);
        cambios = true; hechas++;
        if (a.maps.encontrado === false) revisar.push(`${f} · ${a.nombre}: no aparece en Google Maps`);
        else if (!a.maps.coincide) revisar.push(`${f} · ${a.nombre}: el resultado (${a.maps.nombre}) no tiene su web, no se publica`);
        else if (a.maps.estado && a.maps.estado !== "OPERATIONAL") revisar.push(`${f} · ${a.nombre}: estado ${a.maps.estado}`);
      } catch (e) {
        revisar.push(`${f} · ${a.nombre}: error ${e.message}`);
      }
      await sleep(150);
    }
    if (cambios) guardar(p, d);
  }

  // sedes de las agencias destacadas
  if (!SOLO && fs.existsSync(SPONSORS)) {
    const s = JSON.parse(fs.readFileSync(SPONSORS, "utf8"));
    let cambios = false;
    for (const sp of Object.values(s)) {
      for (const [ciudad, sede] of Object.entries(sp.sedes || {})) {
        if (!toca(sede.maps)) continue;
        try {
          sede.maps = await buscar(sp.nombre, sp.web, sede.direccion || ciudad, sede.maps);
          cambios = true; hechas++;
          if (!sede.maps.coincide) revisar.push(`patrocinadores · ${sp.nombre} ${ciudad}: revisar resultado`);
        } catch (e) {
          revisar.push(`patrocinadores · ${sp.nombre} ${ciudad}: error ${e.message}`);
        }
        await sleep(150);
      }
    }
    if (cambios) guardar(SPONSORS, s);
  }

  console.log(`${hechas} fichas consultadas.`);
  if (revisar.length) console.log("\nPara revisar:\n" + revisar.join("\n"));
  console.log("\nAhora regenera el blog: npm run blog");
})();
