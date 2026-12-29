// A small filter between the browser and the internet. The browser sends every
// request through it: the page, each redirect, and all images and scripts.
// Only public addresses get through, so a page cannot make the browser open
// something on your own network.

import { createServer, request as httpRequest } from "node:http";
import { connect, type AddressInfo, type Socket } from "node:net";
import type { Duplex } from "node:stream";
import { LinkError, checkAddresses, parseLink, pinTo, type Lookup } from "./url.ts";

export interface SafeProxy {
  /** The address to give to the browser. */
  server: string;
  /** Hostnames that were refused, and why. */
  refused: Map<string, string>;
  close(): void;
}

export async function startSafeProxy(lookup?: Lookup): Promise<SafeProxy> {
  const refused = new Map<string, string>();
  const checked = new Map<string, Promise<string[]>>();
  const sockets = new Set<Duplex>();

  /** Each hostname is looked up once, so its address cannot change halfway. */
  async function check(link: string): Promise<{ url: URL; addresses: string[] }> {
    const url = parseLink(link);
    let addresses = checked.get(url.hostname);
    if (!addresses) checked.set(url.hostname, (addresses = checkAddresses(url, lookup)));
    try {
      return { url, addresses: await addresses };
    } catch (error) {
      if (error instanceof LinkError) refused.set(url.hostname, error.message);
      throw error;
    }
  }

  const track = <T extends Duplex>(socket: T): T => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    return socket;
  };

  // http:// pages: the browser asks us for the whole link.
  const server = createServer(async (request, response) => {
    try {
      const { url, addresses } = await check(request.url ?? "");
      const { "proxy-connection": _, ...headers } = request.headers;
      const upstream = httpRequest(url, { method: request.method, headers, lookup: pinTo(addresses) });
      upstream.on("response", (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
        answer.on("error", () => response.destroy());
      });
      upstream.on("error", () => (response.headersSent ? response.destroy() : response.writeHead(502).end()));
      response.on("close", () => upstream.destroy());
      request.pipe(upstream);
    } catch {
      response.writeHead(403).end();
    }
  });

  // https:// pages: the browser asks for a connection to a host, then encrypts it.
  server.on("connect", async (request, client: Duplex, head: Buffer) => {
    track(client).on("error", () => client.destroy());
    try {
      const { url, addresses } = await check(`https://${request.url}`);
      const host = url.hostname.replace(/^\[|\]$/g, "");
      const upstream: Socket = track(connect({ host, port: Number(url.port) || 443, lookup: pinTo(addresses) }));
      upstream.on("connect", () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        upstream.pipe(client).pipe(upstream);
      });
      upstream.on("error", () => client.destroy());
      upstream.on("close", () => client.destroy());
      client.on("close", () => upstream.destroy());
    } catch {
      client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    server: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    refused,
    close() {
      server.close();
      server.closeAllConnections();
      for (const socket of sockets) socket.destroy();
    },
  };
}
