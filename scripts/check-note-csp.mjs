import { readFile } from "node:fs/promises";
const config = JSON.parse(await readFile("src-tauri/tauri.conf.json", "utf8"));
const csp = config.app.security.csp;
if (!csp.includes("script-src 'self'"))
  throw new Error("CSP must restrict scripts to self");
if (csp.includes("'unsafe-eval'"))
  throw new Error("CSP must not allow unsafe-eval");
if (!csp.includes("connect-src 'self' ipc:"))
  throw new Error("CSP must retain IPC connectivity");
