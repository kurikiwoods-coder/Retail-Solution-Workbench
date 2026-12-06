from functools import partial
from html import escape
from io import BytesIO
import re
from xml.etree import ElementTree
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from core.export_text import option_label, process_kind, product_signature, translate
from core.localization import ENGLISH_LOCALE


SECTIONS = {
    "scope": "Scope",
    "exclusions": "Exclusions",
    "assumptions": "Assumptions",
    "dependencies": "Dependencies",
    "risks": "Risks",
    "roadmap": "Phased roadmap",
    "acceptance_criteria": "Acceptance criteria",
}
_INVALID_XML = re.compile(r"[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]")
_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
_OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
_DRAWING = "http://schemas.openxmlformats.org/drawingml/2006/main"
_PICTURE = "http://schemas.openxmlformats.org/drawingml/2006/picture"
_WORD_DRAWING = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
_SVG_DRAWING = "http://schemas.microsoft.com/office/drawing/2016/SVG/main"
_MAX_DIAGRAM_WIDTH = 5943600
_MAX_DIAGRAM_HEIGHT = 5486400
_EMU_PER_PIXEL = 9525


def _sections(metadata, snapshot, locale):
    tr = partial(translate, locale)
    yield tr("Review"), [
        tr("{status} | Version {version}", status=option_label(locale, metadata["status"]), version=metadata["version"]),
        snapshot["project"]["name"],
        *([tr("Reviewed by {reviewer}", reviewer=metadata["reviewer"]), metadata["rationale"]] if metadata["reviewer"] else []),
    ]
    for key, label in SECTIONS.items():
        yield tr(label), snapshot[key].splitlines()
    for option in snapshot["options"]:
        yield option["title"], [
            tr("Selected option" if option["selected"] else "Alternative"),
            option["description"],
            *[f'{pin["uid"]} v{pin["revision"]} — {pin["statement"]}' for pin in option["requirements"]],
            *[f'{pin["product"]} / {pin["module"]} v{pin["revision"]} — {pin["statement"]}'
              for pin in option["capabilities"]],
        ]
    for process in snapshot["processes"]:
        nodes = {item["id"]: item["label"] for item in process["nodes"]}
        yield f'{process_kind(locale, process["kind"])} v{process["revision"]} — {process["title"]}', [
            *nodes.values(),
            *[f'{nodes[edge["source"]]} → {nodes[edge["target"]]}' for edge in process["edges"]],
        ]
    yield tr("Evidence"), [
        tr("{title}, revision {revision}, {locator}: {excerpt}",
           title=item["title"], revision=item["revision"], locator=item["locator"], excerpt=item["excerpt"])
        for item in snapshot["evidence"]
    ]


def _html(metadata, snapshot, diagrams, locale):
    title = escape(metadata["title"])
    signature = escape(product_signature(locale))
    language = "en" if locale == ENGLISH_LOCALE else locale
    sections = [
        f"<section><h2>{escape(heading)}</h2>" + "".join(f"<p>{escape(line)}</p>" for line in lines) + "</section>"
        for heading, lines in _sections(metadata, snapshot, locale)
    ]
    for kind, diagram in diagrams.items():
        label = translate(locale, "{process} diagram", process=process_kind(locale, kind))
        sections.append(f'<section><h2>{label}</h2>'
                        f'<div class="diagram">{diagram.decode("utf-8")}</div></section>')
    html = (
        f'<!doctype html><html lang="{language}"><meta charset="utf-8"><meta name="viewport" '
        'content="width=device-width,initial-scale=1"><title>' + title + '</title>'
        '<style>body{margin:40px auto;max-width:800px;padding:0 20px;font:16px/1.55 system-ui;color:#152538}'
        'h1{line-height:1.15}h2{margin-top:2rem;color:#183f5f}p{overflow-wrap:anywhere}'
        '.diagram{overflow:auto;border:1px solid #d1dae3;padding:12px}svg{max-width:100%;height:auto}</style>'
        '<main><p>' + signature + '</p><h1>' + title + '</h1>' + "".join(sections) + '</main></html>'
    )
    return html.encode("utf-8")


def _paragraph(text, style="Normal"):
    value = escape(_INVALID_XML.sub("\ufffd", text))
    return (f'<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr>'
            f'<w:r><w:t xml:space="preserve">{value}</w:t></w:r></w:p>')


def _diagram_paragraph(diagram, description, number, relationship, locale):
    svg = ElementTree.fromstring(diagram)
    width, height = int(svg.attrib["width"]), int(svg.attrib["height"])
    extent_width = min(width * _EMU_PER_PIXEL, _MAX_DIAGRAM_WIDTH, _MAX_DIAGRAM_HEIGHT * width // height)
    extent_height = extent_width * height // width
    picture_name = translate(locale, "Process diagram {number}", number=number)
    description = escape(_INVALID_XML.sub("\ufffd", description))
    return (
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>'
        '<wp:inline distT="0" distB="0" distL="0" distR="0">'
        f'<wp:extent cx="{extent_width}" cy="{extent_height}"/>'
        f'<wp:docPr id="{number}" name="{picture_name}" descr="{description}"/>'
        '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>'
        f'<a:graphic><a:graphicData uri="{_PICTURE}"><pic:pic>'
        f'<pic:nvPicPr><pic:cNvPr id="0" name="{picture_name}"/><pic:cNvPicPr/></pic:nvPicPr>'
        f'<pic:blipFill><a:blip r:embed="{relationship}"><a:extLst>'
        '<a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}">'
        f'<asvg:svgBlip r:embed="{relationship}"/></a:ext></a:extLst></a:blip>'
        '<a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
        f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{extent_width}" cy="{extent_height}"/>'
        '</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'
        '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
    )


def _docx(metadata, snapshot, diagrams, locale):
    paragraphs = [_paragraph(product_signature(locale)), _paragraph(metadata["title"], "Title")]
    for heading, lines in _sections(metadata, snapshot, locale):
        paragraphs.append(_paragraph(heading, "Heading1"))
        paragraphs.extend(_paragraph(line) for item in lines for line in item.splitlines() if line.strip())
    relationships = [f'<Relationship Id="rId1" Type="{_OFFICE}/styles" Target="styles.xml"/>']
    media = {}
    for number, process in enumerate(snapshot["processes"], start=1):
        kind = process["kind"]
        revision = process["revision"]
        label = f'{process_kind(locale, kind)} v{revision}'
        relationship = f"rId{number + 1}"
        target = f'media/{kind.lower().replace("_", "-")}-v{revision}.svg'
        diagram = diagrams[kind]
        media[f"word/{target}"] = diagram
        relationships.append(f'<Relationship Id="{relationship}" Type="{_OFFICE}/image" Target="{target}"/>')
        paragraphs.append(_paragraph(translate(locale, "{process} diagram", process=label), "Heading1"))
        paragraphs.append(_diagram_paragraph(diagram, f'{label} — {process["title"]}', number, relationship, locale))
    document = (
        f'<w:document xmlns:w="{_WORD}" xmlns:r="{_OFFICE}" xmlns:wp="{_WORD_DRAWING}" '
        f'xmlns:a="{_DRAWING}" xmlns:pic="{_PICTURE}" xmlns:asvg="{_SVG_DRAWING}"><w:body>'
        + "".join(paragraphs)
        + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>'
        '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" '
        'w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>'
    )
    styles = (
        f'<w:styles xmlns:w="{_WORD}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal">'
        '<w:name w:val="Normal"/><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr>'
        '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Microsoft YaHei"/>'
        f'<w:sz w:val="24"/><w:lang w:val="{locale}" w:eastAsia="zh-CN"/></w:rPr></w:style>'
        '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/>'
        '<w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="38"/></w:rPr></w:style>'
        '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>'
        '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>'
        '<w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style></w:styles>'
    )
    parts = {
        "[Content_Types].xml": (
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            f'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Default Extension="svg" ContentType="image/svg+xml"/>'
            '<Override PartName="/word/document.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            '<Override PartName="/word/styles.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
        ),
        "_rels/.rels": (f'<Relationships xmlns="{_REL}"><Relationship Id="rId1" '
                       f'Type="{_OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>'),
        "word/document.xml": document,
        "word/_rels/document.xml.rels": f'<Relationships xmlns="{_REL}">{"".join(relationships)}</Relationships>',
        "word/styles.xml": styles,
    }
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        for name, content in parts.items():
            archive.writestr(ZipInfo(name), content.encode("utf-8"), compress_type=ZIP_DEFLATED, compresslevel=6)
        for name, content in media.items():
            archive.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED, compresslevel=6)
    return output.getvalue()


def render(metadata, snapshot, diagrams, *, locale=ENGLISH_LOCALE):
    return {
        "DOCX": _docx(metadata, snapshot, diagrams, locale),
        "HTML": _html(metadata, snapshot, diagrams, locale),
        "AS_IS_SVG": diagrams["AS_IS"],
        "TO_BE_SVG": diagrams["TO_BE"],
    }
