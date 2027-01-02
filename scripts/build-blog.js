#!/usr/bin/env node
/* sergiogalos.es · generador del blog. Sin dependencias.

   Uso:  npm run blog      (o: node scripts/build-blog.js)

   Lee los artículos de contenido/blog/*.html y genera:
     - blog/index.html              listado en cuadrícula con filtro por tema
     - blog/<slug>/index.html       una página por artículo
     - las URLs del blog en sitemap.xml

   El HTML generado se sube al repositorio. Vercel no ejecuta este script.
   Formato de un artículo: ver contenido/blog/LEEME.md */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { buildRanking } = require("./rankings");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "contenido", "blog");
const OUT = path.join(ROOT, "blog");
const SITE = "https://sergiogalos.es";
const MARK = "<!-- generado por scripts/build-blog.js · no editar a mano -->";
const hashDe = (f) => crypto.createHash("md5").update(fs.readFileSync(path.join(ROOT, f))).digest("hex").slice(0, 8);
// versiones minificadas (scripts/minify.js)
const CSS_V = hashDe("styles.min.css");
const JS_V = hashDe("script.min.js");

const AUTHOR = {
  name: "Sergio García",
  role: "Consultor SEO",
  url: "/sobre-mi/",
  avatar: "/images/sergio-garcia-avatar.webp",
  bio: "Consultor SEO independiente desde 2021. Trabajo con ecommerce, negocios locales y empresas B2B en auditoría técnica, contenidos y SEO local, con trato directo y sin intermediarios."
};

// Color de la etiqueta de cada tema (clases de styles.css). Un tema nuevo sale en azul.
const CHIP = {
  "seo-tecnico": "chip-err",
  "seo-on-page": "chip-blue",
  "seo-local": "chip-ok",
  "geo-e-ia": "chip-warn",
  "estrategia": "chip-muted",
  "agencias": "chip-blue"
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/* ---------- utilidades ---------- */

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const stripTags = (s) => s.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const slugify = (s) => stripTags(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/* <title> de 70 caracteres como máximo: si no cabe, primero cae la marca y después el "en" del año */
const tituloCorto = (t) => {
  const base = t.replace(" | Sergio Galo's", "");
  return [`${base} | Sergio Galo's`, base, base.replace(/ en (20\d\d)$/, " $1")].find((x) => x.length <= 70) || base;
};
const jsonLd = (o) => JSON.stringify(o, null, 2).replace(/</g, "\\u003c");
const hash = (file) => crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex").slice(0, 8);

function fecha(iso, corta) {
  const [y, m, d] = iso.split("-").map(Number);
  return corta ? `${d} ${MESES_CORTOS[m - 1]} ${y}` : `${d} de ${MESES[m - 1]} de ${y}`;
}

function fail(file, msg) {
  console.error(`\n✗ ${file}: ${msg}\n`);
  process.exit(1);
}

/* ---------- lectura de artículos ---------- */

function readPost(file) {
  const name = path.basename(file);
  const slug = name.replace(/\.html$/, "");
  const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");

  const fm = /^\s*<!--([\s\S]*?)-->/.exec(raw);
  if (!fm) fail(name, "falta el bloque de datos inicial (un comentario HTML con JSON)");
  let data;
  try { data = JSON.parse(fm[1]); } catch (e) { fail(name, "el bloque de datos no es JSON válido · " + e.message); }

  for (const k of ["titulo", "descripcion", "extracto", "tema", "fecha"]) {
    if (!data[k]) fail(name, `falta el campo "${k}"`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.fecha)) fail(name, 'la fecha debe tener el formato "AAAA-MM-DD"');
  if (data.actualizado && !/^\d{4}-\d{2}-\d{2}$/.test(data.actualizado)) fail(name, '"actualizado" debe tener el formato "AAAA-MM-DD"');

  const rest = raw.slice(fm[0].length);
  const parts = rest.split(/<!--\s*contenido\s*-->/i);
  if (parts.length !== 2) fail(name, "falta el separador <!-- contenido --> entre la portada y el texto");
  const cover = parts[0].replace(/<!--\s*portada\s*-->/i, "").trim();
  if (!/^<svg[\s>]/.test(cover)) fail(name, "la portada debe ser un <svg> en línea");
  let body = parts[1].trim();

  const done = processBody(body);

  return {
    slug,
    url: `/blog/${slug}/`,
    title: data.titulo,
    metaTitle: data.metaTitulo || tituloCorto(data.titulo),
    description: data.descripcion,
    excerpt: data.extracto,
    tema: data.tema,
    temaSlug: slugify(data.tema),
    date: data.fecha,
    updated: data.actualizado || data.fecha,
    featured: !!data.destacado,
    takeaways: data.resumen || [],
    faq: data.faq || [],
    cover,
    body: done.body,
    toc: done.toc,
    words: done.words,
    minutes: Math.max(1, Math.round(done.words / 200)),
    extraGraph: []
  };
}

// id en cada h2, índice, tablas con desplazamiento y recuento de palabras
function processBody(body) {
  const toc = [];
  const used = {};
  body = body.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/g, (all, attrs, inner) => {
    attrs = attrs || "";
    const has = /\sid="([^"]+)"/.exec(attrs);
    let id = has ? has[1] : slugify(inner);
    if (!has) {
      while (used[id]) id += "-2";
      attrs += ` id="${id}"`;
    }
    used[id] = true;
    toc.push({ id, text: stripTags(inner) });
    return `<h2${attrs}>${inner}</h2>`;
  });
  body = body.replace(/<table[\s\S]*?<\/table>/g, (t) => `<div class="table-wrap">${t}</div>`);
  return { body, toc, words: stripTags(body).split(" ").length };
}

/* ---------- listados de agencias (contenido/rankings/*.json) ---------- */

function readRanking(file, sponsors) {
  const name = path.basename(file);
  const slug = name.replace(/\.json$/, "");
  let data;
  try { data = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (e) { fail(name, "no es JSON válido · " + e.message); }
  for (const k of ["servicio", "ciudad", "fecha", "agencias"]) if (!data[k]) fail(name, `falta el campo "${k}"`);
  let r;
  try { r = buildRanking(data, sponsors, { esc, slugify, SITE, ROOT, url: `/blog/${slug}/`, mes: MESES[Number(String(data.actualizado || data.fecha).slice(5, 7)) - 1] }); } catch (e) { fail(name, e.message); }
  const done = processBody(r.body);
  return {
    slug,
    url: `/blog/${slug}/`,
    title: r.title,
    metaTitle: tituloCorto(r.metaTitle),
    description: r.description,
    excerpt: r.excerpt,
    tema: data.servicio.startsWith("consultor") ? "Consultores" : "Agencias",
    temaSlug: data.servicio.startsWith("consultor") ? "consultores" : "agencias",
    date: data.fecha,
    updated: data.actualizado || data.fecha,
    featured: false,
    takeaways: r.takeaways,
    faq: r.faq,
    cover: r.cover,
    body: done.body,
    toc: done.toc,
    words: done.words,
    minutes: Math.max(1, Math.round(done.words / 200)),
    extraGraph: r.graph,
    ranking: { servicio: data.servicio, ciudad: data.ciudad, zona: data.consultor || slugify(data.ciudad), sector: data.sector || "", enlace: data.enlace || "" }
  };
}

/* ---------- piezas comunes ---------- */

function head({ title, description, canonical, ogType, ogTitle, ogDescription, extraMeta, schema, blogCssV }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${MARK}
  <!-- Consentimiento de cookies (Consent Mode v2): sin aceptar el aviso, Google Analytics no guarda cookies. Sin elección guardada, la página se desenfoca hasta elegir (salvo en las páginas legales) -->
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)};(function(){var v=null;try{var c=JSON.parse(localStorage.getItem('sg_consent'));if(c&&Date.now()-c.ts<31536000000)v=c.v}catch(e){}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:v==='granted'?'granted':'denied'});if(v!=='granted'&&v!=='denied'&&!/^.politica-de-/.test(location.pathname)){var h=document.documentElement;h.classList.add('sg-aviso');addEventListener('load',function(){setTimeout(function(){if(!document.querySelector('.cookie-aviso'))h.classList.remove('sg-aviso')},3000)})}})();</script>
  <!-- Google Tag Manager: se carga al terminar de cargar la página y después del primer pintado con contenido (FCP), o antes si hay interacción -->
  <script>window.dataLayer=window.dataLayer||[];(function(w,d){var ok=0,ev=['scroll','pointerdown','keydown','touchstart','mousemove'];function gtm(){if(ok)return;ok=1;ev.forEach(function(e){w.removeEventListener(e,gtm)});w.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});var j=d.createElement('script');j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id=GTM-5MJK9HXR';d.head.appendChild(j)}ev.forEach(function(e){w.addEventListener(e,gtm,{passive:true})});w.addEventListener('load',function(){var P=w.PerformanceObserver;if(P&&P.supportedEntryTypes&&P.supportedEntryTypes.indexOf('paint')>-1){new P(function(l,o){if(l.getEntriesByName('first-contentful-paint').length){o.disconnect();setTimeout(gtm,0)}}).observe({type:'paint',buffered:true})}else{gtm()}})})(window,document);</script>
  <!-- End Google Tag Manager -->
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${canonical}">

  <meta property="og:type" content="${ogType}">
  <meta property="og:title" content="${esc(ogTitle)}">
  <meta property="og:description" content="${esc(ogDescription)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE}/images/consultor-seo.png">
  <meta property="og:locale" content="es_ES">${extraMeta || ""}

  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">

  <link rel="preload" href="/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/instrument-sans-latin.woff2" as="font" type="font/woff2" crossorigin>

  <link rel="stylesheet" href="/styles.min.css?v=${CSS_V}">
  <link rel="stylesheet" href="/blog/blog.min.css?v=${blogCssV}">

  <script type="application/ld+json">
${jsonLd(schema)}
  </script>
</head>
<body>
  <!-- Google Tag Manager (noscript) -->
  <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-5MJK9HXR"
  height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
  <!-- End Google Tag Manager (noscript) -->
`;
}

const NAV = `
  <header class="nav" id="nav">
    <div class="container nav-inner">
      <a href="/" class="wordmark" aria-label="sergiogalos.es · inicio">sergiogalos<span class="tld">.es</span></a>
      <nav aria-label="Principal">
        <ul class="nav-links">
          <li class="nav-item"><a href="/#servicios">Servicios</a></li>
          <li class="nav-item"><a href="/#especializaciones">Especializaciones</a></li>
          <li class="nav-item"><a href="/#metodo">Método</a></li>
          <li class="nav-item"><a href="/#planes">Planes</a></li>
          <li class="nav-item"><a href="/casos-de-exito/">Casos</a></li>
          <li class="nav-item"><a href="/blog/">Blog</a></li>
          <li class="nav-item"><a href="/sobre-mi/">Sobre mí</a></li>
          <li><a class="btn btn-primary btn-sm" href="/contacto/">Contacto</a></li>
        </ul>
      </nav>
    </div>
  </header>
`;

function cta(title, text) {
  return `
    <!-- ================= CTA ================= -->
    <section class="section" id="contacto">
      <div class="container">
        <div class="cta-final cta-split reveal">
          <div class="cta-copy">
            <h2>${title}</h2>
            <p>${text}</p>
            <div class="cta-cols">
              <div class="cta-col">
                <h3>Analizo tu web y tu competencia</h3>
                <ul class="cta-list">
                  <li><p>Revisión inicial de tu web y comparativa con quien te gana hoy.</p></li>
                  <li><p>Las tres acciones con más impacto para tu caso, sin compromiso.</p></li>
                </ul>
              </div>
              <div class="cta-col">
                <h3>Formatos de colaboración</h3>
                <ul class="cta-list">
                  <li><p>Auditoría SEO completa desde 900 € o consultoría mensual desde 300 € al mes.</p></li>
                  <li><p>Proyectos a medida con presupuesto a consultar. Sin permanencia.</p></li>
                </ul>
              </div>
            </div>
            <p class="cta-phone">¿Prefieres hablar? Llámame al <a href="tel:+34644738270">644 738 270</a> · lunes a viernes de 9 a 20</p>
          </div>
          <div class="form-card" id="formulario">
            <form id="form-contacto" class="form wizard" action="/api/contacto/" method="POST" novalidate data-wizard>
              <div class="wizard-progress" aria-hidden="true"><i class="is-on"></i><i></i><i></i></div>

              <fieldset class="wizard-step is-active" data-step="1">
                <p class="wizard-kicker">Paso 1 de 3</p>
                <p class="wizard-title" data-title-web="¿Cuál es tu web?" data-title-noweb="¿Cómo se llama tu negocio?">¿Cuál es tu web?</p>
                <label class="field field-web"><span class="visually-hidden">Web</span>
                  <input type="text" name="url" inputmode="url" placeholder="www.miempresa.com" autocomplete="url" autocapitalize="none" spellcheck="false" required>
                </label>
                <label class="field field-business-step" hidden><span class="visually-hidden">Nombre del negocio</span>
                  <input type="text" name="business" maxlength="120" placeholder="Nombre de tu negocio" autocomplete="organization" disabled>
                </label>
                <label class="field field-check">
                  <input type="checkbox" name="no_web" value="1" id="form-contacto-no-web">
                  <span>No tengo web</span>
                </label>
                <p class="wizard-error" role="alert"></p>
                <button class="btn btn-primary form-submit wizard-next" type="button">Analizar mi web →</button>
              </fieldset>

              <fieldset class="wizard-step" data-step="2">
                <p class="wizard-kicker">Paso 2 de 3</p>
                <p class="wizard-title">¿Qué quieres conseguir?</p>
                <div class="wizard-options">
                  <label class="wizard-option"><input type="radio" name="objetivo" value="local" required><span>Más clientes de mi zona</span></label>
                  <label class="wizard-option"><input type="radio" name="objetivo" value="ecommerce"><span>Vender más en mi tienda online</span></label>
                  <label class="wizard-option"><input type="radio" name="objetivo" value="b2b"><span>Conseguir presupuestos de empresas</span></label>
                  <label class="wizard-option"><input type="radio" name="objetivo" value="no-se"><span>Todavía no lo tengo claro</span></label>
                </div>
                <p class="wizard-error" role="alert"></p>
                <button class="wizard-back" type="button">← Atrás</button>
              </fieldset>

              <fieldset class="wizard-step" data-step="3">
                <p class="wizard-kicker">Paso 3 de 3</p>
                <p class="wizard-title">¿A dónde te lo envío?</p>
                <label class="field"><span>Nombre *</span><input type="text" name="name" autocomplete="name" required></label>
                <label class="field"><span>Email *</span><input type="email" name="email" autocomplete="email" required></label>
                <label class="field"><span>Teléfono *</span><input type="tel" name="phone" required autocomplete="tel" inputmode="tel" minlength="9" pattern="[0-9+\\s.\\(\\)\\-]{9,20}" title="Introduce un teléfono válido (mínimo 9 cifras)"></label>
                <label class="field field-check">
                  <input type="checkbox" id="form-contacto-terms" name="terms" value="1" required>
                  <span>He leído y acepto la <a href="/politica-de-privacidad/">política de privacidad</a>.</span>
                </label>
                <input type="text" name="_honey" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
                <button class="btn btn-primary form-submit" type="submit">Enviadme el diagnóstico →</button>
                <p class="form-status" role="status" aria-live="polite"></p>
                <button class="wizard-back" type="button">← Atrás</button>
              </fieldset>
            </form>
          </div>
        </div>
      </div>
    </section>
`;
}

/* En los listados no se ofrece la auditoría: el CTA invita a pedir un sitio en la lista
   y abre el formulario de rankings.js (data-agency-open). */
function ctaListado(p) {
  const persona = p.ranking.servicio.startsWith("consultor");
  return {
    titulo: persona ? "¿Deberías estar en esta lista?" : "¿Tu agencia debería estar en esta lista?",
    texto: `${persona ? "Todos los consultores" : "Todas las agencias"} deben pasar un <a href="#metodologia">proceso de verificación</a> para aparecer.`,
    boton: `<a class="btn btn-primary" href="#aparecer" data-agency-open>Solicitar verificación</a>`
  };
}

function ctaFinalListado(p) {
  const c = ctaListado(p);
  return `
    <!-- ================= CTA ================= -->
    <section class="section" id="contacto">
      <div class="container">
        <div class="cta-final cta-listado reveal">
          <h2>${c.titulo}</h2>
          <p>${c.texto}</p>
          ${c.boton}
        </div>
      </div>
    </section>
`;
}

function footer(blogJsV) {
  const attribution = fs.readFileSync(path.join(ROOT, "lib", "attribution.inline.js"), "utf8").trim();
  return `
  <footer class="container footer">
    <div class="footer-cols">
      <div class="footer-col">
        <p class="footer-title">Especializaciones</p>
        <a href="/consultor-seo-local/">Consultor SEO local</a>
        <a href="/consultor-seo-ecommerce/">Consultor SEO ecommerce</a>
        <a href="/consultor-seo-wordpress/">Consultor SEO WordPress</a>
        <a href="/consultor-seo-shopify/">Consultor SEO Shopify</a>
        <a href="/consultor-seo-para-pymes/">Consultor SEO para PYMEs</a>
        <a href="/consultor-seo-b2b/">Consultor SEO B2B</a>
        <a href="/consultor-seo-tecnico/">Consultor SEO técnico</a>
        <a href="/consultor-seo-on-page/">Consultor SEO On Page</a>
        <a href="/consultor-seo-off-page/">Consultor SEO Off Page</a>
        <a href="/consultor-geo-ia/">Consultor GEO para IA</a>
        <a href="/consultor-seo-para-empresas/">Consultor SEO para empresas</a>
        <a href="/consultor-seo-y-sem/">Consultor SEO y SEM</a>
      </div>
      <div class="footer-col">
        <p class="footer-title">Ciudades</p>
        <a href="/consultor-seo/barcelona/">Barcelona</a>
        <a href="/consultor-seo/madrid/">Madrid</a>
        <a href="/consultor-seo/valencia/">Valencia</a>
        <a href="/consultor-seo/sevilla/">Sevilla</a>
        <a href="/consultor-seo/zaragoza/">Zaragoza</a>
        <a href="/consultor-seo/sabadell/">Sabadell</a>
        <a href="/consultor-seo/malaga/">Málaga</a>
        <a href="/consultor-seo/asturias/">Asturias</a>
      </div>
      <div class="footer-col">
        <p class="footer-title">Sergio Galo's</p>
        <a href="/sobre-mi/">Sobre mí</a>
        <a href="/casos-de-exito/">Casos de éxito</a>
        <a href="/blog/">Blog</a>
        <a href="/contacto/">Contacto</a>
        <a href="tel:+34644738270">644 738 270</a>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© ${new Date().getFullYear()} sergiogalos.es</span>
      <nav class="footer-legal" aria-label="Legal"><a href="/politica-de-privacidad/">Política de privacidad</a><a href="/politica-de-cookies/">Política de cookies</a><button type="button" class="footer-cookies" data-cookie-settings>Configurar cookies</button></nav>
      <span>Consultor SEO · España</span>
    </div>
  </footer>

  <!-- Atribución de origen de contactos (código propio, sin terceros) -->
  <script>
${attribution}
  </script>
  <script src="/script.min.js?v=${JS_V}" defer></script>
  <script src="/blog/blog.min.js?v=${blogJsV}" defer></script>
</body>
</html>
`;
}

function card(p, { featured = false, level = "h3" } = {}) {
  return `
          <article class="post-card${featured ? " is-featured" : ""}" data-tema="${p.temaSlug}">
            <a class="post-card-cover cover" href="${p.url}" tabindex="-1" aria-hidden="true">${p.cover.replace(/ data-ficha="[^"]*"/g, "")}</a>
            <div class="post-card-body">
              <div class="post-card-meta"><span class="chip ${CHIP[p.temaSlug] || "chip-blue"}">${esc(p.tema)}</span><span>${p.minutes} min de lectura</span></div>
              <${level}><a href="${p.url}">${esc(p.title)}</a></${level}>
              <p class="post-card-excerpt">${esc(p.excerpt)}</p>
              <div class="post-card-foot"><time datetime="${p.date}">${fecha(p.date, true)}</time><span class="post-card-more" aria-hidden="true">Leer artículo →</span></div>
            </div>
          </article>`;
}

const WEBSITE = {
  "@type": "WebSite",
  "@id": `${SITE}/#website`,
  "url": `${SITE}/`,
  "name": "sergiogalos.es",
  "description": "Consultor SEO independiente en España",
  "inLanguage": "es-ES",
  "publisher": { "@id": `${SITE}/#negocio` }
};

// Cada página define las entidades que cita, porque Google no sigue un @id hasta otra URL.
const PERSONA = { "@type": "Person", "@id": `${SITE}/sobre-mi/#persona`, "name": AUTHOR.name, "url": `${SITE}${AUTHOR.url}` };
const LOGO_URL = `${SITE}/images/logo-sergiogalos.png`;
const NEGOCIO = {
  "@type": "ProfessionalService",
  "@id": `${SITE}/#negocio`,
  "name": "Sergio Galo's, Consultor SEO",
  "alternateName": "sergiogalos.es",
  "url": `${SITE}/`,
  "logo": { "@type": "ImageObject", "@id": `${SITE}/#logo`, "url": LOGO_URL, "contentUrl": LOGO_URL, "width": 512, "height": 512, "caption": "Sergio Galo's" },
  "image": `${SITE}/images/consultor-seo.png`,
  "telephone": "+34644738270",
  "priceRange": "€€",
  "address": { "@type": "PostalAddress", "addressLocality": "Sabadell", "addressRegion": "Barcelona", "addressCountry": "ES" },
  "areaServed": { "@type": "Country", "name": "España" },
  "founder": PERSONA,
  "sameAs": ["https://www.linkedin.com/in/sergio-garcia-consultor-marketing/"]
};
const BLOG_NOMBRE = "Blog de SEO de Sergio Galo's";
const IMAGEN_POST = { "@type": "ImageObject", "url": `${SITE}/images/consultor-seo.png`, "width": 1067, "height": 1333 };

/* ---------- listado ---------- */

function renderIndex(posts, v) {
  const temas = [];
  for (const p of posts) {
    let t = temas.find((x) => x.slug === p.temaSlug);
    if (!t) temas.push(t = { slug: p.temaSlug, name: p.tema, n: 0 });
    t.n++;
  }

  const title = "Blog de SEO · Guías prácticas para posicionar tu web | Sergio Galo's";
  const description = "Artículos de SEO escritos desde el trabajo con clientes. Auditoría, SEO técnico, contenidos, SEO local y visibilidad en buscadores con IA, explicados sin relleno.";
  const canonical = `${SITE}/blog/`;

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      WEBSITE,
      NEGOCIO,
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#webpage`,
        "url": canonical,
        "name": "Blog de SEO · Guías prácticas para posicionar tu web",
        "description": description,
        "inLanguage": "es-ES",
        "isPartOf": { "@id": `${SITE}/#website` },
        "about": { "@id": `${SITE}/#negocio` },
        "breadcrumb": { "@id": `${canonical}#breadcrumb` },
        "mainEntity": { "@id": `${canonical}#blog` }
      },
      {
        "@type": "Blog",
        "@id": `${canonical}#blog`,
        "url": canonical,
        "name": BLOG_NOMBRE,
        "inLanguage": "es-ES",
        "publisher": { "@id": `${SITE}/#negocio` },
        "author": PERSONA,
        "blogPost": posts.map((p) => ({
          "@type": "BlogPosting",
          "@id": `${SITE}${p.url}#articulo`,
          "headline": p.title,
          "url": `${SITE}${p.url}`,
          "datePublished": p.date,
          "dateModified": p.updated
        }))
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Inicio", "item": `${SITE}/` },
          { "@type": "ListItem", "position": 2, "name": "Blog", "item": canonical }
        ]
      }
    ]
  };

  return head({
    title, description, canonical, ogType: "website",
    ogTitle: "Blog de SEO | Sergio Galo's",
    ogDescription: "Guías prácticas de SEO escritas desde el trabajo con clientes.",
    schema, blogCssV: v.css
  }) + NAV + `
  <main>

    <!-- ================= CABECERA ================= -->
    <section class="hero blog-hero">
      <div class="container">
        <div class="blog-hero-inner">
          <nav class="crumbs" aria-label="Migas de pan">
            <a href="/">Inicio</a><span>›</span><span aria-current="page">Blog</span>
          </nav>
          <h1 class="hero-kicker">Blog de SEO</h1>
          <h2 class="hero-title">Lo que aplico con clientes, <em>explicado paso a paso</em></h2>
          <p class="hero-sub">Guías de SEO técnico, contenidos, SEO local y buscadores con IA. Cada artículo sale de un problema real que he tenido que resolver en un proyecto, con lo que hay que mirar y en qué orden.</p>
        </div>
      </div>
    </section>

    <!-- ================= ARTÍCULOS ================= -->
    <section class="section blog-list-section" id="articulos">
      <div class="container">
        <div class="blog-filters" role="group" aria-label="Filtrar artículos por tema">
          <button class="blog-filter is-active" type="button" data-filter="todos" aria-pressed="true">Todos <span>${posts.length}</span></button>
${temas.map((t) => `          <button class="blog-filter" type="button" data-filter="${t.slug}" aria-pressed="false">${esc(t.name)} <span>${t.n}</span></button>`).join("\n")}
        </div>

        <div class="blog-grid" id="blog-grid">${posts.map((p, i) => card(p, { featured: i === 0 })).join("")}
        </div>
        <p class="blog-empty" id="blog-empty" hidden>Todavía no hay artículos de este tema.</p>
      </div>
    </section>
${cta("¿Prefieres que lo mire yo?", "Pásame tu web y te digo qué está frenando tu posicionamiento y por dónde empezaría. La primera auditoría es gratuita.")}
  </main>
` + footer(v.js);
}

/* ---------- artículo ---------- */

// portada de los listados: cada fila baja a su ficha dentro de la misma página
function coverConEnlaces(svg) {
  return svg.replace(/<g data-ficha="([^"]*)">([\s\S]*?)<\/g>/g, '<a class="cv-link" href="#$1">$2</a>');
}

function renderPost(p, posts, v) {
  const canonical = `${SITE}${p.url}`;
  const chip = CHIP[p.temaSlug] || "chip-blue";

  // relacionados: primero los del mismo tema, después los del mismo tipo (artículo o listado), después el resto
  const others = posts.filter((x) => x !== p);
  const mismoTipo = (x) => !x.ranking === !p.ranking;
  const otroTema = others.filter((x) => x.temaSlug !== p.temaSlug);
  const related = others.filter((x) => x.temaSlug === p.temaSlug)
    .concat(otroTema.filter(mismoTipo), otroTema.filter((x) => !mismoTipo(x))).slice(0, 3);

  const graph = [
    WEBSITE,
    NEGOCIO,
    {
      "@type": "WebPage",
      "@id": `${canonical}#webpage`,
      "url": canonical,
      "name": p.title,
      "description": p.description,
      "inLanguage": "es-ES",
      "isPartOf": { "@id": `${SITE}/#website` },
      "primaryImageOfPage": IMAGEN_POST,
      "datePublished": p.date,
      "dateModified": p.updated,
      "breadcrumb": { "@id": `${canonical}#breadcrumb` }
    },
    {
      "@type": "BlogPosting",
      "@id": `${canonical}#articulo`,
      "headline": p.title,
      "description": p.description,
      "url": canonical,
      "mainEntityOfPage": { "@id": `${canonical}#webpage` },
      "inLanguage": "es-ES",
      "datePublished": p.date,
      "dateModified": p.updated,
      "articleSection": p.tema,
      "wordCount": p.words,
      "image": IMAGEN_POST,
      "author": PERSONA,
      "publisher": { "@id": `${SITE}/#negocio` },
      "isPartOf": { "@type": "Blog", "@id": `${SITE}/blog/#blog`, "name": BLOG_NOMBRE, "url": `${SITE}/blog/` }
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${canonical}#breadcrumb`,
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Inicio", "item": `${SITE}/` },
        { "@type": "ListItem", "position": 2, "name": "Blog", "item": `${SITE}/blog/` },
        { "@type": "ListItem", "position": 3, "name": p.title, "item": canonical }
      ]
    }
  ];
  for (const g of p.extraGraph) graph.push(g);
  if (p.faq.length) {
    graph.push({
      "@type": "FAQPage",
      "mainEntity": p.faq.map((f) => ({ "@type": "Question", "name": f.p, "acceptedAnswer": { "@type": "Answer", "text": stripTags(f.r) } }))
    });
  }

  const shareUrl = encodeURIComponent(canonical);
  const shareText = encodeURIComponent(p.title);
  const updated = p.updated !== p.date ? ` · Actualizado el <time datetime="${p.updated}">${fecha(p.updated)}</time>` : "";

  const toc = p.toc.concat(p.faq.length ? [{ id: "preguntas-frecuentes", text: "Preguntas frecuentes" }] : []);

  return head({
    title: p.metaTitle, description: p.description, canonical, ogType: "article",
    ogTitle: p.title, ogDescription: p.excerpt,
    extraMeta: `
  <meta property="article:published_time" content="${p.date}">
  <meta property="article:modified_time" content="${p.updated}">
  <meta property="article:section" content="${esc(p.tema)}">`,
    schema: { "@context": "https://schema.org", "@graph": graph }, blogCssV: v.css
  }) + `
  <div class="read-progress" aria-hidden="true"><i></i></div>
` + NAV + `
  <main>

    <article class="post">

      <!-- ================= CABECERA ================= -->
      <header class="container post-head">
        <nav class="crumbs" aria-label="Migas de pan">
          <a href="/">Inicio</a><span>›</span><a href="/blog/">Blog</a><span>›</span><span aria-current="page">${esc(p.tema)}</span>
        </nav>
        <div class="post-head-grid">
          <div class="post-head-copy">
            <div class="post-meta-top"><a class="chip ${chip}" href="/blog/?tema=${p.temaSlug}">${esc(p.tema)}</a><span>${p.minutes} min de lectura</span></div>
            <h1 class="post-title">${esc(p.title)}</h1>
            <p class="post-dek">${esc(p.excerpt)}</p>
            <div class="post-byline">
              <img src="${AUTHOR.avatar}" alt="" width="48" height="48">
              <p><a href="${AUTHOR.url}" rel="author">${AUTHOR.name}</a><span>${AUTHOR.role} · <time datetime="${p.date}">${fecha(p.date)}</time>${updated}</span></p>
            </div>
          </div>
          <figure class="post-cover cover"${p.ranking ? "" : ' aria-hidden="true"'}>${coverConEnlaces(p.cover)}</figure>
        </div>
      </header>

      <!-- ================= CUERPO ================= -->
      <div class="post-body-band">
        <div class="container post-layout">

          <aside class="post-aside">
${toc.length > 1 ? `            <details class="post-toc" open>
              <summary>En este artículo</summary>
              <nav aria-label="Índice del artículo">
                <ol>
${toc.map((t) => `                  <li><a href="#${t.id}">${esc(t.text)}</a></li>`).join("\n")}
                </ol>
              </nav>
            </details>` : ""}
${rankingLinks(p, posts)}            <div class="post-aside-cta">
${p.ranking ? `              <strong>${ctaListado(p).titulo}</strong>
              <p>${ctaListado(p).texto}</p>
              ${ctaListado(p).boton.replace("btn-primary", "btn-primary btn-sm")}` : `              <strong>¿Quieres saber cómo está tu web?</strong>
              <p>Te envío un diagnóstico con las tres acciones con más impacto para tu caso. Gratis y sin compromiso.</p>
              <a class="btn btn-primary btn-sm" href="#contacto">Pedir auditoría gratuita</a>`}
            </div>
          </aside>

          <div class="post-content">
${p.takeaways.length ? `            <aside class="post-takeaways" aria-label="Resumen del artículo">
              <p class="post-takeaways-title">En resumen</p>
              <ul>
${p.takeaways.map((t) => `                <li>${t}</li>`).join("\n")}
              </ul>
            </aside>
` : ""}
            <div class="prose">
${p.body}
            </div>
${p.faq.length ? `
            <section class="post-faq">
              <h2 id="preguntas-frecuentes">Preguntas frecuentes</h2>
              <div class="faq-list">
${p.faq.map((f) => `                <details class="faq-item">
                  <summary><h3>${esc(f.p)}</h3></summary>
                  <p class="faq-body">${f.r}</p>
                </details>`).join("\n")}
              </div>
            </section>
` : ""}
            <div class="post-share">
              <span class="post-share-label">Compartir</span>
              <button type="button" data-copy-link>Copiar enlace</button>
              <a href="https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}" target="_blank" rel="noopener nofollow">LinkedIn</a>
              <a href="https://wa.me/?text=${shareText}%20${shareUrl}" target="_blank" rel="noopener nofollow">WhatsApp</a>
            </div>

            <div class="post-author">
              <img src="${AUTHOR.avatar}" alt="${AUTHOR.name}, consultor SEO" width="76" height="76" loading="lazy">
              <div>
                <p class="post-author-kicker">Escrito por</p>
                <p class="post-author-name">${AUTHOR.name}</p>
                <p class="post-author-bio">${AUTHOR.bio}</p>
                <p class="post-author-links"><a href="${AUTHOR.url}">Sobre mí →</a><a href="/casos-de-exito/">Casos de éxito →</a></p>
              </div>
            </div>
          </div>

        </div>
      </div>
    </article>
${related.length ? `
    <!-- ================= RELACIONADOS ================= -->
    <section class="section post-related" id="relacionados">
      <div class="container">
        <div class="post-related-head">
          <h2>Sigue leyendo</h2>
          <a href="/blog/">Ver todos los artículos →</a>
        </div>
        <div class="blog-grid is-filtered">${related.map((r) => card(r)).join("")}
        </div>
      </div>
    </section>
` : ""}${p.ranking ? ctaFinalListado(p) : cta("¿Lo aplicamos a tu web?", "Cuéntame tu caso y pásame tu web. Te diré qué está frenando tu posicionamiento y qué haría primero. La primera auditoría es gratuita.")}
  </main>
` + footer(v.js);
}

/* ---------- lateral de los listados: ciudades principales y resto de la comunidad ---------- */
const CCAA = {
  "Andalucía": ["almeria", "cadiz", "cordoba", "granada", "huelva", "jaen", "malaga", "sevilla"],
  "Aragón": ["huesca", "teruel", "zaragoza"],
  "Canarias": ["las-palmas", "santa-cruz-tenerife"],
  "Castilla-La Mancha": ["albacete", "ciudad-real", "cuenca", "guadalajara", "toledo"],
  "Castilla y León": ["avila", "burgos", "leon", "palencia", "salamanca", "segovia", "soria", "valladolid", "zamora"],
  "Cataluña": ["barcelona", "sabadell", "girona", "lleida", "tarragona"],
  "Comunidad Valenciana": ["alicante", "castellon", "valencia"],
  "Extremadura": ["badajoz", "caceres"],
  "Galicia": ["la-coruna", "lugo", "ourense", "pontevedra"],
  "País Vasco": ["alava", "guipuzcoa", "vizcaya"]
};
const PRINCIPALES = ["barcelona", "madrid", "vizcaya", "valencia", "sevilla"];

/* Ordena las pastillas para que quepan dos por fila siempre que se pueda (ancho en caracteres) */
function porFilas(items, texto, max = 34) {
  const quedan = items.slice().sort((a, b) => texto(b).length - texto(a).length);
  const out = [];
  while (quedan.length) {
    const a = quedan.shift();
    out.push(a);
    const i = quedan.findIndex((b) => texto(a).length + texto(b).length <= max);
    if (i >= 0) out.push(quedan.splice(i, 1)[0]);
  }
  return out;
}

function rankingLinks(p, all) {
  if (!p.ranking) return "";
  const mismos = all.filter((x) => x.ranking && x.ranking.servicio === p.ranking.servicio && !x.ranking.enlace && x.slug !== p.slug);
  const de = (zona) => mismos.find((x) => x.ranking.zona === zona);
  const li = (x) => `                  <li><a href="${x.url}">${esc(x.ranking.ciudad)}</a></li>`;
  const top = PRINCIPALES.map(de).filter(Boolean);
  const ccaa = Object.keys(CCAA).find((k) => CCAA[k].includes(p.ranking.zona));
  const cerca = ccaa ? CCAA[ccaa].filter((z) => !PRINCIPALES.includes(z)).map(de).filter(Boolean) : [];
  // listados por sector y de consultores: se enlazan entre ellos
  const sector = p.ranking.enlace ? all.filter((x) => x.ranking && x.ranking.enlace && x.slug !== p.slug) : [];
  if (!top.length && !cerca.length && !sector.length) return "";
  const nombre = p.ranking.servicio === "seo" ? "Agencias SEO" : "Agencias de marketing digital";
  const bloque = (titulo, items) => items.length ? `              <p class="post-links-title">${esc(titulo)}</p>
              <ul>
${items.map(li).join("\n")}
              </ul>
` : "";
  return `            <nav class="post-links" aria-label="Otros listados de agencias">
${sector.length ? `              <p class="post-links-title">Otros listados</p>
              <ul>
${porFilas(sector, (x) => x.ranking.enlace).map((x) => `                  <li><a href="${x.url}">${esc(x.ranking.enlace)}</a></li>`).join("\n")}
              </ul>
` : ""}${bloque(nombre + " por ciudad", top)}${bloque("Más en " + ccaa, cerca)}            </nav>
`;
}

/* ---------- sitemap ---------- */

function updateSitemap(posts) {
  const file = path.join(ROOT, "sitemap.xml");
  const xml = fs.readFileSync(file, "utf8");
  const lines = xml.split(/\r?\n/).filter((l) => !l.includes(`${SITE}/blog/`));
  const close = lines.findIndex((l) => l.includes("</urlset>"));
  if (close < 0) { console.warn("! sitemap.xml sin </urlset>, no se actualiza"); return; }
  const last = posts.reduce((a, p) => (p.updated > a ? p.updated : a), "0000-00-00");
  const entries = [
    `  <url><loc>${SITE}/blog/</loc><lastmod>${last}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
  ].concat(posts.map((p) => `  <url><loc>${SITE}${p.url}</loc><lastmod>${p.updated}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>`));
  lines.splice(close, 0, ...entries);
  fs.writeFileSync(file, lines.join("\n"));
}

/* ---------- ejecución ---------- */

const files = fs.readdirSync(SRC).filter((f) => f.endsWith(".html")).sort();
if (!files.length) fail("contenido/blog", "no hay artículos");

/* ---------- llms.txt: resumen de la web con sus páginas principales, en Markdown ---------- */
function updateLlms(posts) {
  const texto = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  // enlace a una página propia, con el título sin la marca y su meta descripción
  const pagina = (url, nombre) => {
    const html = fs.readFileSync(path.join(ROOT, url, "index.html"), "utf8");
    const titulo = nombre || texto(/<title>([^<]*)/.exec(html)[1]).split(" | ")[0];
    return `- [${titulo}](${SITE}${url}): ${texto(/name="description" content="([^"]*)/.exec(html)[1])}`;
  };
  const servicios = fs.readdirSync(ROOT).filter((d) => /^consultor-/.test(d) && d !== "consultor-seo").sort();
  const ciudades = PRINCIPALES.filter((z) => fs.existsSync(path.join(ROOT, "consultor-seo", z, "index.html")));
  const deBlog = (p) => `- [${p.title}](${SITE}${p.url}): ${p.description}`;
  const md = `# Sergio Galo's, consultor SEO

> ${AUTHOR.bio.replace("Trabajo con", "Trabaja con")} Tiene la base en Sabadell (Barcelona) y atiende en remoto a toda España.

Sergio Galo's es la marca de Sergio García, que también dirige la agencia Nova Marketing. La consultoría mensual parte de 300 € al mes, sin permanencia, y la auditoría SEO completa de 900 €. Teléfono: 644 738 270.

## Servicios

${servicios.map((d) => pagina(`/${d}/`)).join("\n")}

## Sobre Sergio y contacto

${pagina("/", "Inicio")}
${pagina("/sobre-mi/", "Sobre mí")}
${pagina("/casos-de-exito/", "Casos de éxito")}
${pagina("/contacto/", "Contacto")}

## Guías de SEO

${posts.filter((p) => !p.ranking).map(deBlog).join("\n")}

## Optional

Consultor SEO por ciudad:

${ciudades.map((z) => pagina(`/consultor-seo/${z}/`)).join("\n")}

Listados de agencias y consultores. El primer puesto es un espacio destacado, que ocupan Nova Marketing o Sergio Galo's:

${posts.filter((p) => p.ranking).map(deBlog).join("\n")}
`;
  fs.writeFileSync(path.join(ROOT, "llms.txt"), md);
}

let posts = files.map((f) => readPost(path.join(SRC, f)));

const RANK = path.join(ROOT, "contenido", "rankings");
if (fs.existsSync(RANK)) {
  const sponsorsFile = path.join(ROOT, "contenido", "patrocinadores.json");
  const sponsors = fs.existsSync(sponsorsFile) ? JSON.parse(fs.readFileSync(sponsorsFile, "utf8")) : {};
  for (const f of fs.readdirSync(RANK).filter((x) => x.endsWith(".json")).sort()) posts.push(readRanking(path.join(RANK, f), sponsors));
}
// publicación programada: lo que tiene fecha futura no se genera hasta que llega su día
// (hora de Madrid). BLOG_HOY=AAAA-MM-DD permite simular otra fecha.
const HOY = process.env.BLOG_HOY || new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
const programados = posts.filter((p) => p.date > HOY).sort((a, b) => a.date.localeCompare(b.date));
posts = posts.filter((p) => p.date <= HOY);

// píldoras de servicio de los listados: enlace al listado nacional del servicio solo si ya está publicado
const publicados = new Set(posts.map((p) => p.slug));
for (const p of posts) {
  p.body = p.body.replace(/<span class="chip ([^"]*)" data-srv="([^"]+)">([^<]*)<\/span>/g, (m, cls, slug, txt) =>
    publicados.has(slug) && slug !== p.slug
      ? `<a class="chip ${cls}" href="/blog/${slug}/">${txt}</a>`
      : `<span class="chip ${cls}">${txt}</span>`);
}

// destacado primero, después por fecha (el más reciente arriba)
posts.sort((a, b) => (b.featured - a.featured) || b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "es"));

// dentro de un mismo día los artículos se reparten entre los listados en vez de ir todos juntos.
// Los listados del día van primero los de SEO y por orden de ciudad.
const ORDEN_LISTADOS = ["barcelona", "madrid", "zaragoza", "sevilla", "valencia", "vizcaya", "sabadell"];
const pesoListado = (p) => {
  const i = ORDEN_LISTADOS.indexOf(p.ranking.zona);
  return (p.ranking.servicio === "seo" ? 0 : 100) + (i < 0 ? 99 : i);
};
function intercalar(lista) {
  const out = lista.filter((p) => p.featured);
  const resto = lista.filter((p) => !p.featured);
  for (let i = 0; i < resto.length; ) {
    let j = i;
    while (j < resto.length && resto[j].date === resto[i].date) j++;
    const grupo = resto.slice(i, j);
    const arts = grupo.filter((p) => !p.ranking);
    const lists = grupo.filter((p) => p.ranking).sort((a, b) => pesoListado(a) - pesoListado(b) || a.title.localeCompare(b.title, "es"));
    let a = 0, l = 0;
    for (let k = 0; k < grupo.length; k++) {
      const tocan = Math.floor(((k + 1) * arts.length) / grupo.length);
      out.push((a < tocan || l >= lists.length) ? arts[a++] : lists[l++]);
    }
    i = j;
  }
  return out;
}
posts = intercalar(posts);

const v = { css: hash(path.join(OUT, "blog.min.css")), js: hash(path.join(OUT, "blog.min.js")) };

// se borran las carpetas de artículos generados que ya no tienen fuente
for (const d of fs.readdirSync(OUT, { withFileTypes: true })) {
  if (!d.isDirectory() || posts.some((p) => p.slug === d.name)) continue;
  const idx = path.join(OUT, d.name, "index.html");
  if (fs.existsSync(idx) && fs.readFileSync(idx, "utf8").includes(MARK)) {
    fs.rmSync(path.join(OUT, d.name), { recursive: true });
    console.log(`- eliminado /blog/${d.name}/`);
  }
}

fs.writeFileSync(path.join(OUT, "index.html"), renderIndex(posts, v));
for (const p of posts) {
  fs.mkdirSync(path.join(OUT, p.slug), { recursive: true });
  fs.writeFileSync(path.join(OUT, p.slug, "index.html"), renderPost(p, posts, v));
  console.log(`✓ ${p.url}  ${p.words} palabras · ${p.minutes} min · ${p.tema}`);
}
updateSitemap(posts);
updateLlms(posts);
console.log(`\n${posts.length} artículos generados en /blog/. sitemap.xml y llms.txt actualizados.`);
if (programados.length) console.log(`${programados.length} programados. Próximo: ${programados[0].url} el ${programados[0].date}`);
