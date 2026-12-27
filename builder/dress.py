import argparse
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("east", type=float)
    parser.add_argument("north", type=float)
    parser.add_argument("--radius", type=float, default=150)
    args = parser.parse_args()
    spot = [args.name, str(args.east), str(args.north), "--radius", str(args.radius), "--keep"]
    started = time.time()
    for step, extra in (("photos", spot), ("clean", [args.name]), ("relief", [args.name]), ("distant", [args.name])):
        began = time.time()
        subprocess.run([sys.executable, "-W", "ignore", str(HERE / f"{step}.py"), *extra], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        print(f"{step} {time.time() - began:.0f}s", flush=True)
    print(f"walls within {args.radius:.0f} m dressed in {time.time() - started:.0f}s")


if __name__ == "__main__":
    main()
