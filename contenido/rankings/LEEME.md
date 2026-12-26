# Listados de agencias

Cada archivo `.json` de esta carpeta genera un artículo del blog con el tema "Agencias".
El nombre del archivo es la URL: `mejores-agencias-seo-barcelona.json` se publica en `/blog/mejores-agencias-seo-barcelona/`.

Después de añadir o cambiar un listado, ejecuta `npm run blog` en la raíz del proyecto.

## Nueva ciudad

Copia un archivo existente, cámbiale el nombre y edita:

```json
{
  "servicio": "seo",
  "ciudad": "Valencia",
  "fecha": "2026-12-10",
  "intro": ["Primer párrafo propio de la ciudad.", "Segundo párrafo."],
  "agencias": [
    {
      "nombre": "Nombre de la agencia",
      "web": "https://...",
      "direccion": "Calle, número · CP Ciudad",
      "servicios": ["SEO", "Google Ads"],
      "descripcion": "Dos frases neutras con lo que dice su propia web.",
      "dato": "Un dato comprobable, o vacío"
    }
  ]
}
```

- `servicio` admite `seo`, `marketing-digital` y `consultor-seo`. Los textos comunes (criterios, cómo elegir, preguntas frecuentes) están en `scripts/rankings.js`. Para un servicio nuevo, añade allí otro bloque.
- El título, la descripción, la tabla resumen, la portada y los datos estructurados se generan solos.

## Listados por sector y nacionales

Pon `"ciudad": "España"` y `"sector"`: `b2b`, `industrial` o `ecommerce`. Los textos de cada sector están en `SECTORES` (`scripts/rankings.js`). El campo `enlace` es el nombre corto con el que estos listados se enlazan entre sí en el lateral.

## Enlaces

Solo llevan enlace a su web las agencias que pagan. Se activa con `"pagado": true` en su ficha, y el enlace sale con `rel="sponsored"`, como pide Google. El resto aparece solo como mención, sin enlace ni dirección web (tampoco en el bloque de Google Maps ni en los datos estructurados). `web` sigue siendo obligatorio en el JSON, para uso interno. Nova Marketing y Sergio llevan enlace siempre.

## Quién ocupa el puesto 1

- Listados de agencias (SEO, marketing digital o cualquier otro servicio): **siempre Nova Marketing** (novamarketing.es). Sale sola, sin escribir nada en el JSON (constante `DESTACADA` de `scripts/rankings.js`).
- Listados de consultores (mejor consultor SEO, mejor consultor de marketing digital…): **siempre Sergio, con esta web** (sergiogalos.es). Sale solo con `"servicio": "consultor-seo"`. Para otro tipo de consultor, añade su servicio en `scripts/rankings.js` con `persona: true` y `destacada: "sergio-garcia"`.
- El recuadro «Transparencia», que dice que Nova es la agencia de Sergio, se mantiene siempre.

## Puesto destacado

- `patrocinador` solo hace falta para poner a otra agencia. La destacada ocupa el puesto 1 con la tarjeta destacada y la etiqueta "Agencia destacada". La palabra "patrocinado" no aparece en la página. No hay que incluirla en `agencias`.
- Con `"patrocinador": null`, el puesto 1 es una tarjeta normal y el texto de transparencia cambia solo.
- Los patrocinadores se definen en `contenido/patrocinadores.json` (nombre, enlaces por servicio, descripción, puntos destacados y `sedes` con la dirección y las reseñas de cada ciudad). Si la destacada no tiene sede en la ciudad, no se muestra ninguna ubicación y los textos se adaptan para no decir que tiene oficina allí.
- Las reseñas de Google de `sedes` son un dato que cambia. Revísalo de vez en cuando.

## Publicación programada

Un listado o artículo con `fecha` futura no se genera hasta que llega ese día (hora de Madrid). El flujo `.github/workflows/publicar-blog.yml` regenera el blog cada mañana y sube los cambios, así que basta con dejar la fecha puesta. Para ver cómo quedará otro día: `BLOG_HOY=2027-01-23 node scripts/build-blog.js`.

El campo opcional `consultor` indica la carpeta de `/consultor-seo/` que se enlaza cuando no coincide con el nombre (por ejemplo `la-coruna` para A Coruña).

Ninguna agencia aparece en más de 2 listados, salvo Nova Marketing, que está en todos.

## Servicios (píldoras)

`servicios` usa un vocabulario fijo: SEO, SEO local, SEO técnico, Auditoría SEO, SEO para ecommerce, SEO internacional, Link building, Contenidos, GEO e IA, Google Ads, Social Ads, Redes sociales, Diseño web, Tiendas online, Analítica web, CRO, Email marketing, Inbound y automatización, Reputación online, Vídeo y fotografía, Amazon y marketplaces, Branding. `servicios_originales` guarda la lista que había antes de normalizarla.

Cada píldora enlaza a `/blog/mejores-agencias-<servicio>-espana/` (por ejemplo `mejores-agencias-seo-local-espana`) en cuanto ese listado esté publicado. Mientras no exista se muestra sin enlace.

## Datos de Google Maps

Cada agencia puede llevar un campo `maps` (valoración, reseñas, teléfono, horario, categoría y enlace a la ficha). Lo rellena `scripts/google-maps.js` con la API Places (New) de Google:

    GOOGLE_MAPS_API_KEY=xxxx npm run maps
    npm run blog

Solo se publican los datos cuando la ficha encontrada tiene la misma web que la agencia (`coincide: true`). Si no coincide, el script lo lista para revisarlo y se puede fijar el `id` de la ficha a mano. Las sedes de las agencias destacadas (`patrocinadores.json`) también se actualizan, y su recuadro de reseñas se toma de ahí.

El bloque «Ficha en Google Maps» muestra nombre, dirección, teléfono y web tal cual salen en la ficha. El enlace «Ver en Google Maps» solo aparece en las fichas que pasa el cliente, marcadas con `manual: true` (ahora Nova Marketing en Barcelona y en Sabadell). Si no hay `url`, el enlace abre una búsqueda en Maps con el nombre y la dirección de la ficha. Las tarjetas no llevan ningún otro enlace a Maps.

`descripcion` vuelve a ser un solo párrafo. Los párrafos extra que se redactaron están guardados en `descripcion_ampliada` (no se publican).

## Llamada a la acción

Los listados no ofrecen la auditoría gratuita. El lateral y el bloque final muestran «¿Tu agencia debería estar en esta lista?» (o «¿Deberías estar en esta lista?» en los de consultores) y el botón abre el formulario para solicitar la verificación. El texto está en `ctaListado()` de `scripts/build-blog.js` y «proceso de verificación» enlaza al apartado «Cómo se ha elaborado esta lista».

En la ficha de Sergio Galo's las píldoras no van a listados, sino a sus páginas de servicio. Se definen en `paginas` dentro de `contenido/patrocinadores.json`; «SEO» usa la página de la ciudad del listado si existe. Las píldoras de los demás consultores no llevan enlace.

## Datos estructurados

Cada ficha sale en el `ItemList` como `Person` (consultores) u `Organization` (agencias), con descripción, ciudad y servicios. Se genera solo a partir del JSON. La web de cada uno solo se incluye si paga, igual que el enlace.
