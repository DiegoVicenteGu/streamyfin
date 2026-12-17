# Configura AltServer para que funcione solo en este PC (ejecutar como administrador).
# - Lo arranca como administrador al iniciar sesión (tarea programada).
# - Le permite recibir conexiones solo desde redes privadas (casa / Tailscale).
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files (x86)\AltServer\AltServer.exe'
$log = Join-Path $PSScriptRoot 'setup-altserver.log'
Start-Transcript -Path $log -Force | Out-Null
try {
    if (-not (Test-Path $exe)) { throw "No encuentro $exe" }

    # Firewall: entrada TCP/UDP para AltServer.exe, solo perfil Privado.
    Get-NetFirewallRule -DisplayName 'AltServer (casa)' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName 'AltServer (casa)' -Direction Inbound -Program $exe -Action Allow -Profile Private -Protocol TCP | Out-Null
    New-NetFirewallRule -DisplayName 'AltServer (casa)' -Direction Inbound -Program $exe -Action Allow -Profile Private -Protocol UDP | Out-Null
    Write-Host 'Firewall: OK'

    # Tarea programada: al iniciar sesión, con privilegios elevados.
    $user = "$env:USERDOMAIN\$env:USERNAME"
    $action = New-ScheduledTaskAction -Execute $exe
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
    # Espera a que Bonjour esté listo: si AltServer arranca antes, AltStore no lo encuentra.
    $trigger.Delay = 'PT45S'
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Highest
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
    Register-ScheduledTask -TaskName 'AltServer' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
    Write-Host 'Tarea programada AltServer: OK'

    # Quitar el arranque normal (sin admin) si el instalador lo puso.
    Remove-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'AltServer' -ErrorAction SilentlyContinue

    Get-Process AltServer -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-ScheduledTask -TaskName 'AltServer'
    Start-Sleep 3
    if (Get-Process AltServer -ErrorAction SilentlyContinue) { Write-Host 'AltServer en marcha: OK' } else { Write-Host 'AltServer NO arrancó' }
}
catch { Write-Host "ERROR: $_" }
finally { Stop-Transcript | Out-Null }
