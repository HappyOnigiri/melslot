"""Restore the pinned game assets from a separate, authorized Git checkout."""

from pathlib import Path
import hashlib
import re
import tempfile
import subprocess
import sys

ROOT = Path.cwd() if __file__ == "<stdin>" else Path(__file__).resolve().parents[1]


def main_checkout():
    # Worktrees live elsewhere, so look beside the checkout that owns .git.
    common = subprocess.run(["git", "-C", ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir"],
                            capture_output=True, text=True)
    return Path(common.stdout.strip()).parent if common.returncode == 0 else ROOT


SOURCE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else main_checkout().parent / "melslot-private-assets"
REV = (ROOT / "private-assets.sha").read_text().strip()


def git(*args, **kwargs):
    return subprocess.check_output(["git", "-C", SOURCE, *args], **kwargs)


def known(*args):
    return subprocess.run(["git", "-C", SOURCE, "cat-file", "-e", *args], capture_output=True).returncode == 0


if not re.fullmatch(r"[0-9a-f]{40}", REV):
    sys.exit("Expected a full Git SHA in private-assets.sha")
if not SOURCE.is_dir():
    sys.exit(f"Clone melslot-private-assets first or pass its path: {SOURCE}")
if git("rev-parse", "--show-toplevel").decode().strip() != str(SOURCE):
    sys.exit("Expected the root of the private assets checkout")
if not known(f"{REV}^{{commit}}"):
    git("fetch", "--quiet", "origin")
VISUAL = {".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif", ".ico",
          ".mp4", ".mov", ".m4v", ".webm", ".mkv"}


def inventory(revision):
    result = {}
    for entry in git("ls-tree", "-rz", revision, "--", "assets", "public", "docs", "tools").split(b"\0"):
        if not entry:
            continue
        header, name = entry.split(b"\t", 1)
        mode, _, oid = header.decode().split()
        path = Path(name.decode())
        if ((path.parent == Path("assets") and path.suffix in {".encore", ".sfx", ".score"})
                or (path.parent == Path("public/audio") and path.suffix in {".mp3", ".parody"})
                or (path.parts[0] in {"public", "docs", "tools"} and path.suffix.lower() in VISUAL)):
            if mode not in {"100644", "100755"} or ".." in path.parts or path.is_absolute():
                sys.exit(f"Unsafe private asset: {path}")
            result[path] = oid
    return result


# Keep the last restored revision per worktree, outside the files served by Vite.
state = subprocess.run(["git", "-C", ROOT, "rev-parse", "--path-format=absolute",
                        "--git-path", "melslot-restored"], capture_output=True, text=True)
stamp = Path(state.stdout.strip()) if state.returncode == 0 else None
matched = inventory(REV)
if not matched:
    sys.exit("No private assets found")
retired = {f.relative_to(ROOT) for f in (ROOT / "public/audio").glob("*")
           if f.suffix in {".mp3", ".parody"}}
if stamp and stamp.is_symlink():
    sys.exit("Refusing to write through a symlink")
if stamp and stamp.is_file():
    previous = stamp.read_text().strip()
    if previous != REV and re.fullmatch(r"[0-9a-f]{40}", previous) and known(f"{previous}^{{commit}}"):
        retired.update(inventory(previous))

pending = []
obsolete = []
for path in sorted(matched.keys() | retired):
    target = ROOT / path
    if target.resolve() != target:
        sys.exit(f"Refusing to modify a symlink: {path}")
    if target.exists():
        data = target.read_bytes()
        oid = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
        if oid == matched.get(path):
            continue
        if not known(oid):
            sys.exit(f"Local asset differs. Back it up and move it aside first: {path}")
        if path not in matched:
            obsolete.append(target)
    if path in matched:
        pending.append((target, matched[path]))

# Stream blobs from one Git process instead of spawning one per image.
if pending:
    with subprocess.Popen(["git", "-C", SOURCE, "cat-file", "--batch"],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as batch:
        for target, oid in pending:
            batch.stdin.write((oid + "\n").encode())
            batch.stdin.flush()
            actual, kind, size = batch.stdout.readline().split()
            data = batch.stdout.read(int(size))
            if actual.decode() != oid or kind != b"blob" or len(data) != int(size) or batch.stdout.read(1) != b"\n":
                sys.exit(f"Invalid Git object for {target}")
            target.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=target.parent, suffix=target.suffix, delete=False) as f:
                f.write(data)
            Path(f.name).replace(target)
        batch.stdin.close()
        if batch.wait():
            sys.exit("Failed to restore private assets")
for target in obsolete:
    target.unlink()
if stamp:
    stamp.write_text(REV + "\n")
print(f"Restored {len(pending)} private files, removed {len(obsolete)} retired files")
