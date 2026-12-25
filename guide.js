// Runs the setup guide after access.js has loaded it into the page.
window.startGuide = () => {
const $ = id => document.getElementById(id);
const all = s => [...document.querySelectorAll(s)];

// Setup steps.
const tabs = all("#guide .tabs button"), steps = all(".step");
const pick = (n, focus) => {
  tabs.forEach((t, i) => { t.setAttribute("aria-selected", i === n); t.tabIndex = i === n ? 0 : -1; });
  steps.forEach((s, i) => s.classList.toggle("on", i === n));
  try { localStorage.setItem("botty-step", n); } catch {}
  if (focus) tabs[n].focus();
};
let saved = 0;
try { saved = +localStorage.getItem("botty-step") || 0; } catch {}
// A link ending in #step4 opens that step.
const linked = steps.findIndex(s => "#" + s.id === location.hash);
pick(linked >= 0 ? linked : saved < steps.length ? saved : 0);
const target = location.hash.length > 1 && $(location.hash.slice(1));
if (target) target.scrollIntoView();
tabs.forEach((t, i) => {
  t.addEventListener("click", () => pick(i));
  t.addEventListener("keydown", e => {
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (move) { e.preventDefault(); pick((i + move + tabs.length) % tabs.length, true); }
  });
});
all(".next").forEach(b => b.addEventListener("click", () => { pick(b.dataset.to - 1, true); $("setup").querySelector(".guide").scrollIntoView(); }));

// Copy buttons for paths, settings and commands.
all("#guide .code").forEach(box => {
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
};
