CREATE TABLE write_operations (
    id TEXT PRIMARY KEY NOT NULL,
    fingerprint TEXT NOT NULL CHECK (length(fingerprint) = 64),
    state TEXT NOT NULL CHECK (state IN ('pending', 'committed')),
    resource_id TEXT,
    revision INTEGER,
    CHECK (state = 'committed' OR (resource_id IS NULL AND revision IS NULL))
) STRICT;
