{
// Set this to the address of the signed .dmg to open the download.
const DOWNLOAD_URL = "";
const $ = id => document.getElementById(id);
const all = s => [...document.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

if (DOWNLOAD_URL) {
  const link = $("download");
  link.href = DOWNLOAD_URL;
  link.removeAttribute("aria-disabled");
  link.textContent = "Download Botty for Mac";
  $("downloadnote").textContent = "For macOS 12 or later.";
}

// Setup steps. Without this script every step simply shows in order.
document.documentElement.classList.add("js");
const tabs = all(".tabs button"), steps = all(".step");
const pick = (n, focus) => {
  tabs.forEach((t, i) => { t.setAttribute("aria-selected", i === n); t.tabIndex = i === n ? 0 : -1; });
  steps.forEach((s, i) => s.classList.toggle("on", i === n));
  try { localStorage.setItem("botty-step", n); } catch {}
  if (focus) tabs[n].focus();
};
let saved = 0;
try { saved = +localStorage.getItem("botty-step") || 0; } catch {}
pick(saved < steps.length ? saved : 0);
tabs.forEach((t, i) => {
  t.addEventListener("click", () => pick(i));
  t.addEventListener("keydown", e => {
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (move) { e.preventDefault(); pick((i + move + tabs.length) % tabs.length, true); }
  });
});
all(".next").forEach(b => b.addEventListener("click", () => { pick(b.dataset.to - 1, true); $("setup").querySelector(".guide").scrollIntoView(); }));

// Copy buttons for paths, settings and commands.
all(".code").forEach(box => {
  const button = document.createElement("button"), text = box.querySelector("code");
  button.type = "button";
  button.textContent = "Copy";
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text.textContent);
      button.textContent = "Copied";
    } catch {
      getSelection().selectAllChildren(text);
      button.textContent = "Selected";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 2000);
  });
  box.querySelector("p").append(button);
});

// Packages.
const tickets = all(".ticket"), size = $("size");
let plan = "std";
const packages = () => {
  const n = +size.value, t = tickets[n].dataset, share = Math.round(950 / t.loss * 100);
  size.style.setProperty("--at", n * 50 + "%");
  size.setAttribute("aria-valuetext", t.size);
  $("sizesay").textContent = $("gsize").textContent = t.size;
  tickets.forEach((el, i) => {
    el.classList.toggle("on", i === n);
    el.querySelector(".cost b").textContent = "$" + (+el.dataset[plan] + 29);
  });
  $("needle").style.strokeDasharray = share + " 100";
  $("gnum").textContent = share + "%";
  $("gsay").textContent = `Botty at its $950 daily limit would use ${share}% of the $${(+t.loss).toLocaleString("en-US")} maximum loss.`;
};
size.addEventListener("input", packages);
tickets.forEach((el, i) => el.addEventListener("click", () => { size.value = i; packages(); }));
all(".toggle button").forEach(b => b.addEventListener("click", () => {
  plan = b.dataset.plan;
  all(".toggle button").forEach(o => o.setAttribute("aria-pressed", o === b));
  packages();
}));
packages();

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
$("bars").innerHTML = [30, 46, 38, 60, 34, 50, 42, 28, 40, 66].map(h => `<i style="height:${h}px"></i>`).join("");
const bars = all("#bars i");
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
  g.font = `600 ${h * .95}px Figtree, system-ui, sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("Botty", w / 2, h * .5);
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
