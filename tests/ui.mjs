#!/usr/bin/env node
/**
 * End-to-end UI checks for The Advent Catena.
 *
 * Serves the static site, then drives Chromium at desktop and mobile sizes.
 * Fails on any console error, page error, missing asset, or broken route.
 *
 *   CHROMIUM_PATH=/path/to/chromium npm run test:ui
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const shots = path.join(root, "tests", "screenshots");
fs.mkdirSync(shots, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

const liveBase = process.env.BASE_URL ? process.env.BASE_URL.replace(/\/$/, "") : "";
const shotPrefix = liveBase ? "live-" : "";

const server = liveBase ? null : http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const file = path.resolve(root, rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});

if (server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
}
const base = liveBase || `http://127.0.0.1:${server.address().port}`;

const failures = [];
const passes = [];
const results = [];
function check(cond, msg) {
  if (cond) { passes.push(msg); console.log("  ✓ " + msg); }
  else { failures.push(msg); console.log("  ✗ " + msg); }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

let currentRoute = "boot";
let consoleErrors = [];
let pageErrors = [];
const badResponses = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(`${currentRoute}: ${m.text()}`); });
page.on("pageerror", (e) => pageErrors.push(`${currentRoute}: ${e.message}`));
page.on("response", (r) => { if (r.status() >= 400) badResponses.push(`${currentRoute}: ${r.status()} ${r.url()}`); });

async function go(hash) {
  currentRoute = hash;
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForTimeout(120);
  await page.waitForSelector("h1", { timeout: 5000 });
}

console.log("\nRoutes");
await page.goto(base + "/", { waitUntil: "networkidle" });
check((await page.locator("h1").count()) === 1, "home: exactly one h1");
check((await page.locator(".stat-num").first().innerText()) === "40", "home: 40 quotations in stats");
check((await page.locator(".reading-card").count()) === 4, "home: four reading cards");
check((await page.locator(".wreath").count()) === 1, "home: wreath renders");
await page.screenshot({ path: path.join(shots, shotPrefix + "desktop-home.png"), fullPage: false });

const routes = [
  ["#/readings", "the readings"],
  ["#/reading/isaiah-40", "Isaiah 40"],
  ["#/reading/psalm-85", "Psalm 85"],
  ["#/reading/2-peter-3", "2 Peter 3"],
  ["#/reading/mark-1", "Mark 1"],
  ["#/catena/isaiah-40", "catena Isaiah"],
  ["#/catena/psalm-85", "catena Psalm"],
  ["#/catena/2-peter-3", "catena 2 Peter"],
  ["#/catena/mark-1", "catena Mark"],
  ["#/timeline", "timeline"],
  ["#/threads", "threads index"],
  ["#/thread/road", "thread road"],
  ["#/thread/kiss", "thread kiss"],
  ["#/thread/thief", "thread thief"],
  ["#/thread/voice", "thread voice"],
  ["#/retreat", "retreat intro"],
  ["#/retreat/1", "retreat station 1"],
  ["#/retreat/12", "retreat station 12"],
  ["#/method", "method"],
  ["#/voice/augustine", "voice page"],
];
for (const [hash, label] of routes) {
  await go(hash);
  const h1s = await page.locator("h1").count();
  const body = await page.locator("body").innerText();
  check(h1s === 1, `${label}: one h1`);
  check(body.length > 500, `${label}: substantial content`);
}

console.log("\nReading filters and sort");
await go("#/reading/isaiah-40");
check((await page.locator(".chain-item").count()) === 9, "Isaiah: 9 cards");
await page.click('[data-era="patristic"]');
await page.waitForTimeout(100);
check((await page.locator(".chain-item").count()) === 3, "Isaiah: patristic filter = 3");
await page.click('[data-era="all"]');
await page.waitForTimeout(100);
check((await page.locator(".chain-item").count()) === 9, "Isaiah: all filter = 9");
await page.click("#sort-btn");
await page.waitForTimeout(100);
const firstVerse = await page.locator(".chain-item").first().locator(".verse-tag").first().innerText();
check(/Isaiah 40 1/.test(firstVerse), "Isaiah: verse sort puts v.1 first");

console.log("\nCatena structure");
await go("#/catena/mark-1");
check((await page.locator(".verse-block").count()) === 8, "Mark catena: 8 verse blocks");
check((await page.locator(".mini").count()) >= 10, "Mark catena: at least 10 commentary fragments");

console.log("\nSearch");
await go("#/");
await page.keyboard.press("/");
await page.waitForTimeout(120);
check(await page.locator("#search-dialog").isVisible(), "search: opens with /");
await page.fill("#search-input", "mercy");
await page.waitForTimeout(150);
const resultCount = await page.locator(".result").count();
check(resultCount >= 3, `search: finds ${resultCount} results for mercy`);
await page.locator(".result").first().click();
await page.waitForTimeout(300);
check(await page.locator("#search-dialog").isHidden(), "search: closes on result");
check((await page.evaluate(() => location.hash)).startsWith("#/reading/"), "search: navigates to a reading");

console.log("\nTimeline");
await go("#/timeline");
check((await page.locator(".tl-dot").count()) === 19, "timeline: 19 dots");
await page.locator('[data-voice="augustine"]').click();
await page.waitForTimeout(250);
check((await page.locator("h1").innerText()).includes("Augustine"), "timeline: dot opens voice page");

console.log("\nRetreat persistence");
await page.evaluate(() => localStorage.removeItem("advent-catena-retreat"));
await go("#/retreat/1");
const station1 = await page.locator("h1").innerText();
await page.fill("#retreat-note", "A test note for persistence.");
await page.locator('a.btn-primary:has-text("Next")').click();
await page.waitForTimeout(250);
check((await page.locator("h1").innerText()) !== station1, "retreat: next moves to a new station");
check((await page.locator(".progress-bar").getAttribute("style")).includes("width"), "retreat: progress bar renders");
await go("#/retreat/1");
check((await page.locator("#retreat-note").inputValue()) === "A test note for persistence.", "retreat: note persists in session");
await page.reload({ waitUntil: "networkidle" });
check((await page.locator("#retreat-note").inputValue()) === "A test note for persistence.", "retreat: note persists after reload");

console.log("\nMethod and licence");
await go("#/method");
const methodText = await page.locator("body").innerText();
check(methodText.includes("40/40"), "method: 40/40 verification statement");
check(methodText.includes("MIT"), "method: MIT licence");
check(methodText.includes("What we could not verify"), "method: limits section");

console.log("\nDesktop and mobile screenshots");
await page.setViewportSize({ width: 1600, height: 900 });
await page.goto(base + "/#/", { waitUntil: "networkidle" });
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(shots, shotPrefix + "claim.png"), fullPage: false });
await page.screenshot({ path: path.join(shots, shotPrefix + "desktop-home-large.png"), fullPage: true });
await page.setViewportSize({ width: 1200, height: 630 });
await page.goto(base + "/#/", { waitUntil: "networkidle" });
await page.addStyleTag({
  content: ".hero-meta{display:none!important}.stats{display:none!important}.hero{padding:34px 0 0!important}.hero-grid{gap:24px!important}.hero-title{font-size:5.2rem!important}.hero-sub{margin-bottom:22px!important}",
});
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(shots, shotPrefix + "og.png"), fullPage: false });

const mobile = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const mobileErrors = [];
mobile.on("console", (m) => { if (m.type() === "error") mobileErrors.push(m.text()); });
mobile.on("pageerror", (e) => mobileErrors.push(e.message));
await mobile.goto(base + "/#/", { waitUntil: "networkidle" });
check((await mobile.locator(".nav a").count()) === 6, "mobile: six nav links");
const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check(overflow <= 1, `mobile: no horizontal page overflow (${overflow}px)`);
check((await mobile.locator("h1").count()) === 1, "mobile: one h1");
await mobile.screenshot({ path: path.join(shots, shotPrefix + "mobile-home.png"), fullPage: false });
await mobile.goto(base + "/#/reading/mark-1", { waitUntil: "networkidle" });
const mOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check(mOverflow <= 1, `mobile reading: no horizontal page overflow (${mOverflow}px)`);
await mobile.screenshot({ path: path.join(shots, shotPrefix + "mobile-reading.png"), fullPage: false });
check(mobileErrors.length === 0, `mobile: no console errors (${mobileErrors.length})`);

console.log("\nClean console and assets");
check(consoleErrors.length === 0, `no console errors (${consoleErrors.length})`);
check(pageErrors.length === 0, `no page errors (${pageErrors.length})`);
check(badResponses.length === 0, `no 4xx/5xx assets (${badResponses.length})`);

if (consoleErrors.length) console.log(consoleErrors.join("\n"));
if (pageErrors.length) console.log(pageErrors.join("\n"));
if (badResponses.length) console.log(badResponses.join("\n"));

results.push({ passes, failures, consoleErrors, pageErrors, badResponses, timestamp: new Date().toISOString() });
fs.writeFileSync(path.join(root, "tests", "ui-results.json"), JSON.stringify(results, null, 2));

await browser.close();
if (server) server.close();

console.log(`\n${passes.length} passed, ${failures.length} failed.`);
process.exit(failures.length ? 1 : 0);
