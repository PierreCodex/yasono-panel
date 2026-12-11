# Landing pública de YaSonó

La landing y los cinco documentos legales son páginas independientes en HTML y CSS. El prototipo aprobado se conserva en `referencia/`.

## Vista local

Desde la raíz del repositorio:

```sh
npx serve landing --listen tcp://127.0.0.1:4173
```

Abre `http://127.0.0.1:4173`. El servidor admite las rutas limpias `/terminos`, `/privacidad`, `/cookies`, `/suscripcion` y `/eliminar-datos`. Las cabeceras de producción las aplica Vercel.

## Proyecto independiente en Vercel

1. En Vercel, crea un proyecto nuevo e importa `PierreCodex/yasono-panel`.
2. Define **Root Directory** en `landing` y **Framework Preset** en **Other**. Deja vacíos los comandos de instalación y build. `landing/vercel.json` fija la salida estática, las rutas limpias y las cabeceras.
3. Usa `main` como rama de producción. El proyecto se llama `yasono` y se publica en `yasono.vercel.app`. Si Vercel asigna otro dominio o se agrega un dominio propio, actualiza las URLs canónicas y de Open Graph de las seis páginas, `robots.txt` y `sitemap.xml` con el dominio definitivo.
4. Comprueba el APK y las cinco rutas legales desde el dominio de producción. El botón de descarga apunta al Release más reciente de `PierreCodex/yasono-descarga`. La ficha del APK queda en 1.0.0 (3), 75 MB y 11 dic 2026 hasta la actualización de contenidos.

## Antes de publicar

- La política de cookies conserva la mención a GitHub Pages de la referencia aprobada. Confirma el texto que identificará a Vercel como alojamiento de esta web.
- La referencia conserva las huellas abreviadas del APK y el certificado. Compruébalas con el Release firmado antes de anunciar la descarga. Al preparar el PR, GitHub todavía no ofrecía un Release en la ruta solicitada.
- La marca de Google Play usa la versión horizontal oficial para fondo oscuro y el estado «Próximamente en». Al publicar la app, sustitúyelos por la insignia oficial enlazada a la ficha. [Guía de Google Play](https://partnermarketinghub.withgoogle.com/brands/google-play/google-play/lockups-icons-badges/)
- El robot se obtuvo de Android Developers y la atribución aparece en el pie. [Guía de marca de Android](https://developer.android.com/distribute/marketing-tools/brand-guidelines)
- El SVG del viaje de un Yape está insertado en `index.html`. Si editas su bloque `<style>`, actualiza en `vercel.json` la huella SHA-256 de todo el contenido de ese bloque, incluidos sus espacios y saltos de línea.

## Descarga directa del APK

Los botones «Descargar APK» apuntan a `https://github.com/PierreCodex/yasono-descarga/releases/latest/download/yasono.apk`. Ese enlace siempre baja el archivo `yasono.apk` del último Release, así que **cada Release debe incluir el APK con ese nombre fijo**, además del archivo con la versión (`yasono-X.Y.Z-N.apk`). Si un Release no lo trae, el botón da error 404.
