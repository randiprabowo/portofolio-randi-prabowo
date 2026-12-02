import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { checkThemePreferences } from "./check-theme.mjs";
const require = createRequire(import.meta.url);
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
  headless: true,
});
async function checkPortfolio(colorScheme) {
  const page = await browser.newPage({ reducedMotion: "reduce", colorScheme });
  const errors = [];
  const internalPaths = new Set();
  page.on("pageerror", (error) => errors.push(error.message));
  for (const locale of ["en", "id"]) {
    await page.goto(origin + "/" + locale + "/projects");
    const projects = await page
      .locator("a.project-link")
      .evaluateAll((nodes) => nodes.map((node) => new URL(node.href).pathname));
    const paths = [
      "/" + locale,
      ...["about", "experience", "projects", "contact"].map(
        (route) => "/" + locale + "/" + route,
      ),
      ...projects,
    ];
    for (const path of paths) {
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 200, path);
      assert.equal(await page.locator("html").getAttribute("lang"), locale);
      assert.equal(await page.locator("html").evaluate(el => getComputedStyle(el).colorScheme), colorScheme);
      assert.equal(await page.locator("main h1").count(), 1, path);
      const canonical = await page
        .locator('link[rel="canonical"]')
        .getAttribute("href");
      assert.equal(new URL(canonical).pathname, path);
      for (const lang of ["en", "id"]) {
        const href = await page
          .locator('link[rel="alternate"][hreflang="' + lang + '"]')
          .getAttribute("href");
        assert.equal(
          new URL(href).pathname,
          path.replace("/" + locale, "/" + lang),
        );
      }
      for (const href of await page
        .locator("a[href]")
        .evaluateAll((nodes) => nodes.map((node) => node.href))) {
        const target = new URL(href);
        if (target.origin === origin) internalPaths.add(target.pathname);
      }
      for (const width of [320, 390, 768, 851, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "Overflow at " + path + " width " + width,
        );
      }
      const alternate = locale === "en" ? "id" : "en";
      assert.equal(
        await page
          .locator(".languages a[hreflang=" + alternate + "]")
          .getAttribute("href"),
        path.replace("/" + locale, "/" + alternate),
      );
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      const issues = await page.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
          })
        ).violations.map((v) => v.id),
      );
      assert.deepEqual(
        issues,
        [],
        path + " accessibility violations: " + issues.join(", "),
      );
    }
  }
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(origin + "/en");
  await page.locator("h1").waitFor();
  assert.ok(
    await page
      .locator("h1")
      .evaluate((el) => !el.getAnimations({ subtree: true }).length),
  );
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").getAttribute("href"), "#main");
  await page.locator(".mobile-menu summary").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".mobile-menu").getAttribute("open"), "");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".mobile-menu").getAttribute("open"), null);
  assert.ok(
    await page
      .locator("summary")
      .evaluate((el) => el === document.activeElement),
  );
  await page.locator(".languages a[hreflang=id]").click();
  await page.waitForURL(origin + "/id");
  for (const path of internalPaths)
    assert.equal((await page.request.get(origin + path)).status(), 200, path);
  const sitemap = await page.request.get(origin + "/sitemap.xml");
  assert.equal(sitemap.status(), 200);
  const xml = await sitemap.text();
  for (const path of internalPaths)
    assert.ok(xml.includes(path + "</loc>"), "Missing from sitemap: " + path);
  assert.ok(
    (await (await page.request.get(origin + "/robots.txt")).text()).includes(
      "/studio",
    ),
  );
  assert.equal((await page.request.get(origin + "/studio")).status(), 200);
  assert.equal(
    (
      await page.goto(origin + "/en/projects/no-such-portfolio-project")
    ).status(),
    404,
  );
  const noJs = await browser.newContext({ javaScriptEnabled: false, colorScheme });
  const staticPage = await noJs.newPage();
  await staticPage.goto(origin + "/id");
  assert.ok(await staticPage.locator("main h1").isVisible());
  assert.equal(await staticPage.locator("html").evaluate(el => getComputedStyle(el).colorScheme), colorScheme);
  await noJs.close();
  assert.deepEqual(errors, []);
  await page.close();
  console.log(colorScheme + ": bilingual routes, six viewport widths, axe, keyboard, links and no-JavaScript rendering passed.");
}
// A browser can reject playback both on arrival and on the first interaction.
async function checkMusicRetry(locale, colorScheme) {
  const page = await browser.newPage({ colorScheme, viewport: { width: 360, height: 740 } });
  try {
    await page.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play;
      let denied = 0;
      HTMLMediaElement.prototype.play = function () {
        if (this instanceof HTMLAudioElement && denied < 2) {
          denied++;
          document.documentElement.dataset.denied = String(denied);
          return Promise.reject(new DOMException("Gesture required", "NotAllowedError"));
        }
        return play.call(this);
      };
    });
    await page.goto(origin + "/" + locale);
    const cassette = page.locator(".music-cassette");
    if (!(await cassette.count())) return; // The CMS track is optional.
    const prompt = cassette.getByText("Play It", { exact: true });
    await page.waitForFunction(() => document.documentElement.dataset.denied === "1");
    await prompt.waitFor();
    const icon = cassette.locator("svg");
    assert.equal(await prompt.evaluate(el => getComputedStyle(el).color), await icon.evaluate(el => getComputedStyle(el).color));
    const textBox = await prompt.boundingBox();
    const iconBox = await icon.boundingBox();
    assert.ok(textBox.y < iconBox.y && textBox.y + textBox.height / 2 < iconBox.y);
    await page.locator("h1").click();
    await page.waitForFunction(() => document.documentElement.dataset.denied === "2");
    if (locale === "id") await prompt.click();
    else await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("audio").currentTime > 0);
    await prompt.waitFor({ state: "hidden" });
    await cassette.click();
    await page.locator("h1").click();
    assert.ok(await page.locator("audio").evaluate((audio) => audio.paused));
    assert.equal(await prompt.count(), 0);
    console.log("Music plays after repeated autoplay denials and respects a later pause.");
  } finally {
    await page.close();
  }
}
try {
  await checkMusicRetry("id", "dark");
  await checkMusicRetry("en", "light");
  await checkPortfolio("dark");
  await checkPortfolio("light");
  await checkThemePreferences(browser, origin);
} finally {
  await browser.close();
}
