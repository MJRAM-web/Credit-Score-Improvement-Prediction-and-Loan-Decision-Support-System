"""Run the reproducible pipeline from the repository root."""
import argparse
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", nargs="?", type=Path, default=ROOT / "data/raw")
    args = parser.parse_args()
    archives = args.archives.resolve()
    required = (
        "archive.zip",
        "default+of+credit+card+clients.zip",
        "application_train.csv.zip",
        "application_test.csv.zip",
    )
    missing = [name for name in required if not (archives / name).is_file()]
    if missing:
        parser.error(f"Missing in {archives}: {', '.join(missing)}")
    result = subprocess.run(
        [sys.executable, str(ROOT / "research/run.py"), str(archives)],
        cwd=ROOT,
    )
    return result.returncode


if __name__ == "__main__":
    sys.exit(main())
