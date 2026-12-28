// The admin page. Everything here is refused by the server unless the signed-in
// Google account is in the admin_emails table. Text from customers is only ever set as text.
{
const $ = id => document.getElementById(id);
const view = $("view");
const copy = (name, words = {}) => {
  const part = $(name).content.cloneNode(true);
  part.querySelectorAll("[data-text]").forEach(el => { el.textContent = words[el.dataset.text] ?? ""; });
  return part;
};
const show = (name, words) => {
  view.replaceChildren(copy(name, words));
  $("who").textContent = botty.email || "";
  $("out").hidden = !botty.email;
};
const day = time => new Date(time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

const load = async () => {
  if (!botty.ready) return show("closed");
  try { await botty.fromGoogle(); }
  catch (error) { show("enter"); view.querySelector(".say").textContent = error.message; return; }
  if (!botty.email) return show("enter");
  try {
    if (!(await botty.call("my_access")).admin) return show("refused", { email: botty.email });
    show("panel");
    pick("requests");
    await Promise.all([loadRequests(), loadCustomers(), loadPapers(), loadFiles()]);
  } catch (error) { botty.email ? show("failed", { problem: error.message }) : show("enter"); }
};

const done = (say, text) => { say.classList.add("good"); say.textContent = text; };

const pick = name => view.querySelectorAll("[data-tab]").forEach(tab => {
  tab.setAttribute("aria-pressed", tab.dataset.tab === name);
  $(tab.dataset.tab).hidden = tab.dataset.tab !== name;
});

const STATES = { pending: "Waiting", approved: "Approved", declined: "No access" };
const loadRequests = async () => {
  const [requests, signed, papers] = await Promise.all([
    botty.rows("requests?select=*&order=created_at.desc"),
    botty.rows("acceptances?select=user_id,agreement_id,title,version,signed_name,accepted_at&order=accepted_at"),
    botty.rows("agreements?select=id,version&published=is.true")
  ]);
  // People who need something from an admin come first.
  const needs = r => r.status === "pending" || Boolean(r.switch_requested_at);
  requests.sort((a, b) => needs(b) - needs(a));
  const waiting = requests.filter(needs).length;
  $("total").textContent = !requests.length ? "No requests yet. New ones appear here." : waiting ? `${waiting} waiting for you, ${requests.length} in total.` : `Nothing waiting. ${requests.length} in total.`;
  $("list").replaceChildren(...requests.map(r => {
    const mine = signed.filter(s => s.user_id === r.user_id);
    const done = papers.filter(p => mine.some(s => s.agreement_id === p.id && s.version === p.version)).length;
    const part = copy("request", {
      name: r.name, email: r.email, state: STATES[r.status], asked: day(r.created_at), note: r.note || "None",
      signed: (!papers.length ? "None published yet" : done === papers.length ? "All accepted" : `${done} of ${papers.length} accepted`) + mine.map(s => `\n${s.title}, version ${s.version}, signed “${s.signed_name}” on ${day(s.accepted_at)}`).join("")
    });
    const item = part.firstElementChild, form = item.querySelector("form"), [yes, no] = form.querySelectorAll(".acts button");
    item.dataset.state = r.status;
    // Emails aren't verified, so access needs the code only the requester can see.
    const code = r.user_id.slice(0, 6).toUpperCase();
    const checked = r.status === "approved" || Boolean(r.license_key);
    form.querySelector("[data-code]").hidden = checked;
    if (r.status === "approved") { yes.hidden = true; no.textContent = "Remove access"; form.querySelector(".keys").textContent = "License key: " + r.license_key; }
    if (r.status === "declined") { yes.textContent = "Give access"; no.hidden = true; if (r.license_key) form.querySelector(".keys").textContent = "Giving access turns their old license key back on."; }
    item.querySelector(".move").hidden = !r.switch_requested_at;
    item.querySelector("[data-do=moved]").addEventListener("click", () => act(form, () => botty.call("finish_mac_switch", { p_user: r.user_id })));
    form.addEventListener("submit", e => {
      e.preventDefault();
      const status = e.submitter?.value || "approved";
      if (status === "approved" && !checked && form.elements.code.value.trim().toUpperCase() !== code) {
        form.querySelector(".say").textContent = !form.elements.code.value.trim() ? "Type the code from their access page first." : "That code doesn’t match this request. Someone else may have used this email, so don’t approve it.";
        return;
      }
      act(form, () => botty.call("review_request", { p_user: r.user_id, p_status: status }));
    });
    const reset = item.querySelector(".reset"), told = reset.querySelector("p");
    reset.querySelector("button").addEventListener("click", async e => {
      e.target.disabled = true;
      told.hidden = false;
      try { told.textContent = `Give them this reset code: ${await botty.call("issue_password_reset", { p_user: r.user_id })}. On the sign-in page they choose “Set a new one” and type it. It works once, for 24 hours. Make sure you’re really talking to them first.`; }
      catch (error) { told.textContent = error.message; }
      e.target.disabled = false;
    });
    // Nothing is emailed yet, so an admin passes the news on.
    const tell = item.querySelector(".tell"), page = new URL("access.html", location.href).href;
    const moved = r.switched_at && Date.now() - new Date(r.switched_at) < 7 * 864e5;
    tell.hidden = r.status !== "approved";
    tell.querySelector("p").textContent = moved ? `Your Harvest license key is ready for your new Mac. Your setup steps are here: ${page}` : `You’re approved for Harvest. Sign in here to start your setup: ${page}`;
    tell.querySelector("button").addEventListener("click", async e => {
      try { await navigator.clipboard.writeText(tell.querySelector("p").textContent); e.target.textContent = "Copied. Send it to them now"; }
      catch { getSelection().selectAllChildren(tell.querySelector("p")); e.target.textContent = "Selected. Copy it and send it to them"; }
    });
    // Ask once more before closing someone's access.
    no.addEventListener("click", e => {
      if (r.status !== "approved" || no.dataset.sure) return;
      e.preventDefault();
      no.dataset.sure = 1;
      no.textContent = "Yes, remove access";
      form.querySelector(".say").textContent = "This closes the download and guide, and turns off their license key. If their Harvest is running, it takes no new trades and stops within about 30 minutes, or later if a trade is open.";
    });
    return part;
  }));
};
const act = async (form, work) => {
  const say = form.querySelector(".say"), buttons = form.closest(".item").querySelectorAll("button");
  buttons.forEach(b => { b.disabled = true; });
  say.textContent = "";
  try { await work(); await loadRequests(); }
  catch (error) { say.textContent = error.message; buttons.forEach(b => { b.disabled = false; }); }
};

const money = amount => (amount > 0 ? "+" : amount < 0 ? "−" : "") + Math.abs(amount).toLocaleString("en-US", { style: "currency", currency: "USD" });
const make = (tag, text = "", name = "") => { const el = document.createElement(tag); el.textContent = text; el.className = name; return el; };
const gain = amount => amount > 0 ? "up" : amount < 0 ? "down" : "";
// One line for each kind of account.
const table = lines => {
  const scroll = make("div", "", "sums"), sums = make("table"), top = make("tr");
  top.append(...["Account", "Today", "This week", "This month", "All time", "Trades", "Won"].map(text => { const cell = make("th", text); cell.scope = "col"; return cell; }));
  sums.append(top, ...lines.map(line => {
    const row = make("tr"), kind = make("th", line.account_kind);
    kind.scope = "row";
    row.append(kind, ...[line.today, line.week, line.month, line.total].map(amount => make("td", money(amount), gain(amount))), make("td", line.trades), make("td", Math.round(line.wins / line.trades * 100) + "%"));
    return row;
  }));
  scroll.append(sums);
  return scroll;
};
const EVENTS = { opened: "Opened Harvest", started: "Pressed Start", stopped: "Harvest stopped", strategy: "Changed strategy", trade: "A trade opened", problem: "Problem" };
// The app reports every 5 minutes while it's open.
const online = person => person.last_seen && Date.now() - new Date(person.last_seen) < 12 * 60e3;
const doing = person => !person.has_access ? "No access" : !person.last_seen ? "No report yet" : !online(person) ? "Offline" : person.in_trade ? "In a trade" : person.running ? "Running" : "Open, not running";
const loadCustomers = async () => {
  try {
    const people = await botty.call("customer_activity"), all = new Map();
    for (const line of people.flatMap(p => p.results)) {
      const sum = all.get(line.account_kind) || { account_kind: line.account_kind };
      for (const key of ["today", "week", "month", "total", "trades", "wins"]) sum[key] = (sum[key] || 0) + line[key];
      all.set(line.account_kind, sum);
    }
    const running = people.filter(p => p.has_access && online(p) && p.running).length;
    $("active").textContent = !people.length ? "No customers yet." : `${people.length} customer${people.length === 1 ? "" : "s"}, ${running} running Harvest now.`;
    $("totals").replaceChildren();
    if (all.size) {
      const box = make("article", "", "item");
      box.append(make("h2", "Everyone together"), table([...all.values()].sort((a, b) => a.account_kind.localeCompare(b.account_kind))));
      $("totals").append(box);
    }
    $("people").replaceChildren(...people.map(p => {
      const part = copy("person", {
        name: p.name, email: p.email || "", state: doing(p),
        seen: p.last_seen ? day(p.last_seen) : "Nothing yet. Reports start once they accept sharing in the app’s Account setup.",
        setup: [p.strategy, p.account_kind, p.version && "Harvest " + p.version].filter(Boolean).join(", ") || "Unknown"
      });
      part.querySelector(".results").append(p.results.length ? table(p.results) : make("p", "No closed trades yet."));
      const fill = (name, rows) => {
        const box = part.querySelector(`[data-list=${name}]`);
        box.hidden = !rows.length;
        box.querySelector("ul").append(...rows);
      };
      fill("trades", p.trades.map(t => {
        const row = make("li");
        row.append(make("span", day(t.closed_at)), make("span", [t.side, t.strategy, t.account_kind].filter(Boolean).join(", ")), make("b", money(t.profit), gain(t.profit)));
        return row;
      }));
      fill("events", p.events.map(e => {
        const row = make("li");
        row.append(make("span", day(e.at)), make("span", (EVENTS[e.kind] || e.kind) + (e.detail ? ": " + e.detail : "")));
        return row;
      }));
      return part;
    }));
  } catch (error) { $("active").textContent = error.message; }
};

const loadPapers = async () => {
  const papers = await botty.rows("agreements?select=*&order=position,id");
  $("papers").replaceChildren(...papers.map(p => {
    const part = copy("paper", { title: p.title, state: p.published ? `Published, version ${p.version}` : "Not published" }), form = part.firstElementChild;
    form.elements.title.value = p.title;
    form.elements.body.value = p.body;
    form.elements.published.checked = p.published;
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const f = form.elements, button = form.querySelector("button"), say = form.querySelector(".say");
      button.disabled = true; say.textContent = ""; say.classList.remove("good");
      try {
        await botty.call("save_agreement", { p_id: p.id, p_title: f.title.value, p_body: f.body.value, p_position: p.position, p_published: f.published.checked });
        // Refresh only the saved one, so unsaved text in the others stays.
        const [now] = await botty.rows(`agreements?select=*&id=eq.${encodeURIComponent(p.id)}`);
        form.querySelector("h2").textContent = now.title;
        form.querySelector(".state").textContent = now.published ? `Published, version ${now.version}` : "Not published";
        done(say, "Saved.");
        await loadRequests();
      } catch (error) { say.textContent = error.message; }
      button.disabled = false;
    });
    return part;
  }));
};

const loadFiles = async () => {
  const [release, guide] = await Promise.all([botty.read("release.json").then(JSON.parse).catch(() => null), botty.call("guide_text").catch(() => null)]);
  $("release").textContent = release ? `Now offering version ${release.version} (${release.file}).` : "Nothing uploaded yet.";
  $("guided").textContent = guide ? "A guide is uploaded." : "Nothing uploaded yet.";
};
const uploads = {
  app: async file => {
    const version = (file.name.match(/^Harvest-(\d+\.\d+\.\d+)\.dmg$/) || [])[1];
    if (!version) throw new Error("The file’s name must look like Harvest-0.7.0.dmg.");
    const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const sha256 = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
    await botty.save(file.name, file, "application/x-apple-diskimage");
    await botty.save("release.json", new Blob([JSON.stringify({ version, file: file.name, sha256 })]), "application/json");
  },
  guide: async file => {
    const text = await file.text();
    if (!text.includes('id="step1"')) throw new Error("This doesn’t look like Harvest’s guide.html.");
    await botty.call("save_guide", { p_body: text });
  }
};

view.addEventListener("submit", async e => {
  const form = e.target, kind = form.dataset.form;
  if (!kind) return;
  e.preventDefault();
  const button = form.querySelector("button"), say = form.querySelector(".say");
  button.disabled = true; say.classList.remove("good"); say.textContent = kind === "enter" ? "" : "Uploading. Keep this page open.";
  try {
    if (kind === "enter") return await botty.google();
    await uploads[kind](form.elements.file.files[0]);
    form.reset();
    done(say, "Uploaded.");
    await loadFiles();
  } catch (error) { if (!botty.email && kind !== "enter") return show("enter"); say.textContent = error.message; }
  button.disabled = false;
});
view.addEventListener("click", e => {
  const tab = e.target.closest("[data-tab]");
  if (tab) pick(tab.dataset.tab);
  if (e.target.closest("[data-do=reload]")) load();
  if (e.target.closest("[data-do=recount]")) loadCustomers();
  if (e.target.closest("[data-do=refresh]")) loadRequests().catch(error => { $("total").textContent = error.message; });
});
$("out").addEventListener("click", async () => { await botty.signOut(); show("enter"); });
load();
}
