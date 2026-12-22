import http from "node:http";
import { readFile } from "node:fs/promises";

const files = new Map([
  ["/", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]],
  ["/styles.css", ["styles.css", "text/css"]],
  ["/icon.png", ["icon.png", "image/png"]],
  ["/src/app.js", ["src/app.js", "text/javascript"]],
  ["/src/import.js", ["src/import.js", "text/javascript"]],
  ["/src/rules.js", ["src/rules.js", "text/javascript"]],
  ["/src/db.js", ["src/db.js", "text/javascript"]]
]);

http.createServer(async (request, response) => {
  const entry = files.get(request.url?.split("?")[0]);
  if (!entry) {
    response.writeHead(404).end("Not found");
    return;
  }
  try {
    const content = await readFile(new URL(entry[0], import.meta.url));
    const mime = entry[1].startsWith("text/") ? entry[1] + "; charset=utf-8" : entry[1];
    response.writeHead(200, { "Content-Type": mime, "X-Content-Type-Options": "nosniff" }).end(content);
  } catch {
    response.writeHead(500).end("Unable to load application");
  }
}).listen(8080, "127.0.0.1", () => {
  console.log("Pennivaro is available at http://127.0.0.1:8080");
});
