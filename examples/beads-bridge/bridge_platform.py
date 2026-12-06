from contextlib import contextmanager
import ctypes
from ctypes import wintypes
import io
import json
import os
from pathlib import Path, PureWindowsPath
import re
import socket
import stat
import subprocess
import sys
import time


def prepare_host(*, rollout=False, action=None):
    if sys.platform == "win32":
        if action in ("start", "supersede"):
            raise ValueError("Windows uses native Orca dispatch; use bridge.py register, not start or supersede.")
    elif sys.platform == "darwin" or (sys.platform == "linux" and not rollout):
        os.umask(0o077)
    else:
        raise ValueError(f"Unsupported Beads {'rollout' if rollout else 'bridge'} platform: {sys.platform}.")


def profile_path():
    override = os.environ.get("ORCA_USER_DATA_PATH")
    if sys.platform == "win32":
        profile = PureWindowsPath(override) if override else windows_app_data() / "orca"
        if not profile.is_absolute():
            raise ValueError("ORCA_USER_DATA_PATH must be absolute on Windows.")
        return Path(str(profile))
    if sys.platform == "darwin":
        default = mac_profile_path()
    else:
        default = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "orca"
    return Path(override) if override else default


def windows_app_data():
    get_folder = ctypes.WinDLL("shell32").SHGetFolderPathW
    get_folder.argtypes = (wintypes.HWND, ctypes.c_int, wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR)
    get_folder.restype = ctypes.c_long
    folder = ctypes.create_unicode_buffer(260)
    if get_folder(None, 0x001A, None, 0, folder) == 0 and folder.value:
        return PureWindowsPath(folder.value)
    app_data = PureWindowsPath(os.environ.get("APPDATA", "").strip())
    if app_data.is_absolute():
        return app_data
    user_profile = PureWindowsPath(os.environ.get("USERPROFILE", "").strip())
    if user_profile.is_absolute():
        return user_profile / "AppData" / "Roaming"
    raise ValueError("Windows Roaming AppData is unavailable; set ORCA_USER_DATA_PATH to the running Orca profile.")


def mac_profile_path():
    return Path.home() / "Library" / "Application Support" / "orca"


def rollout_parser(parser):
    if sys.platform == "win32":
        parser.add_argument("--user-data", help="Absolute Orca profile path (or ORCA_USER_DATA_PATH)")
        parser.add_argument("--orca-exe", help="Absolute native Orca launcher path (or ORCA_CLI_COMMAND)")
        parser.add_argument("--bd-exe", help="Absolute Beads executable path (or BEADS_BRIDGE_BD)")


def rollout_root(args, orca):
    if sys.platform == "win32":
        for setting, value in (
            ("ORCA_USER_DATA_PATH", args.user_data),
            ("ORCA_CLI_COMMAND", args.orca_exe),
            ("BEADS_BRIDGE_BD", args.bd_exe),
        ):
            if value is not None:
                os.environ[setting] = value
        profile = profile_path()
        beads_executable(profile / "beads" / "bin")
        verify_runtime_profile(orca("status")["runtime"]["runtimeId"])
        return profile / "beads"
    return mac_profile_path() / "beads"


def windows_executable(setting, value):
    path = PureWindowsPath(value)
    if not path.is_absolute() or path.suffix.lower() != ".exe" or not Path(value).is_file():
        raise ValueError(f"{setting} must be the absolute path to an existing native .exe, not a shell shim.")
    return value


def verify_runtime_profile(runtime_id):
    if sys.platform == "win32":
        profile = profile_path()
        metadata = json.loads((profile / "orca-runtime.json").read_text(encoding="utf-8"))
        if not runtime_id or metadata["runtimeId"] != runtime_id:
            raise ValueError(f"Native Orca runtime does not match the configured profile: {profile}.")


def local_orca():
    env = {key: value for key, value in os.environ.items() if key not in ("ORCA_ENVIRONMENT", "ORCA_PAIRING_CODE")}
    if sys.platform == "win32":
        env["ORCA_USER_DATA_PATH"] = str(profile_path())
        executable = windows_executable("ORCA_CLI_COMMAND", env.get("ORCA_CLI_COMMAND", ""))
    else:
        executable = env["ORCA_CLI_COMMAND"]
    return executable, env


def beads_executable(bin_dir=None):
    windows = sys.platform == "win32"
    name = "bd.exe" if windows else "bd"
    default = str(bin_dir / name) if bin_dir else name
    executable = os.environ.get("BEADS_BRIDGE_BD", default)
    return windows_executable("BEADS_BRIDGE_BD", executable) if windows else executable


@contextmanager
def exclusive_lock(path):
    if sys.platform == "win32":
        with windows_file_lock(path) as handle:
            yield handle
    else:
        import fcntl

        with path.open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            yield lock.fileno()


@contextmanager
def windows_file_lock(path):
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    create = kernel.CreateFileW
    create.argtypes = (
        wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, wintypes.LPVOID,
        wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE,
    )
    create.restype = wintypes.HANDLE
    close = kernel.CloseHandle
    close.argtypes = (wintypes.HANDLE,)
    close.restype = wintypes.BOOL
    while True:
        # No sharing; child processes inherit the handle so a parent crash cannot unlock a write in flight.
        handle = create(str(path), 0xC0000000, 0, None, 4, 0x80, None)
        if handle != ctypes.c_void_p(-1).value:
            break
        error = ctypes.get_last_error()
        if error != 32:
            raise ctypes.WinError(error)
        time.sleep(0.1)
    try:
        yield handle
    finally:
        if not close(handle):
            raise ctypes.WinError()


def run_command(argv, *, lock=(), **kwargs):
    if sys.platform != "win32":
        return subprocess.run(argv, pass_fds=lock, **kwargs)
    options = {"creationflags": subprocess.CREATE_NO_WINDOW}
    if kwargs.get("text"):
        options["encoding"] = "utf-8"
    if not lock:
        return subprocess.run(argv, **options, **kwargs)
    handle, = lock
    startup = subprocess.STARTUPINFO(lpAttributeList={"handle_list": [handle]})
    os.set_handle_inheritable(handle, True)
    try:
        return subprocess.run(argv, startupinfo=startup, **options, **kwargs)
    finally:
        os.set_handle_inheritable(handle, False)


def read_runtime_reply(metadata, request):
    windows = sys.platform == "win32"
    kind = "named-pipe" if windows else "unix"
    transports = metadata.get("transports") or [metadata.get("transport")]
    endpoints = [transport["endpoint"] for transport in transports if transport and transport["kind"] == kind]
    if len(endpoints) != 1 or not metadata.get("authToken"):
        raise ValueError(f"No authenticated local Orca {kind} transport for successor lookup.")
    endpoint, = endpoints
    payload = (json.dumps({**request, "authToken": metadata["authToken"]}) + "\n").encode("utf-8")
    if windows:
        pid = metadata["pid"]
        suffix = re.sub(r"[^a-zA-Z0-9_-]", "", metadata["runtimeId"])[:4] or "rt"
        if type(pid) is not int or pid <= 0 or endpoint != rf"\\.\pipe\orca-{pid}-{suffix}":
            raise ValueError("Untrusted local Orca named pipe.")
        # Bound synchronous pipe I/O with a child timeout; credentials go over stdin, never argv.
        response = run_command(
            [sys.executable, str(Path(__file__).resolve()), endpoint, str(pid)],
            input=payload, timeout=10, capture_output=True,
        )
        if response.returncode:
            raise ValueError("Native successor lookup failed over the local Orca named pipe.")
        return json.loads(response.stdout)
    return json.loads(read_unix_reply(Path(endpoint), payload))


def read_unix_reply(endpoint, payload):
    if not endpoint.is_absolute():
        raise ValueError("No authenticated local Orca socket for successor lookup.")
    directory = endpoint.parent.lstat()
    info = endpoint.lstat()
    if not (stat.S_ISDIR(directory.st_mode) and directory.st_uid == os.getuid()
            and not directory.st_mode & 0o022 and stat.S_ISSOCK(info.st_mode) and info.st_uid == os.getuid()):
        raise ValueError("Untrusted local Orca socket.")
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.settimeout(10)
        connection.connect(str(endpoint))
        connection.sendall(payload)
        with connection.makefile("rb") as response:
            return response.readline(65536)


def copy_windows_reply(endpoint, expected_pid):
    import msvcrt

    get_pid = ctypes.WinDLL("kernel32", use_last_error=True).GetNamedPipeServerProcessId
    get_pid.argtypes = (wintypes.HANDLE, ctypes.POINTER(wintypes.ULONG))
    get_pid.restype = wintypes.BOOL
    with open(endpoint, "r+b", buffering=0) as pipe:
        pid = wintypes.ULONG()
        if not get_pid(msvcrt.get_osfhandle(pipe.fileno()), ctypes.byref(pid)) or pid.value != expected_pid:
            raise ValueError("Untrusted local Orca named pipe server.")
        request = sys.stdin.buffer.readline(65536)
        if pipe.write(request) != len(request):
            raise OSError("Incomplete Orca named pipe request.")
        with io.BufferedReader(pipe) as response:
            sys.stdout.buffer.write(response.readline(65536))


if __name__ == "__main__":
    if sys.platform != "win32":
        sys.exit("Named pipe lookup requires Windows.")
    copy_windows_reply(sys.argv[1], int(sys.argv[2]))
