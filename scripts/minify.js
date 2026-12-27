/* Minifica los CSS y JS de la web y actualiza sus enlaces en las páginas.
   Se edita siempre el archivo original (styles.css, script.js, blog/blog.css, blog/blog.js);
   los .min se generan aquí y son los que cargan las páginas.

   Uso:  npm run min     (npm run blog ya lo incluye) */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const esbuild = require("esbuild");

const ROOT = path.join(__dirname, "..");
const ARCHIVOS = ["styles.css", "script.js", "blog/blog.css", "blog/blog.js"];
const v = {};

for (const f of ARCHIVOS) {
  const src = fs.readFileSync(path.join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
  const out = esbuild.transformSync(src, { loader: path.extname(f).slice(1), minify: true, charset: "utf8" }).code.trim();
  fs.writeFileSync(path.join(ROOT, f.replace(/\.(css|js)$/, ".min.$1")), out);
  v[f] = crypto.createHash("md5").update(out).digest("hex").slice(0, 8);
  console.log(`${f}: ${(src.length / 1024).toFixed(1)} → ${(out.length / 1024).toFixed(1)} KB`);
}

/* páginas hechas a mano (las del blog las escribe build-blog.js) */
const IGNORAR = new Set([".git", "node_modules", "contenido", "scripts", "api", "lib", "blog"]);
(function recorre(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORAR.has(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { recorre(f); continue; }
    if (!e.name.endsWith(".html")) continue;
    const antes = fs.readFileSync(f, "utf8");
    const html = antes.replace(/((?:href|src)=")\/?(styles|script)(?:\.min)?\.(css|js)(?:\?v=[\w.-]+)?"/g,
      (m, a, n, ext) => `${a}/${n}.min.${ext}?v=${v[`${n}.${ext}`]}"`);
    if (html !== antes) fs.writeFileSync(f, html);
  }
})(ROOT);
