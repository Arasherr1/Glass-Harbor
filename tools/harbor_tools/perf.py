"""Parse raw engine counters without replacing missing readings with zeroes."""

import csv
import math
import statistics


COLUMNS = ("frame_ms", "draw_calls", "game_ms", "render_ms", "gpu_ms")


def summarize(path, expected_frames=None):
    columns = {name: [] for name in COLUMNS}
    frames = 0
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if tuple(reader.fieldnames or ()) != COLUMNS:
            raise ValueError("Unexpected frame CSV header")
        for row in reader:
            frames += 1
            if None in row or None in row.values():
                raise ValueError(f"Incomplete frame row {frames}")
            for name, text in row.items():
                value = float(text)
                if not math.isfinite(value) or value < 0 or (name == "draw_calls" and not value.is_integer()):
                    raise ValueError(f"Invalid {name} sample at frame {frames}")
                if value > 0:
                    columns[name].append(value)
                elif name == "frame_ms":
                    raise ValueError(f"Nonpositive frame interval at frame {frames}")
    if not frames or (expected_frames is not None and frames != expected_frames):
        raise ValueError(f"Expected {expected_frames or 'at least one'} frames, found {frames}")

    def stats(values):
        count = len(values)
        return {
            "samples": count,
            "mean": round(statistics.fmean(values), 6) if count else None,
            "p99": sorted(values)[math.ceil(.99 * count) - 1] if count else None,
        }

    missing = [key for key, values in columns.items() if len(values) != frames]
    return {
        "frames": frames,
        "complete": not missing,
        "incomplete_counters": missing,
        "hitches_over_50ms": sum(t > 50 for t in columns["frame_ms"]),
        "metrics": {name: stats(values) for name, values in columns.items()},
    }
