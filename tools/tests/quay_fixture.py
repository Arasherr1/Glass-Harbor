"""Synthetic UAT outputs for local tests only. No Unreal code or renderer."""

from tools.harbor_tools import phone_build, quay_stage
from tools.harbor_tools.launcher import write_json

# A tiny valid Wasm module exporting one empty function.
MODULE = bytes.fromhex("0061736d01000000 010401600000 03020100 07050101780000 0a040102000b")
LOADER = '<title>Fixture only</title><script src="./game.js"></script>'


def raw_stage(run):
    dest = run / "Shipping/Wasm"
    for name, body in {
        "ASTC/Wasm_ASTC/data.ucas": b"astc fixture",
        "BC/Wasm/Content/game.ucas": b"bc fixture",
        "BC/Wasm/global.pak": b"shared",
        "ASTC/Wasm_ASTC/global.pak": b"shared",
        "Shipping/Wasm/game.wasm": MODULE,
        "Shipping/Wasm/index.html": LOADER.encode(),
        "Shipping/Wasm/desktop/game.ucas": b"bc fixture",
        "Shipping/Wasm/mobile/data.ucas": b"astc fixture",
        "Shipping/Wasm/global.pak": b"shared",
        "Shipping/Wasm/game.js": b"const path='./game.wasm'",
        "Shipping/Wasm/sw.js": b"// no worker for this test",
    }.items():
        path = run / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_bytes(body)
    return dest


def finish(run):
    report = {"engine": {"MajorVersion": 5, "MinorVersion": 9, "PatchVersion": 1,
                         "Changelist": 451, "CompatibleChangelist": 390},
              "install_type": "launcher", "source_revision": None, "sdk_verified": True,
              "blockers": [], "expected_emsdk": phone_build.SDK}
    write_json(run / "engine.json", report)
    return quay_stage.finish_cook(run, report)
