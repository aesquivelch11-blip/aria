import { access, constants, open } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function fail(code, label, remediation) {
  console.error(`WINDOWS ENV FAIL [${label}]: ${remediation}`);
  process.exit(code);
}

export function classifyWindowsFailure(message) {
  if (/Access is denied|os error 5|sharing violation/i.test(message)) {
    return {
      code: 2,
      remediation:
        "Stop Aria.exe in Task Manager, then rerun npm run tauri build.",
    };
  }
  if (/WebView2|webview/i.test(message)) {
    return {
      code: 3,
      remediation:
        "Install Microsoft Edge WebView2 Runtime, then rerun npm run tauri build.",
    };
  }
  if (/clippy|rustfmt|component/i.test(message)) {
    return {
      code: 4,
      remediation:
        "Run rustup component add clippy rustfmt, then rerun npm run verify.",
    };
  }
  return {
    code: 4,
    remediation:
      "Resolve the missing tool or component, then rerun npm run verify.",
  };
}

async function canOpenExclusive(path) {
  try {
    const handle = await open(path, "r+");
    await handle.close();
    return { ok: true };
  } catch (error) {
    if (error.code === "ENOENT") return { ok: true, notBuilt: true };
    return { ok: false, error };
  }
}

async function hasWebView2Runtime() {
  if (process.platform !== "win32") return true;
  try {
    await access(
      "C:\\Program Files (x86)\\Microsoft\\EdgeWebView\\Application",
      constants.F_OK,
    );
    return true;
  } catch {
    return false;
  }
}

async function commandExists(name) {
  try {
    await execFileAsync(
      process.platform === "win32" ? "where" : "which",
      [name],
      { shell: process.platform === "win32" },
    );
    return true;
  } catch {
    return false;
  }
}

export async function verifyWindowsEnvironment() {
  if (process.platform !== "win32") {
    console.log(
      "WINDOWS ENV SKIPPED: package verification runs on windows-latest.",
    );
    return { skipped: true };
  }

  const locked = await canOpenExclusive("src-tauri/target/debug/aria.exe");
  if (!locked.ok) {
    fail(
      2,
      "ARIA_EXE_LOCKED",
      "Stop Aria.exe in Task Manager, then rerun npm run tauri build.",
    );
  }

  if (!(await hasWebView2Runtime())) {
    fail(
      3,
      "WEBVIEW2_MISSING",
      "Install Microsoft Edge WebView2 Runtime, then rerun npm run tauri build.",
    );
  }

  if (
    !(await commandExists("cargo-clippy")) ||
    !(await commandExists("rustfmt"))
  ) {
    fail(
      4,
      "RUST_COMPONENT_MISSING",
      "Run rustup component add clippy rustfmt, then rerun npm run verify.",
    );
  }

  console.log(
    "WINDOWS ENV READY: aria.exe free, WebView2 present, Rust components installed.",
  );
  return { ready: true };
}

verifyWindowsEnvironment().catch((error) => {
  console.error(`WINDOWS ENV ERROR: ${error.message}`);
  process.exit(4);
});
