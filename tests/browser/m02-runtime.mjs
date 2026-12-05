import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../../", import.meta.url));

export function runtimeEnvironment(scratch) {
  const inherited = ["SystemRoot", "WINDIR", "PATH", "PATHEXT", "SystemDrive", "ProgramFiles",
    "ProgramFiles(x86)", "ProgramData", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "NUMBER_OF_PROCESSORS"];
  const env = Object.fromEntries(inherited.flatMap(key =>
    process.env[key] === undefined ? [] : [[key, process.env[key]]],
  ));
  return { ...env, TEMP: scratch, TMP: scratch, PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1" };
}

async function allocatePort() {
  const socket = net.createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  socket.close();
  await once(socket, "close");
  return port;
}

export async function withInstance(python, run, { webDirectory } = {}) {
  const scratch = await mkdtemp(path.join(os.tmpdir(), "retail-m02-"));
  const env = runtimeEnvironment(scratch);
  const dataDir = path.join(scratch, "instance");

  async function withServer(operation, environment = {}) {
    const port = await allocatePort();
    const origin = `http://127.0.0.1:${port}`;
    const args = ["-m", "apps.api", "serve", "--data-dir", dataDir, "--port", String(port)];
    if (webDirectory) args.push("--web-dir", path.resolve(webDirectory));
    const server = spawn(path.resolve(python), args, {
      cwd: root,
      env: { ...env, ...environment },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const stopped = new Promise(resolve => server.once("close", resolve));
    let output = "";
    for (const stream of [server.stdout, server.stderr]) {
      stream.setEncoding("utf8");
      stream.on("data", chunk => { output = (output + chunk).slice(-6000); });
    }
    try {
      await once(server, "spawn");
      for (let attempt = 0; attempt < 120 && server.exitCode === null; attempt++) {
        const response = await fetch(origin + "/api/v1/health", { signal: AbortSignal.timeout(750) })
          .catch(() => null);
        if (response?.ok && (await response.json()).status === "ok") {
          return await operation(origin, server.pid);
        }
        await delay(100);
      }
      assert.fail(`FastAPI health check did not pass.\n${output.replaceAll(scratch, "<scratch>")}`);
    } finally {
      if (server.exitCode === null && server.signalCode === null) server.kill();
      await stopped;
    }
  }

  try {
    return await run({ withServer, env });
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 4 });
  }
}

export async function request(origin, route, expected, method = "GET", body) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    headers.Origin = origin;
  }
  const response = await fetch(origin + "/api/v1" + route, {
    method,
    headers,
    signal: AbortSignal.timeout(8000),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(data)}`);
  if (expected >= 400) {
    assert.equal(typeof data.error.code, "string");
    assert.equal(typeof data.error.message, "string");
  }
  return data;
}
