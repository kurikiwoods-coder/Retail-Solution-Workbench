import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PORT = 8765
DATABASE_NAME = "workbench.sqlite3"
DEFAULT_JSON_BODY_LIMIT = 8 * 1024 * 1024


def default_data_directory() -> Path:
    if configured := os.environ.get("RETAIL_WORKBENCH_DATA_DIR"):
        return Path(configured).expanduser().resolve()
    if os.name == "nt" and (local := os.environ.get("LOCALAPPDATA")):
        return Path(local) / "RetailSolutionWorkbench"
    return Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / "RetailSolutionWorkbench"


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    web_dir: Path = ROOT / "apps" / "web" / "dist"
    provider_mode: str = ""
    provider_model: str = ""
    json_body_limit: int = DEFAULT_JSON_BODY_LIMIT

    def __post_init__(self):
        if type(self.json_body_limit) is not int or self.json_body_limit < 1:
            raise ValueError("JSON body limit must be a positive byte count")

    @classmethod
    def for_runtime(cls, data_dir: Path, web_dir: Path | None = None):
        return cls(
            data_dir=data_dir,
            web_dir=web_dir or ROOT / "apps" / "web" / "dist",
            provider_mode=os.environ.get("RETAIL_WORKBENCH_PROVIDER", ""),
            provider_model=os.environ.get("RETAIL_WORKBENCH_PROVIDER_MODEL", ""),
            json_body_limit=int(os.environ.get("RETAIL_WORKBENCH_JSON_BODY_LIMIT_BYTES", DEFAULT_JSON_BODY_LIMIT)),
        )

    @property
    def database(self) -> Path:
        return self.data_dir / DATABASE_NAME
