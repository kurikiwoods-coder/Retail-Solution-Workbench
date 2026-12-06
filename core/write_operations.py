from dataclasses import dataclass
from sqlite3 import Connection

from core.projects import RecordConflict, RecordNotFound


@dataclass(frozen=True)
class WriteOperation:
    id: str
    fingerprint: str

    def reserve(self, connection: Connection) -> None:
        existing = connection.execute(
            "SELECT fingerprint, state FROM write_operations WHERE id = ?", (self.id,),
        ).fetchone()
        if existing is not None:
            if existing["fingerprint"] != self.fingerprint:
                raise RecordConflict("operation_conflict", "This write identity belongs to a different request.")
            if existing["state"] == "pending":
                raise RecordConflict("operation_pending", "The write outcome is still unresolved.")
            raise RecordConflict("operation_committed", "This write was already committed.")
        connection.execute(
            "INSERT INTO write_operations (id, fingerprint, state) VALUES (?, ?, 'pending')",
            (self.id, self.fingerprint),
        )

    def complete(self, connection: Connection, result: dict | list) -> None:
        record = result if isinstance(result, dict) else {}
        resource_id = record.get("id")
        revision = record.get("revision", record.get("version"))
        connection.execute(
            "UPDATE write_operations SET state = 'committed', resource_id = ?, revision = ? WHERE id = ?",
            (resource_id if isinstance(resource_id, str) else None,
             revision if type(revision) is int else None, self.id),
        )


def get_receipt(connection: Connection, operation_id: str) -> dict:
    record = connection.execute(
        "SELECT state, resource_id, revision FROM write_operations WHERE id = ?", (operation_id,),
    ).fetchone()
    if record is None:
        raise RecordNotFound("Write operation not found")
    return dict(record)
