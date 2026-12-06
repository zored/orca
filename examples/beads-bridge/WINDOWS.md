# Beads on Windows

Run the adapter only for projects with a ready local Orca setup, native Items and graph ownership on that Windows host. No existing project moves to Windows. Keep Mac-owned graphs, their Items and their reconciler on Mac, even when work runs on Windows. Do not copy a graph, SQLite index or bot data between hosts.

For a Mac Item executed on Windows, report the Windows runtime, Run, Task and Dispatch IDs to the Mac coordinator. The coordinator verifies the receipt and updates the existing Mac Item. If Mac cannot verify a cross-runtime Dispatch link against its own project setup, put the receipt in the Item's notes instead. The Windows reconciler does not import Mac Items or Dispatches.

## Install and check the Windows profile

Install native Windows Python 3 with the `py` launcher and Beads 1.3.4 or newer. Use the packaged Orca CLI (`resources\bin\orca.exe` beside the app, not `orca.cmd`). Keep the checkout and the executables where the signed-in Orca user can read them. Run PowerShell under that user, without elevation, with Orca already running.

The default profile is `orca` in the Windows Roaming AppData folder, usually `%APPDATA%\orca`. Like [Windows startup](../../src/main/startup/windows-startup/windows-app-data-path.ts), the adapter asks Windows for the folder, then checks `APPDATA` and `USERPROFILE\AppData\Roaming` if Windows cannot resolve it. Set `ORCA_USER_DATA_PATH` to the actual absolute path for an explicit `--user-data-dir`. The adapter pins that path for the [CLI](../../src/cli/runtime/profile/metadata.ts) and checks that it connects to the runtime published by that profile.

From the checkout root:

```powershell
$ErrorActionPreference = 'Stop'
$Scripts = (Resolve-Path '.\examples\beads-bridge').Path
$Python = (& py -3 -c 'import sys; print(sys.executable)').Trim()
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $Python -PathType Leaf)) { throw 'Native Python 3 not found' }
$Orca = $env:ORCA_CLI_COMMAND
if (-not $Orca) { $Orca = (Get-Command orca.exe -CommandType Application).Source }
$Bd = (Get-Command bd.exe -CommandType Application).Source
$Roaming = [Environment]::GetFolderPath('ApplicationData')
if (-not $env:ORCA_USER_DATA_PATH -and -not $Roaming) { throw 'Set ORCA_USER_DATA_PATH to the running Orca profile' }
$ProfilePath = if ($env:ORCA_USER_DATA_PATH) { $env:ORCA_USER_DATA_PATH } else { Join-Path $Roaming 'orca' }
# If needed, set $Orca, $Bd and $ProfilePath to their actual absolute paths.
$env:ORCA_CLI_COMMAND = $Orca
$env:BEADS_BRIDGE_BD = $Bd
$env:ORCA_USER_DATA_PATH = $ProfilePath
$Rollout = Join-Path $Scripts 'rollout.py'
$Pins = @('--orca-exe', $Orca, '--bd-exe', $Bd, '--user-data', $ProfilePath)

& $Bd --version
& $Orca status --environment local --json
& $Orca project setups --host local --environment local --json
```

Expect Beads 1.3.4 or newer, `ok: true` with a nonempty local `runtimeId`, and a `ready` setup for the exact Windows-owned project. If the executables are not on PATH, set the absolute paths in place of the `Get-Command` lines. The profile stores the index at `beads\rollout.sqlite3` and one embedded graph per project at `beads\projects\<sha256(projectId)>`. The first binding initializes that graph; do not run `bd init` there yourself.

## Smoke: bind and reconcile one existing Item

Pick an authorized Windows-owned Item already belonging to that project. Use its UID, not its number:

```powershell
$Project = '<exact Windows projectId>'
$ItemUid = '<native Windows Item UID>'
& $Orca bot item show $ItemUid --environment local --json
& $Python -B $Rollout @Pins --project $Project --item-uid $ItemUid
if ($LASTEXITCODE -ne 0) { throw 'Initial binding failed' }
$Reconcile = @($Rollout) + $Pins + @('--project', $Project, '--reconcile')
& $Python -B @Reconcile
if ($LASTEXITCODE -ne 0) { throw 'Reconcile failed' }
& $Python -B @Reconcile
if ($LASTEXITCODE -ne 0) { throw 'Reconcile retry failed' }
```

Each run prints a JSON line for the Item with the same `orca-<uid-without-hyphens>` bead, `project` and `assignee`. Compare `status` and `bindings` with the native Item and its Dispatch links. If there is a linked Run, compare `orca orchestration worker-list --run <run-id> --environment local --json` before and after: no new Dispatch. After the next authorized native Item update, reconcile again and confirm the same bead reflects the new status.

### Smoke: register once on a scratch Run

In the Orca chat coordinating an existing Windows scratch Run, use the executable and profile pins from the install step. Use a new embedded queue separate from the Item mirror:

```powershell
$Queue = Join-Path $env:TEMP ('Orca Beads Smoke ' + [guid]::NewGuid())
$null = New-Item -ItemType Directory -Path $Queue
$env:BEADS_DIR = Join-Path $Queue '.beads'
$env:DOLT_ROOT_PATH = Join-Path $env:BEADS_DIR 'bridge-dolt-root'
$null = New-Item -ItemType Directory -Force -Path $env:DOLT_ROOT_PATH
Push-Location $Queue
try {
    & $Bd --sandbox init --prefix orca --skip-agents --skip-hooks --non-interactive
    if ($LASTEXITCODE -ne 0) { throw 'Scratch Beads init failed' }
    & $Bd --sandbox create --id orca-smoke --title 'Windows smoke: Unicode Ж'
    if ($LASTEXITCODE -ne 0) { throw 'Scratch bead creation failed' }
} finally {
    Pop-Location
    Remove-Item Env:BEADS_DIR, Env:DOLT_ROOT_PATH
}

$Bridge = Join-Path $Scripts 'bridge.py'
$Run = '<existing scratch Run ID>'
$Repo = '<absolute path of the registered scratch repository or folder>'
$Workspace = '<absolute path of this Orca workspace>'
$Owner = '<full orca_session_id: address of this chat>'
$Register = @($Bridge, '--queue', $Queue, 'register', 'orca-smoke', '--run-id', $Run,
    '--repo', $Repo, '--workspace', $Workspace, '--owner', $Owner)
& $Python -B @Register
if ($LASTEXITCODE -ne 0) { throw 'Scratch registration failed' }
& $Python -B @Register
if ($LASTEXITCODE -ne 0) { throw 'Scratch registration retry failed' }
& $Python -B $Bridge --queue $Queue status orca-smoke
& $Orca orchestration task-list --run $Run --full --environment local --json
```

Expect `event: registered`, then `event: already_registered` with the same Task ID. Status should show the same Run/Task IDs and phase `registered`; the native Task spec should preserve the title and paragraph breaks. No worker is launched. If an approved scratch handoff is available, use the [succession command](README.md#change-coordinators-without-creating-a-new-run) from the successor chat with `& $Python -B $Bridge`. Check the named pipe, unchanged Run/Task IDs and the same receipt on retry. Windows refuses the legacy bridge launch and supersede commands. Launch, approve, reclaim and close native work in Orca.

## Schedule reconciliation

Run this in the same PowerShell session after the manual checks. The task runs every five minutes as the signed-in user while logged on. It only refreshes known bindings and reports failures through Task Scheduler's result code. It does not start Orca or any workers.

```powershell
$TaskName = 'Orca Beads Reconcile'
# Windows paths cannot contain a literal quote; double trailing backslashes before the closing quote.
if ($Reconcile -match '"') { throw 'A scheduled argument contains a literal quote' }
$Arguments = '-B ' + (($Reconcile | ForEach-Object { '"' + ($_ -replace '(\\+)$', '$1$1') + '"' }) -join ' ')
$Action = New-ScheduledTaskAction -Execute $Python -Argument $Arguments -WorkingDirectory $Scripts
$Trigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(5)) -RepetitionInterval (New-TimeSpan -Minutes 5)
$Principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$Settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings
Start-ScheduledTask -TaskName $TaskName
```

Once `(Get-ScheduledTask -TaskName $TaskName).State` returns `Ready`, check `Get-ScheduledTaskInfo -TaskName $TaskName`. Expect `LastTaskResult: 0` and a new `LastRunTime`. Check again after the next interval to verify the trigger. On failure, run the same `& $Python -B @Reconcile` command in PowerShell to see the error. Use one task per profile; append more `--project` arguments to the action only for other approved Windows-owned projects.

To disable future runs and stop an active reconciliation:

```powershell
Disable-ScheduledTask -TaskName $TaskName
Stop-ScheduledTask -TaskName $TaskName
(Get-ScheduledTask -TaskName $TaskName).State
```

Expect `Disabled`. This leaves the graph and index intact.

Live Windows smoke is pending: the Windows Orca host was unavailable during the port.
