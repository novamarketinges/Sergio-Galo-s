/* sergiogalos.es · listados de agencias por servicio y ciudad.
   Lo usa scripts/build-blog.js. Cada archivo de contenido/rankings/*.json
   se convierte en un artículo del blog con el tema "Agencias" (o "Consultores").
   Formato de los datos: ver contenido/rankings/LEEME.md */

const fs = require("fs");
const path = require("path");

/* La descripcion puede ser un texto o una lista de parrafos. */
function descParas(d) {
  return (Array.isArray(d) ? d : String(d || "").split(/\n\s*\n/)).map((x) => String(x).trim()).filter(Boolean);
}
function descHtml(d, pad) {
  return descParas(d).map((x) => `<p class="agency-desc">${escHtml(x)}</p>`).join("\n" + pad);
}
function escHtml(x) {
  return String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* Servicios de cada agencia: lista de píldoras. Cada píldora apunta al listado
   nacional "mejores agencias <servicio> de España" (blog/mejores-agencias-<servicio>-espana/).
   build-blog.js convierte la píldora en enlace solo cuando ese listado está publicado. */
function srvSlug(nombre) {
  const s = String(nombre).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `mejores-agencias-${s}-espana`;
}
/* Con "paginas" (servicio -> URL propia) la píldora enlaza a la página del servicio, no al listado.
   Con listado = false (fichas de consultores) la píldora nunca enlaza a un listado de agencias. */
function srvHtml(list, cls, pad, paginas = {}, listado = true) {
  if (!list || !list.length) return "";
  const items = list.map((x) => paginas[x] ? `${pad}    <li><a class="chip ${cls}" href="${escHtml(paginas[x])}">${escHtml(x)}</a></li>` : `${pad}    <li><span class="chip ${cls}"${listado ? ` data-srv="${srvSlug(x)}"` : ""}>${escHtml(x)}</span></li>`).join("\n");
  return `<div class="agency-services">
${pad}  <p class="agency-services-title">Servicios</p>
${pad}  <ul class="agency-tags">
${items}
${pad}  </ul>
${pad}</div>`;
}

/* Páginas de servicio del destacado. "SEO" va a la página de la ciudad del listado si existe. */
function paginasDe(sp, zona, root) {
  const out = Object.assign({}, sp.paginas);
  for (const [srv, url] of Object.entries(out)) {
    if (!fs.existsSync(path.join(root, url, "index.html"))) throw new Error(`la página ${url} del servicio "${srv}" no existe`);
  }
  if (out.SEO && fs.existsSync(path.join(root, "consultor-seo", zona, "index.html"))) out.SEO = `/consultor-seo/${zona}/`;
  return out;
}

/* ----- datos estructurados de cada ficha ----- */

/* "Calle X, 1 · 28001 Alcorcón (Madrid)" -> PostalAddress. Devuelve null si no es una dirección concreta. */
function direccionLd(txt) {
  const partes = String(txt || "").split(" · ");
  const m = /^(?:(\d{5}) )?([^(,\d]+?)(?:(?: \(|, )([^)]+)\)?)?$/.exec(partes.pop().trim());
  if (!m || / y |^España$|^Trabaja|^Consultor/.test(m[2])) return null;
  return {
    "@type": "PostalAddress",
    ...(partes.length ? { "streetAddress": partes.join(", ") } : {}),
    ...(m[1] ? { "postalCode": m[1] } : {}),
    "addressLocality": m[2],
    ...(m[3] ? { "addressRegion": m[3] } : {}),
    "addressCountry": "ES"
  };
}

/* Persona u organización de la ficha, solo con datos que se ven en la página.
   La URL de su web solo sale si paga (igual que el enlace). Sergio Galo's apunta a la entidad del sitio. */
function entidad(a, id, persona, SITE) {
  if (a.interno) return { "@type": "ProfessionalService", "@id": `${SITE}/#negocio`, "name": "Sergio Galo's, Consultor SEO", "url": `${SITE}/`,
    "image": `${SITE}/images/consultor-seo.png`, "telephone": "+34644738270", "priceRange": "€€",
    "address": { "@type": "PostalAddress", "addressLocality": "Sabadell", "addressRegion": "Barcelona", "addressCountry": "ES" } };
  const dir = direccionLd(a.direccion);
  const alias = persona && /^(.+?) \((.+)\)$/.exec(a.nombre);
  return {
    "@type": persona ? "Person" : "Organization",
    "@id": id,
    "name": alias ? alias[1] : a.nombre,
    ...(alias ? { "alternateName": alias[2] } : {}),
    ...(persona ? { "jobTitle": /^\S*ora\b/.test(a.descripcion) ? "Consultora SEO" : "Consultor SEO" } : {}),
    "description": a.descripcion,
    ...(a.patrocinado || a.pagado === true ? { "url": a.web } : {}),
    ...(dir ? { "address": dir } : {}),
    ...(a.servicios.length ? { "knowsAbout": a.servicios } : {})
  };
}

/* Datos de la ficha de Google Maps (los guarda scripts/google-maps.js en el campo "maps"). */
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function fechaLarga(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return `${d} de ${MESES_LARGOS[m - 1]} de ${y}`;
}
function mapsOk(m) {
  return !!(m && m.encontrado !== false && m.coincide !== false && (m.nombre || m.direccion || m.telefono));
}
const ICONO = {
  dir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>',
  tel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8Z"/></svg>',
  web: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.9 6h-2.95a15.7 15.7 0 0 0-1.38-3.56A8 8 0 0 1 18.9 8ZM12 4.04A14 14 0 0 1 13.9 8h-3.8A14 14 0 0 1 12 4.04ZM4.26 14a8.2 8.2 0 0 1 0-4h3.38a16.5 16.5 0 0 0 0 4H4.26Zm.82 2h2.95a15.7 15.7 0 0 0 1.38 3.56A8 8 0 0 1 5.08 16ZM8.03 8H5.08a8 8 0 0 1 4.33-3.56A15.7 15.7 0 0 0 8.03 8ZM12 19.96A14 14 0 0 1 10.1 16h3.8A14 14 0 0 1 12 19.96ZM14.34 14H9.66a14.7 14.7 0 0 1 0-4h4.68a14.7 14.7 0 0 1 0 4Zm.25 5.56A15.7 15.7 0 0 0 15.97 16h2.95a8 8 0 0 1-4.33 3.56ZM16.36 14a16.5 16.5 0 0 0 0-4h3.38a8.2 8.2 0 0 1 0 4h-3.38Z"/></svg>'
};
/* Bloque con los datos tal cual aparecen en la ficha de Google Maps: nombre, dirección, teléfono y web. */
function mapsHtml(m, pad, conEnlace) {
  if (!mapsOk(m)) return "";
  const filas = [];
  if (m.direccion) filas.push(`<li>${ICONO.dir}<span>${escHtml(m.direccion)}</span></li>`);
  if (m.telefono) filas.push(`<li>${ICONO.tel}<a href="tel:${String(m.telefono).replace(/[^+\d]/g, "")}">${escHtml(m.telefono)}</a></li>`);
  if (m.web && conEnlace) filas.push(`<li>${ICONO.web}<a href="${escHtml(m.web)}" target="_blank" rel="nofollow noopener">${escHtml(m.web)}</a></li>`);
  // el enlace a Maps solo sale en las fichas que ha pasado el cliente (manual: true).
  // Sin enlace a la ficha, búsqueda en Maps con el nombre y la dirección tal cual salen en ella.
  const url = !m.manual ? "" : m.url || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([m.nombre, m.direccion].filter(Boolean).join(" "));
  return `<div class="agency-data">
${pad}  <p class="agency-services-title">Ficha en Google Maps</p>
${pad}  <div class="agency-maps">
${m.nombre ? `${pad}    <p class="agency-maps-name">${escHtml(m.nombre)}</p>\n` : ""}${pad}    <ul class="agency-maps-rows">
${filas.map((f) => `${pad}      ${f}`).join("\n")}
${pad}    </ul>
${url ? `${pad}    <a class="agency-maps-link" href="${escHtml(url)}" target="_blank" rel="nofollow noopener">Ver en Google Maps ↗</a>\n` : ""}${pad}  </div>
${pad}</div>`;
}

/* Agencia que ocupa el puesto 1 en todos los listados de agencias, salvo que el JSON
   indique otra en "patrocinador" (o null para dejarlo sin puesto destacado). */
const DESTACADA = "nova-marketing";

/* Textos por servicio. {ciudad} se sustituye por el nombre de la ciudad. */
const SERVICIOS = {
  "seo": {
    nombre: "SEO",
    agencias: "agencias SEO",
    agencia: "agencia SEO",
    consultor: "/consultor-seo/",
    criterios: [
      "Tienen oficina en {ciudad} o en su área y lo indican en su web.",
      "Ofrecen SEO como servicio propio, con página y metodología descritas.",
      "Publican información que se puede comprobar, como servicios, equipo, clientes o casos."
    ],
    elegir: [
      ["Pide casos de tu sector.", "Un proyecto parecido al tuyo dice más que cualquier premio. Pregunta qué se hizo, en cuánto tiempo y cómo se midió."],
      ["Pregunta quién va a llevar tu cuenta.", "En muchas agencias vende un perfil sénior y ejecuta uno júnior. Pide conocer a la persona que hará el trabajo."],
      ["Exige un plan con prioridades.", "La propuesta debería decir qué se hará en los tres primeros meses y por qué en ese orden, no solo un listado de tareas."],
      ["Revisa qué se va a medir.", "Los informes tienen que hablar de contactos, ventas y coste por cliente. Las impresiones y las posiciones sueltas no pagan facturas."],
      ["Lee las condiciones de salida.", "Comprueba si hay permanencia, de quién son los contenidos y los accesos, y qué ocurre con ellos si terminas el contrato."]
    ],
    faq: [
      ["¿Cuánto cuesta contratar una agencia SEO en {ciudad}?", "No hay una tarifa estándar. El precio depende del tamaño de la web, de la competencia del sector y de las horas mensuales de trabajo. Pide siempre un presupuesto que detalle las tareas y las horas incluidas, porque es la única forma de comparar propuestas."],
      ["¿Es mejor una agencia o un consultor SEO?", "Depende del proyecto. Una agencia aporta equipo y capacidad de producción para webs grandes. Un consultor independiente ofrece trato directo con quien hace el trabajo y suele encajar mejor en pymes y proyectos que necesitan criterio más que volumen."],
      ["¿Hace falta que la agencia esté en {ciudad}?", "No es imprescindible, porque el SEO se trabaja en remoto sin problema. La cercanía ayuda si valoras las reuniones presenciales o si tu negocio depende de búsquedas locales y quieres a alguien que conozca la zona."]
    ]
  },
  "marketing-digital": {
    nombre: "marketing digital",
    agencias: "agencias de marketing digital",
    agencia: "agencia de marketing digital",
    consultor: "/consultor-seo-y-sem/",
    criterios: [
      "Tienen oficina en {ciudad} o en su área y lo indican en su web.",
      "Cubren varios canales, como SEO, publicidad de pago, web o contenidos, con equipo propio.",
      "Publican información que se puede comprobar, como servicios, equipo, clientes o casos."
    ],
    elegir: [
      ["Empieza por el objetivo, no por el canal.", "Una buena agencia te preguntará qué quieres conseguir y con qué margen trabajas antes de proponerte redes, anuncios o SEO."],
      ["Pide casos de tu sector.", "Pregunta qué se hizo, cuánto se invirtió y qué resultado dio en ventas o contactos, no en seguidores."],
      ["Aclara qué parte del presupuesto es inversión en anuncios.", "Los honorarios de la agencia y el dinero que va a Google o a Meta deben aparecer separados."],
      ["Pregunta quién va a llevar tu cuenta.", "Pide conocer a la persona que hará el trabajo y cuántas cuentas gestiona."],
      ["Lee las condiciones de salida.", "Las cuentas publicitarias, la web y los datos deben quedar a tu nombre. Comprueba también si hay permanencia."]
    ],
    faq: [
      ["¿Cuánto cuesta una agencia de marketing digital en {ciudad}?", "Depende de los canales que se trabajen y de las horas mensuales. Además de los honorarios, hay que contar la inversión en publicidad, que se paga aparte. Pide un presupuesto que separe las dos partidas y detalle qué incluye cada mes."],
      ["¿Qué servicios debería incluir?", "Lo habitual es SEO, campañas de pago en Google y redes sociales, diseño o mejora de la web y analítica. No todos los negocios necesitan todos los canales. Una pyme local suele obtener más resultado con SEO local y Google Ads que con una gran estrategia de contenidos."],
      ["¿Hace falta que la agencia esté en {ciudad}?", "No es imprescindible, porque casi todo el trabajo se hace en remoto. La cercanía ayuda si valoras las reuniones presenciales o si necesitas producción de fotos y vídeo en tu negocio."]
    ]
  },
  "consultor-seo": {
    nombre: "consultoría SEO",
    agencias: "consultores SEO",
    agencia: "consultor SEO",
    consultor: "/sobre-mi/",
    destacada: "sergio-garcia",
    persona: true,
    criterios: [
      "Trabajan como consultores SEO en España, por cuenta propia o al frente de su consultora.",
      "Tienen web propia, activa y a su nombre o al de su consultora.",
      "Publican información que se puede comprobar, como trayectoria, servicios, clientes, libros o ponencias."
    ],
    elegir: [
      ["Comprueba quién hace el trabajo.", "Algunos consultores ejecutan todo ellos mismos y otros dirigen un equipo. Las dos opciones son válidas, pero conviene saberlo antes de firmar."],
      ["Busca experiencia en tu tipo de web.", "Un medio de comunicación, una tienda online y un negocio local tienen problemas distintos. Pide un caso parecido al tuyo."],
      ["Aclara qué entrega.", "Hay consultores que solo diagnostican y otros que también implementan. Si no tienes equipo técnico, necesitas al segundo."],
      ["Desconfía de las garantías.", "Nadie puede garantizar una posición concreta en Google. Sí se puede comprometer un plan, unos plazos de trabajo y una forma de medir."],
      ["Pregunta por la disponibilidad.", "Una sola persona puede llevar un número limitado de proyectos. Acuerda horas, reuniones y tiempos de respuesta."]
    ],
    faq: [
      ["¿Cuánto cobra un consultor SEO en España?", "Depende de la experiencia, del tamaño de la web y de si incluye la ejecución. Lo habitual es trabajar con una cuota mensual, un precio cerrado por auditoría o una tarifa por horas. Como referencia, mi consultoría mensual parte de 300 € al mes y la auditoría completa de 900 €."],
      ["¿Qué diferencia hay entre un consultor y una agencia SEO?", "Con un consultor hablas con la persona que analiza tu web y toma las decisiones. Una agencia aporta más manos y perfiles distintos, algo útil cuando hay mucho volumen de contenidos o desarrollo."],
      ["¿Hace falta que el consultor esté en mi ciudad?", "No. El SEO se trabaja en remoto sin problema. La cercanía ayuda si valoras las reuniones en persona o si tu negocio depende de búsquedas locales."]
    ]
  }
};

/* Listados por sector (campo "sector" del JSON, con "ciudad": "España").
   criterios, elegir y preguntas sustituyen a los del servicio. */
const SECTORES = {
  "b2b": {
    nombre: "B2B",
    para: "para empresas B2B",
    trabajan: "que trabajan con empresas B2B",
    especialidad: "que trabaja con empresas B2B",
    consultor: ["/consultor-seo-b2b/", "consultor SEO B2B"],
    elegir: [
      ["Pregunta cómo define un contacto cualificado.", "En B2B diez formularios de empresas que encajan valen más que cien de curiosos. La agencia debería acordar contigo qué cuenta y qué no."],
      ["Comprueba que entiende tu ciclo de venta.", "Si la decisión tarda meses y pasa por varias personas, hacen falta contenidos para cada fase y paciencia con los plazos."],
      ["Pide que conecte el marketing con tu CRM.", "Sin ese dato no se sabe qué canal trae clientes, solo cuál trae formularios."],
      ["Mira cómo escribe sobre temas técnicos.", "Pide ejemplos de contenidos para un comprador profesional y pregunta quién los redacta y quién los revisa."],
      ["Lee las condiciones de salida.", "Comprueba si hay permanencia y quién se queda con los contenidos, las cuentas y los datos."]
    ],
    faq: {
      "seo": [
        ["¿Funciona el SEO para empresas B2B?", "Sí, cuando tus compradores buscan en Google soluciones, proveedores o comparativas. Las búsquedas B2B suelen tener poco volumen, pero cada contacto puede valer mucho, así que importa más elegir bien las palabras clave que sumar visitas."],
        ["¿Cuánto tarda en dar contactos?", "Depende de la competencia y del estado de la web. Las primeras mejoras suelen verse en unos meses, y a eso hay que sumar tu propio ciclo de venta hasta cerrar el cliente."],
        ["¿Qué contenidos necesita una web B2B?", "Páginas de servicio o de producto claras, páginas por sector o aplicación, casos de cliente y artículos que respondan a las dudas técnicas que plantea un comprador antes de pedir oferta."]
      ],
      "marketing-digital": [
        ["¿Qué canales funcionan mejor en B2B?", "Depende de cómo te busquen. Si hay demanda activa, SEO y Google Ads suelen ser el punto de partida. Si tienes identificadas las cuentas a las que quieres vender, encajan mejor LinkedIn y el account based marketing."],
        ["¿Qué diferencia hay entre marketing B2B y B2C?", "En B2B compran empresas, con más personas implicadas, importes mayores y procesos más largos. El objetivo no suele ser la venta inmediata, sino generar conversaciones comerciales con las empresas adecuadas."],
        ["¿Necesito un CRM antes de contratar una agencia?", "No es imprescindible para empezar, pero ayuda mucho. Sin un registro de contactos y ventas no se puede saber qué acciones traen clientes."]
      ]
    }
  },
  "industrial": {
    nombre: "sector industrial",
    para: "para el sector industrial",
    trabajan: "que trabajan con empresas industriales",
    especialidad: "que trabaja con empresas industriales",
    consultor: ["/consultor-seo-b2b/", "consultor SEO B2B e industrial"],
    elegir: [
      ["Pide casos de fabricantes o ingenierías.", "Vender maquinaria o componentes no se parece a vender servicios locales. Pregunta qué se hizo y cuántas solicitudes de oferta llegaron."],
      ["Comprueba cómo recoge el conocimiento técnico.", "Los buenos contenidos industriales salen de hablar con tus ingenieros y comerciales. Pregunta cómo organizan esas entrevistas y quién valida los textos."],
      ["Revisa qué haría con tu catálogo.", "Referencias, fichas técnicas y PDF suelen estar mal aprovechados. Una propuesta seria debería mencionarlos."],
      ["Pregunta por la exportación.", "Si vendes fuera, necesitas a alguien que sepa trabajar una web en varios idiomas y mercados."],
      ["Acuerda qué se mide.", "Solicitudes de oferta, llamadas y contactos de distribuidores dicen más que las visitas."]
    ],
    faq: {
      "seo": [
        ["¿Tiene sentido el SEO para una empresa industrial?", "Sí, si tus clientes buscan proveedores, productos o soluciones técnicas en Google. Son búsquedas con poco volumen y muy concretas, por lo que una web bien trabajada puede captar contactos de mucho valor."],
        ["¿Qué palabras clave usa un comprador industrial?", "Suelen ser muy específicas: tipo de máquina o pieza, material, norma, medida, aplicación o la palabra fabricante. El equipo comercial es la mejor fuente para encontrarlas."],
        ["¿Conviene publicar las fichas técnicas en la web?", "Sí, mejor como página que solo en PDF. Una página propia por producto, con especificaciones, aplicaciones y descarga del documento, es más fácil de encontrar y de consultar."]
      ],
      "marketing-digital": [
        ["¿Qué debería incluir un plan de marketing industrial?", "Una web clara con el catálogo bien organizado, SEO, campañas de búsqueda para los productos con más margen, presencia en LinkedIn y un sistema para hacer seguimiento de cada solicitud de oferta."],
        ["¿El marketing digital sustituye a las ferias?", "No tiene por qué. Se complementan. La web y las campañas captan contactos durante todo el año y ayudan a preparar las visitas y a hacer el seguimiento después de la feria."],
        ["¿Es mejor una agencia especializada en industria?", "Ayuda, porque entiende antes el producto y el proceso de compra. Si es generalista, comprueba que tenga casos de empresas parecidas y que dedique tiempo a hablar con tu equipo técnico."]
      ]
    }
  },
  "ecommerce": {
    nombre: "ecommerce",
    para: "para ecommerce",
    trabajan: "que trabajan con tiendas online",
    especialidad: "que trabaja con tiendas online",
    consultor: ["/consultor-seo-ecommerce/", "consultor SEO para ecommerce"],
    elegir: [
      ["Comprueba que conoce tu plataforma.", "Shopify, PrestaShop, WooCommerce y Magento tienen limitaciones distintas. Pide un caso con la que usas tú."],
      ["Habla de margen, no solo de facturación.", "Vender más puede salir caro. La agencia debería preguntar por márgenes, devoluciones y recurrencia antes de proponer nada."],
      ["Pregunta cómo trabaja categorías y fichas.", "Son las páginas que venden. Si la propuesta solo habla de artículos de blog, falta lo principal."],
      ["Aclara quién toca la web.", "Muchos cambios necesitan desarrollo. Deja por escrito si lo hace la agencia, tu equipo o un tercero."],
      ["Protege las migraciones.", "Si vas a cambiar de plataforma, exige un plan de redirecciones y de control del tráfico antes de empezar."]
    ],
    faq: {
      "seo": [
        ["¿Qué trabaja el SEO en una tienda online?", "Sobre todo la arquitectura de categorías, las fichas de producto, el control de filtros y páginas duplicadas, la velocidad y los datos estructurados. El blog suma, pero suele ir después."],
        ["¿Es mejor invertir en SEO o en Google Ads para un ecommerce?", "Lo habitual es combinarlos. Google Ads da ventas desde el principio y permite saber qué productos funcionan. El SEO tarda más, pero reduce la dependencia de la publicidad."],
        ["¿Pierdo posiciones si cambio de plataforma?", "Puede ocurrir si no se planifica. Con un mapa de redirecciones, contenidos equivalentes y control del rastreo tras el cambio, el riesgo baja mucho."]
      ],
      "marketing-digital": [
        ["¿Qué servicios necesita un ecommerce?", "Lo básico es una tienda rápida y bien medida, campañas en Google Shopping y redes, SEO de categorías y email marketing para que los clientes repitan. El orden depende de tu margen y de tu fase."],
        ["¿Cuánto hay que invertir en publicidad?", "No hay una cifra única. Se calcula a partir del margen por pedido y de lo que puedes pagar por conseguir un cliente. Pide que ese cálculo aparezca en la propuesta."],
        ["¿Qué indicadores debo pedir en los informes?", "Ventas, margen, coste de adquisición, tasa de conversión, valor medio del pedido y porcentaje de clientes que repiten, separados por canal."]
      ]
    }
  }
};

function buildRanking(data, sponsors, h) {
  const S = SERVICIOS[data.servicio];
  if (!S) throw new Error(`servicio desconocido "${data.servicio}". Opciones: ${Object.keys(SERVICIOS).join(", ")}`);

  const X = data.sector ? SECTORES[data.sector] : null;
  if (data.sector && !X) throw new Error(`sector desconocido "${data.sector}". Opciones: ${Object.keys(SECTORES).join(", ")}`);

  const { esc, slugify, SITE } = h;
  const ciudad = data.ciudad;
  const ciudadSlug = slugify(ciudad);
  const t = (s) => s.replace(/\{ciudad\}/g, ciudad);
  const year = (data.actualizado || data.fecha).slice(0, 4);

  /* ----- agencias: el patrocinador, si lo hay, ocupa siempre el puesto 1 ----- */

  const list = [];
  let sponsor = null;
  const destacada = data.patrocinador === undefined ? S.destacada || DESTACADA : data.patrocinador;
  if (destacada) {
    const sp = sponsors[destacada];
    if (!sp) throw new Error(`el patrocinador "${destacada}" no está en contenido/patrocinadores.json`);
    const sede = (sp.sedes && sp.sedes[ciudadSlug]) || {};
    sponsor = {
      nombre: sp.nombre,
      marca: sp.marca || sp.nombre,
      web: sp.interno && fs.existsSync(path.join(h.ROOT, "consultor-seo", data.consultor || ciudadSlug, "index.html"))
        ? `${SITE}/consultor-seo/${data.consultor || ciudadSlug}/`
        : (sp.enlaces && sp.enlaces[data.servicio]) || sp.web,
      dominio: sp.web.replace(/^https?:\/\//, "").replace(/\/$/, ""),
      telefono: sp.telefono || "",
      ciudad,
      direccion: sede.direccion || "",
      conSede: !!sede.direccion,
      resenas: mapsOk(sede.maps) && sede.maps.valoracion
        ? `${Number(sede.maps.valoracion).toFixed(1).replace(".", ",")} en Google · ${sede.maps.resenas} reseñas en la ficha de ${ciudad}`
        : sede.resenas || "",
      maps: sede.maps || null,
      servicios: sp.servicios || [],
      paginas: paginasDe(sp, data.consultor || ciudadSlug, h.ROOT),
      descripcion: (sp.descripcion && sp.descripcion[data.servicio]) || "",
      puntos: sp.puntos || [],
      interno: !!sp.interno,
      boton: sp.boton || "",
      relacion: sp.relacion || "",
      patrocinado: true
    };
    list.push(sponsor);
  }
  for (const a of data.agencias) {
    if (!a.nombre || !a.web || !a.descripcion) throw new Error(`a la agencia "${a.nombre || "?"}" le falta nombre, web o descripcion`);
    list.push(Object.assign({ servicios: [], direccion: "", dato: "", ciudad }, a));
  }
  const n = list.length;
  // la destacada no tiene oficina en esta ciudad: los textos no pueden decir que todas la tienen
  const nacional = !!X || !!S.persona;
  const fuera = !!sponsor && !sponsor.conSede && !nacional;

  /* ----- textos que cambian según sea un listado por ciudad, por sector o de consultores ----- */
  const L = S.persona
    ? { col: "Consultor", badge: "Consultor destacado", mini: "Destacado", para: "Para consultores", pregunta: `¿Eres ${S.agencia} y quieres aparecer en este listado?`, tuNombre: "tu nombre y tu web", campoNombre: "Nombre profesional o marca *", campoWeb: "Tu web *", placeholder: "www.miweb.com", cuenta: "Cuéntame quién eres y te respondo con los pasos.", mensaje: "Servicios, especialidad y lo que quieras añadir" }
    : { col: "Agencia", badge: "Agencia destacada", mini: "Destacada", para: "Para agencias", pregunta: X ? `¿Tienes una agencia ${X.especialidad} y quieres aparecer en este listado?` : `¿Tienes una agencia en ${ciudad} y quieres aparecer en este listado?`, tuNombre: "el nombre y la web de tu agencia", campoNombre: "Nombre de la agencia *", campoWeb: "Web de la agencia *", placeholder: "www.miagencia.com", cuenta: "Cuéntame qué agencia es y te respondo con los pasos.", mensaje: X ? "Servicios, casos del sector y lo que quieras añadir" : `Servicios, oficina en ${ciudad} y lo que quieras añadir` };
  const enCiudad = !!S.persona && ciudad !== "España";
  const lugar = X ? X.para : `de ${ciudad}`;
  const listadoDe = X || S.persona ? `${S.agencias} ${lugar}` : ciudad;
  const conQue = X ? X.trabajan : S.persona ? (enCiudad ? `para negocios de ${ciudad}` : `de ${ciudad}`) : fuera ? `para empresas de ${ciudad}` : `con oficina en ${ciudad}`;
  const criterios = X ? [`Trabajan en España y su web indica ${X.trabajan}, o tienen casos o servicios para ese sector.`].concat(S.criterios.slice(1)) : enCiudad ? ["Tienen su base en {ciudad} o en su área, o atienden en remoto a negocios de la zona."].concat(S.criterios.slice(1)) : fuera ? ["Tienen oficina en {ciudad} o en su área, o trabajan para empresas de la zona."].concat(S.criterios.slice(1)) : S.criterios;
  const elegir = X ? X.elegir : S.elegir;
  const faq = X ? X.faq[data.servicio] : S.faq;

  /* ----- tarjetas ----- */

  const host = (u) => u.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  const chips = (arr) => arr.map((x) => `<span class="chip chip-muted">${esc(x)}</span>`).join("");

  const sponsorCard = (a) => `
<article class="agency agency-sponsor" id="${slugify(a.nombre)}">
  <div class="agency-sponsor-top">
    <span class="agency-rank">1</span>
    <span class="agency-badge">${L.badge}</span>
  </div>
  <div class="agency-sponsor-grid">
    <div class="agency-sponsor-main">
      <h3><span class="agency-brand">${esc(a.marca)}</span>${esc(a.nombre)}</h3>
      ${a.direccion ? `<p class="agency-place">${esc(a.direccion)}</p>` : ""}
      ${descHtml(a.descripcion, "      ")}
      ${srvHtml(a.servicios, "chip-srv", "      ", a.paginas, !S.persona)}
      ${mapsHtml(a.maps, "      ", true)}
      <div class="agency-actions">
        ${a.interno ? `<a class="btn btn-primary" href="${a.web.replace(SITE, "")}">${esc(a.boton)}</a>` : `<a class="btn btn-primary" href="${a.web}" target="_blank" rel="sponsored noopener">Visitar ${esc(a.dominio)}</a>`}
        ${!mapsOk(a.maps) && a.telefono ? `<a class="agency-phone" href="tel:${a.telefono.replace(/[^+\d]/g, "")}">${esc(a.telefono)}</a>` : ""}
      </div>
    </div>
    <ul class="agency-points">
      ${a.resenas ? `<li><strong>${esc(a.resenas.split("·")[0].trim())}</strong><span>${esc(a.resenas.split("·").slice(1).join("·").trim() || "reseñas en Google")}</span></li>` : ""}
      ${a.puntos.map((p) => `<li><strong>${esc(p[0])}</strong><span>${esc(p[1])}</span></li>`).join("\n      ")}
    </ul>
  </div>
</article>`;

  // solo las agencias que pagan ("pagado": true) llevan enlace a su web. El resto, solo la mención
  const card = (a, i) => `
<article class="agency" id="${slugify(a.nombre)}">
  <span class="agency-rank">${i + 1}</span>
  <div class="agency-main">
    <h3>${esc(a.nombre)}</h3>
    <p class="agency-place">${esc(a.direccion || a.ciudad)}</p>
    ${descHtml(a.descripcion, "    ")}
    ${srvHtml(a.servicios, "chip-muted chip-srv", "    ", {}, !S.persona)}
    ${mapsHtml(a.maps, "    ", a.pagado === true)}
    ${a.dato || a.pagado === true ? `<div class="agency-foot">
      ${a.dato ? `<span class="agency-fact">${esc(a.dato)}</span>` : "<span></span>"}${a.pagado === true ? `
      <span class="agency-links">
        <a href="${a.web}" target="_blank" rel="sponsored noopener">${esc(host(a.web))} ↗</a>
      </span>` : ""}
    </div>` : ""}
  </div>
</article>`;

  /* ----- texto ----- */

  const intro = (data.intro || [])
    .map((p) => (fuera ? p.replace(/^Esta lista reúne agencias/, `Esta lista reúne a ${esc(sponsor.nombre)}, la agencia que dirijo, y a agencias`) : p))
    .map((p) => `<p>${p}</p>`).join("\n");
  const consultorSlug = data.consultor || ciudadSlug;
  const consultorLocal = fs.existsSync(path.join(h.ROOT, "consultor-seo", consultorSlug, "index.html"));
  const consultorCiudad = consultorLocal ? `/consultor-seo/${consultorSlug}/` : S.consultor;

  const body = `${intro}

<h2 id="listado">${S.persona ? "Los" : "Las"} ${n} ${S.agencias} ${esc(lugar)}</h2>

<p>Resumen rápido antes de entrar en el detalle de cada ${S.persona ? "uno" : "una"}.</p>

<table>
  <thead><tr><th>#</th><th>${L.col}</th><th>Servicios principales</th></tr></thead>
  <tbody>
${list.map((a, i) => `    <tr><td>${i + 1}</td><td><a href="#${slugify(a.nombre)}">${esc(a.nombre)}</a>${a.patrocinado ? ` <span class="agency-mini-badge">${L.mini}</span>` : ""}</td><td>${esc(a.servicios.slice(0, 3).join(", "))}</td></tr>`).join("\n")}
  </tbody>
</table>

<div class="agency-list">
${list.map((a, i) => (a.patrocinado ? sponsorCard(a) : card(a, i))).join("\n")}
</div>

<aside class="agency-join" id="aparecer">
  <div>
    <p class="agency-join-kicker">${L.para}</p>
    <p class="agency-join-title">${esc(L.pregunta)}</p>
    <p class="agency-join-text">Envíame un mensaje con ${L.tuNombre}. ${sponsor ? "Te explico cómo entrar en la selección y qué datos necesito." : "Te explico cómo entrar en la selección. El puesto destacado de " + esc(ciudad) + " está libre."}</p>
  </div>
  <div class="agency-join-actions">
    <button class="btn btn-primary" type="button" data-agency-open>Enviar mensaje</button>
    <span>Respondo en 24 horas laborables</span>
  </div>
</aside>

<dialog class="agency-dialog" id="agency-dialog" aria-labelledby="agency-dialog-title">
  <form class="form" id="form-agencia" action="/api/contacto/" method="POST" novalidate>
    <button class="agency-dialog-close" type="button" data-agency-close aria-label="Cerrar">×</button>
    <p class="agency-join-kicker">${L.para}</p>
    <p class="agency-dialog-title" id="agency-dialog-title">Quiero aparecer en el listado de ${esc(listadoDe)}</p>
    <p class="agency-dialog-sub">${L.cuenta}</p>
    <input type="hidden" name="necesidad" value="Aparecer en el listado de ${esc(S.agencias)} ${esc(lugar)}">
    <label class="field"><span>${L.campoNombre}</span><input type="text" name="business" maxlength="120" autocomplete="organization" required></label>
    <label class="field"><span>${L.campoWeb}</span><input type="text" name="agency_url" inputmode="url" placeholder="${L.placeholder}" autocapitalize="none" spellcheck="false" required></label>
    <div class="agency-dialog-row">
      <label class="field"><span>Tu nombre *</span><input type="text" name="name" autocomplete="name" required></label>
      <label class="field"><span>Teléfono *</span><input type="tel" name="phone" autocomplete="tel" inputmode="tel" minlength="9" required></label>
    </div>
    <label class="field"><span>Email *</span><input type="email" name="email" autocomplete="email" required></label>
    <label class="field"><span>Mensaje</span><textarea name="msg" rows="3" maxlength="2000" placeholder="${esc(L.mensaje)}"></textarea></label>
    <label class="field field-check">
      <input type="checkbox" name="terms" value="1" required>
      <span>He leído y acepto la <a href="/politica-de-privacidad/" target="_blank">política de privacidad</a>.</span>
    </label>
    <input type="text" name="_honey" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button class="btn btn-primary form-submit" type="submit">Enviar mensaje</button>
    <p class="form-status" role="status" aria-live="polite"></p>
  </form>
</dialog>

<h2 id="metodologia">Cómo se ha elaborado esta lista</h2>

<p>${S.persona ? "Para entrar en la selección, un consultor tiene que cumplir tres condiciones." : "Para entrar en la selección, una agencia tiene que cumplir tres condiciones."}</p>

<ul>
${criterios.map((c) => `  <li>${t(c)}</li>`).join("\n")}
</ul>

<p>Los datos de cada ficha salen de la web de ${S.persona ? "cada consultor o de su consultora" : "la propia agencia"} y se revisaron en ${h.mes} de ${year}. No se incluyen precios que no estén publicados.</p>
${(() => {
  const fechas = list.map((a) => a.maps).filter(mapsOk).map((m) => m.consultado).filter(Boolean).sort();
  return fechas.length ? `\n<p>Los datos del bloque «Ficha en Google Maps» se copian tal cual de Google Maps y se consultaron el ${fechaLarga(fechas[fechas.length - 1])}.</p>\n` : "";
})()}

${sponsor ? `<div class="callout">
  <span class="callout-title">Transparencia</span>
  El primer puesto es un espacio destacado. ${esc(sponsor.relacion)} El orden del resto responde a un criterio editorial.${list.some((a) => a.pagado === true) ? " Las fichas con enlace a su web son colaboraciones de pago." : ""}
</div>` : `<p>Ninguna agencia ha pagado por aparecer en esta lista y el orden responde a un criterio editorial.</p>`}

<p>Si ${S.persona ? "eres consultor SEO" : X ? `diriges una agencia ${esc(X.especialidad)}` : `diriges una agencia de ${esc(ciudad)}`} y quieres aparecer o corregir un dato, <a href="#aparecer" data-agency-open>envíame un mensaje</a>.</p>

<h2 id="como-elegir">Cómo elegir ${S.persona ? "un" : "una"} ${S.agencia} ${X ? esc(X.para) : `en ${esc(ciudad)}`}</h2>

<p>Una lista sirve para acotar. La decisión se toma hablando con dos o tres ${S.persona ? "candidatos" : "candidatas"} y comparando sus propuestas con estos criterios.</p>

<ol>
${elegir.map((e) => `  <li><strong>${e[0]}</strong> ${e[1]}</li>`).join("\n")}
</ol>

<p>Si prefieres trabajar con una sola persona que lleve tu proyecto de principio a fin, puedes ver cómo trabajo como <a href="${X ? X.consultor[0] : consultorCiudad}">${X ? X.consultor[1] : `consultor SEO${consultorLocal ? " en " + esc(ciudad) : ""}`}</a>.</p>`;

  /* ----- portada ----- */

  const rows = list.slice(0, 4).map((a, i) => {
    const y = 68 + i * 36;
    const first = i === 0 && !!a.patrocinado;
    return `<g data-ficha="${slugify(a.nombre)}"><rect class="${first ? "cv-blue" : "cv-soft"}" x="72" y="${y}" width="256" height="30" rx="8"/>
  <text class="cv-b ${first ? "cv-t-white" : "cv-t-ink"}" x="84" y="${y + 19}"><tspan class="cv-num">${i + 1}</tspan>  ${esc(a.nombre.length > 24 ? a.nombre.slice(0, 23) + "…" : a.nombre)}</text>
  ${first && a.patrocinado ? `<rect x="252" y="${y + 7}" width="66" height="16" rx="8" fill="#fff" opacity="0.18"/><text class="cv-t-white" x="285" y="${y + 18.5}" text-anchor="middle" style="font-size:8.5px">${L.mini.toLowerCase()}</text>` : ""}</g>`;
  }).join("\n  ");
  const cover = `<svg viewBox="0 0 400 240">
  <rect class="cv-panel" x="56" y="22" width="288" height="196" rx="14"/>
  <text x="74" y="50">${esc(S.agencias)} · ${esc((X ? X.nombre : ciudad).toLowerCase())}</text>
  ${rows}
</svg>`;

  /* ----- datos estructurados ----- */

  const graph = [{
    "@type": "ItemList",
    "@id": `${SITE}${h.url}#listado`,
    "name": `${S.agencias.charAt(0).toUpperCase() + S.agencias.slice(1)} ${lugar}`,
    "numberOfItems": n,
    "itemListElement": list.map((a, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "name": a.nombre,
      "url": `${SITE}${h.url}#${slugify(a.nombre)}`,
      "item": entidad(a, `${SITE}${h.url}#${slugify(a.nombre)}`, !!S.persona, SITE)
    }))
  }];

  const Agencias = S.agencias.charAt(0).toUpperCase() + S.agencias.slice(1);

  return {
    title: `${S.persona ? "Los" : "Las"} ${n} mejores ${S.agencias} ${lugar}`,
    metaTitle: `Mejores ${S.agencias} ${lugar} en ${year} | Sergio Galo's`,
    description: `Selección de ${n} ${S.agencias} ${conQue}. Servicios, especialidad y datos de cada ${S.persona ? "uno" : "una"}, y los criterios para elegir bien antes de pedir presupuesto.`,
    excerpt: `${n} ${S.agencias} ${conQue}, con los servicios y los datos de cada ${S.persona ? "uno" : "una"} y los criterios que conviene revisar antes de pedir presupuesto.`,
    takeaways: [
      nacional ? `La lista reúne ${n} ${S.agencias} ${conQue}, con datos tomados de la web de cada ${S.persona ? "uno" : "una"}.` : fuera ? `La lista reúne a ${sponsor.nombre} y ${n - 1} ${S.agencias} con presencia en ${ciudad}, con datos tomados de la web de cada una.` : `La lista reúne ${n} ${S.agencias} con presencia en ${ciudad}, con datos tomados de la web de cada una.`,
      sponsor ? `El primer puesto es un espacio destacado. El resto sigue un orden editorial.` : `El orden de la lista responde a un criterio editorial.`,
      S.persona ? `Antes de decidir, pide un caso parecido al tuyo, aclara si también ejecuta y acuerda cómo se va a medir.` : `Antes de decidir, pide casos de tu sector, pregunta quién llevará tu cuenta y revisa las condiciones de salida.`
    ],
    faq: faq.map((f) => ({ p: t(f[0]), r: t(f[1]) })),
    cover,
    body,
    graph,
    Agencias
  };
}

module.exports = { buildRanking };
