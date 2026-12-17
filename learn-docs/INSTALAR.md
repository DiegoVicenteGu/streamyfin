# Instalar Streamyfin Learn en el iPhone (sin Mac)

**Método en uso: AltStore Classic + AltServer** en el PC de casa (Windows, encendido 24 h). Probado en diciembre de 2026 con un iPhone en iOS 18+ y un Apple ID gratuito.

> **Por qué no SideStore:** SideStore necesita la app **LocalDevVPN**, que no está disponible en la App Store española. AltStore renueva las apps hablando por el WiFi de casa con AltServer, que corre en el PC, así que no necesita VPN.

---

## 1. Preparar el PC (una vez)

Se instalan con `winget`. Todo viene de las fuentes oficiales y el hash se verifica al descargar.

```powershell
winget install --id Apple.iTunes -e --source winget
winget install --id Apple.AppleMobileDeviceSupport -e --source winget
winget install --id RileyTestut.AltServer -e --source winget --skip-dependencies
```

- **Apple Mobile Device Support** son los drivers y el servicio que hablan con el iPhone. El paquete de iTunes de winget **no** los instala.
- A AltServer se le pasa `--skip-dependencies` para que no instale iCloud. Ya no hace falta, y su instalador falla sin permisos de administrador.

Después, en una **PowerShell como administrador**, ejecuta:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\EVO\Desktop\Servidor\streamyfin\learn\windows\setup-altserver.ps1
```

Ese script hace tres cosas:
1. Crea la tarea programada **AltServer**: lo arranca como administrador al iniciar sesión, con 45 s de retraso para que Bonjour ya esté listo.
2. Abre el firewall a AltServer **solo en redes privadas**.
3. Arranca AltServer.

**Requisito de red, el que más guerra dio: IPv6 activado en los adaptadores Ethernet y Wi-Fi del PC.**
- Desde iOS 17, la sincronización por WiFi usa la dirección IPv6 local del iPhone (`fe80::…`). Con IPv6 desactivado en el PC, iTunes y AltServer pierden el iPhone en cuanto quitas el cable.
- Para comprobarlo: `Get-NetAdapterBinding -ComponentID ms_tcpip6`.
- Para activarlo, como administrador: `Enable-NetAdapterBinding -Name Ethernet -ComponentID ms_tcpip6`.

## 2. Instalar AltStore en el iPhone (una vez, con cable)

1. Conecta el iPhone por USB y desbloquéalo. Pulsa **Confiar** y escribe tu código.
2. Abre **iTunes**, entra en el iPhone → *Resumen* → marca **Sincronizar con este iPhone por Wi-Fi** → **Aplicar**.
3. Icono de **AltServer** junto al reloj → **Install AltStore** → tu iPhone → tu Apple ID.
4. iPhone: *Ajustes → General → VPN y gestión de dispositivos* → tu Apple ID → **Confiar**.
5. iPhone: *Ajustes → Privacidad y seguridad → Modo de desarrollador* → activar. El iPhone se reinicia.

## 3. Instalar Streamyfin Learn

En AltStore → **Fuentes** → **+** → pega:

```
https://github.com/DiegoVicenteGu/streamyfin/releases/download/app/sidestore.json
```

Toca **Streamyfin Learn** → **Instalar**. Funciona sin cable si el iPhone está en el WiFi de casa.

## 4. Renovación (cada 7 días) y actualizaciones

- Apple hace que las apps firmadas con un Apple ID gratuito caduquen a los **7 días**.
- AltStore las renueva **en segundo plano** cuando el iPhone está en el WiFi de casa y AltServer está en marcha en el PC. Activa *Ajustes → General → Actualización en segundo plano* para AltStore.
- **Más fiable:** crea una automatización en **Atajos**: *Automatización → Hora del día* (de noche, mientras carga) → acción de AltStore **"Refresh All Apps"**.
- **Manual:** AltStore → **Mis apps** → **Renovar todo**.
- Si se pasa el plazo, la app no abre, **pero los datos se conservan**. Renueva y listo.
- **Actualizaciones:** cada build del workflow sube el número de build. AltStore la muestra en **Mis apps** y se actualiza conservando los datos.

## 5. Límites del Apple ID gratuito

- **3 apps activas** a la vez, y AltStore cuenta como una.
- **10 App IDs nuevos cada 7 días**. Esta build no lleva extensiones, así que gasta uno solo.
- Sin notificaciones push ni detección del WiFi de casa.

## 6. Problemas que ya nos encontramos

| Mensaje / síntoma | Causa | Solución |
|---|---|---|
| *AltServer could not find this device* | El PC no ve el iPhone por WiFi. iTunes lo pierde al quitar el cable. | Activa IPv6 en Ethernet y Wi-Fi (ver arriba), marca "Sincronizar por Wi-Fi" en iTunes y reinicia *Apple Mobile Device Service*. |
| *AltServer could not be found* | AltStore no encuentra AltServer. Pasa si Bonjour se reinicia con AltServer en marcha, o si AltServer arranca antes que Bonjour. | Reinicia AltServer: `Stop-ScheduledTask AltServer; Start-ScheduledTask AltServer`. Comprueba el anuncio con `dns-sd -B _altserver._tcp`. |
| LocalDevVPN "no disponible en tu país" | La app no se publica en España. | Usa este método, AltStore + AltServer. |

Para diagnosticar desde el PC:
```powershell
dns-sd -B _apple-mobdev2._tcp   # ¿se anuncia el iPhone para la sincronización por WiFi?
dns-sd -B _altserver._tcp       # ¿se anuncia AltServer?
```

---

### ¿De dónde sale el `.ipa`?

Lo genera el workflow [`.github/workflows/learn-ios.yml`](../.github/workflows/learn-ios.yml):

- Cuando cambia el **código nativo**, compila en macOS (unos 30 minutos).
- Cuando solo cambia **JavaScript**, reutiliza el binario y reempaqueta en Linux (unos 5 minutos).

El `.ipa` sale **sin firmar**: AltStore lo firma con tu Apple ID al instalarlo.
