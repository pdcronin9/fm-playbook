import test from "node:test"; import assert from "node:assert/strict";
import {feed, clean, safeUrl, sections, merge, govItems, sourceDate} from "./update.mjs";
const now = Date.parse("2026-12-22T12:00:00Z");
test("reads Atom and RSS", () => {
  const a = feed(`<feed><entry><id>http://www.legislation.gov.uk/id/uksi/2026/1</id><title>The Fire Safety (X) Regulations 2026</title><link rel="self" href="http://www.legislation.gov.uk/id/uksi/2026/1"/><link href="http://www.legislation.gov.uk/uksi/2026/1/made"/><updated>2026-12-01T00:00:00Z</updated></entry></feed>`);
  assert.equal(a[0].title, "The Fire Safety (X) Regulations 2026"); assert.match(a[0].url, /uksi\/2026\/1/);
  const r = feed(`<rss><item><title><![CDATA[Firm fined &#8211; fall]]></title><link>https://press.hse.gov.uk/a/</link><pubDate>Mon, 21 Dec 2026 09:00:00 +0000</pubDate><description><![CDATA[<p>A &amp; B</p>]]></description></item></rss>`);
  assert.deepEqual(r[0], {title: "Firm fined – fall", summary: "A & B", date: "2026-12-21T09:00:00.000Z", url: "https://press.hse.gov.uk/a/"});
});
test("strips markup and refuses other hosts", () => {
  assert.equal(clean("&lt;img src=x onerror=1&gt;Hi"), "Hi");
  assert.equal(safeUrl("javascript:alert(1)"), null); assert.equal(safeUrl("https://evil.example/www.gov.uk"), null); assert.equal(safeUrl("http://www.gov.uk/a"), "https://www.gov.uk/a");
});
test("sorts by section and drops noise", () => {
  assert.deepEqual(sections("Fire safety guidance for offices"), ["fire-safety"]);
  assert.deepEqual(sections("Firefighters' pension scheme and fire safety"), []); assert.deepEqual(sections("Fishing quotas"), []);
});
test("merges without duplicates, keeps old items, ages out", () => {
  const i = (url, date, title = "Asbestos update") => ({url, date, title, source: "GOV.UK", kind: "News"});
  const m = merge([i("https://www.gov.uk/a", "2026-12-01T00:00:00Z"), i("https://www.gov.uk/old", "2024-01-01T00:00:00Z")], [i("https://www.gov.uk/a", "2026-12-20T00:00:00Z"), i("https://www.gov.uk/b", "2026-12-10T00:00:00Z")], now);
  assert.deepEqual(m.map(x => x.url.at(-1)), ["a", "b"]); assert.equal(m[0].date.slice(0, 10), "2026-12-20");
});
test("GOV.UK kinds and source dates", async () => {
  assert.equal(govItems({results: [{title: "T", link: "/x", public_timestamp: "2026-12-01T00:00:00Z", content_store_document_type: "open_consultation"}]})[0].kind, "Consultation");
  assert.equal((await sourceDate("https://www.gov.uk/x", async () => ({public_updated_at: "2026-12-20T00:00:00Z"}))).date.slice(0, 10), "2026-12-20");
  assert.equal((await sourceDate("https://www.gov.uk/x", async () => null)).gone, true);
});
