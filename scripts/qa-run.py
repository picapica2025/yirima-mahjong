"""Serialize local QA and account for outputs without deleting user rooms or evidence."""
from pathlib import Path
import json
import os
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
SYSTEM = Path.home() / ".codex" / "anti-local-small-model"
PROJECT = "yiri-mahjong"
SANDBOX = ROOT / "work" / "qa-multi-20261229"
EVIDENCE = ROOT / "outputs"
OUTPUTS = (".vinext", ".wrangler", "dist", "release", "public/downloads", "work",
           "outputs", "node_modules", ".next", ".sites-runtime", "public/parlor")


def budget(files, mb, ram=None):
    cmd = [sys.executable, "-B", str(SYSTEM / "dev-resource-budget" / "check_budget.py")]
    for folder in OUTPUTS:
        cmd.extend(["--root", str(ROOT / folder)])
    forge_out = Path.home() / "Documents/Codex/ToolTrials/AgentSpriteForge/1.1.3/out"
    if forge_out.is_dir():
        for folder in sorted(forge_out.glob("yiri-table-*")):
            cmd.extend(["--root", str(folder)])
    cmd.extend(["--planned-files", str(files), "--planned-bytes", str(mb * 1048576)])
    if ram:
        cmd.extend(["--planned-ram-bytes", str(ram * 1048576)])
    if (ROOT / "node_modules").exists():
        # The original locked Vinext + Next + Cloudflare toolchain has a
        # separate dependency budget. Application output retains its own limit.
        cmd.extend(["--max-files", "60000", "--max-bytes", "3221225472"])
        app = cmd[:]
        at = app.index(str(ROOT / "node_modules"))
        del app[at-1:at+1]
        subprocess.run(app[:-4], check=True, stdout=subprocess.PIPE)
    result = subprocess.run(cmd, capture_output=True, text=True, check=False)
    data = json.loads(result.stdout)
    if result.returncode != 0:
        print(data)
        raise SystemExit(result.returncode)
    return data


def run(kind):
    if ROOT.drive.lower() != "c:" or ROOT != Path.cwd().resolve():
        raise SystemExit("Use the project checkout on C:")
    scripts = {
        "calls": ["node","--test","--test-isolation=none","--test-concurrency=1","tests/call-events.test.mjs"],
        "photos": ["node","--test","--test-isolation=none","--test-concurrency=1","tests/photo-process.test.mjs","tests/photo-skins.test.mjs"],
        "appearance": ["node","--test","--test-isolation=none","--test-concurrency=1","tests/appearance.test.mjs"],
        "sprites": ["node","--test","--test-isolation=none","--test-concurrency=1","tests/sprites.test.mjs"],
        "detail": ["node","--test","--test-isolation=none","--test-concurrency=1","--test-name-pattern=magnified artwork|printed pips","tests/sprites.test.mjs"],
        "preview": ["node", "scripts/preview-local.mjs", "--serve"],
        "ui": ["node", "scripts/preview-local.mjs"],
        "worker": ["node","--test","--test-isolation=none","--test-concurrency=1","tests/worker.test.mjs"],
        "client": ["node","--max-old-space-size=192","--test","--test-isolation=none","--test-concurrency=1","tests/room-client.test.mjs"],
        "check": ["node","--max-old-space-size=192",str(SANDBOX / "node_modules/typescript/bin/tsc"),
                  "--noEmit","--strict","--skipLibCheck","--moduleResolution","bundler",
                  "--allowImportingTsExtensions","--target","es2022","--module","esnext","--jsx","react-jsx",
                  "--typeRoots",str(SANDBOX / "node_modules/@types"),"app/page.tsx"],
        "server": ["node","--test","--test-isolation=none","--test-concurrency=1","tests/server.test.mjs"],
        "baseline": ["node","--test","--test-isolation=none","--test-concurrency=1",
                     "tests/rendered-html.test.mjs","tests/riichi.test.mjs","tests/room-sync.test.mjs"],
        "rules": ["node", "--test", "--test-isolation=none", "--test-concurrency=1",
                  "tests/coastal.test.mjs", "tests/mcr.test.mjs", "tests/sichuan.test.mjs"],
        "table": ["node", "--test", "--test-isolation=none", "--test-concurrency=1",
                  "tests/table.test.mjs"],
        "district": ["node", "--max-old-space-size=96", "--test", "--test-isolation=none",
                     "--test-concurrency=1", "tests/district.test.mjs"],
        "payments": ["node", "--max-old-space-size=96", "--test", "--test-isolation=none",
                     "--test-concurrency=1", "tests/payments.test.mjs"],
        "unit": ["npm.cmd", "run", "test:unit"],
        "portable": ["node", "--test", "--test-concurrency=1", "tests/portable.test.mjs"],
        "types": ["node", "node_modules/typescript/bin/tsc", "--noEmit", "--incremental", "false"],
    }
    preview_test = kind == "preview-test"
    suite = "portable" if preview_test else kind
    cmd = scripts[suite]
    before = budget(80, 12, {"portable": 256, "types": 512, "unit": 320}.get(suite))
    print("Preflight OK:", before["observed_files"], before["observed_bytes"], flush=True)
    if not SANDBOX.exists():
        SANDBOX.mkdir()
        if any(SANDBOX.iterdir()):
            raise SystemExit("Expected empty new sandbox")
        subprocess.run(["compact.exe", "/C", "/Q", str(SANDBOX)], check=True)
    if not SANDBOX.stat().st_file_attributes & 0x800:
        raise SystemExit("Expected NTFS compression inheritance")
    EVIDENCE.mkdir(exist_ok=True)
    sys.path.insert(0, str(SYSTEM / "game-qa-retention"))
    from qa_retention import file_record, apply_plan
    stamp = str(time.time_ns())
    run_id = "multi-" + kind + "-" + stamp
    report = EVIDENCE / (run_id + ".json")
    receipt = EVIDENCE / ("qa-retention-" + run_id + ".json")
    env = {**os.environ, "MAHJONG_QA_DIR": str(SANDBOX)}
    if preview_test:
        # Exercise the exact local preview produced by "ui", never an older release.
        server = SANDBOX / "preview" / "server.mjs"
        if server.resolve(strict=True) != server:
            raise SystemExit("Unexpected preview path")
        env["MAHJONG_TEST_SERVER"] = str(server)
    proc = subprocess.run(cmd, cwd=ROOT, env=env)
    after = budget(5, 1)
    info = dict(project=PROJECT, kind=kind, exit=proc.returncode, start=before,
                end=after, compressed=True, exceptions=[] if not proc.returncode else ["test failed"])
    report.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    if proc.returncode == 0:
        # These runs produce no duplicated generations or intermediate frames.
        # Empty plan by design: ordinary room snapshots are not cleanup targets.
        plan = dict(schema=1, project_id=PROJECT, groups=[], protected_roots=[str(SANDBOX)],
                    acceptance=file_record(report))
        result = apply_plan(plan, project_id=PROJECT, sandbox_roots=[SANDBOX],
                            evidence_roots=[EVIDENCE], receipt_path=receipt)
        print("Retention:", result["complete"], "deleted", result["deleted"], result["errors"])
    print("Evidence:", report)
    raise SystemExit(proc.returncode)


if __name__ == "__main__":
    run(sys.argv[1])
