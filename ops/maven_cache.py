"""Stage only reviewed release POMs/JARs. Never cache a Maven home or working repository."""
import argparse
import hashlib
import os
from pathlib import Path, PurePosixPath
import re
import tempfile

LOCK = Path(__file__).resolve().parents[1] / ".mvn/ci-dependencies.sha256"
ORIGIN = "approved-central"
TRUSTED_CHECKSUMS = (
    "-Daether.artifactResolver.postProcessor.trustedChecksums=true",
    "-Daether.artifactResolver.postProcessor.trustedChecksums.checksumAlgorithms=SHA-256",
    "-Daether.artifactResolver.postProcessor.trustedChecksums.failIfMissing=true",
    "-Daether.artifactResolver.postProcessor.trustedChecksums.snapshots=true",
    "-Daether.trustedChecksumsSource.summaryFile=true",
)


def cacheable(name):
    parts = name.split("/")
    return (len(parts) >= 4 and all(re.fullmatch(r"[a-zA-Z0-9_-][a-zA-Z0-9._+-]*", p) for p in parts)
            and name.endswith((".pom", ".jar")) and "SNAPSHOT" not in name.upper()
            and parts[-1].startswith(parts[-3] + "-" + parts[-2])
            and not name.startswith("com/schoolbilling/"))


def reviewed(lock):
    entries = {}
    for line in lock.read_text(encoding="ascii").splitlines():
        digest, name = line.split("  ", 1)
        if not re.fullmatch("[0-9a-f]{64}", digest) or not cacheable(name) or name in entries:
            raise ValueError("Invalid dependency lock entry")
        entries[name] = digest
    if not entries:
        raise ValueError("Empty dependency lock")
    return entries


def central_download(path):
    marker = path.parent / "_remote.repositories"
    return (not marker.is_symlink() and marker.is_file()
            and f"{path.name}>{ORIGIN}=" in marker.read_text(encoding="utf8").splitlines())


def inventory(repository):
    # Explicit maintainer operation on a new, strict-checksum, Central-only build.
    for path in sorted(repository.rglob("*"), key=lambda item: item.as_posix()):
        name = path.relative_to(repository).as_posix()
        if cacheable(name) and path.is_file() and central_download(path):
            yield f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {name}"


def verified_bytes(path, expected):
    if path.is_symlink() or not path.is_file():
        raise ValueError("Unexpected cache file type")
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("Cached artifact SHA-256 mismatch")
    return data


def verify_repository(repository, entries, bundle=None):
    """Require a complete reviewed closure, including Flyway, before accepting a build."""
    if repository.is_symlink() or not repository.is_dir():
        raise ValueError("Invalid Maven repository")
    for path in repository.rglob("*"):
        if path.is_symlink():
            raise ValueError("Unexpected Maven repository link")
        if path.suffix in (".jar", ".pom") and path.relative_to(repository).as_posix() not in entries:
            raise ValueError("Unreviewed Maven artifact")
    for name, digest in entries.items():
        path = repository / name
        if not central_download(path):
            raise ValueError("Missing reviewed artifact or Central origin")
        data = verified_bytes(path, digest)
        if bundle is not None:
            (bundle / digest).write_bytes(data)


def pack(repository, bundle, entries):
    if bundle.exists() or bundle.is_symlink():
        raise ValueError("Cache output must be fresh")
    with tempfile.TemporaryDirectory(dir=bundle.parent) as temp:
        stage = Path(temp) / "bundle"
        stage.mkdir()
        verify_repository(repository, entries, stage)
        stage.rename(bundle)


def configure_checksums(repository, entries):
    # Maven Resolver 1.9.24 reads a repository-specific summary. Never import one from cache.
    checksums = repository / ".checksums"
    checksums.mkdir()
    (checksums / f"checksums-{ORIGIN}.sha256").write_text(
        "".join(f"{digest}  {name}\n" for name, digest in entries.items()), encoding="ascii")


def restore_mode(cold, expected, matched, hit):
    if cold == "true":
        if matched or hit == "true":
            raise ValueError("Unexpected restoration during cold verification")
        return "miss"
    if cold != "false" or not expected:
        raise ValueError("Missing cache policy")
    if hit == "true" and matched == expected:
        return "hit"
    if matched or hit not in ("", "false"):
        raise ValueError("Non-exact Maven cache result")
    return "miss"


def restore(repository, bundle, entries, hit):
    if repository.exists() or repository.is_symlink():
        raise ValueError("Live Maven repository must be fresh")
    if not hit:
        if bundle.exists() or bundle.is_symlink():
            raise ValueError("Unexpected files on cache miss")
        repository.mkdir()
        return 0
    if bundle.is_symlink() or not bundle.is_dir():
        raise ValueError("Missing cache bundle")
    names = {}
    for name, digest in entries.items():
        names.setdefault(digest, []).append(PurePosixPath(name))
    count = 0
    with tempfile.TemporaryDirectory(dir=repository.parent) as temp:
        stage = Path(temp) / "repository"
        stage.mkdir()
        for blob in bundle.iterdir():
            if blob.name not in names:
                raise ValueError("Unreviewed cache content")
            data = verified_bytes(blob, blob.name)
            for name in names[blob.name]:
                target = stage / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
                with (target.parent / "_remote.repositories").open("a", encoding="ascii") as out:
                    out.write(f"{target.name}>{ORIGIN}=\n")
                count += 1
        if count != len(entries):
            raise ValueError("Incomplete cache hit")
        stage.rename(repository)
    return count


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("operation", choices=["prepare", "verify", "pack", "hit", "miss", "inventory"])
    cli.add_argument("repository", type=Path)
    cli.add_argument("bundle", type=Path, nargs="?")
    args = cli.parse_args()
    if args.operation == "inventory":
        print("\n".join(inventory(args.repository)))
    elif args.operation == "verify":
        entries = reviewed(LOCK)
        verify_repository(args.repository, entries)
        print(f"Verified {len(entries)} reviewed Central artifacts")
    elif not args.bundle:
        cli.error("bundle directory required")
    elif args.operation == "pack":
        pack(args.repository, args.bundle, reviewed(LOCK))
    else:
        entries = reviewed(LOCK)
        mode = args.operation
        if mode == "prepare":
            mode = restore_mode(os.environ["COLD"], os.environ["EXPECTED_KEY"],
                                os.environ["MATCHED_KEY"], os.environ["CACHE_HIT"])
        count = restore(args.repository, args.bundle, entries, mode == "hit")
        if args.operation == "prepare":
            configure_checksums(args.repository, entries)
            with open(os.environ["GITHUB_ENV"], "a", encoding="utf8") as env:
                print("MAVEN_OPTS=" + " ".join(TRUSTED_CHECKSUMS), file=env)
        print(f"{count} reviewed Central artifacts restored")
