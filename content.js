const PLACE_ABOVE_MODULES = true;

(function () {
  const DEFAULT = {
    enabled: true,
    rules: [{ domain: "wikipedia.org", weight: 10 }]
  };
  let STATE = { ...DEFAULT };

  // tiny gold badge 
  function addPinnedBadge(resultEl) {
    if (!resultEl || resultEl.querySelector(".sb-pinned")) return;
    const tag = document.createElement("span");
    tag.className = "sb-pinned";
    tag.style.cssText = [
      "display:inline-block",
      "width:10px",
      "height:10px",
      "margin-left:6px",
      "border-radius:50%",
      "background-color:gold",
      "vertical-align:middle"
    ].join(";");
    const h3 = resultEl.querySelector("h3");
    if (h3 && h3.parentElement) h3.parentElement.appendChild(tag);
    else resultEl.appendChild(tag);
  }

  function log() {
    var args = Array.prototype.slice.call(arguments);
    args.unshift("[SearchBoost]");
    console.log.apply(console, args);
  }
  function hostOf(url) { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } }
  function matchesRule(host, ruleDomain) {
    return host === ruleDomain || host.endsWith("." + ruleDomain);
  }
  function scoreUrl(url) {
    var h = hostOf(url);
    if (!h) return 0;
    var s = 0;
    for (var i = 0; i < (STATE.rules || []).length; i++) {
      var rd = String(STATE.rules[i].domain || "")
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "")
        .toLowerCase();
      if (!rd) continue;
      if (matchesRule(h, rd)) s += (Number(STATE.rules[i].weight) || 1);
    }
    return s;
  }

  // organic = a direct child of #rso that has a normal external tit  // ---- UTIL ----le link
  function isOrganicDirect(node) {
    if (!node || node.nodeType !== 1) return false;
    var a = node.querySelector("h3 a[href], a[href] h3");
    if (!a) return false;
    a = a.closest("a[href]");
    if (!a) return false;
    var h = hostOf(a.href);
    if (!h || /\.google\./.test(h) || h === "webcache.googleusercontent.com") return false;
    if (node.matches("[data-text-ad]")) return false;
    return true;
  }

  function findRSO() {
    return document.getElementById("rso") || document.querySelector("#search #rso");
  }

  function collectDirectOrganic(rso) {
    var kids = Array.prototype.slice.call(rso.children);
    var out = [];
    for (var i = 0; i < kids.length; i++) {
      if (isOrganicDirect(kids[i])) out.push(kids[i]);
    }
    return out;
  }

  function firstOrganicChild(rso) {
    var kids = Array.prototype.slice.call(rso.children);
    for (var i = 0; i < kids.length; i++) {
      if (isOrganicDirect(kids[i])) return kids[i];
    }
    return null;
  }

  function titleHref(node) {
    var a = node.querySelector("h3 a[href], a[href] h3");
    a = a && a.closest("a[href]");
    return a ? a.href : "";
  }

  var obs = null;
  var IN_REORDER = false;
  var lastSig = "";

  function signature(rso) {
    var kids = Array.prototype.slice.call(rso.children);
    var hrefs = [];
    for (var i = 0; i < kids.length; i++) {
      if (!isOrganicDirect(kids[i])) continue;
      hrefs.push(titleHref(kids[i]));
    }
    return hrefs.join(" | ");
  }

  function reorderOnce() {
    if (IN_REORDER) return;
    if (!STATE.enabled) return; // respect popup toggle

    var rso = findRSO();
    if (!rso) { log("no #rso yet"); return; }

    var org = collectDirectOrganic(rso);
    if (!org.length) { log("no organic children found"); return; }

    var sig = signature(rso);
    if (sig === lastSig) return;

    // split into preferred / others (stable order)
    var preferred = [], others = [];
    for (var i = 0; i < org.length; i++) {
      var href = titleHref(org[i]);
      var sc = scoreUrl(href);
      if (sc > 0) preferred.push(org[i]); else others.push(org[i]);
    }

    log("organic:", org.length, "preferred:", preferred.length, "others:", others.length);

    if (!preferred.length) { lastSig = sig; return; }

    // anchor: either very top (above modules) or first organic
    var anchor = PLACE_ABOVE_MODULES ? (findRSO().firstElementChild || null) : firstOrganicChild(findRSO());
    if (!anchor) { lastSig = sig; return; }

    IN_REORDER = true;
    if (obs) obs.disconnect();

    for (var p = 0; p < preferred.length; p++) {
      addPinnedBadge(preferred[p]);             // gold dot
      rso.insertBefore(preferred[p], anchor);   // move
      log("moved:", titleHref(preferred[p]));
    }

    IN_REORDER = false;
    if (obs) obs.observe(rso, { childList: true, subtree: true });

    lastSig = signature(rso);
  }

  function kick() {
    // guard: only run on google web search result pages
    var isGoogle = /(^|\.)google\.[a-z.]+$/i.test(location.hostname) || location.hostname === "www.google.com";
    var params = new URLSearchParams(location.search);
    var isWeb = location.pathname === "/search" && !params.get("tbm");
    if (!isGoogle || !isWeb) { log("page not supported:", location.href); return; }

    log("boot on", location.href);

    // a few retries because Google lazy-renders #rso
    var tries = 0, maxTries = 10;
    var t = setInterval(function () {
      tries++; reorderOnce();
      if (tries >= maxTries) clearInterval(t);
    }, 250);

    var rso = findRSO() || document.documentElement;
    obs = new MutationObserver(function () {
      if (IN_REORDER) return;
      requestAnimationFrame(reorderOnce);
    });
    obs.observe(rso, { childList: true, subtree: true });
  }

  function loadSettings(cb) {
    if (!chrome.storage || !chrome.storage.sync) { cb && cb(); return; }
    chrome.storage.sync.get(DEFAULT, (st) => {
      STATE.enabled = typeof st.enabled === "boolean" ? st.enabled : DEFAULT.enabled;
      STATE.rules = Array.isArray(st.rules) ? st.rules : DEFAULT.rules;
      cb && cb();
    });
  }
  function watchSettings() {
    if (!chrome.storage || !chrome.storage.onChanged) return;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      if (changes.enabled) STATE.enabled = changes.enabled.newValue;
      if (changes.rules)   STATE.rules   = changes.rules.newValue || [];
      // apply immediately
      requestAnimationFrame(reorderOnce);
    });
  }

  function start() { kick(); watchSettings(); }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => loadSettings(start));
  } else {
    loadSettings(start);
  }
})();
