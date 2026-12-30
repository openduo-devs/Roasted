// Decides if a link is safe to open. Only public http and https pages are.

import { lookup as dnsLookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, isIPv4, type LookupFunction } from "node:net";

const MAX_REDIRECTS = 10;
const TIMEOUT_MS = 45_000;
const REDIRECT_CODES = [301, 302, 303, 307, 308];

/** The link is not safe, or it could not be opened. The message is for the user. */
export class LinkError extends Error {}

/** Finds the IP addresses of a hostname. Tests pass their own version. */
export type Lookup = (hostname: string) => Promise<string[]>;

/** Asks one link where it redirects to. `null` means it does not redirect. */
export type ReadRedirect = (url: URL, addresses: string[]) => Promise<string | null>;

// Ranges that are not public websites, from the IANA special-purpose registries:
// https://www.iana.org/assignments/iana-ipv4-special-registry
// https://www.iana.org/assignments/iana-ipv6-special-registry
const blockedV4 = new BlockList();
for (const [start, bits] of [
  ["0.0.0.0", 8], // this network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // shared by internet providers
  ["127.0.0.0", 8], // this computer
  ["169.254.0.0", 16], // link-local, includes cloud metadata servers
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // old IPv6 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // speed testing
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved and broadcast
] as const) {
  blockedV4.addSubnet(start, bits, "ipv4");
}

// All public IPv6 websites are inside 2000::/3, so everything outside it is refused.
// That covers ::1, private and link-local ranges, and IPv4 addresses written as IPv6.
// ponytail: this also refuses 64:ff9b::/96 (NAT64), used by some IPv6-only networks.
// If real users hit it, check the IPv4 address in the last 32 bits instead.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new BlockList();
for (const [start, bits] of [
  ["2001::", 23], // protocol assignments, includes Teredo tunnels
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4 tunnels, which can hide a private IPv4 address
  ["3fff::", 20], // documentation
] as const) {
  blockedV6.addSubnet(start, bits, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 0) return false;
  if (isIPv4(address)) return !blockedV4.check(address, "ipv4");
  return publicV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6");
}

/** Checks what can be checked from the text alone, and adds https:// if needed. */
export function parseLink(input: string): URL {
  const text = input.trim();
  if (text === "") throw new LinkError("Please give a link to review.");

  // "example.com:8080" looks like it has a scheme, but the part after ":" is a port.
  const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(text);
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `https://${text}`);
  } catch {
    throw new LinkError("That is not a valid link.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new LinkError("Only http and https links can be reviewed.");
  }
  // Do not repeat the link in this message, because it holds a password.
  if (url.username !== "" || url.password !== "") {
    throw new LinkError("The link has a username or password in it. Remove it and try again.");
  }
  if (/(^|\.)localhost\.?$/.test(url.hostname)) {
    throw new LinkError("Links to this computer (localhost) cannot be reviewed.");
  }
  // Later steps name a folder after the hostname, so allow only plain characters.
  // Names in other alphabets are already turned into "xn--..." here.
  if (!url.hostname.startsWith("[") && !/^[a-z0-9_][a-z0-9._-]*$/.test(url.hostname)) {
    throw new LinkError("That is not a valid website name.");
  }
  return url;
}

/** Refuses the link if any of its addresses is private. Returns the safe addresses. */
export async function checkAddresses(url: URL, lookup: Lookup = systemLookup): Promise<string[]> {
  // new URL() already turned forms like 127.1 and 0x7f000001 into 127.0.0.1.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = isIP(host) === 0 ? await lookup(host) : [host];
  } catch {
    throw new LinkError(`Could not find a website at ${host}.`);
  }
  if (addresses.length === 0) throw new LinkError(`Could not find a website at ${host}.`);
  if (!addresses.every(isPublicAddress)) {
    throw new LinkError(`${host} is on a private network, so it cannot be reviewed.`);
  }
  return addresses;
}

/**
 * Checks a link and every redirect after it. Returns the final link.
 * Redirects made by the page's own code are not seen here. proxy.ts checks those.
 */
export async function findSafeUrl(
  input: string,
  lookup: Lookup = systemLookup,
  readRedirect: ReadRedirect = askServer,
): Promise<URL> {
  let url = parseLink(input);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const addresses = await checkAddresses(url, lookup);
    const next = await readRedirect(url, addresses);
    if (next === null) return url;
    if (!URL.canParse(next, url)) throw new LinkError("The page redirects to a broken link.");
    url = parseLink(new URL(next, url).href);
  }
  throw new LinkError(`The page redirects more than ${MAX_REDIRECTS} times.`);
}

async function systemLookup(hostname: string): Promise<string[]> {
  return (await dnsLookup(hostname, { all: true })).map((result) => result.address);
}

/**
 * Makes a connection use only the addresses we checked. A second DNS lookup
 * could give a different, private answer.
 */
export function pinTo(addresses: string[]): LookupFunction {
  const found = addresses.map((address) => ({ address, family: isIP(address) }));
  return (_hostname, options, callback) => {
    if (options.all) callback(null, found);
    else callback(null, found[0]!.address, found[0]!.family);
  };
}

/** Reads only the status and headers. It never downloads the page. */
export function askServer(url: URL, addresses: string[]): Promise<string | null> {
  const send = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const request = send(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; Roasted)" },
      lookup: pinTo(addresses),
    });
    request.on("response", (response) => {
      response.destroy();
      const isRedirect = REDIRECT_CODES.includes(response.statusCode ?? 0);
      resolve(isRedirect ? (response.headers.location ?? null) : null);
    });
    request.on("error", () => reject(new LinkError(`Could not open ${url.hostname}.`)));
    request.end();
  });
}
