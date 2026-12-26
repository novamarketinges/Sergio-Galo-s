// sergiogalos.es · interacciones del blog (listado y artículo)

(function () {
  /* ---------- Listado: filtro por tema ---------- */

  var grid = document.getElementById("blog-grid");
  if (grid) {
    var buttons = document.querySelectorAll(".blog-filter");
    var cards = grid.querySelectorAll(".post-card");
    var empty = document.getElementById("blog-empty");

    var apply = function (tema, updateUrl) {
      var known = false, i, shown = 0;
      for (i = 0; i < buttons.length; i++) if (buttons[i].getAttribute("data-filter") === tema) known = true;
      if (!known) tema = "todos";
      for (i = 0; i < buttons.length; i++) {
        var on = buttons[i].getAttribute("data-filter") === tema;
        buttons[i].classList.toggle("is-active", on);
        buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
      }
      for (i = 0; i < cards.length; i++) {
        var match = tema === "todos" || cards[i].getAttribute("data-tema") === tema;
        cards[i].hidden = !match;
        if (match) shown++;
      }
      grid.classList.toggle("is-filtered", tema !== "todos");
      if (empty) empty.hidden = shown > 0;
      if (updateUrl && window.history && history.replaceState) {
        history.replaceState(null, "", tema === "todos" ? location.pathname : location.pathname + "?tema=" + encodeURIComponent(tema));
      }
    };

    for (var b = 0; b < buttons.length; b++) {
      buttons[b].addEventListener("click", function () { apply(this.getAttribute("data-filter"), true); });
    }

    var m = /[?&]tema=([^&#]+)/.exec(location.search);
    if (m) apply(decodeURIComponent(m[1]), false);
  }

  /* ---------- Artículo: índice, progreso de lectura y compartir ---------- */

  var content = document.querySelector(".post-content");
  if (!content) return;

  // En pantallas estrechas el índice empieza plegado
  var toc = document.querySelector(".post-toc");
  var narrow = window.matchMedia("(max-width: 1000px)");
  if (toc) {
    if (narrow.matches) toc.removeAttribute("open");
    var summary = toc.querySelector("summary");
    // En escritorio el índice no se pliega
    if (summary) summary.addEventListener("click", function (e) { if (!narrow.matches) e.preventDefault(); });
    var onChange = function () { if (!narrow.matches) toc.setAttribute("open", ""); };
    if (narrow.addEventListener) narrow.addEventListener("change", onChange);
    toc.addEventListener("click", function (e) {
      if (e.target.tagName === "A" && narrow.matches) toc.removeAttribute("open");
    });
  }

  // Lateral más alto que la pantalla: avanza con la página y se fija cuando se ve entero su final
  var aside = document.querySelector(".post-aside");
  if (aside) {
    var fixAside = function () {
      aside.style.setProperty("--aside-top", Math.min(96, window.innerHeight - aside.offsetHeight - 24) + "px");
    };
    fixAside();
    window.addEventListener("resize", fixAside);
    if (window.ResizeObserver) new ResizeObserver(fixAside).observe(aside);
  }

  // Sección activa en el índice
  var links = toc ? toc.querySelectorAll("a") : [];
  var heads = [];
  for (var l = 0; l < links.length; l++) {
    var target = document.getElementById(links[l].getAttribute("href").slice(1));
    if (target) heads.push({ el: target, link: links[l] });
  }

  var bar = document.querySelector(".read-progress i");
  var ticking = false;

  var update = function () {
    ticking = false;
    var rect = content.getBoundingClientRect();
    var total = rect.height - window.innerHeight * 0.6;
    var done = Math.min(1, Math.max(0, -rect.top / (total > 0 ? total : 1)));
    if (bar) bar.style.transform = "scaleX(" + done + ")";

    var current = null;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].el.getBoundingClientRect().top <= 140) current = heads[i];
    }
    for (var j = 0; j < heads.length; j++) heads[j].link.classList.toggle("is-active", heads[j] === current);
  };

  var onScroll = function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();

  // Listados de agencias: ventana con formulario para pedir aparecer
  var dialog = document.getElementById("agency-dialog");
  if (dialog && typeof dialog.showModal === "function") {
    var aForm = document.getElementById("form-agencia");
    var aStatus = aForm.querySelector(".form-status");
    var aSubmit = aForm.querySelector(".form-submit");
    var URL_RE = /^(https?:\/\/)?(www\.)?([a-z0-9áéíóúàèòïüñç-]+\.)+[a-z]{2,24}(:\d{2,5})?(\/\S*)?$/i;

    var openers = document.querySelectorAll("[data-agency-open]");
    for (var o = 0; o < openers.length; o++) {
      openers[o].addEventListener("click", function (e) { e.preventDefault(); dialog.showModal(); });
    }
    dialog.querySelector("[data-agency-close]").addEventListener("click", function () { dialog.close(); });
    // un enlace a la página con #alta abre el formulario directamente
    if (location.hash === "#alta") dialog.showModal();
    // clic fuera de la ventana
    dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });

    var webInput = aForm.elements.agency_url;
    webInput.addEventListener("input", function () {
      var val = webInput.value.trim();
      webInput.setCustomValidity(val && !URL_RE.test(val) ? "Introduce una web válida, por ejemplo: miagencia.com" : "");
    });

    aForm.addEventListener("submit", function (e) {
      e.preventDefault();
      aStatus.className = "form-status";
      if (!aForm.checkValidity()) { aForm.reportValidity(); return; }
      if (aForm.elements._honey.value) return; // bot

      var data = {};
      new FormData(aForm).forEach(function (val, key) { data[key] = val; });
      data.url = String(data.agency_url || "").trim();
      delete data.agency_url;

      var label = aSubmit.textContent;
      aSubmit.disabled = true;
      aSubmit.textContent = "Enviando…";

      fetch(aForm.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(data)
      }).then(function (res) {
        if (res.ok) return null;
        return res.json().catch(function () { return {}; }).then(function (j) {
          throw new Error(res.status === 400 && j.error ? j.error : "");
        });
      }).then(function () {
        aForm.reset();
        aStatus.textContent = "Mensaje enviado. Te respondo en menos de 24 horas laborables.";
        aStatus.classList.add("is-ok");
        if (window.dataLayer) window.dataLayer.push({ event: "form_agencia_enviado", form_page: location.pathname });
        location.href = "/gracias/?tipo=listado";
      }).catch(function (err) {
        aStatus.textContent = (err && err.message) || "No se ha podido enviar. Inténtalo de nuevo en unos minutos.";
        aStatus.classList.add("is-err");
      }).then(function () {
        aSubmit.disabled = false;
        aSubmit.textContent = label;
      });
    });
  }

  // Copiar enlace
  var copy = document.querySelector("[data-copy-link]");
  if (copy) {
    var label = copy.textContent;
    copy.addEventListener("click", function () {
      var url = location.origin + location.pathname;
      var ok = function () {
        copy.textContent = "Enlace copiado";
        copy.classList.add("is-done");
        setTimeout(function () { copy.textContent = label; copy.classList.remove("is-done"); }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(ok, function () { window.prompt("Copia el enlace", url); });
      } else {
        window.prompt("Copia el enlace", url);
      }
    });
  }
})();
