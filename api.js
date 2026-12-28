// A small client for the Supabase project in config.js. What each person can
// see is decided there, by website-access/setup.sql, not by these pages.
const botty = (() => {
  const { url, key } = BOTTY_CONFIG, STORE = "botty-session", SECRET = "botty-google";
  const say = {
    invalid_credentials: "That email and password don’t match.",
    user_already_exists: "There’s already an account for this email. Sign in instead.",
    email_exists: "There’s already an account for this email. Sign in instead.",
    email_address_invalid: "Check the email address and try again.",
    weak_password: "Use a longer password, at least 10 characters and at most 72.",
    unexpected_failure: "Something went wrong on our side. Try again in a few minutes.",
    validation_failed: "Check the email address and try again.",
    email_not_confirmed: "Open the link we emailed you, then sign in.",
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
    // Teammates have an account under their real address instead.
    signIn: async (email, password) => {
      try { await enter(await alias(email), password); }
      catch (error) { if (error.status !== 400) throw error; await enter(email, password); }
    },
    // Leaves for Google, which sends the person back here with a one-time code.
    // The code only works together with the secret kept in this tab.
    google: async () => {
      const web = bytes => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
      const secret = web(crypto.getRandomValues(new Uint8Array(48)));
      sessionStorage.setItem(SECRET, secret);
      const proof = web(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
      location.assign(url + "/auth/v1/authorize?" + new URLSearchParams({ provider: "google", redirect_to: location.origin + location.pathname, code_challenge: proof, code_challenge_method: "s256", prompt: "select_account" }));
    },
    // Finishes that when the person comes back. Does nothing on other visits.
    fromGoogle: async () => {
      const back = new URLSearchParams(location.search), code = back.get("code"), failed = back.get("error");
      if (!code && !failed) return;
      history.replaceState(null, "", location.pathname);
      const secret = sessionStorage.getItem(SECRET);
      sessionStorage.removeItem(SECRET);
      if (failed || !secret) throw new Error("The Google sign-in didn’t finish. Try again.");
      keep(await (await send("/auth/v1/token?grant_type=pkce", { body: { auth_code: code, code_verifier: secret }, signedIn: false })).json());
    },
    resetPassword: async (email, code, password) => {
      const answer = await (await send("/rest/v1/rpc/reset_password", { body: { p_email: email, p_code: code, p_password: password }, signedIn: false })).json();
      if (answer === "weak") throw new Error(say.weak_password);
      if (answer !== "ok") throw new Error("That email and code don’t match, or the code has expired. Check both, or ask for a new code.");
      await enter(await alias(email), password);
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
