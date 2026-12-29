import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { LinkError, askServer, checkAddresses, findSafeUrl, isPublicAddress, parseLink } from "../scripts/url.ts";

const PUBLIC = "93.184.215.14";
const publicLookup = async () => [PUBLIC];
const noRedirect = async () => null;

/** Pretends to be the internet: each link redirects to the next one in the table. */
const redirects = (table: Record<string, string>) => async (url: URL) => table[url.href] ?? null;

test("adds https:// when it is missing", () => {
  assert.equal(parseLink("example.com").href, "https://example.com/");
  assert.equal(parseLink("  example.com/menu?a=1 ").href, "https://example.com/menu?a=1");
  assert.equal(parseLink("example.com:8080/x").href, "https://example.com:8080/x");
  assert.equal(parseLink("http://example.com").href, "http://example.com/");
  assert.equal(parseLink("HTTPS://Example.com").href, "https://example.com/");
});

test("refuses links that are not http or https", () => {
  for (const link of [
    "file:///etc/passwd",
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,hello",
    "ftp://example.com",
    "view-source:https://example.com",
    "",
    "   ",
    "https://",
    "not a link",
  ]) {
    assert.throws(() => parseLink(link), LinkError, link);
  }
});

test("refuses hostnames that would be unsafe as a folder name", () => {
  for (const link of ["$(whoami).example.com", "`id`.example.com", "a&b.example.com", "https://../x", "https://-rf.example"]) {
    assert.throws(() => parseLink(link), LinkError, link);
  }
  assert.equal(parseLink("münchen.de").hostname, "xn--mnchen-3ya.de");
});

test("refuses links with a username or password, and does not repeat the password", () => {
  for (const link of [
    "https://user:hunter2@example.com",
    "https://user@example.com",
    "https://:hunter2@example.com",
    "user:hunter2@example.com",
    "https://example.com:hunter2@127.0.0.1/",
  ]) {
    assert.throws(
      () => parseLink(link),
      (error) => error instanceof LinkError && !error.message.includes("hunter2"),
      link,
    );
  }
});

test("refuses localhost", () => {
  for (const link of ["localhost", "localhost:3000", "http://LOCALHOST", "http://localhost./", "app.localhost"]) {
    assert.throws(() => parseLink(link), /localhost/, link);
  }
});

test("refuses private addresses, however they are written", async () => {
  for (const link of [
    "http://127.0.0.1",
    "http://127.1",
    "http://2130706433",
    "http://0x7f000001",
    "http://0177.0.0.1",
    "http://0.0.0.0",
    "http://10.0.0.5",
    "http://172.16.0.1",
    "http://172.31.255.255",
    "http://192.168.1.1",
    "http://100.64.0.1",
    "http://169.254.169.254/latest/meta-data/",
    "http://255.255.255.255",
    "http://[::1]",
    "http://[::]",
    "http://[::ffff:127.0.0.1]",
    "http://[::ffff:7f00:1]",
    "http://[64:ff9b::7f00:1]",
    "http://[2002:7f00:1::]",
    "http://[fd00::1]",
    "http://[fe80::1]",
  ]) {
    await assert.rejects(checkAddresses(parseLink(link), publicLookup), /private network/, link);
  }
});

test("allows public addresses, including those right next to private ranges", () => {
  for (const address of [
    PUBLIC,
    "9.255.255.255",
    "11.0.0.0",
    "172.15.255.255",
    "172.32.0.0",
    "192.167.255.255",
    "100.63.255.255",
    "100.128.0.0",
    "2606:4700::1111",
  ]) {
    assert.equal(isPublicAddress(address), true, address);
  }
  assert.equal(isPublicAddress("fe80::1%en0"), false);
  assert.equal(isPublicAddress("not an address"), false);
});

test("refuses a normal name that points to a private address", async () => {
  const url = parseLink("https://sneaky.example");
  await assert.rejects(checkAddresses(url, async () => ["192.168.0.10"]), /private network/);
  await assert.rejects(checkAddresses(url, async () => [PUBLIC, "127.0.0.1"]), /private network/);
  await assert.rejects(checkAddresses(url, async () => []), /Could not find/);
  await assert.rejects(
    checkAddresses(url, async () => {
      throw new Error("ENOTFOUND");
    }),
    /Could not find/,
  );
});

test("follows safe redirects to the final link", async () => {
  const web = redirects({
    "http://example.com/": "https://example.com/",
    "https://example.com/": "/home",
  });
  assert.equal((await findSafeUrl("http://example.com", publicLookup, web)).href, "https://example.com/home");
  assert.equal((await findSafeUrl("example.com", publicLookup, noRedirect)).href, "https://example.com/");
});

test("refuses a public link that redirects somewhere unsafe", async () => {
  const lookup = async (host: string) => [host === "inside.example" ? "10.0.0.1" : PUBLIC];
  for (const target of [
    "http://127.0.0.1/admin",
    "//127.0.0.1/admin",
    "http://localhost:3000/",
    "http://169.254.169.254/",
    "http://inside.example/",
    "file:///etc/passwd",
    "https://user:hunter2@example.com/",
    "http://[broken",
  ]) {
    const web = redirects({ "https://a.example/": "https://b.example/", "https://b.example/": target });
    await assert.rejects(findSafeUrl("a.example", lookup, web), LinkError, target);
  }
});

test("stops when a page redirects forever", async () => {
  const web = redirects({ "https://loop.example/": "https://loop.example/" });
  await assert.rejects(findSafeUrl("loop.example", publicLookup, web), /more than 10 times/);
});

test("a real request reads redirects and connects only to the checked address", async (t) => {
  const server = createServer((request, response) => {
    if (request.url === "/old") response.writeHead(302, { location: "http://127.0.0.1/secret" });
    response.end("hello");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  // "site.invalid" never exists in real DNS, so an answer proves our address was used.
  const site = `http://site.invalid:${port}`;
  assert.equal(await askServer(new URL(`${site}/old`), ["127.0.0.1"]), "http://127.0.0.1/secret");
  assert.equal(await askServer(new URL(`${site}/`), ["127.0.0.1"]), null);

  // The whole path: the first page counts as public here, its redirect target does not.
  const firstPageOnly = (url: URL) => askServer(url, ["127.0.0.1"]);
  await assert.rejects(findSafeUrl(`${site}/old`, publicLookup, firstPageOnly), /private network/);

  server.close();
  server.closeAllConnections();
  await assert.rejects(askServer(new URL(`${site}/`), ["127.0.0.1"]), /Could not open/);
});
