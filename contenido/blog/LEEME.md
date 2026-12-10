# Artículos del blog

Cada archivo `.html` de esta carpeta es un artículo. El nombre del archivo es la URL:
`cuanto-tarda-el-seo.html` se publica en `/blog/cuanto-tarda-el-seo/`.

Después de añadir o cambiar un artículo, ejecuta en la raíz del proyecto:

```
npm run blog
```

Eso regenera `blog/index.html`, la página de cada artículo y las URLs del blog en `sitemap.xml`.
Sube al repositorio tanto esta carpeta como lo generado en `blog/`. Esta carpeta y `scripts/` no se publican en Vercel (ver `.vercelignore`).

## Estructura de un artículo

```html
<!--
{
  "titulo": "Título del artículo (H1)",
  "metaTitulo": "Opcional. Si falta se usa el título seguido de | Sergio Galo's",
  "descripcion": "Meta description",
  "extracto": "Texto de la tarjeta en el listado y entradilla del artículo",
  "tema": "SEO técnico",
  "fecha": "2026-12-10",
  "actualizado": "Opcional, AAAA-MM-DD",
  "destacado": true,
  "resumen": ["Punto 1 del bloque En resumen", "Punto 2"],
  "faq": [{ "p": "Pregunta", "r": "Respuesta" }]
}
-->

<!-- portada -->
<svg viewBox="0 0 400 240"> ... </svg>

<!-- contenido -->
<p>Texto del artículo en HTML.</p>
<h2>Cada h2 entra en el índice lateral</h2>
```

- `tema` crea el filtro del listado. Los temas actuales tienen color propio en `scripts/build-blog.js` (constante `CHIP`). Uno nuevo sale en azul.
- `destacado` coloca el artículo en grande al principio del listado. Si no hay ninguno, se destaca el más reciente.
- `resumen` y `faq` son opcionales. Las preguntas generan también el marcado FAQPage.
- El tiempo de lectura y el índice se calculan solos.

## Elementos disponibles en el texto

| Elemento | HTML |
| --- | --- |
| Aviso | `<div class="callout"><span class="callout-title">Título</span> Texto</div>` |
| Aviso de advertencia o positivo | añade `callout-warn` o `callout-ok` |
| Cita destacada | `<blockquote>Texto</blockquote>` |
| Tabla | `<table>` normal con `<thead>` y `<tbody>` |
| Lista numerada o de puntos | `<ol>` y `<ul>` |
| Imagen | `<figure><img src="/images/..." alt="..." width="" height=""><figcaption>Pie</figcaption></figure>` |
| Visualización | cualquier bloque `.viz` de `styles.css` |

## Portada

Es un SVG en línea de 400 × 240 que se usa en la tarjeta y en la cabecera del artículo.
Las clases `cv-*` (colores y textos) están en `blog/blog.css`. Lo más rápido es copiar la portada de otro artículo y cambiarla.
