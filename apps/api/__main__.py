import argparse
import errno
import json
import socket
import sqlite3
import sys
from pathlib import Path

import uvicorn

from apps.api.config import DEFAULT_PORT, Settings, default_data_directory
from apps.api.main import create_app
from core.backup import backup, restore
from core.database import DatabaseError, inspect_database
from core.localization import DEFAULT_LOCALE, ENGLISH_LOCALE
from core.localized_messages import localize_message


_OS_FAILURES = {
    errno.EACCES: "The operating system denied access",
    errno.EADDRINUSE: "The requested port is already in use",
    errno.ENOENT: "The requested file or directory does not exist",
    errno.EEXIST: "The destination already exists",
    errno.ENOSPC: "Local storage is full",
}


def _operation_failure(failure: DatabaseError | OSError | sqlite3.Error) -> str:
    if isinstance(failure, DatabaseError) or isinstance(failure, FileExistsError) and failure.errno is None:
        return str(failure)
    if isinstance(failure, OSError):
        return _OS_FAILURES.get(failure.errno, "A local system operation failed")
    return "Local storage encountered a database error"


def port_number(value: str) -> int:
    try:
        port = int(value)
    except ValueError as failure:
        raise argparse.ArgumentTypeError("port must be a number") from failure
    if not 1 <= port <= 65535:
        raise argparse.ArgumentTypeError("port must be between 1 and 65535")
    return port


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m apps.api")
    commands = parser.add_subparsers(dest="command", required=True)
    for command in ("serve", "check", "backup", "restore"):
        command_parser = commands.add_parser(command)
        command_parser.add_argument("--data-dir", type=Path)
        command_parser.add_argument("--locale", choices=(DEFAULT_LOCALE, ENGLISH_LOCALE), default=DEFAULT_LOCALE)

    commands.choices["serve"].add_argument("--port", type=port_number, default=DEFAULT_PORT)
    commands.choices["serve"].add_argument("--web-dir", type=Path)
    commands.choices["backup"].add_argument("--destination", type=Path, required=True)
    commands.choices["restore"].add_argument("--source", type=Path, required=True)

    arguments = parser.parse_args()
    data_dir = arguments.data_dir or default_data_directory()
    settings = Settings(data_dir=data_dir)
    try:
        if arguments.command == "serve":
            settings = Settings.for_runtime(data_dir, arguments.web_dir)
            host = "127.0.0.1"
            with socket.socket() as listener:
                if sys.platform != "win32":
                    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                listener.bind((host, arguments.port))
                config = uvicorn.Config(
                    create_app(settings), host=host, port=arguments.port,
                    workers=1, proxy_headers=False,
                )
                server = uvicorn.Server(config)
                server.run(sockets=[listener])
                return 0 if server.started else 1
        if arguments.command == "check":
            result = inspect_database(settings.database)
        elif arguments.command == "backup":
            result = backup(settings.database, arguments.destination)
        else:
            result = restore(arguments.source, settings.database)
    except (DatabaseError, OSError, sqlite3.Error) as failure:
        detail = localize_message(arguments.locale, _operation_failure(failure), code="cli_error")
        if arguments.locale == DEFAULT_LOCALE:
            print(f"工作台操作失败：{detail}", file=sys.stderr)
        else:
            print(f"Workbench operation failed: {detail}", file=sys.stderr)
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
