// sergiogalos.es — interacciones de la landing

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Aviso de cookies (Consent Mode v2) ----------
   Va primero para que un fallo en otra parte del archivo no impida mostrarlo.
   La elección se guarda 12 meses en localStorage (sg_consent). El valor por defecto
   (denegado) se fija en el <head> de cada página antes de cargar Google Tag Manager.
   Ese mismo script del <head> añade la clase sg-aviso a <html> cuando no hay elección,
   para que la página salga desenfocada desde el primer pintado hasta que se elige. */

(function () {
  const CLAVE = "sg_consent";
  const DOCE_MESES = 365 * 24 * 60 * 60 * 1000;
  let aviso = null;
  let origen = null;

  const leer = () => {
    try {
      const c = JSON.parse(localStorage.getItem(CLAVE));
      if (c && (c.v === "granted" || c.v === "denied") && Date.now() - c.ts < DOCE_MESES) return c;
    } catch (e) { /* sin almacenamiento */ }
    return null;
  };

  // Al rechazar se borran las cookies de Google Analytics y los datos de origen guardados
  const borrarAnalitica = () => {
    try {
      localStorage.removeItem("sg_attr_first");
      localStorage.removeItem("sg_attr_visits");
      sessionStorage.removeItem("sg_attr_session");
    } catch (e) { /* sin almacenamiento */ }
    const dominio = location.hostname.replace(/^www\./, "");
    document.cookie.split(";").forEach((par) => {
      const nombre = par.split("=")[0].trim();
      if (!/^_ga(_|$)/.test(nombre)) return;
      document.cookie = nombre + "=; Max-Age=0; path=/";
      document.cookie = nombre + "=; Max-Age=0; path=/; domain=." + dominio;
    });
  };

  // En las páginas legales el aviso no bloquea nada: tienen que poder leerse antes de elegir
  const legal = location.pathname.indexOf("/politica-de-") === 0;
  const raiz = document.documentElement;
  let modalAbierto = false;

  // Desenfoque detrás mientras el aviso está abierto. El velo (html.sg-aviso body::after) tapa
  // los clics y el foco de teclado se queda dentro del aviso. No se usa «inert» en toda la página
  // porque obliga a recalcular los estilos de todo el documento y retrasa el primer pintado.
  const bloquear = (si) => {
    modalAbierto = si && !legal;
    raiz.classList.toggle("sg-aviso", modalAbierto);
  };

  document.addEventListener("focusin", (e) => {
    if (modalAbierto && aviso && !aviso.contains(e.target)) aviso.focus({ preventScroll: true });
  });

  const cerrar = () => {
    if (aviso) aviso.hidden = true;
    bloquear(false);
    if (origen && document.contains(origen)) origen.focus();
    origen = null;
  };

  const BOTON_ACEPTAR = '<button type="button" class="btn cookie-aceptar" data-consent="granted">Aceptar</button>';
  const CARA_TRISTE =
    '<svg class="cookie-triste" viewBox="0 0 64 64" width="52" height="52" aria-hidden="true" focusable="false">' +
    '<circle cx="32" cy="32" r="30" fill="#ffcc4d"/>' +
    '<path d="M12 20 L24 14.5 M52 20 L40 14.5" stroke="#0b1526" stroke-width="3.2" stroke-linecap="round" fill="none"/>' +
    '<circle cx="20" cy="26" r="3.4" fill="#0b1526"/><circle cx="44" cy="26" r="3.4" fill="#0b1526"/>' +
    '<path d="M17 30 h6 v17 a3 3 0 0 1 -6 0 z M41 30 h6 v17 a3 3 0 0 1 -6 0 z" fill="#8fd0ff"/>' +
    '<path d="M24.5 52 Q32 37 39.5 52 Q32 48.5 24.5 52 Z" fill="#0b1526"/>' +
    '<path class="lagrima" d="M20 46 C17.5 51 17.5 53.5 20 55 C22.5 53.5 22.5 51 20 46 Z" fill="#3d8bfd"/>' +
    '<path class="lagrima lagrima-2" d="M44 46 C41.5 51 41.5 53.5 44 55 C46.5 53.5 46.5 51 44 46 Z" fill="#3d8bfd"/>' +
    "</svg>";

  // "inicial": aviso con desenfoque detrás. "rechazado": recordatorio con la cara triste, sin bloquear la página
  const PLANTILLAS = {
    inicial:
      '<p class="cookie-aviso-titulo" id="cookie-aviso-titulo">Cookies de analítica</p>' +
      '<p class="cookie-aviso-texto" id="cookie-aviso-texto">Uso cookies de Google Analytics y guardo en tu navegador desde dónde llegas a la web. Me sirve para saber qué páginas se leen y qué canales traen contactos. Solo se activan si aceptas, y puedes cambiar tu elección cuando quieras en «Configurar cookies», al pie de la página. Más información en la <a href="/politica-de-cookies/">política de cookies</a>.</p>' +
      '<div class="cookie-aviso-botones">' +
      '<button type="button" class="btn cookie-rechazar" data-consent="denied">Rechazar</button>' +
      BOTON_ACEPTAR +
      "</div>",
    rechazado:
      '<button type="button" class="cookie-cerrar" data-cookie-cerrar aria-label="Cerrar este aviso">×</button>' +
      '<div class="cookie-aviso-cabeza">' + CARA_TRISTE +
      '<p class="cookie-aviso-titulo" id="cookie-aviso-titulo">Vaya, me dejas a ciegas</p></div>' +
      '<p class="cookie-aviso-texto" id="cookie-aviso-texto">Respeto tu decisión y no guardo ninguna cookie de analítica. Si cambias de opinión, acéptalas aquí y me ayudarás a saber qué contenido te sirve.</p>' +
      '<div class="cookie-aviso-botones is-solo">' + BOTON_ACEPTAR + "</div>",
  };

  const crear = () => {
    aviso = document.createElement("div");
    aviso.setAttribute("role", "dialog");
    aviso.setAttribute("aria-labelledby", "cookie-aviso-titulo");
    aviso.setAttribute("aria-describedby", "cookie-aviso-texto");
    aviso.tabIndex = -1;
    aviso.addEventListener("click", (e) => {
      const b = e.target.closest("[data-consent]");
      if (b) guardar(b.getAttribute("data-consent"));
      else if (e.target.closest("[data-cookie-cerrar]")) descartar();
    });
    // Escape solo cierra si ya hay una elección guardada: en la primera visita hay que elegir
    aviso.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !leer()) return;
      if (aviso.classList.contains("is-rechazado")) descartar();
      else cerrar();
    });
    document.body.insertBefore(aviso, document.body.firstChild);
  };

  const mostrar = (estado, foco) => {
    if (!aviso) crear();
    const modal = estado === "inicial" && !legal;
    aviso.className = "cookie-aviso" + (estado === "rechazado" ? " is-rechazado" : "");
    aviso.innerHTML = PLANTILLAS[estado];
    if (modal) aviso.setAttribute("aria-modal", "true");
    else aviso.removeAttribute("aria-modal");
    aviso.hidden = false;
    bloquear(modal);
    if (foco === "despues") {
      // Al cargar la página el foco se mueve tras el primer pintado, para no forzar el diseño antes
      requestAnimationFrame(() => setTimeout(() => { if (!aviso.hidden) aviso.focus({ preventScroll: true }); }, 0));
    } else if (foco) {
      aviso.focus({ preventScroll: true });
    }
  };

  const guardar = (v) => {
    const c = { v, ts: Date.now() };
    try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch (e) { /* sin almacenamiento */ }
    if (typeof window.gtag === "function") window.gtag("consent", "update", { analytics_storage: v });
    if (v === "denied") borrarAnalitica();
    try { window.dispatchEvent(new CustomEvent("sg:consent", { detail: c })); } catch (e) { /* navegador antiguo */ }
    // Al rechazar, la página queda libre pero el recordatorio sigue a la vista por si cambia de opinión
    if (v === "denied") mostrar("rechazado", true);
    else cerrar();
  };

  // La × del recordatorio: se guarda que lo ha cerrado y no vuelve a salir (la elección sigue siendo rechazar)
  const descartar = () => {
    const c = leer();
    if (c) {
      try { localStorage.setItem(CLAVE, JSON.stringify(Object.assign({}, c, { cerrado: true }))); } catch (e) { /* sin almacenamiento */ }
    }
    cerrar();
  };

  // «Configurar cookies» del pie y de la política de cookies
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cookie-settings]");
    if (!b) return;
    e.preventDefault();
    origen = b;
    mostrar("inicial", true);
  });

  // Sin elección: aviso en cuanto se ejecuta este archivo (la página ya está desenfocada detrás).
  // Rechazado y sin cerrar: el recordatorio sigue en cada página.
  // El aviso se crea justo después del primer pintado: el velo ya lo pone el CSS desde el <head>,
  // así nada del aviso compite con el pintado del contenido principal (LCP).
  const elegido = leer();
  if (!elegido) requestAnimationFrame(() => setTimeout(() => mostrar("inicial", !legal), 0));
  else if (elegido.v === "denied" && !elegido.cerrado) mostrar("rechazado", false);
})();

/* ---------- Barra de búsqueda: consultas que escriben tus clientes ---------- */

const DEFAULT_QUERIES = [
  "consultor seo",
  "mi web no aparece en google",
  "cómo salir primero en google",
  "auditoría seo para mi negocio",
  "posicionar mi web en google"
];

const queryEl = document.getElementById("query");

// Cada página puede definir sus propias consultas en data-queries (JSON)
let QUERIES = DEFAULT_QUERIES;
if (queryEl && queryEl.dataset.queries) {
  try {
    const custom = JSON.parse(queryEl.dataset.queries);
    if (Array.isArray(custom) && custom.length) QUERIES = custom;
  } catch (e) { /* se mantienen las consultas por defecto */ }
}

if (queryEl && !reducedMotion) {
  let qIndex = 0;
  let charIndex = QUERIES[0].length;
  let deleting = true;

  const tick = () => {
    const current = QUERIES[qIndex];

    if (deleting) {
      charIndex--;
      queryEl.textContent = current.slice(0, charIndex);
      if (charIndex === 0) {
        deleting = false;
        qIndex = (qIndex + 1) % QUERIES.length;
        setTimeout(tick, 400);
        return;
      }
      setTimeout(tick, 32);
    } else {
      charIndex++;
      queryEl.textContent = QUERIES[qIndex].slice(0, charIndex);
      if (charIndex === QUERIES[qIndex].length) {
        deleting = true;
        setTimeout(tick, 2600);
        return;
      }
      setTimeout(tick, 55 + Math.random() * 60);
    }
  };

  setTimeout(tick, 2200);
}

/* ---------- Web obligatoria con casilla "No tengo web" (todos los formularios con input[name="url"]) ---------- */

(function () {
  var URL_RE = /^(https?:\/\/)?(www\.)?([a-z0-9áéíóúàèòïüñç-]+\.)+[a-z]{2,24}(:\d{2,5})?(\/\S*)?$/i;
  var ca = (document.documentElement.lang || "es").toLowerCase().indexOf("ca") === 0;
  var T = ca
    ? { noweb: "No tinc web", business: "Nom del negoci *", invalid: "Introdueix una web vàlida, per exemple: lamevaempresa.com" }
    : { noweb: "No tengo web", business: "Nombre del negocio *", invalid: "Introduce una web válida, por ejemplo: miempresa.com" };

  var forms = document.querySelectorAll("form");
  for (var i = 0; i < forms.length; i++) {
    (function (form) {
      var url = form.querySelector('input[name="url"]');
      if (!url || form.hasAttribute("data-wizard")) return;
      var formId = form.id || "form";

      url.required = true;
      url.setAttribute("autocomplete", "url");
      url.setAttribute("inputmode", "url");
      if (!url.placeholder) url.placeholder = "www.miempresa.com";
      var field = url.closest(".field") || url.parentNode;
      var labelText = field.querySelector("span");
      if (labelText && !/\*\s*$/.test(labelText.textContent)) labelText.textContent = labelText.textContent.replace(/\s*$/, "") + " *";

      var validar = function () {
        var v = url.value.trim();
        url.setCustomValidity(v && !URL_RE.test(v) ? T.invalid : "");
      };
      url.addEventListener("input", validar);
      url.addEventListener("blur", function () { url.value = url.value.trim(); validar(); });

      // Casilla "No tengo web"
      var check = document.createElement("label");
      check.className = "field field-check field-noweb";
      var cb = document.createElement("input");
      cb.type = "checkbox"; cb.name = "no_web"; cb.value = "1"; cb.id = formId + "-no-web";
      var cbText = document.createElement("span"); cbText.textContent = T.noweb;
      check.appendChild(cb); check.appendChild(cbText);

      // Campo "Nombre del negocio" (oculto hasta marcar la casilla)
      var biz = document.createElement("label");
      biz.className = "field field-business";
      biz.hidden = true;
      var bizText = document.createElement("span"); bizText.textContent = T.business;
      var bizInput = document.createElement("input");
      bizInput.type = "text"; bizInput.name = "business"; bizInput.maxLength = 120;
      bizInput.setAttribute("autocomplete", "organization"); bizInput.disabled = true;
      biz.appendChild(bizText); biz.appendChild(bizInput);

      field.insertAdjacentElement("afterend", check);
      check.insertAdjacentElement("afterend", biz);

      var toggle = function () {
        var on = cb.checked;
        field.hidden = on; url.disabled = on; url.required = !on;
        if (on) url.setCustomValidity("");
        biz.hidden = !on; bizInput.disabled = !on; bizInput.required = on;
      };
      cb.addEventListener("change", toggle);
      toggle();
    })(forms[i]);
  }
})();

/* ---------- Formulario por pasos (data-wizard) ---------- */

(function () {
  var form = document.querySelector("form[data-wizard]");
  if (!form) return;
  var URL_RE = /^(https?:\/\/)?(www\.)?([a-z0-9áéíóúàèòïüñç-]+\.)+[a-z]{2,24}(:\d{2,5})?(\/\S*)?$/i;
  var steps = form.querySelectorAll(".wizard-step");
  var bars = form.querySelectorAll(".wizard-progress i");
  var url = form.querySelector('input[name="url"]');
  var biz = form.querySelector('input[name="business"]');
  var noWeb = form.querySelector('input[name="no_web"]');
  var title1 = steps[0].querySelector(".wizard-title");
  var next1 = steps[0].querySelector(".wizard-next");
  var current = 1;

  function show(n, noFocus) {
    current = n;
    for (var i = 0; i < steps.length; i++) steps[i].classList.toggle("is-active", i === n - 1);
    for (var j = 0; j < bars.length; j++) bars[j].classList.toggle("is-on", j < n);
    var first = steps[n - 1].querySelector("input:not([type=hidden]):not([disabled]):not(.hp)");
    if (!noFocus && first && first.type !== "radio" && first.type !== "checkbox") setTimeout(function () { first.focus({ preventScroll: true }); }, 30);
  }
  function err(n, msg) { steps[n - 1].querySelector(".wizard-error").textContent = msg || ""; }

  function toggleNoWeb() {
    var on = noWeb.checked;
    url.closest(".field").hidden = on; url.disabled = on; url.required = !on;
    biz.closest(".field").hidden = !on; biz.disabled = !on; biz.required = on;
    title1.textContent = on ? title1.getAttribute("data-title-noweb") : title1.getAttribute("data-title-web");
    next1.textContent = on ? "Continuar →" : "Analizar mi web →";
    err(1, "");
    (on ? biz : url).focus({ preventScroll: true });
  }
  noWeb.addEventListener("change", toggleNoWeb);

  function validStep1() {
    if (noWeb.checked) {
      var b = biz.value.trim();
      if (b.length < 2) { err(1, "Escribe el nombre de tu negocio"); biz.focus(); return false; }
    } else {
      var u = url.value.trim(); url.value = u;
      if (!URL_RE.test(u)) { err(1, "Introduce una web válida, por ejemplo: miempresa.com"); url.focus(); return false; }
    }
    err(1, ""); return true;
  }

  next1.addEventListener("click", function () { if (validStep1()) show(2); });
  [url, biz].forEach(function (el) {
    el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); next1.click(); } });
  });

  var radios = form.querySelectorAll('input[name="objetivo"]');
  for (var r = 0; r < radios.length; r++) radios[r].addEventListener("change", function () { err(2, ""); show(3); });

  var backs = form.querySelectorAll(".wizard-back");
  for (var k = 0; k < backs.length; k++) backs[k].addEventListener("click", function () { show(Math.max(1, current - 1)); });

  // Si el envío llega con algo inválido de pasos anteriores, vuelve a ese paso
  form.addEventListener("submit", function (e) {
    if (!validStep1()) { e.preventDefault(); e.stopImmediatePropagation(); show(1); return; }
    if (!form.querySelector('input[name="objetivo"]:checked')) { e.preventDefault(); e.stopImmediatePropagation(); show(2); err(2, "Elige una opción"); }
  }, true);


  show(1, true);
})();

/* ---------- Formulario de contacto: envío sin recargar ---------- */

const contactForm = document.getElementById("form-contacto");

if (contactForm) {
  const status = contactForm.querySelector(".form-status");
  const submit = contactForm.querySelector(".form-submit");

  contactForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.className = "form-status";

    if (!contactForm.checkValidity()) {
      contactForm.reportValidity();
      return;
    }
    if (contactForm.elements._honey && contactForm.elements._honey.value) return; // bot

    submit.disabled = true;
    const label = submit.textContent;
    submit.textContent = "Enviando…";

    const data = {};
    new FormData(contactForm).forEach((v, k) => { data[k] = v; });

    try {
      const res = await fetch(contactForm.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        let detalle = "";
        try { const j = await res.json(); detalle = j.error ? j.error + (j.codigo ? " (" + j.codigo + ")" : "") : (j.codigo ? "(" + j.codigo + ")" : ""); } catch (e) { /* sin cuerpo */ }
        throw new Error("HTTP " + res.status + (detalle ? " " + detalle : ""));
      }
      status.textContent = "Recibido. Te respondo personalmente en menos de 24 horas laborables.";
      status.classList.add("is-ok");
      var eventId = (contactForm.elements.eventId && contactForm.elements.eventId.value) || "";
      try { sessionStorage.setItem("sg_lead_ok", JSON.stringify({ t: Date.now(), page: location.pathname, eventId: eventId })); } catch (e) {}
      if (window.dataLayer) window.dataLayer.push({ event: "form_contacto_enviado", event_id: eventId, form_page: location.pathname });
      contactForm.reset();
      window.location.href = "/gracias/";
    } catch (err) {
      const srv = err && err.message ? err.message.replace(/^HTTP (\d+)\s?/, "") : "";
      status.textContent = (/^HTTP 400/.test(err && err.message) && srv)
        ? srv
        : "No se ha podido enviar. Llámame al 644 738 270 o escríbeme por WhatsApp." + (srv ? " " + srv : "");
      status.classList.add("is-err");
    } finally {
      submit.disabled = false;
      submit.textContent = label;
    }
  });
}

/* ---------- Nav: línea inferior al hacer scroll ---------- */

const nav = document.getElementById("nav");

const onScroll = () => {
  nav.classList.toggle("scrolled", window.scrollY > 8);
};

window.addEventListener("scroll", onScroll, { passive: true });
// la primera comprobación espera a que la página haya cargado: leer scrollY antes obliga a calcular todo el diseño
window.addEventListener("load", onScroll, { once: true });

/* ---------- Aparición al hacer scroll ---------- */

const revealEls = document.querySelectorAll(".reveal");

if (reducedMotion || !("IntersectionObserver" in window)) {
  revealEls.forEach((el) => el.classList.add("visible"));
} else {
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
  );

  revealEls.forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
    io.observe(el);
  });
}
