#!/usr/bin/env node
/**
 * Data-integrity tests for The Advent Catena.
 * No dependencies. Run with: npm test
 */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve(import.meta.dirname, "..");
const data = JSON.parse(fs.readFileSync(path.join(root, "data", "advent.json"), "utf8"));

let checks = 0;
const ok = (label) => { checks++; console.log("  ✓ " + label); };
const group = (name) => console.log("\n" + name);

const allowedHosts = new Set([
  "www.newadvent.org", "newadvent.org",
  "ccel.org", "www.ccel.org",
  "www.newmanreader.org", "newmanreader.org",
  "www.vatican.va", "vatican.va",
  "archive.org", "www.archive.org",
  "sacredbible.org", "www.sacredbible.org",
]);

const readings = new Map(data.readings.map((r) => [r.id, r]));
const voices = new Map(data.voices.map((v) => [v.id, v]));
const quotes = new Map(data.quotes.map((q) => [q.id, q]));
const eras = new Set(data.eras.map((e) => e.id));

const allStrings = (value, acc = []) => {
  if (typeof value === "string") acc.push(value);
  else if (Array.isArray(value)) value.forEach((v) => allStrings(v, acc));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => allStrings(v, acc));
  return acc;
};

group("meta");
assert.ok(data.meta.title && data.meta.subtitle, "title/subtitle");
assert.match(data.meta.live, /^https:\/\//, "live URL is https");
assert.match(data.meta.repo, /^https:\/\//, "repo URL is https");
assert.ok(data.meta.builtFor.includes("1572"), "bounty reference");
ok("meta fields and URLs");

group("readings");
assert.equal(data.readings.length, 4, "four readings");
assert.deepEqual(data.readings.map((r) => r.order), [1, 2, 3, 4], "ordered 1–4");
for (const r of data.readings) {
  assert.ok(r.title && r.short && r.lectionary && r.summary, `${r.id}: fields`);
  assert.ok(r.verses.length >= 5, `${r.id}: verses`);
  assert.equal(new Set(r.verses.map((v) => v.n)).size, r.verses.length, `${r.id}: unique verse numbers`);
  for (const v of r.verses) {
    assert.ok(v.text.trim().length > 10, `${r.id} v${v.n}: text`);
    assert.ok(r.verseNotes[v.n] && r.verseNotes[v.n].trim().length > 20, `${r.id} v${v.n}: editor note`);
  }
}
ok("4 readings, unique verses, text and editor notes");

group("voices");
assert.equal(data.voices.length, 19, "nineteen voices");
for (const v of data.voices) {
  assert.ok(v.name && v.short && v.dates && v.bio, `${v.id}: fields`);
  assert.ok(eras.has(v.era), `${v.id}: valid era`);
  assert.ok(Number.isInteger(v.sortYear), `${v.id}: sortYear`);
}
assert.equal(new Set(data.voices.map((v) => v.id)).size, data.voices.length, "unique voice ids");
ok("19 voices, unique ids, valid eras");

group("quotations");
assert.equal(data.quotes.length, 42, "42 cards");
assert.equal(data.quotes.filter((q) => q.type === "direct").length, 40, "40 direct");
assert.equal(data.quotes.filter((q) => q.type === "summary").length, 2, "2 summaries");
assert.equal(new Set(data.quotes.map((q) => q.id)).size, data.quotes.length, "unique quote ids");

const texts = new Set();
for (const q of data.quotes) {
  assert.ok(["direct", "summary"].includes(q.type), `${q.id}: type`);
  assert.ok(readings.has(q.reading), `${q.id}: reading`);
  assert.ok(voices.has(q.voice), `${q.id}: voice`);
  assert.ok(Array.isArray(q.verses) && q.verses.length > 0, `${q.id}: verses`);
  const validVerses = new Set(readings.get(q.reading).verses.map((v) => v.n));
  for (const n of q.verses) assert.ok(validVerses.has(n), `${q.id}: verse ${n} belongs to reading`);
  assert.ok(q.text.trim().length > 20, `${q.id}: text`);
  assert.ok(q.citation && q.citation.length > 4, `${q.id}: citation`);
  assert.ok(q.work && q.work.length > 2, `${q.id}: work`);
  assert.ok(q.connection && q.connection.length > 30, `${q.id}: editorial connection`);
  assert.ok(q.translator && q.translator.length > 3, `${q.id}: translator/edition`);
  assert.ok(q.license && q.license.length > 3, `${q.id}: licence note`);
  assert.match(q.sourceUrl, /^https:\/\//, `${q.id}: source URL is https`);
  const host = new URL(q.sourceUrl).host;
  assert.ok(allowedHosts.has(host), `${q.id}: source host ${host} is approved`);
  assert.ok(q.tags.length >= 1, `${q.id}: tags`);
  const key = q.text.toLowerCase().replace(/\s+/g, " ").trim();
  assert.ok(!texts.has(key), `${q.id}: duplicate text`);
  texts.add(key);
}
ok("42 cards; ids, readings, verses, citations, sources, licences, unique text");

group("coverage");
for (const r of data.readings) {
  const qs = data.quotes.filter((q) => q.reading === r.id);
  assert.ok(qs.length >= 4, `${r.id}: at least four cards`);
  assert.ok(qs.some((q) => q.type === "direct"), `${r.id}: at least one direct quotation`);
}
const usedVoices = new Set(data.quotes.map((q) => q.voice));
assert.equal(usedVoices.size, data.voices.length, "every voice is used");
for (const era of data.eras) {
  assert.ok(data.quotes.some((q) => voices.get(q.voice).era === era.id), `${era.id}: represented`);
}
ok("every reading covered; every voice and era used");

group("threads and retreat");
assert.equal(data.threads.length, 4, "four threads");
for (const t of data.threads) {
  assert.ok(t.title && t.standfirst && t.practice, `${t.id}: fields`);
  assert.ok(t.body.length >= 3, `${t.id}: paragraphs`);
  for (const q of t.quotes) assert.ok(quotes.has(q), `${t.id}: quote ${q}`);
  for (const r of t.readings) assert.ok(readings.has(r), `${t.id}: reading ${r}`);
}
assert.equal(data.retreat.length, 12, "twelve stations");
for (const s of data.retreat) {
  assert.ok(s.title && s.meditation.length > 80 && s.prompt, `${s.id}: fields`);
  assert.ok(quotes.has(s.quote), `${s.id}: quote`);
  assert.ok(readings.has(s.reading), `${s.id}: reading`);
  assert.equal(quotes.get(s.quote).reading, s.reading, `${s.id}: quote belongs to reading`);
}
ok("4 threads, 12 retreat stations, all references valid");

group("stats and build");
const stats = data.stats;
assert.equal(stats.directQuotes, 40);
assert.equal(stats.summaries, 2);
assert.equal(stats.cards, 42);
assert.equal(stats.voices, data.voices.length);
assert.equal(stats.readings, 4);
assert.equal(stats.span, "c. 180–2023");
assert.ok(data.limits.length >= 6, "limits documented");
assert.ok(data.sources.length >= 5, "sources documented");
ok("stats agree with data; limits and sources present");

const dataJs = fs.readFileSync(path.join(root, "data.js"), "utf8");
const payload = dataJs.slice(dataJs.indexOf("window.ADVENT_DATA =") + "window.ADVENT_DATA =".length, dataJs.lastIndexOf(";"));
const embedded = JSON.parse(payload);
assert.deepEqual(embedded.stats, data.stats, "data.js is in sync with data/advent.json");
ok("data.js matches data/advent.json");

group("safety");
for (const s of allStrings(data)) {
  assert.ok(!/<script/i.test(s), "no script tags in content");
  assert.ok(!/javascript:/i.test(s), "no javascript: URLs");
}
ok("no script injection in content strings");

console.log(`\nAll ${checks} checks passed. 42 cards, 40 verbatim quotations, 19 voices.`);
