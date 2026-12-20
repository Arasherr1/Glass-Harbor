"""Offline phone capture analysis. Never label a desktop editor run as phone data."""

import csv
import math
from pathlib import Path
import statistics

from .perf import COLUMNS

# Phone targets and provisional resource ceilings. No editor settings are modified.
PHONE_LIMITS = {
    "low": {"render_ceiling": [960, 540], "crowd": 12, "draw_calls": 200, "tab_mib": 1024,
            "wasm_mib": 640, "texture_mib": 128},
    "medium": {"render_ceiling": [1280, 720], "crowd": 20, "draw_calls": 300, "tab_mib": 1408,
               "wasm_mib": 896, "texture_mib": 192},
}
TIMING = {"average_fps": 30, "p99_frame_ms": 40, "hitch_ms": 50, "growth_mib": 64}
MEMORY = ("tab_mib", "wasm_mib")
BASIC = ("frame_ms", "draw_calls")
PHONE_SCENES = ("PerfStreet", "PerfCombat", "PerfTraverse", "PhoneQuay", "MobileGame")


def _memory_fields(scene):
    # This release uses WebGL 2 directly. There is no Wasm heap to measure.
    return ("tab_mib",) if scene == "MobileGame" else MEMORY


def contract(tier, scene=None):
    memory = _memory_fields(scene)
    limits = {**PHONE_LIMITS[tier], **TIMING}
    if scene == "MobileGame":
        del limits["wasm_mib"]
    return {
        "device_profile": "phone", "tier": tier, "scene": scene,
        "validation_course": scene == "PhoneQuay",
        "source": "supplied capture only", "limits": limits,
        "frame_csv": ",".join(BASIC), "memory_csv": "elapsed_s," + ",".join(memory),
        "combined_csv": ",".join(BASIC + memory),
    }


def _rows(path, headers):
    with Path(path).open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if tuple(reader.fieldnames or ()) not in headers:
            raise ValueError(f"{path}: expected " + " or ".join(",".join(h) for h in headers))
        for line, row in enumerate(reader, 2):
            if None in row or None in row.values():
                raise ValueError(f"{path}:{line}: incomplete row")
            values = {}
            for key, raw in row.items():
                if not raw.strip() and key not in ("frame_ms", "elapsed_s"):
                    values[key] = None
                    continue
                value = float(raw)
                if (not math.isfinite(value) or value < 0 or (key == "frame_ms" and value == 0)
                        or (key == "draw_calls" and not value.is_integer())):
                    raise ValueError(f"{path}:{line}: invalid {key}")
                values[key] = value if value or key == "elapsed_s" else None
            yield values


def _metric(series):
    values = sorted(value for value in series if value is not None)
    count = len(values)
    return {"samples": count, "mean": round(statistics.fmean(values), 6) if count else None,
            "p99": values[math.ceil(.99 * count) - 1] if count else None,
            "peak": values[-1] if count else None}


def _growth(samples, key, duration):
    # Compare medians after the first two minutes with the closing minute.
    def window(start):
        return [s[key] for s in samples if start <= s["elapsed_s"] <= start + 60 and s[key] is not None]

    if duration < 600:
        return None
    early, late = window(120), window(duration - 60)
    if early and late:
        return round(statistics.median(late) - statistics.median(early), 4)
    return None


def _windows(times, duration):
    """Only compare complete intervals. Assign a frame by the time it finished."""
    periods = {"minute_1": (0, 60), "first_10_minutes": (0, 600), "minute_15": (840, 900)}
    result = {label: None for label in periods}
    segment = {label: [] for label, (_, end) in periods.items() if duration >= end}
    elapsed_ms = 0.
    for ms in times:
        elapsed_ms += ms
        when = round(elapsed_ms / 1000, 6)
        for label in segment:
            if periods[label][0] < when <= periods[label][1]:
                segment[label].append(ms)
        if when > 900:
            break
    for label, data in segment.items():
        if not data:
            continue
        slow = sorted(data, reverse=True)[:math.ceil(len(data) / 100)]
        result[label] = {"frames": len(data),
                         "average_fps": round(1000 / statistics.fmean(data), 3),
                         "one_percent_low_fps": round(1000 / statistics.fmean(slow), 3)}
    return result


def analyze(path, *, tier="low", memory=None, expected=None, scene=None):
    report = contract(tier, scene)
    budget = report["limits"]
    times, draws, samples = [], [], []
    elapsed_ms = 0.0
    fields = _memory_fields(scene)
    headers = (BASIC, BASIC + fields) if scene == "MobileGame" else (BASIC, COLUMNS, BASIC + fields, COLUMNS + fields)
    for frame in _rows(path, headers):
        times.append(frame["frame_ms"])
        draws.append(frame["draw_calls"])
        elapsed_ms += frame["frame_ms"]
        if "tab_mib" in frame:
            if memory:
                raise ValueError("Choose combined frame data or a separate memory CSV")
            samples.append({"elapsed_s": elapsed_ms / 1000, **{k: frame[k] for k in fields}})
    n = len(times)
    if not n or expected is not None and n != expected:
        raise ValueError(f"Expected {expected or 'at least one'} frames, found {n}")
    duration = round(math.fsum(times) / 1000, 6)
    if not duration:
        raise ValueError("Interval is too short to measure")
    if memory:
        samples = list(_rows(memory, (("elapsed_s",) + fields,)))
        if any(b["elapsed_s"] <= a["elapsed_s"] for a, b in zip(samples, samples[1:])):
            raise ValueError("Memory timestamps must be strictly increasing")
        if samples and samples[-1]["elapsed_s"] > duration + 1:
            raise ValueError("Memory timeline exceeds frame recording")
    gaps = ([samples[0]["elapsed_s"], duration - samples[-1]["elapsed_s"]] +
            [b["elapsed_s"] - a["elapsed_s"] for a, b in zip(samples, samples[1:])]) if samples else []
    growth = {k: _growth(samples, k, duration) for k in fields}
    metrics = {"frame_ms": _metric(times), "draw_calls": _metric(draws),
               **{k: _metric([s[k] for s in samples]) for k in fields}}
    missing = []
    if None in draws:
        missing.append("draw_calls")
    for k in fields:
        if not samples or metrics[k]["samples"] != len(samples):
            missing.append(k)
        elif duration >= 600 and growth[k] is None:
            missing.append(k + " growth windows")
    if gaps and max(gaps) > 60.001:
        missing.append("memory coverage (gap > 60 s)")
    # 1% low uses the mean duration of the slowest ceil(1% N) frames.
    low = 1000 / statistics.fmean(sorted(times, reverse=True)[:math.ceil(n / 100)])
    fps = 1000 / statistics.fmean(times)
    hitches = sum(ms > budget["hitch_ms"] for ms in times)
    failures = []
    if fps < budget["average_fps"] - 1e-6:
        failures.append("average_fps")
    if metrics["frame_ms"]["p99"] > budget["p99_frame_ms"]:
        failures.append("p99_frame_ms")
    if hitches:
        failures.append("hitches_over_50ms")
    for key in ("draw_calls",) + fields:
        peak = metrics[key]["peak"]
        if peak is not None and peak > budget[key]:
            failures.append(key)
    for key, value in growth.items():
        if value is not None and value > budget["growth_mib"]:
            failures.append(key + " growth")
    report.update({
        "frames": n, "duration_s": duration, "average_fps": round(fps, 3),
        "one_percent_low_fps": round(low, 3), "hitches_over_50ms": hitches, "metrics": metrics,
        "growth_mib": growth, "max_sampling_gap_s": round(max(gaps), 3) if gaps else None,
        "complete": not missing, "incomplete_counters": missing, "over_budget": failures,
        "within_budget": not missing and not failures, "ten_minute_window": duration >= 600,
        "fifteen_minute_window": duration >= 900, "windows": _windows(times, duration),
    })
    return report
