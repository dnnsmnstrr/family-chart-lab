/* Draws icons/: the favicon, the icon for phones and the preview card that shows when the page is shared,
   and docs/: the pictures of the lab in the README.
   Run in the repository, with Playwright installed:  node tools/make_card.cjs
   The card shows the fan chart of the invented sample family. */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "icons");
const BLUE = "#4a78ec", GREEN = "#12a98a", ORANGE = "#e07a1f", PINK = "#b9489a", DARK = "#15171d";

// a small fan chart: one person, two parents' rings of four lines
function fan(size, cx, cy, r) {
  const at = (deg, d) => [cx + d * Math.sin((deg * Math.PI) / 180), cy - d * Math.cos((deg * Math.PI) / 180)].map((n) => n.toFixed(2)).join(" ");
  const slice = (a, b, r0, r1, fill) => `<path fill="${fill}" d="M${at(a, r0)}A${r0} ${r0} 0 0 1 ${at(b, r0)}L${at(b, r1)}A${r1} ${r1} 0 0 0 ${at(a, r1)}Z"/>`;
  const S = 108, gap = 3.5, step = (2 * S) / 4;
  return [BLUE, GREEN, ORANGE, PINK].map((c, i) => slice(-S + i * step + (i ? gap : 0), -S + (i + 1) * step - (i < 3 ? gap : 0), r * 0.44, r, c)).join("") + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.27).toFixed(2)}" fill="#8b91a0"/>`;
}
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${fan(32, 16, 18.6, 15.6)}</svg>\n`;
const phone = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180"><rect width="180" height="180" fill="#fff"/>${fan(180, 90, 101, 66)}</svg>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "favicon.svg"), icon);
  const types = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
  const server = http.createServer((q, a) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { a.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "text/plain" }); a.end(d); }); }).listen(0);
  const home = `http://localhost:${server.address().port}/`, browser = await chromium.launch();
  const small = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await small.setContent(`<style>*{margin:0}svg{display:block}</style>${phone}`);
  await small.screenshot({ path: path.join(OUT, "apple-touch-icon.png") });

  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "dark" });
  await page.setViewportSize({ width: 1400, height: 800 }); // roomy, so that every name is written out
  await page.goto(home + "#fan");
  await page.waitForSelector("#stage svg g path");
  const chart = await page.evaluate(() => {
    const svg = document.querySelector("#stage svg"), g = svg.querySelector("g");
    g.removeAttribute("transform");
    // the middle needs no caption here
    g.querySelectorAll(":scope > text").forEach((t) => { if (t.getAttribute("y") === "88") t.remove(); });
    const b = g.getBBox();
    svg.setAttribute("viewBox", `${b.x} ${b.y} ${b.width} ${b.height}`);
    svg.removeAttribute("width"); svg.removeAttribute("height"); svg.removeAttribute("style");
    return svg.outerHTML;
  });
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto(home + "blank"); // same address, so that the typeface loads
  await page.setContent(`<style>@font-face{font-family:Lab;font-weight:400 900;src:url(${home}fonts/schibsted-grotesk-latin-wght-normal.woff2)}
    *{margin:0;outline:0}body{width:1200px;height:630px;overflow:hidden;position:relative;background:${DARK};color:#fff;font-family:Lab}
    svg{position:absolute;left:500px;top:62px;width:900px}svg text{fill:#fff}
    div{position:absolute;left:64px;top:0;width:440px;height:630px;display:flex;flex-direction:column;justify-content:center;gap:24px}
    h1{font-size:84px;font-weight:700;line-height:.98;letter-spacing:-.035em}p{font-size:31px;line-height:1.3;color:#c3c8d4;width:390px}</style>
    ${chart}<div><h1>Family chart lab</h1><p>See your family tree as a fan, a map, a timeline and more. Your file stays in your browser.</p></div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, "card.png") });
  for (const colorScheme of ["light", "dark"]) {
    const lab = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, colorScheme });
    await lab.goto(home + "#fan");
    await lab.waitForSelector("#stage svg g path");
    await lab.evaluate(() => document.fonts.ready);
    await lab.waitForTimeout(400);
    fs.mkdirSync(path.join(ROOT, "docs"), { recursive: true });
    await lab.screenshot({ path: path.join(ROOT, "docs", `lab-${colorScheme}.png`) });
  }
  await browser.close();
  server.close();
})();
