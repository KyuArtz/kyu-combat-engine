"use strict";

// Deprecated browser-server launcher. The implementation and static assets
// live under adapters/browser/. Keep this forwarding process signal-aware so
// terminating a legacy launcher also terminates the real server process.
const { spawn } = require("node:child_process");
const path = require("node:path");
const target = path.resolve(__dirname, "../../adapters/browser/server.js");

if (require.main === module) {
  const child = spawn(process.execPath, [target, ...process.argv.slice(2)], { stdio: "inherit" });
  let forwardingSignal = false;

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      forwardingSignal = true;
      if (child.exitCode === null && child.signalCode === null) child.kill(signal);
    });
  }

  child.on("error", (error) => {
    process.stderr.write(`Unable to start browser adapter: ${error.message}\n`);
    process.exitCode = 1;
  });
  child.once("exit", (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
    // The parent received the signal and forwarded it; setting exitCode lets
    // the wrapper exit naturally after the child has shut down.
    if (forwardingSignal && process.exitCode === 0) process.exitCode = 1;
  });
} else {
  module.exports = require(target);
}
