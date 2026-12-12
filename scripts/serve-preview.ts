import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("src/mobile/dist");
http
  .createServer(async (req, res) => {
    try {
      const requested = decodeURIComponent(
        new URL(req.url ?? "/", "http://localhost").pathname,
      );
      const file = path.resolve(
        root,
        "." + (requested === "/" ? "/index.html" : requested),
      );
      if (!file.startsWith(root + path.sep)) {
        res.writeHead(403).end();
        return;
      }
      const content = await readFile(file);
      res.setHeader(
        "Content-Type",
        file.endsWith(".js")
          ? "application/javascript"
          : file.endsWith(".html")
            ? "text/html"
            : file.endsWith(".png")
              ? "image/png"
              : "application/octet-stream",
      );
      res.end(content);
    } catch {
      res.writeHead(404).end("Not found");
    }
  })
  .listen(8081, "127.0.0.1", () =>
    console.log("SafeEat static browser preview at http://localhost:8081"),
  );
