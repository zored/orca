import argparse
import ctypes
import json
import os
from pathlib import Path, PureWindowsPath
import subprocess
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, call, patch

import bridge_platform as host


class WindowsBridgeTest(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.object(host, "sys", SimpleNamespace(platform="win32", executable=sys.executable)))
        self.enterContext(patch.dict(os.environ, {"APPDATA": r"C:\Users\Test User\AppData\Roaming"}, clear=True))

    def test_packaged_profile_and_override(self):
        shell = MagicMock()

        def get_native_folder(_window, _folder_id, _token, _flags, folder):
            folder.value = r"D:\Redirected Roaming"
            return 0

        shell.SHGetFolderPathW.side_effect = get_native_folder
        with (
            patch.object(host, "Path", PureWindowsPath),
            patch.object(ctypes, "WinDLL", return_value=shell, create=True),
        ):
            self.assertEqual(str(host.profile_path()), r"D:\Redirected Roaming\orca")
            shell.SHGetFolderPathW.side_effect = None
            shell.SHGetFolderPathW.return_value = -1
            self.assertEqual(str(host.profile_path()), r"C:\Users\Test User\AppData\Roaming\orca")
            os.environ["ORCA_USER_DATA_PATH"] = r"D:\Orca Profiles\test"
            self.assertEqual(str(host.profile_path()), r"D:\Orca Profiles\test")
            os.environ["ORCA_USER_DATA_PATH"] = r"D:relative"
            with self.assertRaisesRegex(ValueError, "must be absolute"):
                host.profile_path()
            os.environ.clear()
            with self.assertRaisesRegex(ValueError, "Roaming AppData is unavailable"):
                host.profile_path()

    def test_scheduled_pins_stay_local_and_refuse_shell_shims(self):
        parser = argparse.ArgumentParser()
        host.rollout_parser(parser)
        args = parser.parse_args([
            "--user-data", r"D:\Orca Profile", "--orca-exe", r"C:\Orca Files\orca.exe",
            "--bd-exe", r"C:\Beads Files\bd.exe",
        ])
        os.environ.update(ORCA_ENVIRONMENT="remote", ORCA_PAIRING_CODE="test")

        def orca(area):
            self.assertEqual(area, "status")
            executable, env = host.local_orca()
            self.assertEqual(executable, r"C:\Orca Files\orca.exe")
            self.assertEqual(env["ORCA_USER_DATA_PATH"], r"D:\Orca Profile")
            self.assertNotIn("ORCA_ENVIRONMENT", env)
            self.assertNotIn("ORCA_PAIRING_CODE", env)
            return {"runtime": {"runtimeId": "local-runtime"}}

        with patch.object(host, "verify_runtime_profile") as verify, patch.object(Path, "is_file", return_value=True):
            self.assertEqual(host.rollout_root(args, orca), Path(r"D:\Orca Profile") / "beads")
            verify.assert_called_once_with("local-runtime")
            with patch.dict(os.environ, {"ORCA_CLI_COMMAND": r"C:\Orca Files\orca.cmd"}):
                with self.assertRaisesRegex(ValueError, "native .exe"):
                    host.local_orca()

    def test_windows_rejects_cli_profile_mismatch_and_legacy_dispatch(self):
        os.environ["ORCA_USER_DATA_PATH"] = r"D:\Orca Profile"
        with patch.object(Path, "read_text", return_value='{"runtimeId":"other-profile"}'):
            with self.assertRaisesRegex(ValueError, "does not match the configured profile"):
                host.verify_runtime_profile("local-runtime")
        for action in ("start", "supersede"):
            with self.assertRaisesRegex(ValueError, "native Orca dispatch"):
                host.prepare_host(action=action)
        host.prepare_host(action="register")
        with patch.object(host.sys, "platform", "freebsd"):
            with self.assertRaisesRegex(ValueError, "Unsupported Beads"):
                host.prepare_host()

    def test_no_share_lock_waits_and_closes_on_error(self):
        kernel = MagicMock()
        kernel.CreateFileW.side_effect = [ctypes.c_void_p(-1).value, 73]
        with (
            patch.object(ctypes, "WinDLL", return_value=kernel, create=True),
            patch.object(ctypes, "get_last_error", return_value=32, create=True),
            patch.object(host.time, "sleep") as sleep,
        ):
            with self.assertRaisesRegex(RuntimeError, "write failed"):
                with host.exclusive_lock(Path("rollout.lock")) as lock:
                    self.assertEqual(lock, 73)
                    raise RuntimeError("write failed")
        self.assertEqual(kernel.CreateFileW.call_args_list, [call("rollout.lock", 0xC0000000, 0, None, 4, 0x80, None)] * 2)
        sleep.assert_called_once()
        kernel.CloseHandle.assert_called_once_with(73)

    def test_argv_and_child_lock_survive_quoting_and_timeout(self):
        argv = [r"C:\Orca Files\orca.exe", "--spec", 'Кавычки " & %\r\nновая строка']
        with (
            patch.object(subprocess, "CREATE_NO_WINDOW", 0x08000000, create=True),
            patch.object(subprocess, "STARTUPINFO", SimpleNamespace, create=True),
            patch.object(os, "set_handle_inheritable", create=True) as inherit,
            patch.object(subprocess, "run", side_effect=subprocess.TimeoutExpired(argv, 5)) as run,
        ):
            with self.assertRaises(subprocess.TimeoutExpired):
                host.run_command(argv, lock=(73,), text=True, timeout=5)
        run.assert_called_once_with(
            argv, startupinfo=SimpleNamespace(lpAttributeList={"handle_list": [73]}),
            creationflags=0x08000000, encoding="utf-8", text=True, timeout=5,
        )
        self.assertEqual(inherit.call_args_list, [call(73, True), call(73, False)])

    def test_named_pipe_requires_local_published_endpoint_and_keeps_token_off_argv(self):
        endpoint = r"\\.\pipe\orca-42-runt"
        metadata = {
            "pid": 42, "runtimeId": "runtime-a", "authToken": "test-token",
            "transports": [{"kind": "named-pipe", "endpoint": endpoint}],
        }
        with patch.object(host, "run_command", return_value=SimpleNamespace(
            returncode=0, stdout=b'{"id":"request","ok":true}\r\n',
        )) as run:
            self.assertEqual(host.read_runtime_reply(metadata, {"id": "request"}), {"id": "request", "ok": True})
            argv, = run.call_args.args
            self.assertEqual(argv[-2:], [endpoint, "42"])
            self.assertNotIn("test-token", argv)
            payload = run.call_args.kwargs["input"]
            self.assertTrue(payload.endswith(b"\n") and b"\r" not in payload)
            self.assertEqual(json.loads(payload), {"id": "request", "authToken": "test-token"})
            metadata["transports"][0]["endpoint"] = r"\\other-host\pipe\orca-42-runt"
            with self.assertRaisesRegex(ValueError, "Untrusted local Orca named pipe"):
                host.read_runtime_reply(metadata, {"id": "request"})
            run.assert_called_once()

    def test_named_pipe_does_not_write_to_a_different_server_pid(self):
        kernel = MagicMock()
        pipe = MagicMock()
        pipe.__enter__.return_value = pipe

        def get_other_pid(_handle, output):
            output._obj.value = 43
            return True

        kernel.GetNamedPipeServerProcessId.side_effect = get_other_pid
        with (
            patch.object(ctypes, "WinDLL", return_value=kernel, create=True),
            patch.dict(sys.modules, {"msvcrt": SimpleNamespace(get_osfhandle=lambda _: 75)}),
            patch("builtins.open", return_value=pipe),
        ):
            with self.assertRaisesRegex(ValueError, "Untrusted local Orca named pipe server"):
                host.copy_windows_reply(r"\\.\pipe\orca-42-runt", 42)
        pipe.write.assert_not_called()


class MacBridgeTest(unittest.TestCase):
    def test_rollout_keeps_fixed_mac_root_and_passes_lock_file_descriptor(self):
        with (
            patch.object(host, "sys", SimpleNamespace(platform="darwin")),
            patch.dict(os.environ, {"ORCA_USER_DATA_PATH": "/another/profile"}, clear=True),
            patch.object(Path, "home", return_value=Path("/Users/bridge")),
            patch.object(subprocess, "run") as run,
        ):
            self.assertEqual(host.rollout_root(None, None), Path("/Users/bridge/Library/Application Support/orca/beads"))
            self.assertEqual(host.beads_executable(), "bd")
            host.run_command(["bd"], lock=(3,), text=True)
            run.assert_called_once_with(["bd"], pass_fds=(3,), text=True)
