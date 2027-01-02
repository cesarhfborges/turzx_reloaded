# Roda como administrador, so quando a pessoa clica em Ativar. Abre o LibreHardwareMonitor agora e em cada entrada no Windows.
# A tarefa e igual a que o proprio programa cria em Options > Run On Windows Startup: da para desligar por la.
# So ASCII neste arquivo: o PowerShell 5.1 le arquivos sem marca como ANSI.
param([Parameter(Mandatory)][string]$Exe, [Parameter(Mandatory)][string]$User)
$ErrorActionPreference = 'Stop'
$name = 'LibreHardwareMonitor'
try {
  if ((Split-Path $Exe -Leaf) -ne "$name.exe" -or -not (Test-Path -LiteralPath $Exe)) { exit 2 }
  # Aberto sem o servidor, ele so le as configuracoes novas ao abrir de novo.
  Get-Process $name -ErrorAction SilentlyContinue | Stop-Process -Force
  $action = New-ScheduledTaskAction -Execute $Exe -WorkingDirectory (Split-Path $Exe)
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $User
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
  $who = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Highest
  $null = Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $who -Description 'Starts LibreHardwareMonitor on Windows startup.' -Force
  Start-ScheduledTask -TaskName $name
  exit 0
} catch { exit 3 }
