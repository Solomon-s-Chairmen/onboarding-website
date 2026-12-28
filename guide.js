// Loads the setup guide into a page for someone with access, then runs it.
window.addCopyButtons = root => root.querySelectorAll(".code").forEach(box => {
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

document.addEventListener("change", e => {
  if (e.target.matches("[data-show]")) e.target.form.elements.password.type = e.target.checked ? "text" : "password";
});

window.openGuide = async box => {
  let guide, release;
  const wait = text => { box.innerHTML = `<p class="wait"></p>`; box.firstChild.textContent = text; };
  try { guide = await botty.call("guide_text"); }
  catch (error) { return wait(error.message); }
  if (!guide) return wait("The setup guide isn’t ready yet. Check back soon.");
  try { release = JSON.parse(await botty.read("release.json")); } catch {}
  box.innerHTML = guide; // Only admins can save this text.
  document.documentElement.classList.add("js");
  if (release) box.querySelectorAll("[data-release]").forEach(el => { el.textContent = release[el.dataset.release]; });
  const button = box.querySelector("#download"), status = box.querySelector("#release");
  if (!release) { button.disabled = true; status.textContent = "The download isn’t ready yet. You can finish steps 1 to 3 while you wait."; box.querySelector("#genuine").hidden = true; }
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { location.href = await botty.link(release.file); }
    catch (error) { status.textContent = error.message; }
    button.disabled = false;
  });
  startGuide();
  addCopyButtons(box);
  if (window.THREE) startVisuals();
};

const startGuide = () => {
const $ = id => document.getElementById(id);
const all = s => [...document.querySelectorAll(s)];

// Setup steps.
const tabs = all("#guide .tabs button"), steps = all(".step");
// Steps they finished with “Next step” keep a tick.
let done = 0;
try { done = +localStorage.getItem("botty-done") || 0; } catch {}
const pick = (n, focus) => {
  tabs.forEach((t, i) => { t.setAttribute("aria-selected", i === n); t.tabIndex = i === n ? 0 : -1; t.classList.toggle("past", i < done); });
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
all(".next").forEach(b => b.addEventListener("click", () => { done = Math.max(done, b.dataset.to - 1); try { localStorage.setItem("botty-done", done); } catch {} pick(b.dataset.to - 1, true); $("setup").querySelector(".guide").scrollIntoView(); }));
};
