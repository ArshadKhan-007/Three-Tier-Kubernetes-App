"""Update both deployment image tags without changing other YAML fields."""

import re
import sys
from pathlib import Path


def update_images(root: Path, repository: str, commit_sha: str) -> None:
    if not re.fullmatch(r"[0-9a-f]{40}", commit_sha):
        raise ValueError("Expected a full Git commit SHA")

    changes = {}
    for component in ("frontend", "backend"):
        path = root / "K8s" / component / "deployment.yml"
        original = path.read_text(encoding="utf-8")
        pattern = (
            rf"(?m)^([ \t]+image:[ \t]+)"
            rf"{re.escape(repository)}:{component}-[A-Za-z0-9_.-]+"
            rf"([ \t]*)$"
        )
        image = f"{repository}:{component}-{commit_sha}"
        updated, count = re.subn(
            pattern, lambda match: match.group(1) + image + match.group(2),
            original,
        )
        if count != 1:
            raise ValueError(f"Expected exactly one {component} image in {path}")
        changes[path] = updated

    # Validate both files before writing either.
    for path, updated in changes.items():
        path.write_text(updated, encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("Usage: update_gitops.py REPO_DIR IMAGE_REPO COMMIT_SHA")
    update_images(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
