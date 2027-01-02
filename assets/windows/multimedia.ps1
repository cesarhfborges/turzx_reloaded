# Musica, volume e avisos no Windows. Fala com o app por linhas de JSON e fecha junto com ele (fim da entrada).
# So ASCII neste arquivo: o PowerShell 5.1 le arquivos sem marca como ANSI.
param([Parameter(Mandatory)][ValidateSet('music', 'notices')][string]$Mode)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$utf8 = New-Object Text.UTF8Encoding $false
$out = New-Object IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8
$in = New-Object IO.StreamReader ([Console]::OpenStandardInput()), $utf8
function Send($o) { $out.WriteLine((ConvertTo-Json $o -Compress -Depth 5)); $out.Flush() }
function Reason($e) { $e.Exception.GetBaseException().Message }

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await($op, [Type]$type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $task.Wait(4000)) { throw 'O Windows demorou para responder.' }
  # A virgula impede o PowerShell de desmontar uma lista.
  , $task.Result
}
function UnixMs([DateTimeOffset]$d) { if ($d.Year -lt 2000) { 0 } else { $d.ToUnixTimeMilliseconds() } }

# ---------- avisos ----------
function Run-Notices {
  $null = [Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications.Management, ContentType = WindowsRuntime]
  $null = [Windows.UI.Notifications.UserNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
  $listener = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
  $listType = [Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
  try { if ("$($listener.GetAccessStatus())" -eq 'Unspecified') { $null = Await ($listener.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus]) } } catch { }
  $seen = $null; $was = $null; $line = $in.ReadLineAsync()
  while ($true) {
    $why = ''
    try {
      if ("$($listener.GetAccessStatus())" -eq 'Denied') { throw 'denied' }
      $now = @{}
      foreach ($n in (Await ($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) $listType)) {
        $key = "$($n.Id):$($n.CreationTime.Ticks)"
        $now[$key] = $true
        # Os que ja estavam na central quando a leitura comecou nao sao novidade.
        if ($null -eq $seen -or $seen.ContainsKey($key)) { continue }
        try {
          $app = ''
          try { $app = $n.AppInfo.DisplayInfo.DisplayName } catch { }
          $texts = @($n.Notification.Visual.GetBinding('ToastGeneric').GetTextElements() | ForEach-Object { $_.Text })
          $body = if ($texts.Count -gt 1) { $texts[1..($texts.Count - 1)] -join "`n" } else { '' }
          Send @{ type = 'notice'; id = $key; app = "$app"; title = "$($texts[0])"; body = $body }
        } catch { }
      }
      $seen = $now
    } catch { $why = Reason $_ }
    if ($why -ne $was) { $was = $why; Send @{ type = 'state'; ok = ($why -eq ''); why = $why } }
    if ($line.Wait(1000)) { if ($null -eq $line.Result) { return }; $line = $in.ReadLineAsync() }
  }
}

# ---------- musica e volume ----------
function Run-Music {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace Turzx {
  [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int A(); int B(); int C();
    [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid ctx);
    [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
    [PreserveSig] int GetMasterVolumeLevel(out float db);
    [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
    int D(); int E(); int F(); int G();
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }
  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator { int A(); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator { }
  public static class Volume {
    static Guid none = Guid.Empty;
    // A saida padrao pode mudar a qualquer momento: procura de novo a cada uso.
    static IAudioEndpointVolume Open() {
      IMMDevice d; object o; Guid iid = typeof(IAudioEndpointVolume).GUID;
      if (((IMMDeviceEnumerator)new Enumerator()).GetDefaultAudioEndpoint(0, 1, out d) != 0) return null;
      return d.Activate(ref iid, 23, IntPtr.Zero, out o) == 0 ? (IAudioEndpointVolume)o : null;
    }
    public static int Level() { var v = Open(); float f; return v != null && v.GetMasterVolumeLevelScalar(out f) == 0 ? (int)Math.Round(f * 100) : -1; }
    public static bool Muted() { var v = Open(); bool m; return v != null && v.GetMute(out m) == 0 && m; }
    public static void Set(int p) { var v = Open(); if (v != null) v.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, p)) / 100f, ref none); }
    public static void Toggle() { var v = Open(); bool m; if (v != null && v.GetMute(out m) == 0) v.SetMute(!m, ref none); }
  }
}
'@
  $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
  # Chamado direto, o PowerShell nao reconhece o objeto do Windows como um IInputStream.
  $asStream = [IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IInputStream' } | Select-Object -First 1
  $manager = $null; $names = @{}; $wasMusic = ''; $wasVolume = ''; $wasWhy = $null; $next = [DateTime]::MinValue

  function NameOf([string]$id) {
    if (-not $names.ContainsKey($id)) {
      $names[$id] = ''
      try { $names[$id] = "$((Get-StartApps | Where-Object AppID -eq $id | Select-Object -First 1).Name)" } catch { }
    }
    $names[$id]
  }
  function Find([string]$id) { foreach ($s in $manager.GetSessions()) { if ($s.SourceAppUserModelId -eq $id) { return $s } } }
  function Cover($c) {
    $data = ''
    try {
      $thumb = (Await ((Find $c.id).TryGetMediaPropertiesAsync()) $propsType).Thumbnail
      if ($thumb) {
        $from = $asStream.Invoke($null, @((Await ($thumb.OpenReadAsync()) $streamType)))
        $to = New-Object IO.MemoryStream
        $from.CopyTo($to); $from.Dispose()
        $data = [Convert]::ToBase64String($to.ToArray())
      }
    } catch { }
    Send @{ type = 'cover'; key = $c.key; data = $data }
  }
  function Do-Command($c) {
    switch ($c.do) {
      'volume' { [Turzx.Volume]::Set([int]$c.value) }
      'mute' { [Turzx.Volume]::Toggle() }
      'cover' { Cover $c }
      default {
        $s = Find $c.id
        if (-not $s) { return }
        $null = switch ($c.do) {
          'toggle' { Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
          'next' { Await ($s.TrySkipNextAsync()) ([bool]) }
          'previous' { Await ($s.TrySkipPreviousAsync()) ([bool]) }
          'seek' { Await ($s.TryChangePlaybackPositionAsync([long]([double]$c.value * 1e7))) ([bool]) }
        }
      }
    }
  }

  $line = $in.ReadLineAsync()
  while ($true) {
    try {
      $level = [Turzx.Volume]::Level()
      $v = @{ type = 'volume'; volume = $(if ($level -lt 0) { $null } else { $level }); muted = [Turzx.Volume]::Muted() }
      $key = "$level $($v.muted)"
      if ($key -ne $wasVolume) { $wasVolume = $key; Send $v }
    } catch { }
    if ([DateTime]::UtcNow -ge $next) {
      $next = [DateTime]::UtcNow.AddMilliseconds(900); $why = ''
      try {
        if (-not $manager) { $manager = Await ($managerType::RequestAsync()) $managerType }
        $list = @(foreach ($s in $manager.GetSessions()) {
          # Um programa que esta fechando pode falhar no meio da leitura: os outros continuam valendo.
          try {
            $i = $s.GetPlaybackInfo(); $t = $s.GetTimelineProperties(); $p = Await ($s.TryGetMediaPropertiesAsync()) $propsType
            [ordered]@{
              id = $s.SourceAppUserModelId; name = (NameOf $s.SourceAppUserModelId); status = "$($i.PlaybackStatus)"
              title = "$($p.Title)"; artist = "$($p.Artist)"; album = "$($p.AlbumTitle)"
              length = ($t.EndTime - $t.StartTime).TotalSeconds; position = ($t.Position - $t.StartTime).TotalSeconds; at = (UnixMs $t.LastUpdatedTime)
              next = [bool]$i.Controls.IsNextEnabled; previous = [bool]$i.Controls.IsPreviousEnabled; seek = [bool]$i.Controls.IsPlaybackPositionEnabled
            }
          } catch { }
        })
        $key = ConvertTo-Json @($list) -Compress -Depth 4
        if ($key -ne $wasMusic) { $wasMusic = $key; Send @{ type = 'sessions'; list = @($list) } }
      } catch { $why = Reason $_; $manager = $null }
      if ($why -ne $wasWhy) { $wasWhy = $why; Send @{ type = 'state'; ok = ($why -eq ''); why = $why } }
    }
    if ($line.Wait(250)) {
      if ($null -eq $line.Result) { return }
      try { Do-Command (ConvertFrom-Json $line.Result) } catch { }
      $line = $in.ReadLineAsync(); $next = [DateTime]::MinValue
    }
  }
}

try { if ($Mode -eq 'music') { Run-Music } else { Run-Notices } }
catch { Send @{ type = 'state'; ok = $false; why = (Reason $_) }; exit 1 }
