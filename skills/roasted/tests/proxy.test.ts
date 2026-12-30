import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { startSafeProxy } from "../scripts/proxy.ts";

/** A server on this computer that must never be reached. */
async function privateServer(t: TestContext) {
  let visits = 0;
  const server = createServer((_request, response) => {
    visits++;
    response.end("secret");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return { port: (server.address() as AddressInfo).port, visits: () => visits };
}

test("the browser cannot reach private addresses through the filter", async (t) => {
  const secret = await privateServer(t);
  let lookups = 0;
  const proxy = await startSafeProxy(async () => {
    lookups++;
    return ["127.0.0.1"];
  });
  t.after(() => proxy.close());
  const port = Number(new URL(proxy.server).port);

  const http = (link: string) =>
    new Promise<number>((resolve, reject) => {
      request({ host: "127.0.0.1", port, path: link }, (response) => resolve(response.resume().statusCode!))
        .on("error", reject)
        .end();
    });
  const https = (host: string) =>
    new Promise<string>((resolve, reject) => {
      const socket = connect(port, "127.0.0.1", () => socket.write(`CONNECT ${host} HTTP/1.1\r\nHost: ${host}\r\n\r\n`));
      socket.once("data", (data) => resolve(data.toString().split("\r\n")[0]!)).on("error", reject);
    });

  for (const host of [`127.0.0.1:${secret.port}`, `localhost:${secret.port}`, `sneaky.example:${secret.port}`]) {
    assert.equal(await http(`http://${host}/`), 403, host);
    assert.match(await https(host), /403/, host);
  }
  assert.equal(await http("file:///etc/passwd"), 403);
  assert.equal(secret.visits(), 0);
  assert.match(proxy.refused.get("sneaky.example")!, /private network/);
  // The answer for a name is kept, so it cannot change between two requests.
  assert.equal(lookups, 1);
});
