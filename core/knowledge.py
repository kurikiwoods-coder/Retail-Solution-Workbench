from base64 import b64decode, b64encode
from binascii import Error as Base64Error
from contextlib import contextmanager
from hashlib import sha256
from io import BytesIO
import re
from stat import S_IFDIR, S_IFMT, S_IFREG
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZIP_STORED, BadZipFile, ZipFile
from zlib import error as ZipDataError

from core import discovery
from core.projects import RecordConflict, RecordNotFound, require_project


MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_BASE64_CHARS = 4 * ((MAX_FILE_BYTES + 2) // 3)
MAX_TEXT_CHARS = 100_000
MAX_CHUNK_CHARS = 2000
MAX_CHUNKS = 1000
MAX_ARCHIVE_BYTES = 8 * 1024 * 1024
MAX_ARCHIVE_ENTRIES = 256
MAX_XML_DEPTH = 80
MAX_XML_ELEMENTS = 100_000
MAX_QUERY_CHARS = 200
MAX_QUERY_TERMS = 16

_WORD_MAIN = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
_CONTENT_TYPES = "{http://schemas.openxmlformats.org/package/2006/content-types}"
_WORD_NAMESPACES = (
    "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}",
    "{http://purl.oclc.org/ooxml/wordprocessingml/main}",
)
_WORD_BLOCK_CONTAINERS = ("tbl", "tr", "tc", "sdt", "sdtContent", "ins", "moveTo", "customXml")
_RESERVED_FILENAMES = re.compile(r"(?:CON|CONIN\$|CONOUT\$|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)", re.IGNORECASE)
_TERM = re.compile(r"[^\W_]+")
_HAN = re.compile(r"[\u3400-\u9fff\uf900-\ufaff\U00020000-\U000323af]")
_EXTENSIONS = {"txt": "TXT", "md": "MD", "docx": "DOCX"}

_REVISION_SELECT = """
    SELECT revision.id, revision.source_id, revision.revision, revision.title,
           attachment.file_name, attachment.format, attachment.sha256,
           length(attachment.content) AS byte_size, attachment.provider_eligible, revision.created_at,
           (SELECT count(*) FROM knowledge_chunks AS chunk WHERE chunk.project_id = revision.project_id
                AND chunk.source_revision_id = revision.id) AS chunk_count
    FROM source_revisions AS revision
    JOIN knowledge_attachments AS attachment ON attachment.project_id = revision.project_id
        AND attachment.source_revision_id = revision.id
"""

_CITATION_SELECT = """
    SELECT chunk.id AS chunk_id, source.id AS source_id, revision.id AS source_revision_id,
           revision.revision AS source_revision, revision.title, chunk.locator, chunk.text, chunk.sha256,
           (attachment.provider_eligible AND revision.authorization = 'EXTERNAL_APPROVED') AS provider_eligible
"""

_CITATION_JOINS = """
    JOIN knowledge_attachments AS attachment ON attachment.project_id = chunk.project_id
        AND attachment.source_revision_id = chunk.source_revision_id
    JOIN source_revisions AS revision ON revision.project_id = chunk.project_id AND revision.id = chunk.source_revision_id
    JOIN sources AS source ON source.project_id = revision.project_id AND source.id = revision.source_id
"""

_CURRENT_CITATION = " AND source.status = 'ACTIVE' AND source.revision = revision.revision"
_PROVIDER_CITATION = " AND attachment.provider_eligible = 1 AND revision.authorization = 'EXTERNAL_APPROVED'"


class InvalidKnowledgeInput(ValueError):
    pass


class _BoundedXML(ET.TreeBuilder):
    def __init__(self):
        super().__init__()
        self.depth = 0
        self.elements = 0

    def start(self, tag, attributes):
        self.depth += 1
        self.elements += 1
        if self.depth > MAX_XML_DEPTH or self.elements > MAX_XML_ELEMENTS:
            raise InvalidKnowledgeInput("The DOCX XML exceeds the structure limit.")
        return super().start(tag, attributes)

    def end(self, tag):
        self.depth -= 1
        return super().end(tag)

    def doctype(self, name, public_id, system_id):
        raise InvalidKnowledgeInput("DOCX XML declarations with a DTD are unsupported.")


def _safe_name(name):
    return (
        bool(name) and len(name) <= 255 and name.strip() == name and name.rstrip(".") == name
        and all(character.isprintable() and character not in '/\\:<>"|?*' for character in name)
        and _RESERVED_FILENAMES.match(name) is None
    )


def _read_package(root, archive_name):
    with root.open(archive_name) as stream:
        data = stream.read(MAX_ARCHIVE_BYTES + 1)
    if len(data) > MAX_ARCHIVE_BYTES:
        raise InvalidKnowledgeInput("The DOCX XML exceeds the expansion limit.")
    return ET.fromstring(data, parser=ET.XMLParser(target=_BoundedXML()))


def _validate_package(archive):
    entries = archive.infolist()
    if len(entries) > MAX_ARCHIVE_ENTRIES or sum(entry.file_size for entry in entries) > MAX_ARCHIVE_BYTES:
        raise InvalidKnowledgeInput("The DOCX package exceeds the expansion limit.")
    names = set()
    for entry in entries:
        filename = entry.orig_filename.rstrip("/") if entry.is_dir() else entry.orig_filename
        components = filename.split("/")
        kind = S_IFMT(entry.external_attr >> 16)
        if (
            not all(map(_safe_name, components)) or filename.casefold() in names
            or kind not in (0, S_IFDIR if entry.is_dir() else S_IFREG)
            or entry.flag_bits & 1 or entry.external_attr & 0x400
            or entry.compress_type not in (ZIP_STORED, ZIP_DEFLATED)
        ):
            raise InvalidKnowledgeInput("The DOCX package contains an unsupported entry.")
        names.add(filename.casefold())
    types = _read_package(archive, "[Content_Types].xml")
    main_types = [entry.attrib.get("ContentType") for entry in types.findall(_CONTENT_TYPES + "Override")
                  if entry.attrib.get("PartName") == "/word/document.xml"]
    if (
        types.tag != _CONTENT_TYPES + "Types" or main_types != [_WORD_MAIN]
        or any("macroenabled" in entry.attrib.get("ContentType", "").lower() for entry in types)
        or any(name.endswith("/vbaproject.bin") for name in names)
    ):
        raise InvalidKnowledgeInput("Select a standard DOCX document without macros.")


def _docx_paragraph(element, namespace):
    pieces = []
    for child in element:
        if child.tag in {namespace + "p", namespace + "del", namespace + "moveFrom", namespace + "drawing"}:
            continue
        if child.tag == namespace + "t":
            pieces.append(child.text or "")
        elif child.tag == namespace + "tab":
            pieces.append("\t")
        elif child.tag in {namespace + "br", namespace + "cr"}:
            pieces.append("\n")
        else:
            pieces.append(_docx_paragraph(child, namespace))
    return "".join(pieces)


def _docx_paragraphs(element, namespace, containers):
    for child in element:
        if child.tag == namespace + "p":
            yield _docx_paragraph(child, namespace)
        elif child.tag in containers:
            yield from _docx_paragraphs(child, namespace, containers)


def _docx_text(content):
    if not content.startswith(b"PK\x03\x04"):
        raise InvalidKnowledgeInput("Select a valid DOCX package.")
    try:
        with ZipFile(BytesIO(content)) as archive:
            _validate_package(archive)
            document = _read_package(archive, "word/document.xml")
    except (BadZipFile, ET.ParseError, KeyError, NotImplementedError, RuntimeError, UnicodeError, ZipDataError) as error:
        raise InvalidKnowledgeInput("Select a valid DOCX package.") from error
    for namespace in _WORD_NAMESPACES:
        if document.tag == namespace + "document":
            body = document.find(namespace + "body")
            if body is not None:
                containers = {namespace + tag for tag in _WORD_BLOCK_CONTAINERS}
                return list(_docx_paragraphs(body, namespace, containers))
    raise InvalidKnowledgeInput("The DOCX package has no supported document body.")


def _parse(file_name, file_base64):
    if not _safe_name(file_name) or "." not in file_name or file_name.startswith("."):
        raise InvalidKnowledgeInput("Use a filename without path components.")
    format_name = _EXTENSIONS.get(file_name.rsplit(".", 1)[1].lower())
    if format_name is None:
        raise InvalidKnowledgeInput("Select a TXT, Markdown, or DOCX file.")
    if not 1 <= len(file_base64) <= MAX_BASE64_CHARS:
        raise InvalidKnowledgeInput("Upload a non-empty file no larger than 2 MiB.")
    try:
        original = b64decode(file_base64, validate=True)
    except (Base64Error, ValueError) as error:
        raise InvalidKnowledgeInput("Send the document as canonical Base64.") from error
    if not 1 <= len(original) <= MAX_FILE_BYTES:
        raise InvalidKnowledgeInput("Upload a non-empty file no larger than 2 MiB.")
    if b64encode(original).decode("ascii") != file_base64:
        raise InvalidKnowledgeInput("Send the document as canonical Base64.")

    if format_name == "DOCX":
        anchor_type = "paragraph"
        blocks = _docx_text(original)
    else:
        anchor_type = "line"
        try:
            decoded = original.decode("utf-8-sig")
        except UnicodeError as error:
            raise InvalidKnowledgeInput("TXT and Markdown files must be UTF-8 text.") from error
        blocks = decoded.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    content = "\n".join(blocks)
    if len(content) > MAX_TEXT_CHARS or not content.strip():
        raise InvalidKnowledgeInput("The document must contain between 1 and 100,000 characters of text.")
    if any((ord(character) < 32 and character not in "\t\n") or 127 <= ord(character) < 160 for character in content):
        raise InvalidKnowledgeInput("The document contains unsupported control characters.")
    chunks = []
    for index, block in enumerate(blocks, 1):
        for offset in range(0, len(block), MAX_CHUNK_CHARS):
            text = block[offset:offset + MAX_CHUNK_CHARS].strip()
            if text:
                locator = f"{anchor_type}:{index}:part:{offset // MAX_CHUNK_CHARS + 1}"
                chunks.append((locator, text))
    if len(chunks) > MAX_CHUNKS:
        raise InvalidKnowledgeInput("The document exceeds the 1,000-chunk limit.")
    return original, format_name, content, chunks


def _scope_token(project_id):
    return "p" + project_id.encode("utf-8").hex()


def _searchable(text):
    return _HAN.sub(lambda match: f" {match[0]} ", text)


def _metadata(row):
    return {**dict(row), "provider_eligible": bool(row["provider_eligible"])}


@contextmanager
def _upload_savepoint(connection):
    connection.execute("SAVEPOINT knowledge_upload")
    try:
        yield
    except BaseException:
        connection.execute("ROLLBACK TO knowledge_upload")
        raise
    finally:
        connection.execute("RELEASE knowledge_upload")


def _save_upload(connection, project_id, fields, source_id=None, revision=None):
    require_project(connection, project_id, active=True)
    if source_id is not None:
        document(connection, project_id, source_id)
    file_name = fields["file_name"]
    original, format_name, content, chunks = _parse(file_name, fields["file_base64"])
    eligible = fields.get("provider_eligible", False)
    source_fields = {
        "title": fields["title"], "type": "REPORT" if format_name == "DOCX" else "NOTE",
        "origin": file_name, "content": content, "authorization": "EXTERNAL_APPROVED" if eligible else "LOCAL_ONLY",
    }
    with _upload_savepoint(connection):
        if source_id is None:
            source = discovery.create_source(connection, project_id, source_fields)
        else:
            source = discovery.revise_source(connection, project_id, source_id, revision, source_fields)
        head = source["current_revision"]
        connection.execute("""
            INSERT INTO knowledge_attachments (project_id, source_revision_id, file_name, format, sha256, content, provider_eligible)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (project_id, head["id"], file_name, format_name, sha256(original).hexdigest(), original, eligible))
        scope = _scope_token(project_id)
        for ordinal, (anchor, text) in enumerate(chunks, 1):
            locator = f"v{head['revision']}:{anchor}"
            identifier = sha256(f"{head['id']}\n{locator}".encode("utf-8")).hexdigest()
            chunk = connection.execute("""
                INSERT INTO knowledge_chunks (project_id, source_revision_id, id, ordinal, locator, text, sha256)
                VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING row_id
            """, (project_id, head["id"], identifier, ordinal, locator, text, sha256(text.encode("utf-8")).hexdigest())).fetchone()
            connection.execute("INSERT INTO knowledge_fts (rowid, scope, text) VALUES (?, ?, ?)",
                               (chunk["row_id"], scope, _searchable(text)))
        return document(connection, project_id, source["id"])


def create_document(connection, project_id, fields):
    return _save_upload(connection, project_id, fields)


def revise_document(connection, project_id, source_id, revision, fields):
    return _save_upload(connection, project_id, fields, source_id, revision)


def _document(connection, project_id, source):
    head = connection.execute(_REVISION_SELECT + " WHERE revision.project_id = ? AND revision.source_id = ? AND revision.revision = ?",
                              (project_id, source["id"], source["revision"])).fetchone()
    return {**dict(source), "current_revision": _metadata(head) if head is not None else None}


def document(connection, project_id, source_id):
    source = connection.execute("""
        SELECT source.id, source.revision, source.status FROM sources AS source
        WHERE source.project_id = ? AND source.id = ? AND EXISTS (
            SELECT 1 FROM source_revisions AS revision
            JOIN knowledge_attachments AS attachment ON attachment.project_id = revision.project_id
                AND attachment.source_revision_id = revision.id
            WHERE revision.project_id = source.project_id AND revision.source_id = source.id
        )
    """, (project_id, source_id)).fetchone()
    if source is None:
        raise RecordNotFound("Knowledge document not found")
    return _document(connection, project_id, source)


def list_documents(connection, project_id, limit, offset, include_archived=False):
    require_project(connection, project_id)
    sources = connection.execute("""
        SELECT source.id, source.revision, source.status FROM sources AS source
        WHERE source.project_id = ? AND (? OR source.status = 'ACTIVE') AND EXISTS (
            SELECT 1 FROM source_revisions AS revision
            JOIN knowledge_attachments AS attachment ON attachment.project_id = revision.project_id
                AND attachment.source_revision_id = revision.id
            WHERE revision.project_id = source.project_id AND revision.source_id = source.id
        )
        ORDER BY source.created_at DESC, source.id LIMIT ? OFFSET ?
    """, (project_id, include_archived, limit, offset))
    return [_document(connection, project_id, source) for source in sources]


def list_revisions(connection, project_id, source_id, limit, offset):
    document(connection, project_id, source_id)
    return [_metadata(row) for row in connection.execute(
        _REVISION_SELECT + " WHERE revision.project_id = ? AND revision.source_id = ? ORDER BY revision.revision DESC LIMIT ? OFFSET ?",
        (project_id, source_id, limit, offset),
    )]


def archive_document(connection, project_id, source_id, revision):
    document(connection, project_id, source_id)
    discovery.archive_source(connection, project_id, source_id, revision)
    return document(connection, project_id, source_id)


def search(connection, project_id, query, limit=10, *, source_id=None, revision=None, provider_only=False):
    require_project(connection, project_id, active=provider_only)
    if (source_id is None) != (revision is None):
        raise InvalidKnowledgeInput("Select the source and its revision together.")
    terms = _TERM.findall(query)
    if not 1 <= len(query) <= MAX_QUERY_CHARS or not 1 <= len(terms) <= MAX_QUERY_TERMS or not 1 <= limit <= 50:
        raise InvalidKnowledgeInput("Enter up to 16 search terms and 200 characters.")
    expression = f'scope: "{_scope_token(project_id)}" AND text: ('
    expression += " AND ".join(f'"{_searchable(term).strip()}"' for term in terms) + ")"
    filters = " WHERE knowledge_fts MATCH ? AND chunk.project_id = ?"
    parameters = [expression, project_id]
    if source_id is not None:
        if not connection.execute(_REVISION_SELECT + " WHERE revision.project_id = ? AND revision.source_id = ? AND revision.revision = ?",
                                  (project_id, source_id, revision)).fetchone():
            raise RecordNotFound("Knowledge document revision not found")
        filters += " AND source.id = ? AND revision.revision = ?"
        parameters.extend((source_id, revision))
    if revision is None or provider_only:
        filters += _CURRENT_CITATION
    if provider_only:
        filters += _PROVIDER_CITATION
    return [_metadata(row) for row in connection.execute(
        _CITATION_SELECT + " FROM knowledge_fts JOIN knowledge_chunks AS chunk ON chunk.row_id = knowledge_fts.rowid"
        + _CITATION_JOINS + filters + " ORDER BY source.created_at DESC, source.id, chunk.ordinal LIMIT ?", (*parameters, limit),
    )]


def require_citation(connection, project_id, chunk_id, *, provider_only=False, current=True):
    require_project(connection, project_id, active=provider_only)
    filters = " WHERE chunk.project_id = ? AND chunk.id = ?"
    if current or provider_only:
        filters += _CURRENT_CITATION
    if provider_only:
        filters += _PROVIDER_CITATION
    row = connection.execute(_CITATION_SELECT + " FROM knowledge_chunks AS chunk" + _CITATION_JOINS + filters,
                             (project_id, chunk_id)).fetchone()
    if row is None:
        raise RecordNotFound("Knowledge citation not found")
    return _metadata(row)


def create_evidence(connection, project_id, chunk_id):
    require_project(connection, project_id, active=True)
    try:
        citation = require_citation(connection, project_id, chunk_id)
    except RecordNotFound:
        require_citation(connection, project_id, chunk_id, current=False)
        raise RecordConflict("stale_citation", "Select a citation from the current document revision.") from None
    previous = connection.execute("""
        SELECT id FROM evidence_snippets WHERE project_id = ? AND source_revision_id = ? AND locator = ?
            AND excerpt = ? AND status = 'ACTIVE' ORDER BY created_at, id LIMIT 1
    """, (project_id, citation["source_revision_id"], citation["locator"], citation["text"])).fetchone()
    if previous is not None:
        return discovery.require_evidence(connection, project_id, previous["id"], current=True)
    return discovery.create_evidence(connection, project_id, citation["source_revision_id"], citation["locator"], citation["text"])
