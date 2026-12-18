# Pendientes y peticiones

## Peticiones del usuario (apuntadas el 17/12/2026)

### 1. Descubrir los servidores Jellyfin locales al iniciar la app por primera vez
**Ahora:** en la pantalla de inicio no aparece ningún servidor y hay que escribir la dirección a mano.

**Causa probable:** Streamyfin busca servidores con un broadcast UDP al puerto 7359 (`react-native-udp`). En iOS, el broadcast y el multicast necesitan el entitlement `com.apple.developer.networking.multicast`, y un Apple ID gratuito no lo puede tener. **Está por confirmar** con los logs.

**Idea:** un descubrimiento alternativo sin multicast:
- sondear por HTTP la subred local (`/24`) en el puerto 8096, con `GET /System/Info/Public`;
- probar nombres conocidos: el hostname de Tailscale (`desktop-dokttmm`) y `*.local`.

Todo en código propio (`learn/`), con un enganche mínimo en la pantalla de login.

**Dato nuevo:** la app oficial tampoco los encuentra, así que es el comportamiento de upstream en iOS y no un fallo del fork.

**Cuándo:** el próximo build de la Fase 2.

### 2. Reproductor: doble toque a los lados para avanzar o retroceder 10 s
**Quiere:** doble toque en la mitad derecha = +10 s, en la izquierda = −10 s, en lugar de los botones de avanzar/retrasar. Con un indicador visual, como en YouTube.

**Encaje:** el modo aprendizaje usa el reproductor "Clásico" (`direct-player.tsx` + `Controls.tsx`), así que el gesto irá en nuestra capa encima del vídeo.

**Ojo:** en la capa de subtítulos un toque sobre una palabra abre el panel. El doble toque solo funcionará **fuera** de la zona de subtítulos.

**Estado:** ✅ hecho en `35f8a8f`, y quitados los botones de salto. Se desactiva en Ajustes → Modo aprendizaje.

## Técnicos

- [ ] Retraso de 45 s en la tarea AltServer al iniciar sesión, para que espere a Bonjour. El UAC se canceló: falta ejecutar `learn/windows/setup-altserver.ps1` como administrador, que ya lo incluye.
- [ ] Decidir el nombre definitivo y el bundle ID antes de la Fase 3, cuando ya haya palabras guardadas.
- [ ] El PC está también conectado al WiFi `sercommBA3530_5G`. Con IPv6 activo en el Ethernet, quizá sobre: probar a desconectarlo.
- [ ] Contraseña de administración del router: sigue siendo la de fábrica. Recomendado cambiarla.
- [ ] **Runner `xcode-27`:** el 17/12 no hubo máquina libre y el job nativo se canceló a los 15 min ("not acquired by Runner"). Si se repite, cambiar `runs-on` a `macos-26`.
  - **Cómo se resolvió:** como la huella Expo era la misma, se copió el `native.ipa` a la release del hash nuevo.
- [ ] **Bazarr:**
  - Ya instalado: servicio en `C:\Bazarr`, interfaz en `http://localhost:6767`.
  - Configuración: perfil "Inglés + Español", Sonarr y Radarr, ffsubsync, extracción de subtítulos internos de texto.
  - **Falta:** la autenticación está desactivada. Ponerle usuario y contraseña desde Settings → General.
  - **Falta:** crear una cuenta gratuita de OpenSubtitles.com y meterla en Providers, porque es el proveedor con más subtítulos.
- [ ] **Workflows de upstream reactivados:** el 17/12 aparecieron activos de nuevo Build Apps, CodeQL, Translation Sync, Seerr types, Trivy e Issue Form Versions. "Update Issue Form Versions" se disparó al publicar la release `dict-v1`.
  - Se volvieron a desactivar.
  - Si vuelve a pasar, desactivar todos salvo "Learn iOS" con `gh workflow disable`.

## Decisión 17/12: sin interruptor de modos

En lugar de elegir entre modo sencillo y extendido, el panel que se abre al tocar una palabra muestra siempre primero lo que funciona sin conexión: diccionario, traducción de Apple y voz.
- Añade un botón **"Explicar con IA"** que manda la palabra o frase al backend (Claude) con su contexto: frase, línea anterior y siguiente, título y minuto.
- La respuesta aparece en el mismo panel: significado en ese contexto, IPA, matices y 2–3 ejemplos.
- Sin conexión, la petición se guarda en la cola y se completa al volver la red.
- Se hace en la fase 4, junto con el backend.

## Menú de subtítulos del reproductor (anotado 2026-12-18)

El menú de subtítulos del reproductor Classic no controla los subtítulos de Lingoflix: lista y activa/desactiva solo las pistas que mpv pinta, las que trae el archivo. Las líneas interactivas se dibujan aparte, encima del vídeo. Por eso desde ese menú no se pueden quitar, y la pista aparece como desactivada.
- Opción: una entrada propia "Subtítulos de estudio" (sí/no, idioma) en ese menú, o un botón en los controles.
- Comprobar también que elegir allí una pista no duplique texto con la superpuesta.
