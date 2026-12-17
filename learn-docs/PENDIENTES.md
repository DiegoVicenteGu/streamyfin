# Pendientes y peticiones

## Peticiones del usuario (apuntadas el 17/12/2026)

### 1. Descubrir los servidores Jellyfin locales al iniciar la app por primera vez
**Ahora:** en la pantalla de inicio no aparece ningún servidor y hay que escribir la dirección a mano.

**Causa probable:** Streamyfin busca servidores con un broadcast UDP al puerto 7359 (`react-native-udp`). En iOS, el broadcast y el multicast necesitan el entitlement `com.apple.developer.networking.multicast`, y un Apple ID gratuito no lo puede tener. **Está por confirmar** con los logs.

**Idea:** un descubrimiento alternativo sin multicast:
- sondear por HTTP la subred local (`/24`) en el puerto 8096, con `GET /System/Info/Public`;
- probar nombres conocidos: el hostname de Tailscale (`desktop-dokttmm`) y `*.local`.

Todo en código propio (`learn/`), con un enganche mínimo en la pantalla de login.

**Cuándo:** junto a la Fase 2, que ya compila y prueba cambios de JS.

### 2. Reproductor: doble toque a los lados para avanzar o retroceder 10 s
**Quiere:** doble toque en la mitad derecha = +10 s, en la izquierda = −10 s, en lugar de los botones de avanzar/retrasar. Con un indicador visual, como en YouTube.

**Encaje:** el modo aprendizaje usa el reproductor "Clásico" (`direct-player.tsx` + `Controls.tsx`), así que el gesto irá en nuestra capa encima del vídeo.

**Ojo:** en la capa de subtítulos un toque sobre una palabra abre el panel. El doble toque solo funcionará **fuera** de la zona de subtítulos.

**Cuándo:** Fase 2.

## Técnicos

- [ ] Retraso de 45 s en la tarea AltServer al iniciar sesión, para que espere a Bonjour. El UAC se canceló: falta ejecutar `learn/windows/setup-altserver.ps1` como administrador, que ya lo incluye.
- [ ] Decidir el nombre definitivo y el bundle ID antes de la Fase 3, cuando ya haya palabras guardadas.
- [ ] El PC está también conectado al WiFi `sercommBA3530_5G`. Con IPv6 activo en el Ethernet, quizá sobre: probar a desconectarlo.
- [ ] Contraseña de administración del router: sigue siendo la de fábrica. Recomendado cambiarla.
