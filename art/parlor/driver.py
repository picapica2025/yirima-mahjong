"""Local entry: call the verified offline Agent Sprite Forge SVG compiler only."""
import os
from pathlib import Path
import runpy
import sys

if not sys.flags.isolated or not sys.dont_write_bytecode:
    raise SystemExit("Run using python -IB -X utf8")
kit = Path(sys.argv[1]).resolve(strict=True)
if kit.drive.lower() != "c:" or kit.name != "1.1.3":
    raise SystemExit("Requires the local v1.1.3 modules on C:")
sys.path.insert(0, str(kit / "packages"))
src = kit / "skills" / "codeart2d" / "scripts" / "svg_render.py"
sys.path.insert(0, str(src.parent))
sys.argv = [str(src), *sys.argv[2:]]
os.environ.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", MKL_NUM_THREADS="1",
                  FORGE_CORE_NO_SCIPY="1", TEMP=str(kit/"scratch"), TMP=str(kit/"scratch"))
runpy.run_path(str(src), run_name="__main__")
