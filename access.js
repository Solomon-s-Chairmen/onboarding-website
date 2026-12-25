// Shows each person the one thing they can do next: join, ask, wait, agree or set up.
{
const $ = id => document.getElementById(id);
const view = $("view");
let access = null, current = "";

const show = (name, words = {}, step = 0) => {
  current = name;
  view.replaceChildren($(name).content.cloneNode(true));
  view.querySelectorAll("[data-text]").forEach(el => { el.textContent = words[el.dataset.text] ?? ""; });
  [...$("path").children].forEach((li, i) => {
    li.className = i < step ? "past" : "";
    i === step ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current");
  });
  $("who").textContent = botty.email || "";
  $("out").hidden = !botty.email;
  copyButtons();
};

// The guide adds its own copy buttons, so only these two boxes need one here.
const copyButtons = () => view.querySelectorAll(".code").forEach(box => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Copy";
  button.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(box.querySelector("code").textContent); button.textContent = "Copied"; }
    catch { getSelection().selectAllChildren(box.querySelector("code")); button.textContent = "Selected"; }
    setTimeout(() => { button.textContent = "Copy"; }, 2000);
  });
  box.querySelector("p").append(button);
});

const load = async () => {
  if (!botty.ready) return show("closed");
  if (!botty.email) return show(location.hash ? "enter" : "join");
  try { access = await botty.call("my_access"); }
  catch (error) { return botty.email ? show("failed", { problem: error.message }) : show("enter"); }
  if (access.admin && !$("admin")) {
    const link = Object.assign(document.createElement("a"), { id: "admin", href: "admin.html", className: "btn ghost", textContent: "Admin page" });
    $("out").before(link);
  }
  if (access.status === "none") return show("ask");
  if (access.status === "pending") return show("pending", access, 1);
  if (access.status === "declined") return show("declined", {}, 1);
  if (!access.ready) return show("soon", {}, 2);
  if (!access.open) {
    const [next] = access.agreements, left = access.agreements.length;
    return show("agree", { ...next, count: left > 1 ? `${left} agreements left` : "Last agreement" }, 2);
  }
  show("open", { license: access.license_key, moved: moved() }, 3);
  view.querySelector("[data-do=move]").hidden = access.switch_requested;
  await loadGuide();
};

const moved = () => access.switch_requested ? "We have your request. Come back here to see when your key is ready."
  : access.switched_at ? `Your key was last released on ${new Date(access.switched_at).toLocaleDateString()}. You can connect on your new Mac.` : "";

const loadGuide = async () => {
  const box = $("guide");
  let guide, release;
  try { guide = await botty.read("guide.html"); }
  catch (error) {
    box.innerHTML = `<p class="wait"></p>`;
    box.firstChild.textContent = error.status >= 400 && error.status < 500 ? "The setup guide isn’t ready yet. Check back soon." : error.message;
    return;
  }
  try { release = JSON.parse(await botty.read("release.json")); } catch {}
  box.innerHTML = guide; // Only admins can upload this file.
  document.documentElement.classList.add("js");
  if (release) box.querySelectorAll("[data-release]").forEach(el => { el.textContent = release[el.dataset.release]; });
  const button = $("download"), status = $("release");
  if (!release) { button.disabled = true; status.textContent = "The download isn’t ready yet. Check back soon."; }
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { location.href = await botty.link(release.file); }
    catch (error) { status.textContent = error.message; }
    button.disabled = false;
  });
  startGuide();
  if (window.THREE) startVisuals();
};

const forms = {
  join: f => botty.signUp(f.email.value.trim(), f.password.value),
  enter: f => botty.signIn(f.email.value.trim(), f.password.value),
  ask: f => botty.call("request_access", { p_name: f.name.value, p_note: f.note.value }),
  agree: f => botty.call("accept_agreement", { p_id: access.agreements[0].id, p_version: access.agreements[0].version, p_name: f.name.value })
};
view.addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target, button = form.querySelector("button"), say = form.querySelector(".say");
  button.disabled = true; say.textContent = "";
  try { await forms[form.dataset.form](form.elements); await load(); scrollTo(0, 0); }
  catch (error) { say.textContent = error.message; button.disabled = false; }
});

const actions = {
  join: () => show("join"),
  enter: () => show("enter"),
  reload: load,
  move: async button => {
    try { await botty.call("request_mac_switch"); access.switch_requested = true; button.hidden = true; view.querySelector("[data-text=moved]").textContent = moved(); }
    catch (error) { button.nextElementSibling.textContent = error.message; }
  },
  share: async () => {
    const link = location.href.split("#")[0];
    if (navigator.share) { try { await navigator.share({ title: "Botty setup", url: link }); } catch {} }
    else location.href = "mailto:?subject=" + encodeURIComponent("Botty setup") + "&body=" + encodeURIComponent(link);
  }
};
view.addEventListener("click", e => { const button = e.target.closest("[data-do]"); if (button) actions[button.dataset.do](button); });
$("out").addEventListener("click", async () => { await botty.signOut(); $("admin")?.remove(); show("enter"); });

// Someone waiting sees the answer as soon as they come back to this tab.
document.addEventListener("visibilitychange", () => { if (!document.hidden && ["pending", "soon"].includes(current)) load(); });
load();
}
