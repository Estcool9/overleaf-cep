#!/usr/bin/env python3
"""Run synthetic LaTeX fixtures in isolated temporary directories."""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MAX_LOG_CHARS = 3000


def run_fixture(fixture_dir: Path) -> str:
    spec = json.loads((fixture_dir / "fixture.json").read_text(encoding="utf-8"))
    missing = [name for name in spec.get("requires", []) if shutil.which(name) is None]
    if missing:
        print(f"SKIP {spec['id']}: missing executable(s): {', '.join(missing)}")
        return "SKIP"

    with tempfile.TemporaryDirectory(prefix="overleaf-qa-") as temp:
        work = Path(temp)
        for source in fixture_dir.rglob("*"):
            if source.is_file() and source.name != "fixture.json":
                target = work / source.relative_to(fixture_dir)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)
        try:
            result = subprocess.run(
                spec["command"], cwd=work, text=True,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                timeout=spec.get("timeout_seconds", 90), check=False,
            )
        except subprocess.TimeoutExpired:
            print(f"FAIL {spec['id']}: timed out")
            return "FAIL"

        expected = spec.get("expected_exit_code", 0)
        code_ok = (result.returncode != 0) if expected == "nonzero" else result.returncode == expected
        if not code_ok:
            safe_tail = result.stdout[-MAX_LOG_CHARS:].replace(str(work), "<fixture-temp>")
            print(f"FAIL {spec['id']}: exit {result.returncode}, expected {expected}")
            if safe_tail:
                print(safe_tail)
            return "FAIL"

        for artifact in spec.get("artifacts", []):
            path = work / artifact["path"]
            if not path.is_file() or path.stat().st_size < artifact.get("min_bytes", 1):
                print(f"FAIL {spec['id']}: missing/empty artifact {artifact['path']}")
                return "FAIL"
            if artifact.get("type") == "pdf":
                with path.open("rb") as pdf:
                    if pdf.read(5) != b"%PDF-":
                        print(f"FAIL {spec['id']}: invalid PDF signature")
                        return "FAIL"
        print(f"PASS {spec['id']}")
        return "PASS"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fixture", action="append", dest="fixtures")
    args = parser.parse_args()
    fixture_dirs = sorted(path.parent for path in ROOT.glob("*/fixture.json"))
    if args.fixtures:
        selected = set(args.fixtures)
        unknown = selected - {path.name for path in fixture_dirs}
        if unknown:
            parser.error(f"unknown fixture(s): {', '.join(sorted(unknown))}")
        fixture_dirs = [path for path in fixture_dirs if path.name in selected]
    results = [run_fixture(path) for path in fixture_dirs]
    counts = {name: results.count(name) for name in ("PASS", "FAIL", "SKIP")}
    print("SUMMARY " + " ".join(f"{key}={value}" for key, value in counts.items()))
    return 1 if counts["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
