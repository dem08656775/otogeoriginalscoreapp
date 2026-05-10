const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT) || 4173;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const server = http.createServer((request, response) => {
  const urlPath = request.url === "/" ? "/index.html" : request.url.split("?")[0];
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(root, safePath);

  if (!filePath.startsWith(root)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (urlPath !== "/index.html") {
        fs.readFile(path.join(root, "index.html"), (fallbackError, fallback) => {
          if (fallbackError) {
            response.writeHead(404);
            response.end("Not Found");
            return;
          }
          response.writeHead(200, { "Content-Type": mimeTypes[".html"] });
          response.end(fallback);
        });
        return;
      }

      response.writeHead(404);
      response.end("Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const shouldBypassCache = [".html", ".js", ".css", ".webmanifest"].includes(ext) || filePath.endsWith("sw.js");
    response.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": shouldBypassCache ? "no-cache, no-store, must-revalidate" : "public, max-age=3600",
    });
    response.end(content);
  });
});

server.listen(port, () => {
  console.log(`Beat Ledger is available at http://localhost:${port}`);
});
