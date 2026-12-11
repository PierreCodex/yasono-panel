# Landing de YaSonó: referencia aprobada

El Dueño aprobó este diseño el 2026-12-11. Lo hizo Claude en un canvas de diseño, con imágenes, íconos y el flujo animado de Codex.

- `Main.dc.html`: la landing (héroe con el celular, cinta de rubros, «Así suena», «Sin / Con YaSonó», el flujo animado, cómo funciona, funciones, «Para tu negocio», precios, descarga, instalación, preguntas, cierre y pie).
- `Terminos.dc.html`, `Privacidad.dc.html`, `Cookies.dc.html`, `Suscripcion.dc.html` y `EliminarDatos.dc.html`: las páginas legales.

Son archivos del formato del canvas (`<x-dc>`, `{{…}}`, `<sc-for>`, `/_blob/<id>`). Hay que pasarlos a HTML y CSS estáticos. Las imágenes `/_blob/<id>` corresponden a los archivos de `../assets/`:

| `/_blob/…` | archivo |
|---|---|
| 90c27191… | `sonito-feliz.png` (pasarlo a WebP, ≤ 150 KB) |
| fa87b6b2… | `yape.png` |
| 237e6cec… | `plin.png` |
| d84662d3… | `bcp.png` |
| 3be9f8de… | `rubro-bodega.webp` |
| 5c88fecd… | `rubro-barberia.webp` |
| 3b7122a0… | `rubro-restaurante.webp` |
| 08c80b93… | `rubro-delivery.webp` |
| 7e3031d2… | `escena-parlante.webp` |

`flujo-yape.svg` va insertado en la página (su CSS dentro), no como `<img>`, para conservar la animación.
