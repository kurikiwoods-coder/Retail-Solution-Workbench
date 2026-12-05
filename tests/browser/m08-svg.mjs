import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { screenshots, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Pass the pinned Python, browser executable and evidence directory");
const { pass, save } = transcript("UI-02 process diagram bounds", evidenceDirectory);
const images = screenshots(python, evidenceDirectory);
const labels = [
  ["English", "Review inventory variance"],
  ["CJK", "复核到货差异"],
  ["WW90", "W".repeat(90)],
  ["CJK90", "门".repeat(90)],
  ["Mixed", "门店 Receive <箱> & 异常复核"],
  ["Max100", "W门".repeat(50)],
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function getArtifact(origin, route) {
  const response = await fetch(origin + "/api/v1" + route);
  assert.equal(response.status, 200);
  return Buffer.from(await response.arrayBuffer());
}

async function textBounds(page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const diagrams = [...document.querySelectorAll("svg")];
    return diagrams.map(svg => {
      const view = svg.viewBox.baseVal;
      const cards = [...svg.querySelectorAll("rect[rx]")].map(card => card.getBBox());
      return [...svg.querySelectorAll("text")].map(text => {
        const box = text.getBBox();
        const left = Number(text.getAttribute("x"));
        const baseline = Number(text.getAttribute("y"));
        const card = cards.find(candidate => left > candidate.x && left < candidate.x + candidate.width
          && baseline >= candidate.y && baseline <= candidate.y + candidate.height);
        const container = card ?? view;
        return {
          text: text.textContent,
          x: left,
          card: card ? cards.indexOf(card) : null,
          baseline,
          bounds: [box.x, box.y, box.x + box.width, box.y + box.height],
          container: [container.x, container.y, container.x + container.width, container.y + container.height],
        };
      });
    });
  });
}

function verifyBounds(diagrams, expectedDiagrams) {
  assert.equal(diagrams.length, expectedDiagrams);
  for (const measurements of diagrams) {
    assert(measurements.length >= 6);
    for (const { text, bounds, container } of measurements) {
      assert(bounds[2] > bounds[0] && bounds[3] > bounds[1], "Missing visible SVG text: " + text);
      assert(bounds[0] >= container[0] && bounds[1] >= container[1]
        && bounds[2] <= container[2] && bounds[3] <= container[3],
      JSON.stringify({ text, bounds, container }));
    }
  }
}

function verifyLabel(measurements, value) {
  const joined = rows => rows.sort((first, second) => first.baseline - second.baseline).map(row => row.text).join("");
  assert.equal(joined(measurements.filter(row => row.x === 24 && row.baseline > 36)), value);
  assert.equal(joined(measurements.filter(row => row.card === 0 && row.text !== "1")), value);
  const flowX = Math.max(...measurements.map(row => row.x));
  assert.equal(joined(measurements.filter(row => row.x === flowX && row.text !== "1 → 2")), value);
}

function verifyWordDiagrams(docx, svgParts) {
  const extract = [
    "from base64 import b64decode",
    "from hashlib import sha256",
    "from io import BytesIO",
    "import json, sys",
    "from zipfile import ZipFile",
    "with ZipFile(BytesIO(b64decode(sys.stdin.buffer.read(), validate=True))) as archive:",
    "    assert archive.testzip() is None",
    "    print(json.dumps({name: sha256(archive.read(name)).hexdigest() for name in archive.namelist() if name.endswith('.svg')}))",
  ].join("\n");
  const result = spawnSync(python, ["-I", "-c", extract], { input: docx.toString("base64"), encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), svgParts);
}

const traffic = await withInstance(python, ({ withServer, env }) => withServer(async origin => {
  const call = request.bind(null, origin);
  const project = await call("/projects", 201, "POST", { name: "Synthetic layout geometry" });
  const base = "/projects/" + project.id;
  const diagram = (kind, version) => base + "/processes/" + kind + "/revisions/" + version + "/diagram.svg";
  const createProcess = (kind, version, label) => call(base + "/processes/" + kind + "/revisions", 201, "POST", {
    revision: version,
    title: label,
    nodes: [{ id: "receive", label }, { id: "review", label: "Review inventory" }],
    edges: [{ source: "receive", target: "review", label }],
  });
  const proposals = base + "/solutions/proposals";
  const approve = async (asIs, toBe) => {
    const draft = await call(proposals, 201, "POST", {
      title: "Receiving pilot",
      as_is_revision: asIs,
      to_be_revision: toBe,
      scope: "Receiving", exclusions: "Payroll", risks: "Delayed approval", assumptions: "Synthetic store",
      dependencies: "Terminal setup", roadmap: "Pilot", acceptance_criteria: "Record and review counts",
      options: [{ title: "Counts", description: "Compare counts", selected: true, capabilities: [], requirements: [], evidence_ids: [] }],
    });
    return call(proposals + "/" + draft.id + "/approve", 201, "POST", { reviewer: "QA", rationale: "Reviewed the receiving steps" });
  };
  const savedToBe = await createProcess("TO_BE", 0, "确认已入库");
  return withBrowser(edge, origin, env, async page => {
    await page.goto(origin);
    let historical;
    let previousVersion = 0;
    for (const [name, value] of labels) {
      const saved = await createProcess("AS_IS", previousVersion, value);
      previousVersion = saved.revision;
      assert.equal(saved.title, value);
      assert.equal(saved.nodes[0].label, value);
      assert.equal(saved.edges[0].label, value);
      const route = diagram("AS_IS", saved.revision);
      const response = await page.goto(origin + "/api/v1" + route);
      assert.equal(response.status(), 200);
      const bytes = await response.body();
      assert.equal(sha256(bytes), saved.diagram_sha256);
      const bounds = await textBounds(page);
      verifyBounds(bounds, 1);
      verifyLabel(bounds[0], value);
      if (name === "English") {
        const approved = await approve(saved.revision, savedToBe.revision);
        const file = proposals + "/" + approved.id + "/files/AS_IS_SVG";
        historical = { route, file, sha256: saved.diagram_sha256 };
        assert.equal(sha256(await getArtifact(origin, file)), historical.sha256);
      }
      if (name === "WW90" || name === "Max100") await images.capture(page, "ui-02-" + name + ".png");
      pass(name + " is complete and within its SVG viewBox or step card", { value, bounds, svgSha256: saved.diagram_sha256 });
    }

    const latest = await approve(previousVersion, savedToBe.revision);
    const currentFiles = proposals + "/" + latest.id + "/files/";
    const html = await page.goto(origin + "/api/v1" + currentFiles + "HTML");
    assert.equal(html.status(), 200);
    const embeddedBounds = await textBounds(page);
    verifyBounds(embeddedBounds, 2);
    verifyLabel(embeddedBounds[0], labels.at(-1)[1]);
    const latestSvg = await getArtifact(origin, diagram("AS_IS", previousVersion));
    assert.deepEqual(await getArtifact(origin, currentFiles + "AS_IS_SVG"), latestSvg);
    verifyWordDiagrams(await getArtifact(origin, currentFiles + "DOCX"), {
      ["word/media/as-is-v" + previousVersion + ".svg"]: sha256(latestSvg),
      "word/media/to-be-v1.svg": savedToBe.diagram_sha256,
    });
    assert.equal(sha256(await getArtifact(origin, historical.route)), historical.sha256);
    assert.equal(sha256(await getArtifact(origin, historical.file)), historical.sha256);
    pass("HTML and DOCX embed the new diagrams and historical approved SVG bytes remain exact",
      { embeddedBounds, latestSvgSha256: sha256(latestSvg), historicalSvgSha256: historical.sha256 });
  });
}));

await save({ ...traffic, screenshots: images.hashes });
