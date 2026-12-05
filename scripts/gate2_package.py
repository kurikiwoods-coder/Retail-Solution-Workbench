import argparse
from contextlib import contextmanager
import ctypes
import errno
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from zipfile import BadZipFile, ZIP_DEFLATED, ZipFile

if __package__:
    from . import gate2_zip
else:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import gate2_zip


M08 = "2ef16072dfaad7809e91e5bf2ca70a4d58ae5540"
M07 = "8f52907b0b18e6739da2900a54b6cbee3c430905"
P0_TAG = "v0.1.0-p0"
P0_TAG_OBJECT = "a9e45bcb8d86b1fd01e5231cf20bfba9b2964883"
BASELINE = "fc4757f316b1f13025db43b5cb1d03d27d46ffec1ac30cdc981f5084fe27764e"
MANIFEST = "MANIFEST.json"
TOOL_NAMES = ("gate2_package.py", "gate2_zip.py")
DEFAULT_LIMITS = gate2_zip.ZipLimits()
AUTHORIZED_ARCHIVE = "handoff/authorized-m07-m08.zip"
STAGING_PREFIX = ".gate2-restore-"
WINDOWS_GIT_DIRECTORY_LIMIT = 247


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def git(repository, *arguments):
    environment = {
        key: value for key, value in os.environ.items() if not key.upper().startswith("GIT_")
    }
    environment.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull, GIT_OPTIONAL_LOCKS="0")
    command = ["git", "-c", f"core.hooksPath={os.devnull}"]
    if os.name == "nt":
        command += ["-c", "core.longpaths=true"]
    result = subprocess.run(
        [*command, *arguments],
        cwd=gate2_zip.standard_path(repository), env=environment, check=True,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, encoding="utf-8",
    )
    return result.stdout.strip()


def archive_source(repository, target, revision):
    git(repository, "-c", "core.autocrlf=false", "-c", "core.eol=lf", "-c",
        f"core.attributesFile={os.devnull}", "archive", "--format=zip", f"--output={target}", revision)


def files(directory):
    return sorted(path for path in directory.rglob("*") if path.is_file())


def write_json(path, content):
    with path.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(content, stream, ensure_ascii=False, indent=2)
        stream.write("\n")


def read_small_text(path, limit, encoding):
    with path.open("rb") as stream:
        content = stream.read(limit + 1)
    require(len(content) <= limit, f"Metadata exceeds {limit} bytes: {path.name}")
    return content.decode(encoding)


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f"Duplicate JSON key {key!r}")
        result[key] = value
    return result


def publish_directory(source, target):
    if os.name == "nt":
        gate2_zip.windows_io_path(source).rename(gate2_zip.windows_io_path(target))
        return
    if sys.platform == "linux":
        libc = ctypes.CDLL(None, use_errno=True)
        rename_noreplace = getattr(libc, "renameat2", None)
        if rename_noreplace is not None:
            rename_noreplace.argtypes = (
                ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint,
            )
            rename_noreplace.restype = ctypes.c_int
            at_fdcwd, rename_noreplace_flag = -100, 1
            if rename_noreplace(
                at_fdcwd, os.fsencode(source), at_fdcwd, os.fsencode(target), rename_noreplace_flag,
            ) == 0:
                return
            error = ctypes.get_errno()
            raise OSError(error, os.strerror(error), target)
    raise OSError(errno.ENOTSUP, "Atomic no-replace directory publication is unavailable", target)


def restore_target(target):
    if os.name == "nt":
        target_name = gate2_zip.safe_name(target.name)
        require(len(target_name.parts) == 1, f"Invalid Windows restore directory name: {target}")
    parent = gate2_zip.windows_io_path(target.parent).resolve(strict=True)
    target = gate2_zip.standard_path(parent) / target.name
    if os.path.lexists(gate2_zip.windows_io_path(target)):
        raise FileExistsError(f"Restore target already exists: {target}")
    return target


def windows_restore_preflight(archive, target, limits):
    path_limit = gate2_zip.WINDOWS_EXTENDED_PATH_UNITS
    for relative in ("", "archive-verification.json", "regenerated-source.zip"):
        gate2_zip.validate_windows_path(gate2_zip.windows_io_path(target / relative), path_limit)
    for relative in ("repo", "original"):
        gate2_zip.validate_windows_path(target / relative, WINDOWS_GIT_DIRECTORY_LIMIT, "Git checkout")
    gate2_zip.preflight_windows_archives(
        archive, gate2_zip.windows_io_path(target), limits, path_limit,
        {AUTHORIZED_ARCHIVE: "authorized-handoff", "source.zip": "repo"},
    )


@contextmanager
def staged_restore(target):
    target = restore_target(target)
    with tempfile.TemporaryDirectory(prefix=STAGING_PREFIX, dir=gate2_zip.windows_io_path(target.parent)) as scratch:
        staging = Path(scratch)
        restore_dir = staging / ("r" if os.name == "nt" else "pending")
        if os.name == "nt":
            gate2_zip.validate_windows_path(gate2_zip.standard_path(restore_dir / "original"),
                                            WINDOWS_GIT_DIRECTORY_LIMIT, "Git staging")
        restore_dir.mkdir()
        pending = gate2_zip.standard_path(restore_dir)
        yield pending
        publish_directory(restore_dir, target)


def make(options):
    repo, stage = options.repository.resolve(), options.stage.resolve()
    archive = options.archive.resolve()
    sidecar = archive.with_name(archive.name + ".sha256")
    revision = git(repo, "rev-parse", "HEAD")
    require(revision != M08, "Gate 2 requires a later approved M09 checkpoint")
    require(git(repo, "branch", "--show-current") == "main", "Expected local main")
    require(not git(repo, "status", "--porcelain"), "Expected a clean candidate checkout")
    require(git(repo, "rev-parse", P0_TAG) == P0_TAG_OBJECT, "Original P0 tag changed")
    git(repo, "merge-base", "--is-ancestor", M08, revision)
    git(repo, "fsck", "--full", "--strict")
    require(not archive.exists() and not sidecar.exists(), "Output must use a fresh name")
    stage.mkdir()
    inputs = json.loads(options.inputs.read_text(encoding="utf-8-sig"))
    for name, source in inputs.items():
        if name in TOOL_NAMES:
            continue
        target = stage.joinpath(*gate2_zip.safe_name(name).parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        source = Path(source)
        if source.is_dir():
            shutil.copytree(source, target)
        else:
            require(not target.exists(), f"Repeated input path {name}")
            shutil.copyfile(source, target)
    for name in TOOL_NAMES:
        with Path(__file__).resolve().with_name(name).open("rb") as incoming, (stage / name).open("xb") as outgoing:
            shutil.copyfileobj(incoming, outgoing)
    restore_guide = stage / "RESTORE.md"
    if restore_guide.is_file():
        content = restore_guide.read_text(encoding="utf-8-sig")
        restore_guide.write_text(
            "> 使用本包的恢复工具时，请同时解压 `gate2_package.py` 和 `gate2_zip.py`，"
            "将它们放在同一目录，再运行下方恢复命令。\n\n" + content,
            encoding="utf-8", newline="\n",
        )
    baseline = stage / "handoff" / "authorized-m07-m08.zip"
    require(digest(baseline) == BASELINE, "Authorized derivative bytes changed")
    bundle = stage / "repository.bundle"
    git(repo, "bundle", "create", str(bundle), "refs/heads/main", f"refs/tags/{P0_TAG}")
    git(repo, "bundle", "verify", str(bundle))
    with tempfile.TemporaryDirectory(prefix=".gate2-source-", dir=stage.parent) as scratch:
        canonical = Path(scratch) / "canonical-source"
        git(stage.parent, "clone", "--quiet", "--no-checkout", "--branch", "main", "--", str(bundle), str(canonical))
        archive_source(canonical, stage / "source.zip", revision)
    payload = {
        path.relative_to(stage).as_posix(): {"bytes": path.stat().st_size, "sha256": digest(path)}
        for path in files(stage)
    }
    write_json(stage / MANIFEST, {"head": revision, "p0_tag_object": P0_TAG_OBJECT, "files": payload})
    with ZipFile(archive, "x", compression=ZIP_DEFLATED) as zipped:
        for path in files(stage):
            zipped.write(path, path.relative_to(stage).as_posix())
    with sidecar.open("x", encoding="ascii", newline="\n") as stream:
        stream.write(f"{digest(archive)}  {archive.name}\n")


def verify_manifest(extracted):
    manifest = json.loads(
        read_small_text(extracted / MANIFEST, 2 * 1024 * 1024, "utf-8"),
        object_pairs_hook=unique_object,
    )
    require(isinstance(manifest, dict), "Invalid candidate manifest")
    require(isinstance(manifest.get("head"), str) and re.fullmatch(r"[0-9a-f]{40}", manifest["head"]),
            "Invalid Git checkpoint in candidate manifest")
    require(manifest.get("p0_tag_object") == P0_TAG_OBJECT, "P0 annotation differs")
    actual = {path.relative_to(extracted).as_posix() for path in files(extracted)} - {MANIFEST}
    payload = manifest.get("files")
    require(isinstance(payload, dict) and set(payload) == actual,
            "Candidate manifest does not list exact archive contents")
    for name, expected in payload.items():
        path = extracted.joinpath(*gate2_zip.safe_name(name).parts)
        require(
            isinstance(expected, dict) and path.stat().st_size == expected.get("bytes")
            and digest(path) == expected.get("sha256"),
            f"Manifest verification failed for {name}",
        )
    return manifest


def restored_git(pending, extracted, old, revision):
    repo, original = pending / "repo", pending / "original"
    bundle, old_bundle = extracted / "repository.bundle", old / "repository.bundle"
    old_master = json.loads(read_small_text(old / "MASTER-MANIFEST.json", 2 * 1024 * 1024, "utf-8"))
    require(digest(old_bundle) == old_master["git_bundle_sha256"], "Original Git Bundle differs")
    bundle_argument, old_bundle_argument = map(str, map(gate2_zip.standard_path, (bundle, old_bundle)))
    git(pending, "clone", "--quiet", "--no-checkout", "--branch", "main", "--", bundle_argument, str(repo))
    git(pending, "clone", "--quiet", "--no-checkout", "--", old_bundle_argument, str(original))
    git(repo, "bundle", "verify", bundle_argument)
    git(repo, "remote", "remove", "origin")
    git(repo, "fsck", "--full", "--strict")
    require(git(repo, "rev-parse", "HEAD") == revision, "Restored HEAD differs")
    require(git(repo, "rev-parse", P0_TAG) == P0_TAG_OBJECT, "P0 annotation differs")
    require(git(original, "rev-parse", "HEAD") == M07, "Original handoff baseline differs")
    git(repo, "merge-base", "--is-ancestor", M08, "HEAD")
    historical = set(git(original, "rev-list", "--objects", "--all", "--no-object-names").splitlines())
    restored = set(git(repo, "rev-list", "--objects", "--all", "--no-object-names").splitlines())
    require(len(historical) == 779 and historical <= restored, "Original Git objects were lost")
    return repo, len(historical)


def restore(options):
    archive = gate2_zip.windows_io_path(options.archive).resolve()
    limits = getattr(options, "limits", DEFAULT_LIMITS)
    require(archive.stat().st_size <= limits.max_archive_bytes, "Candidate ZIP exceeds archive size limit")
    sha256 = digest(archive)
    sidecar_path = archive.with_name(archive.name + ".sha256")
    sidecar = read_small_text(sidecar_path, 4096, "ascii").strip()
    require(sidecar == f"{sha256}  {archive.name}", "Candidate ZIP checksum failed")
    expected_sha256 = getattr(options, "expected_sha256", None)
    require(expected_sha256 is None or sha256 == expected_sha256.lower(), "Candidate ZIP differs from expected SHA-256")
    target = restore_target(options.target)
    if os.name == "nt":
        windows_restore_preflight(archive, target, limits)
    with staged_restore(target) as pending:
        extracted = gate2_zip.windows_io_path(pending / "archive")
        old = gate2_zip.windows_io_path(pending / "authorized-handoff")
        gate2_zip.unpack(archive, extracted, limits)
        manifest = verify_manifest(extracted)
        baseline = extracted / AUTHORIZED_ARCHIVE
        require(digest(baseline) == BASELINE, "Embedded authorized derivative failed verification")
        gate2_zip.unpack(baseline, old, limits)
        repo, historical_count = restored_git(pending, extracted, old, manifest["head"])
        accepted, regenerated = extracted / "source.zip", pending / "regenerated-source.zip"
        archive_source(repo, regenerated, manifest["head"])
        source_files = gate2_zip.compare_source(accepted, regenerated, limits)
        git(repo, "read-tree", "-m", "-u", manifest["head"])
        require(not git(repo, "status", "--porcelain"), "Restored checkout is dirty")
        require(digest(archive) == sha256, "Candidate ZIP changed during restoration")
        write_json(pending / "archive-verification.json", {
            "status": "PASS",
            "archive_sha256": sha256,
            "head": manifest["head"],
            "p0_tag_object": P0_TAG_OBJECT,
            "payload_files_verified": len(manifest["files"]),
            "historical_git_objects_verified": historical_count,
            "git_fsck": "PASS",
            "source_archive_sha256": digest(accepted),
            "regenerated_source_archive_sha256": digest(regenerated),
            "source_archive_files_verified": source_files,
        })


def main():
    parser = argparse.ArgumentParser(description="Build and independently restore a local Gate 2 candidate")
    commands = parser.add_subparsers(dest="command", required=True)
    build = commands.add_parser("make")
    for name in ("repository", "stage", "inputs", "archive"):
        build.add_argument(f"--{name}", type=Path, required=True)
    check = commands.add_parser("restore")
    for name in ("archive", "target"):
        check.add_argument(f"--{name}", type=Path, required=True)
    check.add_argument("--expected-sha256", help="Outer ZIP SHA-256 from independently verified release evidence")
    limit_names = ("max_archive_bytes", "max_entries", "max_file_bytes", "max_total_bytes")
    for name in limit_names:
        check.add_argument("--" + name.replace("_", "-"), type=int, default=getattr(DEFAULT_LIMITS, name))
    check.add_argument("--max-ratio", type=float, default=DEFAULT_LIMITS.max_ratio)
    options = parser.parse_args()
    try:
        if options.command == "make":
            make(options)
        else:
            options.limits = gate2_zip.ZipLimits(
                **{name: getattr(options, name) for name in limit_names}, max_ratio=options.max_ratio,
            )
            restore(options)
    except subprocess.CalledProcessError as error:
        parser.exit(1, f"Gate 2 Git check failed: {error.stderr.strip() or error}\n")
    except (BadZipFile, KeyError, OSError, RuntimeError, ValueError) as error:
        parser.exit(1, f"Gate 2 {options.command} failed: {error}\n")
    except KeyboardInterrupt:
        parser.exit(130, f"Gate 2 {options.command} interrupted\n")


if __name__ == "__main__":
    main()
