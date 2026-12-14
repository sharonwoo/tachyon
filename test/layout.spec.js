// Layout tests: load the real pages in headless Chrome at phone/tablet/desktop sizes and check
// that nothing forces the page wider than the screen, panels line up, and the nav behaves.
// Skipped when no Chrome/Chromium is found (set CHROME_PATH to point at one).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const CHROME = [
	process.env.CHROME_PATH,
	"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	"/usr/bin/google-chrome",
	"/usr/bin/google-chrome-stable",
	"/usr/bin/chromium",
	"/usr/bin/chromium-browser",
].find((p) => p && fs.existsSync(p));

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json" };
const VIEWPORTS = [
	{ name: "iPhone SE", width: 320, height: 640, mobile: true },
	{ name: "iPhone 14", width: 390, height: 844, mobile: true },
	{ name: "iPad", width: 768, height: 1024, mobile: true },
	{ name: "desktop", width: 1400, height: 900, mobile: false },
];
const PAGES = ["/", "/support-cards/"];

let server, browser, base;

beforeAll(async () => {
	if (!CHROME) return;
	server = http.createServer((req, res) => {
		let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
		if (p.endsWith("/")) p += "index.html";
		const f = path.join(PUBLIC, p);
		if (!f.startsWith(PUBLIC) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
		res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
		fs.createReadStream(f).pipe(res);
	});
	await new Promise((r) => server.listen(0, "127.0.0.1", r));
	base = `http://127.0.0.1:${server.address().port}`;
	browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
}, 60000);

afterAll(async () => {
	await browser?.close();
	await new Promise((r) => (server ? server.close(r) : r()));
});

async function open(url, vp) {
	const page = await browser.newPage();
	await page.setViewport({ width: vp.width, height: vp.height, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 1 });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e)));
	await page.goto(base + url, { waitUntil: "load" });
	if (url.startsWith("/support-cards")) await page.waitForSelector("#out-wrap table tbody tr");
	page.errors = errors;
	return page;
}

// Elements that stick out past the right edge of the screen and are not clipped/scrolled by an ancestor.
const findOverflowing = () => {
	const vw = document.documentElement.clientWidth;
	const clipped = (el) => {
		for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
			const o = getComputedStyle(a).overflowX;
			if (o !== "visible" && a.getBoundingClientRect().right <= vw + 1) return true;
		}
		return false;
	};
	const bad = [];
	for (const el of document.body.querySelectorAll("*")) {
		const cs = getComputedStyle(el);
		if (cs.display === "none" || cs.position === "fixed") continue;
		const r = el.getBoundingClientRect();
		if (r.width === 0 || r.height === 0) continue;
		if (r.right > vw + 1 && !clipped(el)) bad.push(`${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/)[0] : ""} right=${Math.round(r.right)} vw=${vw}`);
	}
	return bad.slice(0, 8);
};

describe.skipIf(!CHROME)("layout", () => {
	for (const vp of VIEWPORTS) {
		for (const url of PAGES) {
			describe(`${url} @ ${vp.name} ${vp.width}px`, () => {
				it("does not scroll sideways and nothing sticks out past the screen", async () => {
					const page = await open(url, vp);
					const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
					const bad = await page.evaluate(findOverflowing);
					expect(page.errors).toEqual([]);
					expect(m.sw, `page is ${m.sw}px wide on a ${m.cw}px screen; offenders: ${bad.join("; ")}`).toBeLessThanOrEqual(m.cw);
					expect(bad).toEqual([]);
					await page.close();
				}, 30000);
			});
		}

		describe(`/support-cards/ @ ${vp.name} ${vp.width}px`, () => {
			it("panels are the same width and fit on the screen", async () => {
				const page = await open("/support-cards/", vp);
				const r = await page.evaluate(() => [...document.querySelectorAll("details.sc-panel")].map((d) => { const b = d.getBoundingClientRect(); return { id: d.id, left: Math.round(b.left), width: Math.round(b.width) }; }));
				expect(r.length).toBe(3);
				const vw = vp.width;
				for (const p of r) {
					expect(p.left, `${p.id} left`).toBeGreaterThanOrEqual(0);
					expect(p.left + p.width, `${p.id} right edge`).toBeLessThanOrEqual(vw);
				}
				expect(new Set(r.map((p) => p.width)).size, `panel widths ${JSON.stringify(r)}`).toBe(1);
				expect(new Set(r.map((p) => p.left)).size).toBe(1);
				await page.close();
			}, 30000);

			it("the sticky top bar never eats the screen", async () => {
				const page = await open("/support-cards/", vp);
				const t = await page.evaluate(() => { const e = document.querySelector(".sc-top"); return { pos: getComputedStyle(e).position, h: e.getBoundingClientRect().height }; });
				if (t.pos === "sticky") expect(t.h, "sticky bar height").toBeLessThan(vp.height * 0.25);
				await page.close();
			}, 30000);

			it("wide tables scroll inside their panel instead of widening the page", async () => {
				const page = await open("/support-cards/", vp);
				const r = await page.evaluate(() => [...document.querySelectorAll("#table-wrap, #out-wrap")].map((e) => ({ id: e.id, ox: getComputedStyle(e).overflowX, w: Math.round(e.getBoundingClientRect().width), vw: document.documentElement.clientWidth })));
				for (const e of r) {
					expect(["auto", "scroll"], `${e.id} overflow-x`).toContain(e.ox);
					expect(e.w, `${e.id} width`).toBeLessThanOrEqual(e.vw);
				}
				await page.close();
			}, 30000);
		});
	}

	describe("/support-cards/ behaviour", () => {
		const vp = VIEWPORTS[1];
		it("nav labels match the section titles, in page order, with the SP list last", async () => {
			const page = await open("/support-cards/", vp);
			const r = await page.evaluate(() => ({
				nav: [...document.querySelectorAll(".sc-links a[data-sec]")].map((a) => [a.dataset.sec, a.textContent.trim()]),
				secs: [...document.querySelectorAll("details.sc-panel")].map((d) => [d.id, d.querySelector("summary").childNodes[0].textContent.trim()]),
			}));
			expect(r.nav).toEqual(r.secs);
			expect(r.secs.at(-1)[1]).toBe("SP bonus cards reference list");
			await page.close();
		}, 30000);

		it("collapse all hides the sections and a nav link re-opens its section", async () => {
			const page = await open("/support-cards/", vp);
			await page.click("#sc-collapse");
			expect(await page.evaluate(() => [...document.querySelectorAll("details.sc-panel")].some((d) => d.open))).toBe(false);
			await page.click('.sc-links a[data-sec="sec-sp"]');
			expect(await page.evaluate(() => document.getElementById("sec-sp").open)).toBe(true);
			await page.click("#sc-expand");
			expect(await page.evaluate(() => [...document.querySelectorAll("details.sc-panel")].every((d) => d.open))).toBe(true);
			await page.close();
		}, 30000);

		it("All support cards is a plain list: effect columns and style-aware event skills, alphabetical, no ranking", async () => {
			const page = await open("/support-cards/", vp);
			const r = await page.evaluate(() => ({
				heads: [...document.querySelectorAll("#table-wrap thead th")].map((t) => t.textContent.replace("▾", "").trim()),
				tf: [...document.querySelectorAll("#table-filters .filter-item > span")].map((e) => e.textContent.trim()),
				names: [...document.querySelectorAll("#table-wrap tbody tr.row")].map((tr) => [...tr.querySelector("td").childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").trim()),
				chips: document.querySelectorAll("#table-wrap tbody tr.row td:last-child .chip").length,
			}));
			expect(r.heads).toEqual(["Card", "Friend", "Training Eff.", "Mood", "Race", "SP bonus", "Specialty", "Stat bonus", "Hint Lv", "Hint %", "Unique effect", "Event skills (dim = doesn't fit)"]);
			expect(r.heads.join("|")).not.toMatch(/Overall|Value|Useful hints/);
			expect(r.tf).toEqual(["Category", "Style", "Card type"]);
			expect(r.names.length).toBeGreaterThan(50);
			expect(r.names).toEqual([...r.names].sort((a, b) => a.localeCompare(b)));
			expect(r.chips).toBeGreaterThan(0);
			await page.close();
		}, 30000);

		it("searching by name keeps typing (focus is not lost) and narrows the list", async () => {
			const page = await open("/support-cards/", vp);
			const before = await page.evaluate(() => document.querySelectorAll("#table-wrap tbody tr.row").length);
			await page.type("#sc-q", "kitasan");
			const after = await page.evaluate(() => ({ val: document.getElementById("sc-q").value, rows: [...document.querySelectorAll("#table-wrap tbody tr.row")].map((tr) => tr.textContent) }));
			expect(after.val).toBe("kitasan");
			expect(after.rows.length).toBeGreaterThan(0);
			expect(after.rows.length).toBeLessThan(before);
			expect(after.rows.every((t) => /kitasan/i.test(t))).toBe(true);
			await page.close();
		}, 30000);

		it("card type shows as an icon beside the rarity (not text) for stat cards", async () => {
			const page = await open("/support-cards/", vp);
			const r = await page.evaluate(() => { const td = document.querySelector("#out-wrap tbody tr td"); return { imgs: td.querySelectorAll("img.type-ico").length, plainType: [...td.querySelectorAll("span.muted")].some((e) => /^(Speed|Stamina|Power|Guts|Wit)$/.test(e.textContent.trim())) }; });
			expect(r.imgs).toBe(1);
			expect(r.plainType).toBe(false);
			await page.close();
		}, 30000);
	});
});
