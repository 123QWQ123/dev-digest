#!/usr/bin/env python3
"""Save a subagent's usage from its task notification into <run-dir>/timing.json.

Usage: record_timing.py <run-dir> <total_tokens> <duration_ms>
The notification is the only place these numbers exist: record each one as it arrives.
"""
import json
import pathlib
import sys

run, tokens, ms = pathlib.Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
(run / "timing.json").write_text(json.dumps(
    {"total_tokens": tokens, "duration_ms": ms, "total_duration_seconds": round(ms / 1000, 1)}, indent=2))
print(f"{run}: {tokens} tokens, {ms / 1000:.1f}s")
