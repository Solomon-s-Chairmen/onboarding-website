{
const $ = id => document.getElementById(id);
const all = s => [...document.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// The phone menu closes once a link is chosen.
const menu = document.querySelector(".menu");
menu.addEventListener("click", e => { if (e.target.closest("a")) menu.open = false; });

// Packages.
const tickets = all(".ticket"), size = $("size");
let plan = "std";
const packages = () => {
  const n = +size.value, t = tickets[n].dataset, share = Math.round(800 / t.loss * 100);
  size.style.setProperty("--at", n * 50 + "%");
  size.setAttribute("aria-valuetext", t.size);
  $("sizesay").textContent = $("gsize").textContent = t.size;
  tickets.forEach((el, i) => {
    el.classList.toggle("on", i === n);
    el.querySelector(".cost b").textContent = "$" + (+el.dataset[plan] + 29);
  });
  $("needle").style.strokeDasharray = share + " 100";
  $("gnum").textContent = share + "%";
  $("gsay").textContent = `About $800 is ${share}% of the $${(+t.loss).toLocaleString("en-US")} maximum loss. That’s $300 in closed losses plus one $500 trade. A fast market can make it more.`;
};
size.addEventListener("input", packages);
tickets.forEach((el, i) => el.addEventListener("click", () => { size.value = i; packages(); }));
all(".toggle button").forEach(b => b.addEventListener("click", () => {
  plan = b.dataset.plan;
  all(".toggle button").forEach(o => o.setAttribute("aria-pressed", o === b));
  packages();
}));
packages();

// Someone already signed in sees where they are instead of the lock. The
// server decides what they can open, so this only asks for it.
const welcome = async () => {
  if (!botty.ready || !botty.email) return;
  let access;
  try { access = await botty.call("my_access"); } catch { return; }
  const box = document.querySelector(".locked"), section = $("setup");
  const relabel = text => all('a.btn[href="access.html"]:not(.ghost)').forEach(a => { a.textContent = text; });
  all("a[href='access.html#signin']:not(.btn)").forEach(a => { a.href = "access.html"; a.textContent = "My access"; });
  if (access.open) {
    all('a.btn[href="access.html"]').forEach(a => { a.href = "#setup"; a.textContent = "Open setup"; });
    const mine = $("mine").content.cloneNode(true);
    mine.querySelector("code").textContent = access.license_key;
    addCopyButtons(mine);
    section.replaceWith(mine);
    $("last").textContent = "Pick up where you left off in the setup steps.";
    document.querySelector(".foot a[href='access.html']").textContent = "My access";
    $("help").remove(); // The guide brings its own help section.
    await openGuide($("guide"));
    return;
  }
  const [title, text, button] = {
    pending: ["We have your request", "Setup opens here once we approve it.", "See your request"],
    approved: [access.signed ? "There’s an agreement to accept" : "You’re approved", "Read and accept the agreements to open setup.", "Read the agreements"],
    declined: [access.ended ? "Your access has ended" : "Your request wasn’t approved", "Your access page says what you can do.", "See details"]
  }[access.status] || [];
  if (!title) return;
  relabel(button);
  box.querySelector("h3").textContent = title;
  box.querySelector("ol").replaceWith(Object.assign(document.createElement("p"), { textContent: text }));
  box.querySelector(".ghost").remove();
};
welcome();

// Inside a trade: made-up candles, with the chosen stage lit.
const chart = $("chart"), COUNT = 54;
let seed = 11, price = 50;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const candles = Array.from({ length: COUNT }, (_, i) => {
  const open = price;
  price = Math.min(88, Math.max(14, price + (random() - .5) * (i > 3 && i < 12 ? 22 : 13)));
  return { open, close: price, high: Math.max(open, price) + random() * 6, low: Math.min(open, price) - random() * 6 };
});
let stage = [0, COUNT];
const times = all(".day button");
const drawChart = () => {
  const w = chart.clientWidth, h = chart.clientHeight, slot = w / COUNT, y = p => h - 12 - p / 100 * (h - 24);
  chart.setAttribute("viewBox", `0 0 ${w} ${h}`);
  chart.innerHTML = `<rect x="${stage[0] * slot}" y="0" width="${(stage[1] - stage[0]) * slot}" height="${h}" fill="#c9ee73" opacity=".09"/>`
    + times.slice(1).map(b => `<path d="M${b.dataset.from * slot} 0V${h}" stroke="#2b3522" stroke-dasharray="3 4"/>`).join("")
    + candles.map((c, i) => {
      const x = (i + .5) * slot, lit = i >= stage[0] && i < stage[1];
      const color = lit ? (c.close >= c.open ? "#c9ee73" : "#f1f6e6") : "#39442d", top = y(Math.max(c.open, c.close));
      return `<path d="M${x} ${y(c.high)}V${y(c.low)}" stroke="${color}"/><rect x="${x - slot * .32}" y="${top}" width="${slot * .64}" height="${Math.max(2, y(Math.min(c.open, c.close)) - top)}" rx="1" fill="${color}"/>`;
    }).join("");
};
const pickStage = b => {
  times.forEach(o => o.setAttribute("aria-pressed", o === b));
  stage = [+b.dataset.from, +b.dataset.to];
  drawChart();
};
times.forEach(b => b.addEventListener("click", () => pickStage(b)));
pickStage(times[3]);
const chartSize = new ResizeObserver(drawChart);
chartSize.observe(chart);

// Three small demos. They run only while on screen.
$("bars").innerHTML = [30, 46, 38, 60, 34, 50, 42, 28, 40, 66].map(h => `<i data-height="${h}"></i>`).join("");
const bars = all("#bars i");
bars.forEach(b => { b.style.height = b.dataset.height + "px"; });
all(".pair i").forEach(b => { b.style.width = b.dataset.width + "%"; });
const demo = n => {
  $("typed").textContent = "•".repeat(Math.min(12, n % 20)) + (n % 20 < 12 ? "|" : "");
  const k = n % 20;
  bars.forEach((b, i) => { b.className = i === 9 && k >= 14 ? "go" : i < Math.min(k, 9) ? "on" : ""; });
  $("barsay").textContent = k < 9 ? "Reading live prices" : k < 14 ? "Waiting for a setup" : "Setup found";
  const used = Math.min(100, k * 7);
  $("used").style.width = used + "%";
  $("usedsay").textContent = used < 100 ? "Trading" : "No new trades today";
};
demo(19);
if (!still) {
  let on = false, n = 0;
  const watching = new IntersectionObserver(([e]) => { on = e.isIntersecting; });
  watching.observe($("bars"));
  setInterval(() => { if (on) demo(n++); }, 320);
}

// The name in dots across the footer. Dots near the pointer light up.
const word = $("word"), pen = word.getContext("2d");
let dots = [];
const drawWord = (mx = -999, my = -999) => {
  pen.clearRect(0, 0, word.width, word.height);
  for (const [x, y] of dots) {
    const near = Math.hypot(x - mx, y - my) < 90;
    pen.fillStyle = near ? "#c9ee73" : "#4c5b36";
    pen.beginPath(); pen.arc(x, y, near ? 2.3 : 1.7, 0, 7); pen.fill();
  }
};
const makeWord = () => {
  const w = word.clientWidth, h = word.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2), c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  const font = size => { g.font = `600 ${size}px Figtree, system-ui, sans-serif`; };
  font(h * .95);
  const wide = g.measureText("Harvest").width;
  if (wide > w * .96) font(h * .95 * w * .96 / wide);
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("Harvest", w / 2, h * .5);
  const px = g.getImageData(0, 0, w, h).data;
  dots = [];
  for (let y = 3; y < h; y += 6) for (let x = 3; x < w; x += 6) if (px[(y * w + x) * 4 + 3] > 120) dots.push([x, y]);
  word.width = w * ratio; word.height = h * ratio;
  pen.scale(ratio, ratio);
  drawWord();
};
const wordSize = new ResizeObserver(makeWord);
wordSize.observe(word);
if (document.fonts) document.fonts.ready.then(makeWord);
word.addEventListener("pointermove", e => { const r = word.getBoundingClientRect(); drawWord(e.clientX - r.left, e.clientY - r.top); });
word.addEventListener("pointerleave", () => drawWord());
}
