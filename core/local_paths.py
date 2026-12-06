import errno
import os
from pathlib import Path


def filesystem_path(path: Path) -> Path:
    if os.name != "nt":
        return path
    name = os.path.abspath(path)
    prefix = "\\\\?\\"
    if name.startswith(prefix):
        return Path(name)
    if name.startswith("\\\\.\\"):
        raise OSError(errno.EINVAL, "Expected a drive or UNC filesystem path")
    if name.startswith("\\\\"):
        return Path(prefix + "UNC\\" + name[2:])
    return Path(prefix + name)
