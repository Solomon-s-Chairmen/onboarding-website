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
  addCopyButtons(view);
  $("signed").hidden = !botty.email || !access?.signed;
};

const load = async () => {
  if (!botty.ready) return show("closed");
  // A link to a step, or an earlier sign-in here, means they have an account.
  if (!botty.email) return show(location.hash || botty.known ? "enter" : "join");
  try { access = await botty.call("my_access"); }
  catch (error) { return botty.email ? show("failed", { problem: error.message }) : show("enter"); }
  if (access.signed) signedPapers();
  if (access.admin && !$("admin")) {
    const link = Object.assign(document.createElement("a"), { id: "admin", href: "admin.html", className: "btn ghost", textContent: "Admin page" });
    $("out").before(link);
  }
  if (access.status === "none") return show("ask", { email: botty.email });
  if (access.status === "pending") return show("pending", access, 1);
  if (access.status === "declined") return show(access.ended ? "ended" : "declined", { code: access.code }, 1);
  if (!access.open) {
    const [next] = access.agreements, left = access.agreements.length;
    show("agree", { ...next, count: `${left} agreement${left > 1 ? "s" : ""} to accept`,
      why: access.signed ? "This agreement is new or has changed. Accept it to open your setup again." : "You’re approved. Read and accept this to open your setup." }, 2);
    return untilRead(view.querySelector(".paper"), view.querySelector("fieldset"));
  }
  show("open", { license: access.license_key, moved: moved() }, 3);
  $("reread").hidden = !access.signed;
  view.querySelector("[data-do=move]").hidden = access.switch_requested;
  // Someone waiting on a move, or just moved, sees the answer without looking for it.
  const lately = access.switched_at && Date.now() - new Date(access.switched_at) < 7 * 864e5;
  $("move").open = location.hash === "#move" || access.switch_requested || Boolean(lately);
  await openGuide($("guide"));
  // Harvest’s “Where do I find these?” links here, and the license key is at the top.
  if (location.hash === "#setup") scrollTo(0, 0);
};

// Signing stays locked until the end of the agreement has been on screen.
const untilRead = (paper, sign) => {
  const look = () => {
    if (!paper.clientHeight || paper.scrollTop + paper.clientHeight < paper.scrollHeight - 8) return;
    sign.disabled = false;
    $("unread").textContent = "You’ve reached the end. You can sign it now.";
    paper.removeEventListener("scroll", look);
    size.disconnect();
  };
  const size = new ResizeObserver(look);
  paper.addEventListener("scroll", look);
  size.observe(paper);
};

// Every agreement they signed, with the wording they saw, even after access ends.
const signedPapers = async () => {
  const list = $("papers");
  let papers;
  try { papers = await botty.call("my_agreements"); }
  catch (error) { return void (list.textContent = error.message); }
  list.replaceChildren(...papers.map(paper => {
    const row = $("paper").content.cloneNode(true);
    const signed = `Signed by ${paper.name} on ${new Date(paper.signed_at).toLocaleDateString([], { dateStyle: "long" })}`;
    row.querySelector("b").textContent = paper.title;
    row.querySelector("small").textContent = signed;
    row.querySelector(".paper").textContent = paper.body;
    row.querySelector(".paper").setAttribute("aria-label", paper.title);
    row.querySelector("button").addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([`${paper.title}\n\n${paper.body}\n\n${signed}\n`], { type: "text/plain;charset=utf-8" }));
      Object.assign(document.createElement("a"), { href: url, download: `${paper.title}.txt` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    return row;
  }));
};

const moved = () => access.switch_requested ? "We have your request. Come back here to see when your key is ready."
  : access.switched_at ? `Your key was released from your old Mac on ${new Date(access.switched_at).toLocaleDateString()}. You can now connect on your new one.` : "";

const forms = {
  join: f => botty.signUp(f.email.value.trim(), f.password.value),
  enter: f => botty.signIn(f.email.value.trim(), f.password.value),
  ask: f => botty.call("request_access", { p_name: f.name.value, p_note: `${f.note.value.trim()}\nTopstep account: ${f.size.value}` }),
  forgot: f => botty.resetPassword(f.email.value.trim(), f.code.value.trim(), f.password.value),
  agree: f => botty.call("accept_agreement", { p_id: access.agreements[0].id, p_version: access.agreements[0].version, p_name: f.name.value })
};
view.addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target, button = form.querySelector("button"), say = form.querySelector(".say");
  button.disabled = true; say.textContent = "";
  try { await forms[form.dataset.form](form.elements); if (!["#help", "#move"].includes(location.hash)) scrollTo(0, 0); await load(); }
  catch (error) { say.textContent = error.message; button.disabled = false; }
});

// Keeps the email they typed when they change between these forms.
const swap = name => {
  const typed = view.querySelector("[name=email]")?.value || "";
  show(name);
  view.querySelector("[name=email]").value = typed;
};

const actions = {
  join: () => swap("join"),
  enter: () => swap("enter"),
  forgot: () => swap("forgot"),
  restart: async () => { await botty.signOut(); show("join"); },
  reload: () => current === "pending" ? check() : load(),
  move: async button => {
    try { await botty.call("request_mac_switch"); access.switch_requested = true; button.hidden = true; view.querySelector("[data-text=moved]").textContent = moved(); }
    catch (error) { button.nextElementSibling.textContent = error.message; }
  },
  share: async () => {
    const link = location.href.split("#")[0];
    if (navigator.share) { try { await navigator.share({ title: "Harvest setup", url: link }); } catch {} }
    else location.href = "mailto:?subject=" + encodeURIComponent("Harvest setup") + "&body=" + encodeURIComponent(link);
  }
};
view.addEventListener("click", e => { const button = e.target.closest("[data-do]"); if (button) actions[button.dataset.do](button); });
$("out").addEventListener("click", async () => { await botty.signOut(); $("admin")?.remove(); show("enter"); });

// Someone waiting sees the answer without reloading the page.
const check = async () => {
  let now;
  try { now = await botty.call("my_access"); }
  catch (error) { return botty.email ? void ($("checked").textContent = error.message) : load(); }
  if (current !== "pending") return;
  if (now.status !== "pending") return load();
  $("checked").textContent = `No answer yet. Checked at ${new Date().toLocaleTimeString([], { timeStyle: "short" })}.`;
};
const waiting = () => { if (!document.hidden && current === "pending") check(); };
document.addEventListener("visibilitychange", waiting);
setInterval(waiting, 60000);
load();
}
