(function () {
  "use strict";

  var DATA = window.CB_DATA;
  var KEY = "campusbite.v2";
  var START = 19 * 60 + 15;   // 7:15 PM in minutes after midnight
  var LAST = 60;              // every listing has closed by this demo minute
  var CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  var desktop = window.matchMedia("(min-width: 960px)");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- state ---------- */

  function fresh() { return { startedAt: Date.now(), skipMin: 0, reservations: [] }; }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && isFinite(s.startedAt) && isFinite(s.skipMin) && Array.isArray(s.reservations)) {
        s.reservations = s.reservations.filter(function (r) { return r && find(r.listingId); });
        return s;
      }
    } catch (e) { /* unreadable or unavailable storage: start over in memory */ }
    return fresh();
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  var state = load();
  save();

  var filter = { category: "", place: "" };
  var confirming = null;      // listing id with the confirm panel open
  var route = { view: "tonight", id: null };
  var lastLeft = {};          // listing id -> portions left at last render
  var rolled = {};            // ids whose count dropped in this render
  var newTicket = null;
  var cameFromList = false;
  var closedOpen = false;
  var toastTimer;

  /* ---------- rules ---------- */

  function find(id) { return DATA.filter(function (l) { return l.id === id; })[0]; }
  function now() { return Math.max(0, Math.floor((Date.now() - state.startedAt) / 60000) + state.skipMin); }
  function held(id) {
    return state.reservations.filter(function (r) { return r.listingId === id && r.status !== "cancelled"; })[0];
  }
  function claimedByOthers(l) {
    var t = now();
    var scheduled = l.othersAt.filter(function (m) { return m <= Math.min(t, l.endMin); }).length;
    return Math.min(scheduled, l.portions - (held(l.id) ? 1 : 0));
  }
  function left(l) { return l.portions - (held(l.id) ? 1 : 0) - claimedByOthers(l); }
  function isClosed(l) { return now() >= l.endMin; }
  function blocked(l) {
    if (isClosed(l)) return "Pickup window closed";
    if (held(l.id)) return "You already reserved this";
    if (left(l) <= 0) return "Sold out";
    return "";
  }
  function isOpen(l) { return !isClosed(l) && (left(l) > 0 || !!held(l.id)); }
  function ticketState(r) {
    if (r.status === "picked") return "picked";
    if (r.status === "cancelled") return "cancelled";
    return isClosed(find(r.listingId)) ? "expired" : "active";
  }
  function activeTickets() { return state.reservations.filter(function (r) { return ticketState(r) === "active"; }); }

  /* ---------- formatting ---------- */

  function clock(min) {
    var t = (START + min) % 1440;
    var h = Math.floor(t / 60);
    var m = t % 60;
    return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h >= 12 ? "PM" : "AM");
  }
  function money(cents) { return "$" + (cents / 100).toFixed(2); }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function esc(v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function photo(l, extra, flip) {
    return '<span class="ph ph-' + l.id + (extra ? " " + extra : "") + '"' + (flip ? ' data-flip-id="photo-' + l.id + '"' : "") +
      '><img src="img/' + l.id + '.jpg" alt=""></span>';
  }
  function badge(l) {
    if (held(l.id)) return '<span class="status mine">Reserved</span>';
    if (isClosed(l)) return '<span class="status gone">Closed</span>';
    if (left(l) <= 0) return '<span class="status gone">Sold out</span>';
    if (l.endMin - now() <= 10) return '<span class="status soon">Closing soon</span>';
    return "";
  }
  function countHtml(l) {
    return '<span class="count num" data-count="' + l.id + '"><span>' + left(l) + "</span></span> left";
  }

  /* ---------- motion (all optional) ---------- */

  function motion() { return window.gsap && !reduced.matches ? window.gsap : null; }
  var flipReady = false;
  function flip() {
    if (!window.Flip || !motion()) return null;
    if (!flipReady) { window.gsap.registerPlugin(window.Flip); flipReady = true; }
    return window.Flip;
  }

  function rollCounts() {
    var g = motion();
    Object.keys(rolled).forEach(function (id) {
      if (g) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-count="' + id + '"] > span'), function (el) {
          g.from(el, { yPercent: -100, duration: .28, ease: "power2.out" });
        });
      }
    });
    rolled = {};
  }

  /* ---------- rendering ---------- */

  function sortedOpen(list) {
    return list.slice().sort(function (a, b) { return a.endMin - b.endMin; });
  }
  function filtered() {
    return DATA.filter(function (l) {
      return (!filter.category || l.category === filter.category) && (!filter.place || l.place === filter.place);
    });
  }
  function selectedId() {
    if (route.id) return route.id;
    if (!desktop.matches) return null;
    var open = sortedOpen(filtered().filter(isOpen));
    var any = open[0] || sortedOpen(filtered())[0];
    return any ? any.id : null;
  }

  function rowHtml(l) {
    var gone = !isOpen(l);
    var current = desktop.matches && selectedId() === l.id;
    return "<li><a class=\"row" + (gone ? " gone" : "") + '" href="#/meal/' + l.id + '" data-key="row-' + l.id + '"' +
      (current ? ' aria-current="true"' : "") + ">" +
      photo(l, "", true) +
      '<span class="row-body">' +
        '<span class="row-title">' + esc(l.name) + "</span>" +
        '<span class="row-line"><span>' + esc(l.place) + '</span><span class="row-price num">' + money(l.price) + "</span></span>" +
        '<span class="row-meta"><span class="num">' + (isClosed(l) ? "Closed at " : "Until ") + clock(l.endMin) + "</span>" +
          (isClosed(l) ? "" : "<span>" + countHtml(l) + "</span>") + badge(l) +
        "</span>" +
      "</span></a></li>";
  }

  function renderFilters() {
    var cats = ["", "Reheatable", "Vegetables", "Fruit", "Ready to eat", "Frozen meat"];
    $("chips").innerHTML = cats.map(function (c) {
      return '<button type="button" class="chip" data-cat="' + esc(c) + '" data-key="chip-' + esc(c) + '" aria-pressed="' +
        (filter.category === c) + '">' + (c || "All") + "</button>";
    }).join("");
    var places = DATA.map(function (l) { return l.place; }).filter(function (p, i, a) { return a.indexOf(p) === i; });
    $("place").innerHTML = '<option value="">All dining spots</option>' + places.map(function (p) {
      return '<option value="' + esc(p) + '"' + (filter.place === p ? " selected" : "") + ">" + esc(p) + "</option>";
    }).join("");
  }

  function renderList() {
    var everythingOpen = DATA.filter(isOpen);
    var spots = everythingOpen.map(function (l) { return l.place; }).filter(function (p, i, a) { return a.indexOf(p) === i; });
    $("summary").textContent = everythingOpen.length
      ? plural(everythingOpen.length, "meal") + " from " + plural(spots.length, "dining spot")
      : "Nothing left to reserve";

    var list = filtered();
    var open = sortedOpen(list.filter(isOpen));
    var gone = sortedOpen(list.filter(function (l) { return !isOpen(l); }));
    var html = "";

    if (!everythingOpen.length) {
      html += '<div class="empty"><h2>Tonight\'s pickups have closed</h2><p>Run the evening again from 7:15 PM.</p>' +
        '<button type="button" class="btn primary" data-act="restart" data-key="restart">Restart tonight\'s demo</button></div>';
    } else if (!list.length) {
      html += '<div class="empty"><h2>No meals match</h2><p>Try another food type or dining spot.</p>' +
        '<button type="button" class="btn secondary" data-act="clear" data-key="clear">Clear filters</button></div>';
    } else if (open.length) {
      html += '<ul class="rows">' + open.map(rowHtml).join("") + "</ul>";
    }
    if (gone.length) {
      html += '<details class="closed-group"' + (closedOpen ? " open" : "") + '><summary data-key="closed">Closed or sold out (' + gone.length +
        ')</summary><ul class="rows">' + gone.map(rowHtml).join("") + "</ul></details>";
    }
    $("list").innerHTML = html;
    var details = $("list").querySelector("details");
    if (details) details.addEventListener("toggle", function () { closedOpen = details.open; });
  }

  function actionHtml(l) {
    var why = blocked(l);
    if (held(l.id)) {
      return '<div class="action"><div><p class="sub">You reserved this.</p>' +
        '<a class="btn primary" href="#/pickups" data-key="see-code">See your pickup code</a></div></div>';
    }
    if (why) {
      return '<div class="action"><div><button type="button" class="btn primary" disabled>' + why + "</button></div></div>";
    }
    if (confirming === l.id) {
      return '<div class="action confirming" role="group" aria-labelledby="confirmTitle"><div>' +
        '<h3 id="confirmTitle">Confirm pickup</h3>' +
        '<p class="sum"><span>' + esc(l.name) + '</span><span class="num">' + money(l.price) + "</span></p>" +
        '<p class="sub">' + esc(l.place) + ", by " + clock(l.endMin) + ". Payment is simulated. No card is charged.</p>" +
        '<p class="sub"><b>Allergens (sample):</b> ' + (l.allergens.length ? l.allergens.join(", ") : "none listed") + ".</p>" +
        '<button type="button" class="btn primary" data-act="pay" data-key="pay">Pay ' + money(l.price) + " and reserve</button>" +
        '<button type="button" class="btn text" data-act="unconfirm" data-key="unconfirm">Cancel</button></div></div>';
    }
    return '<div class="action"><div><button type="button" class="btn primary" data-act="reserve" data-key="reserve">Reserve for ' +
      money(l.price) + "</button></div></div>";
  }

  function renderDetail() {
    var el = $("detail");
    var id = route.view === "tonight" ? selectedId() : null;
    if (!id) { el.hidden = true; el.innerHTML = ""; delete el.dataset.id; return; }
    var l = find(id);
    var changed = el.dataset.id !== id;
    var allergens = l.allergens.length
      ? '<ul class="allergens">' + l.allergens.map(function (a) { return "<li>" + a + "</li>"; }).join("") + "</ul>"
      : "<p>No allergens listed in the sample data</p>";
    el.innerHTML =
      '<div class="detail-bar"><button type="button" class="btn text back" data-act="back" data-key="back">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>Back</button></div>' +
      photo(l, "hero", true) +
      '<div class="detail-body">' +
        "<div>" +
          '<h2 id="detailTitle" tabindex="-1" data-key="detail-title">' + esc(l.name) + "</h2>" +
          '<p class="price-line"><strong class="num">' + money(l.price) + '</strong><span class="num">usually ' + money(l.usualPrice) + " (sample)</span></p>" +
          '<p class="when num">' + esc(l.place) + ", " + (isClosed(l) ? "closed at " : "pick up by ") + clock(l.endMin) + "</p>" +
          '<p class="sub">' + (isClosed(l) ? "This pickup window has ended." : countHtml(l) + ". One portion per student.") + "</p>" +
        "</div>" +
        '<dl class="facts">' +
          "<div><dt>Allergens (sample data)</dt><dd>" + allergens + '<p class="sub">Always confirm with dining staff.</p></dd></div>' +
          "<div><dt>What it is</dt><dd>" + esc(l.desc) + "</dd></div>" +
          "<div><dt>Pickup spot (sample)</dt><dd>" + esc(l.place) + ", " + esc(l.spot.toLowerCase()) + "</dd></div>" +
        "</dl>" +
      "</div>" +
      actionHtml(l);
    el.dataset.id = id;
    el.hidden = false;
    if (changed) el.scrollTop = 0;
  }

  function ticketHtml(r) {
    var l = find(r.listingId);
    var mins = l.endMin - now();
    return '<article class="ticket" data-ticket="' + r.id + '">' +
      '<div class="ticket-top">' + photo(l) + "<div><h3>" + esc(l.name) + '</h3><p class="sub num">' + money(l.price) + " paid (simulated)</p></div></div>" +
      '<div class="ticket-code"><p>Pickup code</p><strong class="num">' + esc(r.code) + "</strong></div>" +
      '<div class="ticket-info"><p><b>' + esc(l.place) + "</b>, " + esc(l.spot.toLowerCase()) + "</p>" +
        '<p class="num">Pick up by ' + clock(l.endMin) + "</p>" +
        '<p class="left num">' + mins + " min left</p></div>" +
      '<div class="tear"></div>' +
      '<div class="ticket-actions"><p class="sub">Show this code at pickup.</p>' +
        '<button type="button" class="btn primary" data-act="picked" data-id="' + r.id + '" data-key="picked-' + r.id + '">Mark as picked up</button>' +
        '<button type="button" class="btn text" data-act="cancel" data-id="' + r.id + '" data-key="cancel-' + r.id + '">Cancel reservation</button>' +
      "</div></article>";
  }

  function renderPickups() {
    var all = state.reservations.slice().reverse();
    var active = all.filter(function (r) { return ticketState(r) === "active"; });
    var past = all.filter(function (r) { return ticketState(r) !== "active"; });
    var labels = {
      picked: ['<span class="status mine">Picked up</span>', ""],
      expired: ['<span class="status gone">Expired</span>', "The pickup window closed."],
      cancelled: ['<span class="status gone">Cancelled</span>', ""]
    };
    var html = '<h1 id="pickupsTitle" tabindex="-1">My pickups</h1>';
    if (!active.length) {
      html += '<div class="empty"><h2>' + (past.length ? "No active pickups" : "No pickups yet") +
        '</h2><p>Reserve a meal and your pickup code appears here.</p><a class="btn primary" href="#/tonight" data-key="browse">Browse tonight\'s meals</a></div>';
    } else {
      html += active.map(ticketHtml).join("");
    }
    if (past.length) {
      html += '<div class="earlier"><h2>Earlier</h2><ul>' + past.map(function (r) {
        var s = labels[ticketState(r)];
        return "<li><b>" + esc(find(r.listingId).name) + '</b><span class="sub num">' + esc(r.code) + (s[1] ? ". " + s[1] : "") + "</span>" + s[0] + "</li>";
      }).join("") + "</ul></div>";
    }
    $("view-pickups").innerHTML = html;
  }

  function impact() {
    var kept = state.reservations.filter(function (r) { var s = ticketState(r); return s === "active" || s === "picked"; });
    return kept.reduce(function (t, r) {
      var l = find(r.listingId);
      t.meals += 1;
      t.saved += l.usualPrice - l.price;
      t.lb += l.weightLb;
      return t;
    }, { meals: 0, saved: 0, lb: 0 });
  }

  function figureText(kind, v) {
    if (kind === "saved") return money(Math.round(v));
    if (kind === "lb") return v.toFixed(1);
    return String(Math.round(v));
  }

  function renderImpact(countUp) {
    var t = impact();
    var total = DATA.reduce(function (n, l) { return n + l.portions; }, 0);
    var claimed = DATA.reduce(function (n, l) { return n + claimedByOthers(l) + (held(l.id) ? 1 : 0); }, 0);
    function figure(kind, value, label) {
      return '<li><strong class="num" data-figure="' + kind + '" data-value="' + value + '">' + figureText(kind, value) + "</strong><span>" + label + "</span></li>";
    }
    $("view-impact").innerHTML =
      '<h1 id="impactTitle" tabindex="-1">Your impact</h1>' +
      '<ul class="figures">' +
        figure("meals", t.meals, t.meals === 1 ? "meal rescued" : "meals rescued") +
        figure("saved", t.saved, "saved vs. usual price") +
        figure("lb", t.lb, "lb of food kept from the trash") +
      "</ul>" +
      '<p class="note">Demo figures from sample data. Not real CampusBite results.</p>' +
      '<div class="tonight-share"><h2>Tonight in this demo</h2>' +
        '<p class="num">' + claimed + " of " + total + " portions claimed</p>" +
        '<progress max="' + total + '" value="' + claimed + '" aria-label="Portions claimed tonight"></progress>' +
        '<ul class="how"><li>Rescued counts your active and picked-up reservations.</li>' +
        "<li>Savings compare the price with a sample usual price.</li>" +
        "<li>Weight is a sample estimate for each portion.</li>" +
        "<li>Other students' claims are simulated.</li></ul></div>";

    var g = motion();
    if (countUp && g) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-figure]"), function (el) {
        var box = { v: 0 };
        var end = Number(el.dataset.value);
        if (!end) return;
        el.textContent = figureText(el.dataset.figure, 0);
        g.to(box, { v: end, duration: .7, ease: "power2.out",
          onUpdate: function () { el.textContent = figureText(el.dataset.figure, box.v); },
          onComplete: function () { el.textContent = figureText(el.dataset.figure, end); } });
      });
    }
  }

  function renderShell() {
    $("clockText").textContent = clock(now());
    $("demoNow").textContent = clock(now());
    $("skip").disabled = now() >= LAST;
    var n = activeTickets().length;
    $("badge").hidden = !n;
    $("badge").textContent = n;
    Array.prototype.forEach.call(document.querySelectorAll("[data-tab]"), function (a) {
      if (a.dataset.tab === route.view) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    var overlay = route.view === "tonight" && !!route.id && !desktop.matches;
    document.documentElement.classList.toggle("detail-open", overlay);
    [document.querySelector(".top"), document.querySelector(".tabs"), $("listCol"), document.querySelector(".foot")]
      .forEach(function (el) { el.inert = overlay; });
  }

  function render(countUp) {
    var focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;

    DATA.forEach(function (l) {
      var n = left(l);
      if (lastLeft[l.id] !== undefined && n < lastLeft[l.id]) rolled[l.id] = true;
      lastLeft[l.id] = n;
    });

    $("view-tonight").hidden = route.view !== "tonight";
    $("view-pickups").hidden = route.view !== "pickups";
    $("view-impact").hidden = route.view !== "impact";
    renderShell();
    if (route.view === "tonight") { renderFilters(); renderList(); }
    renderDetail();
    if (route.view === "pickups") renderPickups();
    if (route.view === "impact") renderImpact(countUp);
    rollCounts();

    if (focusKey) {
      var again = document.querySelector('[data-key="' + focusKey + '"]');
      if (again && again !== document.activeElement) again.focus({ preventScroll: true });
    }
  }

  /* ---------- routing ---------- */

  function parse() {
    var parts = location.hash.replace(/^#\/?/, "").split("/");
    if (parts[0] === "meal" && find(parts[1])) return { view: "tonight", id: parts[1] };
    if (parts[0] === "pickups" || parts[0] === "impact") return { view: parts[0], id: null };
    return { view: "tonight", id: null };
  }

  function onRoute(initial) {
    if (location.hash === "#main") { $("main").focus(); return; }
    var prev = route;
    route = parse();
    if (confirming !== route.id) confirming = null;
    cameFromList = !initial && prev.view === "tonight" && !prev.id && !!route.id;

    var opening = !initial && !desktop.matches && !prev.id && route.id;
    var closing = !initial && !desktop.matches && prev.id && !route.id && route.view === "tonight";
    var F = flip();
    var snapshot = null;
    if (F && opening) {
      var tile = document.querySelector('#list [data-flip-id="photo-' + route.id + '"]');
      if (tile && tile.offsetParent) snapshot = F.getState(tile);
    }
    if (F && closing) {
      var hero = $("detail").querySelector(".hero");
      if (hero) snapshot = F.getState(hero);
    }

    render(route.view === "impact" && prev.view !== "impact");

    var g = motion();
    if (F && snapshot) {
      var target = opening
        ? $("detail").querySelector(".hero")
        : document.querySelector('#list [data-flip-id="photo-' + prev.id + '"]');
      if (target && (opening || target.offsetParent)) {
        F.from(snapshot, { targets: target, duration: .28, ease: "power2.out", scale: true, zIndex: 40, clearProps: "transform,zIndex" });
      }
    } else if (g && desktop.matches && route.id && prev.id !== route.id) {
      g.fromTo($("detail").children, { opacity: 0 }, { opacity: 1, duration: .16, clearProps: "opacity" });
    }

    if (initial) return;
    if (route.view !== prev.view) window.scrollTo(0, 0);

    if (route.id) {
      if (!desktop.matches) $("detailTitle").focus({ preventScroll: true });
    } else if (prev.id && route.view === "tonight") {
      var row = document.querySelector('[data-key="row-' + prev.id + '"]');
      if (row) row.focus({ preventScroll: true });
    } else if (route.view !== prev.view) {
      var title = $(route.view + "Title");
      if (title) title.focus({ preventScroll: true });
    }

    if (route.view === "pickups" && newTicket) animateTicket(newTicket);
    newTicket = null;
  }

  function animateTicket(id) {
    var el = document.querySelector('[data-ticket="' + id + '"]');
    var g = motion();
    if (!el || !g) return;
    g.timeline()
      .from(el, { y: 24, opacity: 0, duration: .36, ease: "power2.out", clearProps: "transform,opacity" })
      .from(el.querySelector(".ticket-code strong"), { opacity: 0, duration: .2, clearProps: "opacity" }, "-=.08");
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function back() {
    if (cameFromList) history.back();
    else go("#/tonight");
  }

  /* ---------- actions ---------- */

  function say(message) {
    var t = $("toast");
    t.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.textContent = ""; }, 3000);
  }

  function newCode() {
    var code;
    do {
      var bytes = new Uint8Array(4);
      window.crypto.getRandomValues(bytes);
      code = "CB-" + Array.prototype.map.call(bytes, function (b) { return CODE_CHARS[b % CODE_CHARS.length]; }).join("");
    } while (state.reservations.some(function (r) { return r.code === code; }));
    return code;
  }

  function pay(id) {
    var l = find(id);
    confirming = null;
    if (blocked(l)) { render(); say(blocked(l)); return; }
    var r = { id: "r" + Date.now().toString(36), listingId: id, code: newCode(), madeAtMin: now(), status: "active" };
    state.reservations.push(r);
    save();
    newTicket = r.id;
    say("Reserved. Code " + r.code);
    go("#/pickups");
  }

  function setStatus(id, status, message) {
    var r = state.reservations.filter(function (x) { return x.id === id; })[0];
    if (!r || ticketState(r) !== "active") { render(); return; }
    r.status = status;
    save();
    render();
    $("pickupsTitle").focus({ preventScroll: true });
    say(message);
  }

  function restart() {
    state = fresh();
    save();
    filter = { category: "", place: "" };
    confirming = null;
    lastLeft = {};
    closedOpen = false;
    go("#/tonight");
    render();
    say("Demo reset to 7:15 PM");
  }

  document.addEventListener("click", function (e) {
    var chip = e.target.closest("[data-cat]");
    if (chip) {
      filter.category = chip.dataset.cat;
      if (desktop.matches && route.id) go("#/tonight"); else render();
      return;
    }
    var row = e.target.closest("a.row");
    if (row && desktop.matches) {
      // Swap the side panel without stacking history entries.
      e.preventDefault();
      history.replaceState(null, "", row.getAttribute("href"));
      onRoute(false);
      return;
    }
    var b = e.target.closest("[data-act]");
    if (!b) return;
    var act = b.dataset.act;
    var id = route.view === "tonight" ? selectedId() : null;
    if (act === "back") back();
    else if (act === "clear") { filter = { category: "", place: "" }; render(); }
    else if (act === "restart") restart();
    else if (act === "reserve") {
      confirming = id;
      route.id = route.id || id;
      render();
      var payButton = document.querySelector('[data-act="pay"]');
      if (payButton) payButton.focus();
    }
    else if (act === "unconfirm") {
      confirming = null;
      render();
      var reserve = document.querySelector('[data-act="reserve"]');
      if (reserve) reserve.focus();
    }
    else if (act === "pay") pay(id);
    else if (act === "picked") setStatus(b.dataset.id, "picked", "Marked as picked up");
    else if (act === "cancel") setStatus(b.dataset.id, "cancelled", "Reservation cancelled");
  });

  $("place").addEventListener("change", function (e) {
    filter.place = e.target.value;
    if (desktop.matches && route.id) go("#/tonight"); else render();
  });
  $("place").dataset.key = "place";

  $("clock").addEventListener("click", function () { renderShell(); $("demoSheet").showModal(); });
  $("skip").addEventListener("click", function () {
    state.skipMin += 15;
    save();
    render();
    say("Skipped to " + clock(now()));
  });
  $("restartOpen").addEventListener("click", function () { $("demoSheet").close(); $("resetDialog").showModal(); });
  $("resetOpen").addEventListener("click", function () { $("resetDialog").showModal(); });
  $("resetConfirm").addEventListener("click", function () { $("resetDialog").close(); restart(); });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
    if (confirming) { confirming = null; render(); }
    else if (route.id && !desktop.matches) back();
  });

  window.addEventListener("hashchange", function () { onRoute(false); });
  desktop.addEventListener("change", function () { render(); });

  // Re-render only when the demo minute changes, so focus and scroll stay put.
  var shownMinute = now();
  function tick() {
    if (now() !== shownMinute) { shownMinute = now(); render(); }
  }
  setInterval(tick, 5000);
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("storage", function (e) { if (e.key === KEY) { state = load(); render(); } });

  route = parse();
  onRoute(true);
})();
