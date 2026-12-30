import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { chromium, type Browser, type Page } from "playwright";
import {
  cookieBannerPercent,
  measureMobile,
  measureSeo,
  middle,
  percent,
  readRobots,
  robotsAllow,
  scrollPictures,
  saysNoindex,
  toAccessibility,
  whyStop,
  type FirstLook,
} from "../scripts/collect.ts";

// ---------- Without a browser ----------

test("robots.txt: picks the right group and the longest rule", () => {
  assert.equal(robotsAllow("", "/"), true);
  assert.equal(robotsAllow("User-agent: *\nDisallow: /", "/"), false);
  assert.equal(robotsAllow("User-agent: *\nDisallow:", "/"), true);
  assert.equal(robotsAllow("User-agent: *\nDisallow: /admin", "/"), true);
  assert.equal(robotsAllow("User-agent: *\nDisallow: /admin # private", "/admin/users"), false);
  assert.equal(robotsAllow("User-agent: *\nDisallow: /shop\nAllow: /shop/cakes", "/shop/cakes"), true);
  assert.equal(robotsAllow("User-agent: OtherBot\nDisallow: /", "/"), true);
  assert.equal(robotsAllow("User-agent: OtherBot\nUser-agent: *\nDisallow: /", "/"), false);
  assert.equal(robotsAllow("User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nAllow: /", "/"), true);
  assert.equal(robotsAllow("User-agent: *\nSitemap: https://example.com/map.xml\nDisallow: /", "/"), false);
});

test("robots.txt: understands * and $", () => {
  const blocked = (pattern: string, path: string) => !robotsAllow(`User-agent: *\nDisallow: ${pattern}`, path);
  assert.equal(blocked("/*.pdf$", "/files/menu.pdf"), true);
  assert.equal(blocked("/*.pdf$", "/files/menu.pdf?x=1"), false);
  assert.equal(blocked("/*?sort=", "/cakes?sort=price"), true);
  assert.equal(blocked("/$", "/"), true);
  assert.equal(blocked("/$", "/about"), false);
  assert.equal(blocked("/a*a$", "/a"), false);
  // A nasty pattern must not freeze the script.
  assert.equal(blocked(`/${"*a".repeat(5000)}b`, `/${"a".repeat(4000)}`), false);
});

test("noindex: finds it, and is not fooled by similar rules", () => {
  for (const value of ["noindex", "NOINDEX, nofollow", "none", "googlebot: noindex", "nofollow,noindex"]) {
    assert.equal(saysNoindex(value), true, value);
  }
  for (const value of [null, undefined, "", "index, follow", "max-image-preview:none", "otherbot: noindex"]) {
    assert.equal(saysNoindex(value), false, String(value));
  }
});

test("stops at errors, logins, bot checks and files", () => {
  const good: FirstLook = {
    status: 200,
    contentType: "text/html; charset=utf-8",
    title: "Bakery",
    textLength: 3000,
    hasPasswordField: false,
    hasBotCheck: false,
  };
  assert.equal(whyStop(good), null);
  assert.equal(whyStop({ ...good, hasPasswordField: true }), null);
  assert.match(whyStop({ ...good, hasPasswordField: true, textLength: 200 })!, /login/);
  assert.match(whyStop({ ...good, status: 401 })!, /login/);
  assert.match(whyStop({ ...good, status: 404 })!, /error 404/);
  assert.match(whyStop({ ...good, status: 403, title: "Just a moment..." })!, /bot check/);
  assert.match(whyStop({ ...good, hasBotCheck: true })!, /bot check/);
  assert.match(whyStop({ ...good, contentType: "application/pdf" })!, /is a file/);
});

test("the middle run is chosen by score", () => {
  assert.equal(middle([{ score: 61 }, { score: 58 }, { score: 64 }]).score, 61);
  assert.equal(middle([{ score: 100 }, { score: 9 }, { score: 20 }]).score, 20);
});

test("a tiny amount of small text is never rounded down to none", () => {
  assert.equal(percent(0, 1000), 0);
  assert.equal(percent(1, 100_000), 0.1);
  assert.equal(percent(1, 3), 33.3);
});

test("axe results become facts, and unclear ones become not checked", () => {
  const node = { target: ["#a", ["b", "c"]], any: [{ message: "Text sits over an image" }], all: [], none: [] };
  const rule = (id: string, impact: string | null) => ({ id, impact, help: `${id} help`, nodes: [node, node, node, node] });
  const facts = toAccessibility({
    violations: [rule("image-alt", "critical"), rule("odd", null)],
    incomplete: [rule("color-contrast", "serious")],
  } as never);
  assert.deepEqual(facts.failedRules, [
    { id: "image-alt", impact: "critical", help: "image-alt help", count: 4, examples: ["#a b c", "#a b c", "#a b c"] },
  ]);
  assert.deepEqual(facts.notChecked, [
    { id: "color-contrast", reason: "Text sits over an image", count: 4 },
    { id: "odd", reason: "axe did not say how serious it is.", count: 4 },
  ]);
});

// ---------- In a real browser, with small pages written here ----------

describe("in the browser", () => {
  let browser: Browser;
  let page: Page;
  before(async () => {
    browser = await chromium.launch({ channel: "chromium" });
    page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  });
  after(() => browser?.close());

  const HEAD = '<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}</style>';
  const mobile = async (html: string) => {
    await page.setContent(html);
    return page.evaluate(measureMobile);
  };

  test("mobile: finds sideways scrolling only when a visitor can really scroll", async () => {
    const wide = '<div style="width:600px">Wide</div>';
    const seen = await mobile(HEAD + wide);
    assert.equal(seen.viewportTag, "width=device-width");
    assert.deepEqual([seen.viewportWidth, seen.contentWidth], [375, 600]);
    for (const style of ["body{overflow-x:hidden}", "html{overflow-x:clip}"]) {
      assert.equal((await mobile(`${HEAD}<style>${style}</style>${wide}`)).contentWidth, 375, style);
    }
    assert.equal((await mobile(`${HEAD}<div style="overflow-x:auto">${wide}</div>`)).contentWidth, 375);
    const onePixel = '<div style="width:376px">Rounding</div>';
    assert.equal((await mobile(HEAD + onePixel)).contentWidth, 375, "one pixel is rounding, not scrolling");
  });

  test("robots.txt: is read even when the site sends it as a download", async () => {
    const server = createServer((_, response) => {
      response.writeHead(200, { "content-type": "application/octet-stream", "content-disposition": "attachment" });
      response.end("User-agent: *\nDisallow: /private");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const answer = await readRobots(page, `http://127.0.0.1:${port}`);
      assert.deepEqual(answer, { status: 200, text: "User-agent: *\nDisallow: /private" });
    } finally {
      server.close();
    }
  });

  test("mobile: counts only small text that people can see", async () => {
    const seen = await mobile(`${HEAD}
      <p style="font-size:16px">12345 67890</p>
      <p style="font-size:11px">abcde</p>
      <p style="font-size:8px;display:none">hidden</p>
      <p style="font-size:8px;visibility:hidden">hidden</p>
      <span style="font-size:8px;position:absolute;width:1px;height:1px;overflow:hidden">screen reader</span>
      <script>var notText = 1;</script>`);
    assert.equal(seen.smallLetters, 5);
    assert.equal(seen.letters, 15);
  });

  test("SEO: reads the tags, and missing ones are null", async () => {
    await page.setContent("<!doctype html><p>Nothing here</p>");
    assert.deepEqual(await page.evaluate(measureSeo), {
      robots: [],
      title: null,
      metaDescription: null,
      h1: [],
      canonical: null,
      shareImage: null,
    });
    await page.setContent(`<!doctype html><title>Bakery</title><meta name="Robots" content="noindex">
      <meta name="description" content="Bread"><link rel="canonical" href="https://example.com/">
      <meta property="og:image" content="/share.png"><h1>Fresh   bread</h1>`);
    assert.deepEqual(await page.evaluate(measureSeo), {
      robots: ["noindex"],
      title: "Bakery",
      metaDescription: "Bread",
      h1: ["Fresh bread"],
      canonical: "https://example.com/",
      shareImage: "/share.png",
    });
  });

  test("scrolling: takes pictures down to the bottom, then goes back up", async () => {
    await page.setContent(`${HEAD}<p>Short</p>`);
    assert.equal((await scrollPictures(page)).length, 0);
    await page.setContent(`${HEAD}<div style="height:2000px">Top</div><div style="height:300px;background:red"></div>`);
    const pictures = await scrollPictures(page);
    assert.equal(pictures.length, 2);
    assert.ok(!pictures[0]!.equals(pictures[1]!), "the red end of the page is only in the last picture");
    assert.equal(await page.evaluate(() => scrollY), 0);
  });

  test("cookie banner: measures how much it covers", async () => {
    await page.setContent(`${HEAD}<p>We bake cookies</p>`);
    assert.equal(await page.evaluate(cookieBannerPercent), 0);
    await page.setContent(`${HEAD}<div style="position:fixed;bottom:0;left:0;width:100%;height:406px">We use cookies</div>`);
    assert.equal(await page.evaluate(cookieBannerPercent), 50);
    await page.setContent(`${HEAD}<div style="position:fixed;display:none;width:100%;height:50%">We use cookies</div>`);
    assert.equal(await page.evaluate(cookieBannerPercent), 0);
  });
});
