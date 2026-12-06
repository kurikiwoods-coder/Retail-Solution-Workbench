"""Export the public FastAPI contract and the migrated SQLite schema offline."""

import argparse
from collections import defaultdict
from contextlib import closing
import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory


SITE_ROOT = Path(__file__).resolve().parents[1]
HTTP_METHODS = {"get", "put", "post", "delete", "options", "head", "patch", "trace"}
FILE_ROUTES = {
    "reports": "/api/v1/projects/{project_id}/exports/{export_id}/files/{format_name}",
    "trace_exports": "/api/v1/projects/{project_id}/traceability/exports/{export_id}/file",
    "processes": "/api/v1/projects/{project_id}/processes/{kind}/revisions/{revision}/diagram.svg",
    "solutions": "/api/v1/projects/{project_id}/solutions/proposals/{proposal_id}/files/{format_name}",
}
UPLOAD_ROUTES = {
    "/api/v1/projects/{project_id}/knowledge/documents": "DocumentInput",
    "/api/v1/projects/{project_id}/knowledge/documents/{source_id}/revisions": "DocumentRevisionInput",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def json_bytes(data):
    return (json.dumps(data, indent=2, sort_keys=True, ensure_ascii=False) + "\n").encode()


def json_response(description, schema):
    return {"description": description, "content": {"application/json": {"schema": schema}}}


def local_references(value):
    if isinstance(value, dict):
        if "$ref" in value:
            yield value["$ref"]
        for child in value.values():
            yield from local_references(child)
    elif isinstance(value, list):
        for child in value:
            yield from local_references(child)


def validate_openapi(schema, routes):
    from fastapi.openapi.models import OpenAPI

    OpenAPI.model_validate(schema)
    actual = {
        (path, method)
        for path, path_item in schema["paths"].items()
        for method in path_item
        if method in HTTP_METHODS
    }
    require(actual == routes.keys(), "OpenAPI routes differ from the FastAPI router")
    operation_ids = set()
    for path, method in sorted(actual):
        operation = schema["paths"][path][method]
        operation_id = operation["operationId"]
        require(operation_id not in operation_ids, f"Duplicate OpenAPI operationId {operation_id}")
        operation_ids.add(operation_id)
        parameters = {
            param["name"] for param in operation.get("parameters", [])
            if param.get("in") == "path" and param["required"]
        }
        require(parameters == set(re.findall(r"{([^}]+)}", path)), f"Path parameters differ for {method} {path}")
        require(not operation.get("security"), f"Document the operation security on {method} {path}")
    require(not schema.get("security"), "Document the OpenAPI security requirements")

    for reference in set(local_references(schema)):
        require(reference.startswith("#/"), f"Unexpected external OpenAPI reference {reference}")
        resolved = schema
        for part in reference[2:].split("/"):
            part = part.replace("~1", "/").replace("~0", "~")
            require(isinstance(resolved, dict) and part in resolved, f"Unresolved OpenAPI reference {reference}")
            resolved = resolved[part]


def openapi_snapshot(data_dir):
    from fastapi.routing import APIRoute, iter_route_contexts

    from apps.api import config, knowledge, reports, solutions
    from apps.api.main import UNSAFE_METHODS, create_app

    # Creating the app and calling openapi() starts neither the ASGI lifespan nor an HTTP server.
    app = create_app(config.Settings(data_dir=data_dir))
    schema = app.openapi()
    routes = {}
    for route in iter_route_contexts(app.routes):
        if isinstance(route.original_route, APIRoute) and route.include_in_schema:
            for method in route.methods:
                key = (route.path_format, method.lower())
                require(key not in routes, f"Duplicate FastAPI route {key}")
                routes[key] = route.endpoint
    validate_openapi(schema, routes)

    # FastAPI does not infer manual Request streams, exception handlers or raw Response media types.
    components = schema.setdefault("components", {}).setdefault("schemas", {})
    error_schema = {"$ref": "#/components/schemas/WorkbenchError"}
    components["WorkbenchError"] = {
        "type": "object",
        "required": ["error"],
        "properties": {
            "error": {
                "type": "object",
                "required": ["code", "message"],
                "properties": {"code": {"type": "string"}, "message": {"type": "string"}},
            },
        },
    }
    for path, model_name in UPLOAD_ROUTES.items():
        operation = schema["paths"][path]["post"]
        require("requestBody" not in operation, f"Review whether the upload overlay is still needed for {path}")
        model = getattr(knowledge, model_name).model_json_schema()
        require("$defs" not in model, f"Review nested upload schemas in {model_name}")
        components[model_name] = model
        operation["requestBody"] = {
            "required": True,
            "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{model_name}"}}},
        }

    file_types = {
        "reports": reports.MEDIA_TYPES.values(),
        "trace_exports": ("text/plain",),
        "processes": ("image/svg+xml",),
        "solutions": (media_type for media_type, _ in solutions.FILES.values()),
    }
    for module, path in FILE_ROUTES.items():
        response = schema["paths"][path]["get"]["responses"]["200"]
        require(set(response["content"]) == {"application/json"}, f"Review the file media overlay for {path}")
        response["content"] = {
            media_type: {"schema": {"type": "string", **(
                {"format": "binary"} if media_type.startswith("application/") else {}
            )}}
            for media_type in sorted(set(file_types[module]))
        }
        response["headers"] = {
            "Content-Disposition": {"description": "Download or inline filename", "schema": {"type": "string"}},
        }

    parameters = schema["components"].setdefault("parameters", {})
    parameters["WriteOperationId"] = {
        "name": "Write-Operation-ID",
        "in": "header",
        "required": False,
        "schema": {"type": "string", "format": "uuid4"},
        "description": "Operation identity used to look up a write receipt after a lost response.",
    }
    for path, method in routes:
        operation = schema["paths"][path][method]
        responses = operation["responses"]
        if method in {"post", "patch"}:
            operation.setdefault("parameters", []).append({"$ref": "#/components/parameters/WriteOperationId"})
            responses["409"] = json_response("Domain or write operation identity conflict", error_schema)
        if path == "/api/v1/write-operations/{operation_id}":
            responses["404"] = json_response("No write operation receipt found", error_schema)
        responses["400"] = json_response(
            "Invalid Host header or, for bounded request bodies, an incomplete request", error_schema,
        )
        responses["403"] = json_response("Origin header does not match the local HTTP origin", error_schema)
        if method.upper() in UNSAFE_METHODS:
            responses["413"] = json_response(
                "Knowledge upload limit exceeded" if path in UPLOAD_ROUTES else "Configured body limit exceeded",
                error_schema,
            )
            responses["415"] = json_response("The request must use application/json", error_schema)
        if "422" in responses:
            responses["422"] = json_response("Request fields, headers or knowledge input are invalid", error_schema)
    referenced = set(local_references(schema))
    for name in ("HTTPValidationError", "ValidationError"):
        if f"#/components/schemas/{name}" not in referenced:
            components.pop(name, None)
            referenced = set(local_references(schema))
    validate_openapi(schema, routes)
    return schema, routes


def database_snapshot(data_dir):
    from core.database import MIGRATIONS, connect, inspect_database, migrate

    path = data_dir / "reference.sqlite3"
    version = migrate(path)
    report = inspect_database(path)
    migrations = [script.name for script in sorted(MIGRATIONS.glob("[0-9][0-9][0-9][0-9]_*.sql"))]
    require(version == report["schema_version"] == len(migrations), "Database migration versions disagree")

    with closing(connect(path, "ro")) as connection:
        def rows(sql, *arguments):
            return [dict(row) for row in connection.execute(sql, arguments)]

        catalog = rows(
            "SELECT type, name, tbl_name AS table_name, sql FROM sqlite_schema "
            "WHERE sql IS NOT NULL ORDER BY type, name"
        )
        tables = {}
        for table in rows(
            "SELECT name, type, wr AS without_rowid, strict FROM pragma_table_list "
            "WHERE schema = 'main' AND name NOT GLOB 'sqlite_*' ORDER BY name"
        ):
            name = table.pop("name")
            table["columns"] = rows("SELECT * FROM pragma_table_xinfo(?) ORDER BY cid", name)
            table["foreign_keys"] = rows('SELECT * FROM pragma_foreign_key_list(?) ORDER BY id, seq', name)
            table["indexes"] = rows("SELECT name, [unique], origin, partial FROM pragma_index_list(?) ORDER BY name", name)
            for index in table["indexes"]:
                index["columns"] = rows("SELECT * FROM pragma_index_xinfo(?) ORDER BY seqno", index["name"])
            tables[name] = table
        require(connection.execute("PRAGMA foreign_keys").fetchone()[0] == 1, "Foreign keys are off")
        application_id = connection.execute("PRAGMA application_id").fetchone()[0]

    for name, table in tables.items():
        columns = {column["name"] for column in table["columns"]}
        for fk in table["foreign_keys"]:
            require(fk["from"] in columns, f"Unknown foreign key column on {name}")
            target = tables.get(fk["table"])
            require(target, f"Unknown foreign key target {fk['table']}")
            require(
                fk["to"] is None or any(column["name"] == fk["to"] for column in target["columns"]),
                f"Unknown target column of {name} foreign key {fk['id']}",
            )
    return {
        "application_id": f"0x{application_id:08X}",
        "migrations": migrations,
        "schema_version": version,
        "verification": report,
        "catalog": catalog,
        "tables": tables,
    }


def grouped_foreign_keys(table):
    keys = defaultdict(list)
    for row in table["foreign_keys"]:
        keys[row["id"]].append(row)
    return keys.values()


def column_set(columns, flag):
    return {column["name"] for column in columns if column[flag]}


def database_erd(schema, locale="en"):
    # Diagram shows only declared foreign keys. The FTS association uses rowid in application SQL.
    tables = {name: table for name, table in schema["tables"].items() if table["type"] in {"table", "virtual"}}
    aliases = {}
    lines = []
    if locale == "zh-CN":
        aliases = json.loads((SITE_ROOT / "diagrams" / "erd-labels.zh-CN.json").read_text(encoding="utf-8"))
        require(aliases.keys() == tables.keys(), "Chinese ERD labels must cover exactly the generated tables")
        lines.extend(["---", "title: SQLite 实体关系图", "---"])
    lines.extend(["erDiagram", "    direction LR"])
    for name, table in tables.items():
        alias = f'["{name} · {aliases[name]}"]' if name in aliases else ""
        lines.append(f"    {name}{alias} {{")
        foreign_columns = {key["from"] for key in table["foreign_keys"]}
        for column in table["columns"]:
            if column["hidden"]:
                continue
            column_type = column["type"] or "ANY"
            require(re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", column_type), f"Unsupported diagram type {column_type}")
            keys = [key for key, enabled in (("PK", column["pk"]), ("FK", column["name"] in foreign_columns)) if enabled]
            suffix = " " + ",".join(keys) if keys else ""
            lines.append(f"        {column_type} {column['name']}{suffix}")
        lines.append("    }")

    for name, table in tables.items():
        primary = column_set(table["columns"], "pk")
        mandatory = primary | column_set(table["columns"], "notnull")
        unique_sets = [primary]
        for index in table["indexes"]:
            index_columns = column_set(index["columns"], "key")
            if index["unique"] and not index["partial"] and None not in index_columns:
                unique_sets.append(index_columns)
        for key in grouped_foreign_keys(table):
            fields = {row["from"] for row in key}
            parent = key[0]["table"]
            parent_count = "||" if fields <= mandatory else "|o"
            child_count = "o|" if any(unique and unique <= fields for unique in unique_sets) else "o{"
            connection = "--" if fields <= primary else ".."
            label = ", ".join(row["from"] for row in key)
            lines.append(f'    {parent} {parent_count}{connection}{child_count} {name} : "{label}"')
    return "\n".join(lines) + "\n"


def repository_link(path):
    return f"https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/{path}"


def sorted_primary_key(table):
    return [column["name"] for column in sorted(table["columns"], key=lambda column: column["pk"]) if column["pk"]]


def api_page(schema, routes, repository, suffix):
    rows = []
    for (path, method), endpoint in sorted(routes.items()):
        operation = schema["paths"][path][method]
        status = ", ".join(status for status in operation["responses"] if status.startswith("2"))
        module = endpoint.__module__.replace(".", "/") + ".py"
        source = repository_link(module)
        rows.append(f"| `{method.upper()}` | `{path}` | {status} | [`{endpoint.__name__}`]({source}) |")
    template = (SITE_ROOT / "scripts" / f"api-reference{suffix}.md.in").read_text(encoding="utf-8")
    for endpoint in routes.values():
        module = repository / (endpoint.__module__.replace(".", "/") + ".py")
        require(module.is_file(), f"Cannot find application endpoint source {module.name}")
    return template.replace("@@OPERATION_COUNT@@", str(len(routes))).replace("@@ROUTE_ROWS@@", "\n".join(rows))


def database_page(schema, suffix):
    rows = []
    for name, table in schema["tables"].items():
        if table["type"] == "shadow":
            continue
        fields = ", ".join(f"`{field}`" for field in sorted_primary_key(table)) or "—"
        parents = set(key["table"] for key in table["foreign_keys"])
        relationships = ", ".join(f"`{target}`" for target in sorted(parents)) or "—"
        rows.append(f"| `{name}` | {table['type']} | {fields} | {relationships} |")
    migrations = "\n".join(
        f"- [`{file}`]({repository_link('migrations/' + file)})"
        for file in schema["migrations"]
    )
    template = (SITE_ROOT / "scripts" / f"database-reference{suffix}.md.in").read_text(encoding="utf-8")
    return (template.replace("@@SCHEMA_VERSION@@", str(schema["schema_version"]))
            .replace("@@APPLICATION_ID@@", schema["application_id"])
            .replace("@@TABLE_ROWS@@", "\n".join(rows))
            .replace("@@MIGRATION_LIST@@", migrations))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail if any reference file is stale")
    parser.add_argument("--repository", type=Path, default=SITE_ROOT.parent, help=argparse.SUPPRESS)
    args = parser.parse_args()
    repository = args.repository.resolve()
    sys.path.insert(0, str(repository))

    with TemporaryDirectory(prefix="rsw-doc-references-") as temporary_directory:
        data_dir = Path(temporary_directory)
        openapi, routes = openapi_snapshot(data_dir)
        schema = database_snapshot(data_dir)
    outputs = {
        "public/reference-files/openapi.json": json_bytes(openapi),
        "public/reference-files/sqlite-schema.json": json_bytes(schema),
        "diagrams/database-erd.mmd": database_erd(schema).encode(),
        "diagrams/zh/database-erd.mmd": database_erd(schema, locale="zh-CN").encode(),
    }
    for prefix, suffix in (("en/", ""), ("", ".zh-CN")):
        outputs[f"src/content/docs/{prefix}reference/api.md"] = api_page(openapi, routes, repository, suffix).encode()
        outputs[f"src/content/docs/{prefix}reference/database.md"] = database_page(schema, suffix).encode()
    stale = []
    for name, content in outputs.items():
        file = SITE_ROOT / name
        if args.check:
            if not file.is_file() or file.read_bytes().replace(b"\r\n", b"\n") != content:
                stale.append(name)
        else:
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(content)
    if stale:
        print("Regenerate stale references with scripts/generate-references.py:", file=sys.stderr)
        for name in stale:
            print(f"  {name}", file=sys.stderr)
        return 1
    print(f"Validated {len(routes)} OpenAPI operations, SQLite schema {schema['schema_version']}, and {len(outputs)} artifacts")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
