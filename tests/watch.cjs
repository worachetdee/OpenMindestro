// Loaded only on the test server. Record attempts before the OS rejects them.
const net = require("node:net");
const dns = require("node:dns");
const blocked = () => {
  process.stderr.write("OUTBOUND socket or DNS attempt\n");
  throw Error("The web server must not initiate connections");
};
net.Socket.prototype.connect = blocked;
for (const target of [dns, dns.promises])
  for (const name of Object.keys(target)) {
    if (!/^(?:lookup|resolve|reverse)/.test(name)) continue;
    const original = target[name];
    target[name] = function (host, ...args) {
      if (name === "lookup" && host === "127.0.0.1") return original.call(this, host, ...args);
      return blocked();
    };
  }
require("node:dgram").createSocket = blocked;
const http = require("node:http");
const original = http.Server.prototype.emit;
http.Server.prototype.emit = function (type, ...args) {
  if (type === "request") {
    const r = args[0];
    const deliberate =
      r.method === "POST" &&
      (r.url === "/api/health" || r.url === "/local-ai/starter.gguf") &&
      r.headers["x-test"] === "method" &&
      r.headers["content-length"] === "0";
    const fixture =
      process.argv[1]?.endsWith("/tests/provider-server.cjs") &&
      r.url === "/api/ai" &&
      r.method === "POST";
    if (
      !fixture &&
      ((r.method !== "GET" && r.method !== "HEAD" && !deliberate) ||
        Number(r.headers["content-length"]) > 0 ||
        r.headers["transfer-encoding"] ||
        /quartz|foreign-sentinel|sketchclub|footbridge|renew.permit|green.umbrella|sunrise.drawing|ferry.plan|island.leaves|send.invoice|lantern.workshop|fictional.test|garden.desk|rice.%E2/i.test(
          r.url + JSON.stringify(r.headers),
        ))
    )
      process.stderr.write("Unexpected data sent to server\n");
  }
  return original.call(this, type, ...args);
};
