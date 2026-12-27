"""Update the audit report without launching a browser."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import tempfile
import uuid

REPORT = Path(__file__).with_name("report.html")
STATES = ("未対応", "対応中", "保留", "対応済", "見送り")
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("state", choices=STATES)
parser.add_argument("ids", nargs="+", type=int)
parser.add_argument("--result", help="対応結果。省略すると既存の記録を保持")
args = parser.parse_args()

with REPORT.parent.joinpath(".status.lock").open("a") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    source = REPORT.read_text()
    block = re.search(r'<script id="cliUpdates" type="application/json">(.*?)</script>', source, re.S)
    findings = re.search(r'<script[^>]*id="findingsData"[^>]*>(.*?)</script>', source, re.S)
    if not block or not findings:
        parser.error("対象のレポートを確認できません")
    ids = {item["id"] for item in json.loads(findings[1])}
    if not set(args.ids) <= ids:
        parser.error("レポートに存在しない番号が含まれています")
    updates = json.loads(block[1])
    for number in args.ids:
        update = updates.setdefault(str(number), {})
        update.update(state=args.state, revision=uuid.uuid4().hex)
        if args.result is not None:
            update.update(result=args.result, resultRevision=update["revision"])
    payload = json.dumps(updates, ensure_ascii=False).replace("<", r"\u003c")
    revised = source[:block.start(1)] + payload + source[block.end(1):]
    with tempfile.NamedTemporaryFile(dir=REPORT.parent, delete=False, mode="w") as output:
        output.write(revised)
        os.fchmod(output.fileno(), REPORT.stat().st_mode & 0o777)
    os.replace(output.name, REPORT)
    print("更新しました", args.state, *args.ids)
