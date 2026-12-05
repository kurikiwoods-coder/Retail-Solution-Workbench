CREATE TABLE knowledge_attachments (
    project_id TEXT NOT NULL,
    source_revision_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('TXT', 'MD', 'DOCX')),
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    content BLOB NOT NULL CHECK (length(content) BETWEEN 1 AND 2097152),
    provider_eligible INTEGER NOT NULL CHECK (provider_eligible IN (0, 1)),
    PRIMARY KEY (project_id, source_revision_id),
    FOREIGN KEY (project_id, source_revision_id) REFERENCES source_revisions(project_id, id)
) STRICT;

CREATE TABLE knowledge_chunks (
    row_id INTEGER PRIMARY KEY,
    project_id TEXT NOT NULL,
    source_revision_id TEXT NOT NULL,
    id TEXT NOT NULL CHECK (length(id) = 64),
    ordinal INTEGER NOT NULL CHECK (ordinal > 0),
    locator TEXT NOT NULL,
    text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 2000),
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    UNIQUE (project_id, id),
    UNIQUE (project_id, id, source_revision_id),
    UNIQUE (project_id, source_revision_id, ordinal),
    UNIQUE (project_id, source_revision_id, locator),
    FOREIGN KEY (project_id, source_revision_id) REFERENCES knowledge_attachments(project_id, source_revision_id)
) STRICT;

CREATE VIRTUAL TABLE knowledge_fts USING fts5(scope, text, tokenize = 'unicode61');

CREATE TRIGGER knowledge_attachments_no_replace BEFORE INSERT ON knowledge_attachments
WHEN EXISTS (
    SELECT 1 FROM knowledge_attachments WHERE project_id = NEW.project_id AND source_revision_id = NEW.source_revision_id
)
BEGIN
    SELECT RAISE(ABORT, 'Knowledge attachments are immutable');
END;

CREATE TRIGGER knowledge_attachments_no_update BEFORE UPDATE ON knowledge_attachments
BEGIN
    SELECT RAISE(ABORT, 'Knowledge attachments are immutable');
END;

CREATE TRIGGER knowledge_attachments_no_delete BEFORE DELETE ON knowledge_attachments
BEGIN
    SELECT RAISE(ABORT, 'Knowledge attachments are immutable');
END;

CREATE TRIGGER knowledge_chunks_no_replace BEFORE INSERT ON knowledge_chunks
WHEN EXISTS (
    SELECT 1 FROM knowledge_chunks WHERE row_id = NEW.row_id OR (project_id = NEW.project_id AND (
        id = NEW.id OR (source_revision_id = NEW.source_revision_id AND (ordinal = NEW.ordinal OR locator = NEW.locator))
    ))
)
BEGIN
    SELECT RAISE(ABORT, 'Knowledge citations are immutable');
END;

CREATE TRIGGER knowledge_chunks_no_update BEFORE UPDATE ON knowledge_chunks
BEGIN
    SELECT RAISE(ABORT, 'Knowledge citations are immutable');
END;

CREATE TRIGGER knowledge_chunks_no_delete BEFORE DELETE ON knowledge_chunks
BEGIN
    SELECT RAISE(ABORT, 'Knowledge citations are immutable');
END;
