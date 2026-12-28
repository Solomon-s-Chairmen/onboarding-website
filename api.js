// A small client for the Supabase project in config.js. What each person can
// see is decided there, by website-access/setup.sql, not by these pages.
const botty = (() => {
  const { url, key } = BOTTY_CONFIG, STORE = "botty-session";
  const say = {
    invalid_credentials: "That email and password don’t match.",
    user_already_exists: "There’s already an account for this email. Sign in instead.",
    email_exists: "There’s already an account for this email. Sign in instead.",
    email_address_invalid: "Check the email address and try again.",
    weak_password: "Use a longer password, at least 10 characters and at most 72.",
    unexpected_failure: "Something went wrong on our side. Try again in a few minutes.",
    validation_failed: "Check the email address and try again.",
    email_not_confirmed: "Open the link we emailed you, then sign in.",
    mfa_verification_failed: "That code isn’t right. Use the one showing now in your authenticator app.",
    mfa_challenge_expired: "That took too long. Type the code showing now.",
    over_request_rate_limit: "Too many tries. Wait a few minutes, then try again."
  };
  let session = null, renewing = null;
  try { session = JSON.parse(localStorage.getItem(STORE)); } catch {}

  const keep = next => {
    session = next && { access: next.access_token, refresh: next.refresh_token, email: next.user.app_metadata?.customer_email || next.user.email, ends: Date.now() + next.expires_in * 1000 };
    try { if (session) localStorage.setItem("botty-known", 1); session ? localStorage.setItem(STORE, JSON.stringify(session)) : localStorage.removeItem(STORE); } catch {}
  };

  const send = async (path, { method = "POST", body, headers = {}, signedIn = true } = {}) => {
    const all = { apikey: key, ...headers };
    if (signedIn) all.Authorization = "Bearer " + await token();
    const raw = body instanceof Blob;
    if (body && !raw) all["Content-Type"] = "application/json";
    let answer;
    try {
      answer = await fetch(url + path, { method, headers: all, body: raw ? body : body && JSON.stringify(body), cache: "no-store" });
    } catch {
      throw new Error("Couldn’t reach the server. Check your internet connection and try again.");
    }
    if (answer.ok) return answer;
    const problem = await answer.json().catch(() => ({}));
    if (answer.status === 401 && signedIn) keep(null);
    const code = problem.error_code || problem.code;
    const error = new Error(say[code] || (answer.status === 429 ? say.over_request_rate_limit : problem.msg || problem.message) || "Something went wrong. Try again.");
    error.status = answer.status;
    throw error;
  };

  // Tokens last an hour. Swap for a new one a minute before the end.
  const token = async () => {
    if (!session) throw new Error("Sign in again.");
    if (session.ends - Date.now() < 60000) {
      renewing = renewing || send("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: session.refresh }, signedIn: false })
        .then(async answer => keep(await answer.json()))
        .catch(error => { if (error.status >= 400 && error.status < 500 && error.status !== 429) { keep(null); throw new Error("Sign in again."); } throw error; })
        .finally(() => { renewing = null; });
      await renewing;
    }
    return session.access;
  };

  // Customers sign in with an address made from a hash of theirs. The reason is
  // in website-access/customer-signup/index.ts, which makes the same one.
  const alias = async email => {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase()));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 40) + "@customer.invalid";
  };
  const enter = async (email, password) => {
    const answer = await (await send("/auth/v1/token?grant_type=password", { body: { email, password }, signedIn: false })).json();
    if (!answer.access_token) throw new Error(say.email_not_confirmed);
    keep(answer);
  };
  const file = name => "customer/" + name.split("/").map(encodeURIComponent).join("/");

  return {
    ready: Boolean(url && key),
    get known() { try { return Boolean(localStorage.getItem("botty-known")); } catch { return false; } },
    get email() { return session && session.email; },
    signUp: async (email, password) => {
      await send("/functions/v1/customer-signup", { body: { email, password }, signedIn: false });
      await enter(await alias(email), password);
    },
    // Customers and the team share these pages, and only the team signs in with a
    // real address. Try the likelier one first, then the other.
    signIn: async (email, password, team = false) => {
      const ways = [await alias(email), email];
      if (team) ways.reverse();
      try { await enter(ways[0], password); }
      catch (error) { if (error.status !== 400) throw error; await enter(ways[1], password); }
    },
    resetPassword: async (email, code, password) => {
      const answer = await (await send("/rest/v1/rpc/reset_password", { body: { p_email: email, p_code: code, p_password: password }, signedIn: false })).json();
      if (answer === "weak") throw new Error(say.weak_password);
      if (answer !== "ok") throw new Error("That email and code don’t match, or the code has expired. Check both, or ask for a new code.");
      await enter(await alias(email), password);
    },
    // Admins also sign in with a code from an authenticator app. This gives the
    // one they set up, if any.
    codeApp: async () => {
      const { factors = [] } = await (await send("/auth/v1/user", { method: "GET" })).json();
      const apps = factors.filter(f => f.factor_type === "totp"), ready = apps.find(f => f.status === "verified");
      // Setups that were never finished would block a new one.
      if (!ready) for (const f of apps) await send("/auth/v1/factors/" + f.id, { method: "DELETE" });
      return ready && ready.id;
    },
    addCodeApp: async () => (await send("/auth/v1/factors", { body: { factor_type: "totp", friendly_name: "Botty admin", issuer: "Botty admin" } })).json(),
    enterCode: async (id, code) => {
      const { id: challenge_id } = await (await send(`/auth/v1/factors/${id}/challenge`)).json();
      keep(await (await send(`/auth/v1/factors/${id}/verify`, { body: { challenge_id, code } })).json());
    },
    signOut: async () => {
      try { await send("/auth/v1/logout?scope=local"); } catch {}
      keep(null);
    },
    call: async (name, values = {}) => {
      const text = await (await send("/rest/v1/rpc/" + name, { body: values })).text();
      return text ? JSON.parse(text) : null;
    },
    rows: async query => (await send("/rest/v1/" + query, { method: "GET" })).json(),
    read: async name => (await send("/storage/v1/object/authenticated/" + file(name), { method: "GET" })).text(),
    save: (name, blob, type) => send("/storage/v1/object/" + file(name), { body: blob, headers: { "x-upsert": "true", "Content-Type": type, "cache-control": "max-age=0" } }),
    // A download link that works for two minutes.
    link: async name => {
      const { signedURL } = await (await send("/storage/v1/object/sign/" + file(name), { body: { expiresIn: 120 } })).json();
      return `${url}/storage/v1${signedURL}&download=${encodeURIComponent(name)}`;
    }
  };
})();
