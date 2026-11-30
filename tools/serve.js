// Local preview server: wraps the page in the same skeleton the Artifact publish adds.
// Usage: node tools/serve.js [path/to/page.html]   then open http://localhost:8765
const http = require("http");
const fs = require("fs");
const path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "snowline-relay.html");
const head = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>';
http.createServer((req, res) => {
  if (req.url !== "/" && !req.url.startsWith("/?")) { res.writeHead(404); res.end(); return; }
  const body = fs.readFileSync(file, "utf8");
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(head + body + "</body></html>");
}).listen(8765, () => console.log("Snowline Relay preview on http://localhost:8765"));
