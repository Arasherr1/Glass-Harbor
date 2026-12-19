"""Run inside Unreal Editor via tools/editor_smoke.py, never as a commandlet."""

import os
from pathlib import Path
import time
import traceback

import unreal


destination = Path(os.environ["GLASS_HARBOR_SMOKE_DIR"]) / "viewport.png"
editor = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
world = editor.get_editor_world()
if world is None:
    raise RuntimeError("No editor world is loaded")
project = Path(unreal.Paths.get_project_file_path()).stem
if project != "GlassHarbor":
    raise RuntimeError(f"Unexpected project: {project}")
package = world.get_path_name().split(".", 1)[0]
if package != os.environ["GLASS_HARBOR_SMOKE_MAP"]:
    raise RuntimeError(f"Unexpected map: {package}")

unreal.log(f"GlassHarbor smoke start | {unreal.SystemLibrary.get_engine_version()} | {world.get_path_name()}")
unreal.AutomationLibrary.finish_loading_before_screenshot()
task = unreal.AutomationLibrary.take_high_res_screenshot(
    1280, 720, destination.as_posix(), delay=1.0
)
if not task or not task.is_valid_task():
    raise RuntimeError("The editor could not start a viewport capture")
deadline = time.monotonic() + 180


def after_frame(_delta_seconds):
    try:
        if task.is_task_done() and destination.is_file() and destination.stat().st_size:
            unreal.log(f"GlassHarbor smoke complete | {destination.parent.name}")
        elif time.monotonic() < deadline:
            return
        else:
            raise TimeoutError(f"Timed out waiting for {destination}")
    except Exception:
        unreal.log_error(traceback.format_exc())
    unreal.unregister_slate_post_tick_callback(callback)
    unreal.EditorPythonScripting.set_keep_python_script_alive(False)


callback = unreal.register_slate_post_tick_callback(after_frame)
unreal.EditorPythonScripting.set_keep_python_script_alive(True)
