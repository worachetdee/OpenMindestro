// stdin belongs to the Mac launcher's pipe. EOF also covers an unexpected launcher exit.
// Do not keep the event loop alive if the server fails to bind its port.
process.stdin.on("end", () => process.exit(0));
process.stdin.resume().unref?.();
// Only the Mac launcher opts into a new origin when the preferred one is busy.
require("./server.cjs")({
  preferredPort: process.argv[2] === undefined ? undefined : Number(process.argv[2]),
  allowFallback: true,
});
