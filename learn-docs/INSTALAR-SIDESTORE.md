# Instalar Streamyfin Learn en el iPhone con SideStore (sin Mac)

Esta guía es para un iPhone con iOS 18 o superior, un PC con Windows de 64 bits y un Apple ID gratuito.
El PC solo hace falta **una vez**, para la instalación inicial. Después, SideStore instala, actualiza y renueva las apps desde el propio iPhone.

> Los nombres de los menús de iloader y SideStore pueden cambiar un poco entre versiones. Si algo no coincide, mira la wiki oficial de iloader: <https://github.com/nab138/iloader/wiki>

---

## 1. Lo que necesitas

| Dónde | Qué |
|---|---|
| iPhone | La app **LocalDevVPN** (gratis, App Store). Es una VPN local: el tráfico no sale del teléfono. |
| PC Windows | **iTunes** descargado desde la web de Apple (<https://www.apple.com/es/itunes/>). Si la versión de la Microsoft Store da problemas, usa la de la web. iTunes instala los drivers que Windows necesita para hablar con el iPhone. |
| PC Windows | **iloader**, el instalador oficial de SideStore. Descarga el `.msi` solo desde <https://github.com/nab138/iloader/releases> o <https://iloader.app>, que son las únicas fuentes oficiales. |
| Ambos | Un cable USB y tu Apple ID. Puedes usar uno secundario. El PC no guarda la contraseña: se usa para que Apple genere el certificado gratuito. |

## 2. Instalación inicial (una sola vez, con el PC)

1. Instala iTunes y después iloader en el PC.
2. Conecta el iPhone por USB, desbloquéalo y pulsa **Confiar** en el aviso "¿Confiar en este ordenador?".
3. Abre **iloader** e inicia sesión con tu Apple ID.
4. Elige **instalar SideStore** en tu iPhone. iloader firma SideStore con tu Apple ID, lo instala y le copia el **pairing file**. Ese fichero es el que permite a SideStore instalar apps sin PC.
5. En el iPhone, activa el **Modo de desarrollador**: *Ajustes → Privacidad y seguridad → Modo de desarrollador*. El iPhone se reinicia y te pide confirmarlo. La opción solo aparece después de instalar una app firmada por ti.
6. Si al abrir SideStore dice que el desarrollador no es de confianza, ve a *Ajustes → General → VPN y gestión de dispositivos*, toca tu Apple ID y pulsa **Confiar**.
7. Abre **LocalDevVPN** y pulsa **Conectar**.
8. Abre **SideStore**. Si te lo pide, inicia sesión con el mismo Apple ID.

Desde aquí ya no necesitas el PC.

## 3. Instalar Streamyfin Learn

### Opción A, recomendada: añadir la fuente

Así SideStore te avisa de cada nueva versión.

1. Con **LocalDevVPN conectado**, abre SideStore → pestaña **Fuentes** → **+**.
2. Pega esta dirección:
   ```
   https://github.com/DiegoVicenteGu/streamyfin/releases/download/app/sidestore.json
   ```
3. Abre la fuente, toca **Streamyfin Learn** y luego **Instalar**.

### Opción B: instalar el `.ipa` a mano

1. En Safari, en el iPhone, abre <https://github.com/DiegoVicenteGu/streamyfin/releases/tag/app> y descarga `StreamyfinLearn.ipa`.
2. Abre SideStore → **Mis apps** → **+** y elige el `.ipa` en la carpeta Descargas.

## 4. Renovación cada 7 días

Con un Apple ID gratuito, Apple hace que las apps firmadas **caduquen a los 7 días**. SideStore las vuelve a firmar desde el iPhone:

- **Automática:** activa *Ajustes → General → Actualización en segundo plano* para SideStore. Deja **LocalDevVPN conectado**: sin la VPN, la renovación en segundo plano no funciona.
- **Más fiable:** crea una automatización en la app **Atajos**. Ve a *Automatización → Nueva → Hora del día*, elige una hora diaria, por ejemplo las 4:00, y marca "Ejecutar inmediatamente". Como acción, añade la de SideStore **"Refresh All Apps"** (o "Renovar todas"). Así se renueva cada noche sin hacer nada.
- **Manual:** abre SideStore → **Mis apps** → **Renovar todo**. Hazlo si ves que a una app le quedan menos de 2 días.

Si se te pasa el plazo, la app deja de abrirse, **pero no pierdes los datos**. Basta con renovarla en SideStore.

## 5. Actualizar a una versión nueva

Cada compilación del workflow publica una versión nueva con un número de build mayor:
- Con la fuente (opción A), SideStore muestra la actualización en **Mis apps**.
- Si no aparece, reinstala el `.ipa` con la opción B. Mientras el bundle ID sea el mismo, **conserva los datos**.

## 6. Límites del Apple ID gratuito

- **3 apps activas** firmadas a la vez, y SideStore cuenta como una.
- **10 App IDs nuevos cada 7 días**. Cada app distinta y cada extensión gasta uno. Esta build no lleva extensiones, así que gasta solo uno.
- Sin notificaciones push. La detección del WiFi de casa tampoco está disponible.

## 7. Problemas frecuentes

| Problema | Solución |
|---|---|
| SideStore no instala ni renueva ("could not connect…") | Comprueba que LocalDevVPN está conectado. Desconéctala, vuelve a conectarla y reinténtalo. |
| Tras actualizar o restaurar iOS deja de funcionar | El pairing file ya no vale. Vuelve a conectar el iPhone al PC y usa la opción de **pairing file** de iloader para generarlo e importarlo de nuevo. |
| "Maximum number of App IDs" | Has gastado los 10 App IDs de la semana. Espera unos días; no reinstales apps distintas sin necesidad. |
| La app se cierra al abrirla | Mira los logs en la propia app: *Ajustes → Logs*. En la Fase 2 habrá una pantalla de depuración propia. |

---

### ¿De dónde sale el `.ipa`?

Lo genera el workflow [`.github/workflows/learn-ios.yml`](../.github/workflows/learn-ios.yml) en GitHub Actions:

- Cuando cambia el **código nativo**, compila en macOS (unos 40–60 minutos).
- Cuando solo cambia **JavaScript**, reutiliza el binario anterior y reempaqueta el código en Linux en unos 5 minutos.

El `.ipa` sale **sin firmar**: lo firma SideStore con tu Apple ID al instalarlo.
