// Serves the live site on localhost, downloading each file once, so recording never hammers it.
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";

const cache = new Map();
const download = async (path, tries = 5) => {
  try {
    const response = await fetch(`https://portfolio.dheerajbuilds.com${path}`, { headers: { accept: "image/webp,*/*" }, signal: AbortSignal.timeout(8000) });
    if (response.status === 429 || response.status >= 500) throw new Error(`${response.status} for ${path}`);
    return { status: response.status, type: response.headers.get("content-type") ?? "", body: Buffer.from(await response.arrayBuffer()) };
  } catch (error) {
    if (!tries) throw error;
    await wait(300);
    return download(path, tries - 1);
  }
};

createServer(async ({ url }, response) => {
  if (!cache.has(url)) cache.set(url, download(url));
  try {
    const { status, type, body } = await cache.get(url);
    response.writeHead(status, { "content-type": type }).end(body);
  } catch {
    cache.delete(url);
    response.writeHead(502).end();
  }
}).listen(4322);
