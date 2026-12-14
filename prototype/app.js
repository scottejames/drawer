// Drawer prototype, round 2. Plain JS, no build step, works from file://.
// ?as=sam|jo|izzy picks who you are; ?view=desk picks the desktop layout; ?reset=1 restores the fake data.
(function () {
  'use strict';

  var SEED = window.FB_SEED;
  var STORE_KEY = 'fb-proto-r2b';
  var SWITCH_KEY = 'fb-proto-switch';
  var params = new URLSearchParams(location.search);
  // Prototype switcher (proto-switch.js) can override the URL, for hosts that drop query strings.
  try {
    var ov = JSON.parse(localStorage.getItem(SWITCH_KEY) || '{}');
    ['as', 'view', 'reset'].forEach(function (k) { if (ov[k] && !params.get(k)) params.set(k, ov[k]); });
    if (ov.reset) { delete ov.reset; localStorage.setItem(SWITCH_KEY, JSON.stringify(ov)); }
  } catch (e) { /* ignore */ }
  var MEMBERS = Object.keys(SEED.members);
  var VIEWER = MEMBERS.indexOf(params.get('as')) >= 0 ? params.get('as') : 'sam';
  var DESK = params.get('view') === 'desk';

  var CTX = {
    phone: { icon: '📞', chip: 'Phone and a few minutes', short: 'Phone call' },
    out: { icon: '🚗', chip: 'Out and about', short: 'Out and about' },
    computer: { icon: '💻', chip: 'At a computer', short: 'At a computer' },
    home: { icon: '🏠', chip: 'At home', short: 'At home' }
  };
  var ORDER = ['p-car', 'p-boiler', 'p-bins', 'p-dentist', 'p-sf', 'p-jopresent', 'p-izzy21', 'p-xmas', 'p-fence', 'p-passport'];
  var TODAY = isoToDate(SEED.today);

  // ---------- state ----------
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fresh() {
    var s = clone({
      facts: SEED.facts, steps: SEED.steps, projects: SEED.projects, ideas: SEED.ideas,
      things: SEED.things, activity: SEED.activity
    });
    s.seen = {};
    s.ctx = {};
    s.seq = 1;
    s.tick = 100;
    s.order = ORDER.slice();
    return s;
  }
  function load() {
    if (params.get('reset') === '1') {
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
      params.delete('reset');
      try {
        var q = params.toString();
        history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
      } catch (e) { /* ignore */ }
    }
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* storage unavailable: run in memory */ }
    return fresh();
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  var state = load();
  var ui = {
    fixing: null, giving: null, moreOpen: {}, planOpen: {}, menuFor: null, snoozeFor: null, askAnswer: null,
    toast: null, dupOffer: null, adding: null, ctxEdit: null, justDone: {}, lastDone: null, outcomeSaved: {},
    listening: false, captureHide: []
  };
  function snap() { return JSON.stringify(state); }
  function restore(s) { state = JSON.parse(s); }

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function name(id) { return SEED.members[id] ? SEED.members[id].name : id; }
  function who(id) { return id === VIEWER ? 'You' : name(id); }
  function names(list) {
    var n = list.map(name);
    return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
  }
  function canSee(item, m) { return !item || !item.hiddenFrom || item.hiddenFrom.indexOf(m || VIEWER) < 0; }
  function project(id) { return state.projects[id]; }
  function thing(id) { return state.things[id]; }
  function thingShort(id) { var t = thing(id); return t.short || t.name; }
  function projectVisible(pid, m) { var p = project(pid); return !!p && !p.closed && canSee(p, m); }
  function visibleProjects() { return state.order.filter(function (id) { return projectVisible(id); }); }
  function nextStepId(pid) {
    var p = project(pid);
    if (!p) return null;
    for (var i = 0; i < p.plan.length; i++) if (!state.steps[p.plan[i]].done) return p.plan[i];
    return null;
  }
  function isMine(st, m) { m = m || VIEWER; return st.givenTo === m || st.takenBy === m; }
  function isOthers(st) { return (st.givenTo && st.givenTo !== VIEWER) || (st.takenBy && st.takenBy !== VIEWER); }
  function telHref(v) { return 'tel:' + v.replace(/[^0-9+]/g, ''); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function tick() { return ++state.tick; }
  function newId(prefix) { return prefix + (state.seq++); }

  // Status of a Step as seen by member m.
  function stepStatus(st, m) {
    m = m || VIEWER;
    function nm(id) { return id === m ? 'You' : name(id); }
    if (st.givenTo) {
      if (st.givenTo === m) return st.givenBy ? nm(st.givenBy) + ' got this ready for you' : 'Given to you';
      return 'Given to ' + name(st.givenTo);
    }
    if (st.takenBy) return st.takenBy === m ? "You're on this" : name(st.takenBy) + ' is on this';
    return 'Anyone can do this';
  }
  function factSource(f) {
    if (f.thing) return thing(f.thing).name;
    var p = project(f.project);
    return p ? p.title : '';
  }
  function factVisible(fid, m) {
    var f = state.facts[fid];
    if (!f || f.rejected) return false;
    if (f.thing && (!thing(f.thing) || !canSee(thing(f.thing), m))) return false;
    if (f.project && !canSee(project(f.project), m)) return false;
    return true;
  }
  function preferredGarage() {
    var g = Object.keys(state.things).filter(function (t) { var x = thing(t); return x.role === 'garage' && !x.retired; });
    var p = g.filter(function (t) { return thing(t).preferred; });
    return p[0] || g[0] || null;
  }

  // ---------- dates (plain code, never AI) ----------
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function isoToDate(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dateToIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtDate(iso, time) {
    var d = isoToDate(iso);
    return DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + (d.getFullYear() !== TODAY.getFullYear() ? ' ' + d.getFullYear() : '') + (time ? ', ' + time : '');
  }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  // Looks for a date or time in a line such as "Thursday 9am". Returns { date, time } or null.
  function parseWhen(text) {
    var t = text.toLowerCase(), date = null, time = null, m;
    m = t.match(/\b(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)\b/) || t.match(/\b(\d{1,2})[.:](\d{2})\b/);
    if (m) time = m[1] + (m[2] ? '.' + m[2] : '') + (m[3] || '');
    var days = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    if (/\btoday\b/.test(t)) date = TODAY;
    else if (/\btomorrow\b/.test(t)) date = addDays(TODAY, 1);
    else if ((m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/))) {
      date = new Date(TODAY.getFullYear(), MON.map(function (x) { return x.toLowerCase(); }).indexOf(m[2]), +m[1]);
      if (date < TODAY) date.setFullYear(date.getFullYear() + 1);
    } else if ((m = t.match(/\b(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/))) {
      var want = days[m[1].slice(0, 3)];
      var diff = (want - TODAY.getDay() + 7) % 7 || 7;
      date = addDays(TODAY, diff);
    }
    if (!date && time) date = TODAY;
    return date ? { date: dateToIso(date), time: time } : null;
  }

  // ---------- words (duplicates and Ask) ----------
  var STOP = {};
  ('the a an and or to of for in on at with from by my our your his her their is are was were be been it its this that these those ' +
    'what whats when where who how which why do does did done get gets getting got need needs want wants have has had i me we us you ' +
    'am can could should would will about thing things some any just again still also really there here please tell know say said up ' +
    'out off over not no yes very more most much many dont one go going let lets ok okay').split(' ').forEach(function (w) { STOP[w] = 1; });
  function stem(w) { return w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; }
  function words(text) {
    var list = (String(text).toLowerCase().replace(/['’]s\b/g, '').match(/[a-z0-9]+/g) || []);
    var out = [];
    list.forEach(function (w) {
      if (STOP[w] || MEMBERS.indexOf(w) >= 0) return;
      if (w.length < 3 && !/\d/.test(w)) return;
      w = stem(w);
      if (out.indexOf(w) < 0) out.push(w);
    });
    return out;
  }
  // The open Project an Idea most likely belongs to. Only Projects at least as private as the Idea.
  function matchProject(text, hiddenFrom) {
    var iw = words(text), best = null, bestScore = 0;
    visibleProjects().forEach(function (pid) {
      var p = project(pid), hf = p.hiddenFrom || [];
      if ((hiddenFrom || []).some(function (m) { return hf.indexOf(m) < 0; })) return;
      var kw = words((p.keywords || []).join(' ') + ' ' + p.title);
      var score = iw.filter(function (w) { return kw.indexOf(w) >= 0; }).length;
      if (score > bestScore) { bestScore = score; best = pid; }
    });
    return best;
  }
  function guessCtx(t) {
    if (/\b(call|ring|phone|rang)\b/i.test(t)) return 'phone';
    if (/\b(drop|collect|pick up|go to|visit|post)\b|\btake\b.+\bto\b|\bbuy\b.+\b(at|from)\b/i.test(t)) return 'out';
    if (/\b(order|online|email|e-mail|form|research|compare|look up|quotes?|website|download|print)\b/i.test(t)) return 'computer';
    return 'home';
  }
  var PAST = {
    call: 'called', ring: 'rang', order: 'ordered', book: 'booked', get: 'got', drop: 'dropped', fill: 'filled', measure: 'measured',
    send: 'sent', collect: 'collected', wrap: 'wrapped', note: 'noted', find: 'found', write: 'wrote', buy: 'bought', make: 'made',
    pay: 'paid', tell: 'told', choose: 'chose', take: 'took', check: 'checked', ask: 'asked', email: 'emailed', post: 'posted',
    pick: 'picked', fix: 'fixed', go: 'went', put: 'put', sort: 'sorted', clean: 'cleaned', book_: 'booked'
  };
  function pastTense(title) {
    var m = title.match(/^(\S+)(.*)$/), v = m[1].toLowerCase();
    if (PAST[v]) return PAST[v] + m[2];
    return (/e$/.test(v) ? v + 'd' : v + 'ed') + m[2];
  }

  // ---------- activity: real actions, worded per person ----------
  function record(a) {
    a.t = tick(); a.day = 'today'; a.by = VIEWER;
    state.activity.push(a);
    return a;
  }
  function activityProject(a) {
    var pid = a.project || (a.step && state.steps[a.step] && state.steps[a.step].project);
    var guard = 0;
    while (pid && project(pid) && project(pid).mergedInto && guard++ < 5) pid = project(pid).mergedInto;
    return pid;
  }
  function involved(pid, m) {
    var p = project(pid);
    if (!p) return false;
    if (p.createdBy === m) return true;
    if (p.log.some(function (e) { return e.by === m; })) return true;
    return p.plan.some(function (sid) {
      var s = state.steps[sid];
      return s.givenTo === m || s.givenBy === m || s.takenBy === m || (s.done && s.done.by === m);
    });
  }
  var MAIN = { give: 1, done: 1, reopen: 1, merge: 1, project: 1 }; // news about Steps comes before notes
  function activityFor(m) {
    var seen = state.seen[m] || [];
    return state.activity.filter(function (a) {
      if (a.by === m || a.void || seen.indexOf(a.t) >= 0) return false;
      var pid = activityProject(a);
      if (!pid || !projectVisible(pid, m)) return false;
      return a.to === m || involved(pid, m);
    }).sort(function (x, y) { return (MAIN[y.kind] || 0) - (MAIN[x.kind] || 0) || y.t - x.t; });
  }
  function activityText(a, m) {
    var by = name(a.by), st = a.step && state.steps[a.step], p = project(activityProject(a));
    switch (a.kind) {
      case 'give': return a.to === m ? by + ' got ' + st.title + ' ready for you' : by + ' gave ' + st.title + ' to ' + (a.to === m ? 'you' : name(a.to));
      case 'done': return by + ' ' + pastTense(st.title);
      case 'reopen': return by + ' reopened ' + st.title;
      case 'take': return by + ' is on ' + st.title;
      case 'note': return by + ' added a note to ' + p.title;
      case 'photo': return by + ' added a photo to ' + p.title;
      case 'fact': return by + ' corrected the ' + a.label.toLowerCase() + ' for ' + a.source;
      case 'accept': return by + ' checked the ' + a.label.toLowerCase() + ' for ' + a.source;
      case 'step': return by + ' added a Step to ' + p.title;
      case 'event': return by + ' added an Event to ' + p.title;
      case 'project': return by + ' made ' + p.title + ' a Project';
      case 'merge': return by + ' merged ' + a.from + ' into ' + p.title;
      default: return by + ' changed ' + p.title;
    }
  }

  // ---------- routing ----------
  var nav = { pending: false, backing: false, depth: 0 };
  function route() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    return { name: h[0] || 'home', id: h[1] ? decodeURIComponent(h[1]) : null };
  }
  function hashFor(n, id) { return n === 'home' ? '' : '#/' + n + (id ? '/' + encodeURIComponent(id) : ''); }
  function go(n, id) {
    var h = hashFor(n, id);
    if ((location.hash || '') === h || (h === '' && (location.hash === '#' || location.hash === ''))) { render(); return; }
    nav.pending = true;
    location.hash = h || '#';
  }
  function replaceRoute(n, id) {
    try { history.replaceState(null, '', location.pathname + location.search + hashFor(n, id)); }
    catch (e) { location.hash = hashFor(n, id) || '#'; }
  }

  // ---------- shared pieces ----------
  function photoTile(caption) {
    return '<figure class="photo"><div class="photo-img" aria-hidden="true"><svg viewBox="0 0 40 30" width="40" height="30"><rect x="1" y="5" width="38" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="17" r="6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="1" width="14" height="5" rx="2" fill="currentColor"/></svg></div><figcaption>' + esc(caption) + '</figcaption></figure>';
  }
  function factValue(f, ro) {
    if (f.type === 'tel') return '<a class="tel" href="' + telHref(f.value) + '"' + (ro ? '' : ' data-testid="fact-call"') + '>' + esc(f.value) + '</a>';
    if (f.type === 'photo') return photoTile(f.value);
    return '<span>' + esc(f.value) + '</span>';
  }
  // ro: read-only (previews), no buttons and no test ids.
  function factHtml(fid, ro, inline) {
    var f = state.facts[fid];
    var head = '<div class="fact-label">' + esc(f.label) + '</div><div class="fact-value">' + factValue(f, ro) + '</div>';
    var tid = ro ? '' : ' data-testid="briefing-fact-' + fid + '"';
    if (!ro && ui.fixing === fid) {
      return '<li class="fact is-fixing"' + tid + '>' + head +
        '<form class="inline-form fix-form" data-form="fact-fix" data-id="' + fid + '"><label class="visually-hidden" for="fix-input">The right ' + esc(f.label.toLowerCase()) + '</label>' +
        '<input id="fix-input" name="text" autocomplete="off" placeholder="The right ' + esc(f.label.toLowerCase()) + '" data-testid="fact-fix-input-' + fid + '">' +
        '<button class="btn btn-small btn-primary" type="submit" data-testid="fact-fix-save-' + fid + '">Save</button></form>' +
        '<div class="suggest-actions">' +
        (f.suggestion ? '<button class="btn btn-small btn-quiet" data-action="fact-remove" data-id="' + fid + '" data-testid="fact-fix-remove-' + fid + '">Just remove it</button>' : '') +
        '<button class="btn btn-small btn-quiet" data-action="fact-fix-cancel" data-testid="fact-fix-cancel-' + fid + '">Cancel</button></div></li>';
    }
    if (f.suggestion) {
      return '<li class="fact is-suggestion"' + tid + '>' + head +
        '<div class="suggest-note"><span class="suggest-mark">Suggestion</span> found by the Drawer from ' + esc(f.suggestion.source) + '</div>' +
        (ro ? '' : '<div class="suggest-actions">' +
          '<button class="btn btn-small btn-suggest" data-action="fact-accept" data-id="' + fid + '" data-testid="fact-accept-' + fid + '">Accept</button>' +
          '<button class="btn btn-small btn-quiet" data-action="fact-fix" data-id="' + fid + '" data-testid="fact-reject-' + fid + '">Not right</button></div>') +
        '</li>';
    }
    return '<li class="fact"' + tid + '>' + head +
      '<div class="fact-who">' + esc(who(f.by)) + ', ' + esc(f.day) +
      (ro || inline ? '' : ' · <button class="link-quiet" data-action="fact-fix" data-id="' + fid + '" data-testid="fact-reject-' + fid + '">Not right</button>') + '</div></li>';
  }
  function briefingHtml(sid, opts) {
    opts = opts || {};
    var st = state.steps[sid];
    var ids = st.briefing.filter(function (f) { return factVisible(f); });
    var more = (st.more || []).filter(function (f) { return factVisible(f); });
    if (!ids.length && more.length && !opts.inline) { ids = more; more = []; }
    if (!ids.length) return opts.inline ? '' : '<p class="quiet">Nothing in the Briefing yet.</p>';
    var html = '<ul class="briefing">' + ids.map(function (f) { return factHtml(f, opts.ro, opts.inline); }).join('') + '</ul>';
    if (opts.more && more.length) {
      if (ui.moreOpen[sid]) {
        html += '<ul class="briefing briefing-more" data-testid="briefing-more-list">' + more.map(function (f) { return factHtml(f, opts.ro); }).join('') + '</ul>' +
          '<button class="link" data-action="toggle-more" data-id="' + sid + '" data-testid="briefing-more">Less</button>';
      } else {
        html += '<button class="link" data-action="toggle-more" data-id="' + sid + '" data-testid="briefing-more">More (' + more.length + ')</button>';
      }
    }
    return html;
  }
  function hiddenBadge(item, tid) {
    if (!item.hiddenFrom || !item.hiddenFrom.length) return '';
    return '<span class="badge-hidden"' + (tid ? ' data-testid="' + tid + '"' : '') + '>Hidden from ' + esc(names(item.hiddenFrom)) + '</span>';
  }
  function whoami() {
    return '<span class="whoami" data-testid="whoami"><span class="avatar" aria-hidden="true">' + esc(name(VIEWER).charAt(0)) + '</span>' + esc(name(VIEWER)) + '</span>';
  }

  function sinceHtml() {
    var items = activityFor(VIEWER);
    if (!items.length) return '';
    var a = items[0];
    return '<div class="since" data-testid="since-line">' +
      '<button class="since-text" data-action="since-open" data-id="' + a.t + '" data-testid="since-open">Since you last looked, ' +
      esc(activityText(a, VIEWER)) + '.</button>' +
      '<button class="since-ok" data-action="since-ok" data-id="' + a.t + '" data-testid="since-dismiss">Got it</button></div>';
  }

  function captureHtml() {
    var others = MEMBERS.filter(function (m) { return m !== VIEWER; });
    var hasHide = ui.captureHide.length > 0;
    var form = '<form class="capture' + (hasHide ? ' has-text' : '') + '" data-form="capture" data-testid="capture-form">' +
      '<div class="capture-row"><label class="visually-hidden" for="capture-input">Capture an Idea</label>' +
      '<input id="capture-input" name="text" autocomplete="off" placeholder="' + (ui.listening ? 'Listening…' : 'What\'s on your mind?') + '" data-testid="capture-input">' +
      '<button type="button" class="icon-btn' + (ui.listening ? ' is-listening' : '') + '" data-action="mic" data-testid="capture-mic" aria-label="Speak an Idea">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      '<button type="submit" class="btn btn-primary btn-capture" data-testid="capture-submit">Add</button></div>' +
      '<div class="hide-row" role="group" aria-label="Hide from"><span class="hide-label">Hide from</span>' + others.map(function (m) {
        var on = ui.captureHide.indexOf(m) >= 0;
        return '<button type="button" class="mchip' + (on ? ' is-on' : '') + '" aria-pressed="' + on + '" data-action="capture-hide" data-id="' + m + '" data-testid="capture-hide-' + m + '">' + esc(name(m)) + '</button>';
      }).join('') + '</div></form>';
    var d = ui.dupOffer;
    if (d && projectVisible(d.pid)) {
      form += '<div class="dup-offer" data-testid="dup-offer"><p>This sounds like <strong>' + esc(project(d.pid).title) + '</strong>.</p>' +
        '<div class="suggest-actions"><button class="btn btn-primary" data-action="dup-add" data-testid="dup-add">Add to ' + esc(project(d.pid).title) + '</button>' +
        '<button class="btn btn-quiet" data-action="dup-keep" data-testid="dup-keep">Keep in the Inbox</button></div></div>';
    }
    return form;
  }

  function askHtml() {
    var a = ui.askAnswer, ans = '';
    if (a) {
      ans = '<div class="answer" data-testid="ask-answer" aria-live="polite"><p class="answer-q">' + esc(a.q) + '</p><p class="answer-text">' + esc(a.text) + '</p>' +
        (a.from ? '<p class="answer-from" data-testid="ask-from">from: ' +
          (a.open ? '<button class="link" data-action="' + a.open[0] + '" data-id="' + a.open[1] + '" data-testid="ask-open">' + esc(a.from) + '</button>' : esc(a.from)) +
          (a.who ? ' (' + esc(a.who) + ')' : '') + '</p>' : '') + '</div>';
    }
    return '<section class="ask" aria-label="Ask">' +
      '<form class="ask-form" data-form="ask"><label class="visually-hidden" for="ask-input">Ask the Drawer</label>' +
      '<input id="ask-input" name="q" autocomplete="off" placeholder="Ask: what\'s the reg?" data-testid="ask-input">' +
      '<button type="submit" class="btn btn-secondary" data-testid="ask-submit">Ask</button></form>' + ans + '</section>';
  }

  function eventSuggestHtml(pid, es, tid) {
    return '<div class="suggest-card event-suggest" data-testid="' + tid + '"><p><span class="suggest-mark">Suggestion</span> from what you wrote: add it as an Event?</p>' +
      '<p class="event-line"><span class="event-date">' + esc(fmtDate(es.date, es.time)) + '</span> ' + esc(es.what) + '</p>' +
      '<div class="suggest-actions"><button class="btn btn-small btn-suggest" data-action="event-accept" data-id="' + pid + '" data-es="' + es.id + '" data-testid="' + tid.replace('suggestion', 'accept') + '">Accept</button>' +
      '<button class="btn btn-small btn-quiet" data-action="event-reject" data-id="' + pid + '" data-es="' + es.id + '" data-testid="' + tid.replace('suggestion', 'reject') + '">Not this</button></div></div>';
  }
  // The optional "What happened?" line, shown once a Step is done.
  function outcomeHtml(sid) {
    var st = state.steps[sid], p = project(st.project), out = '';
    if (!ui.outcomeSaved[sid]) {
      out += '<form class="inline-form outcome" data-form="outcome" data-id="' + sid + '"><label class="visually-hidden" for="outcome-input">What happened? (optional)</label>' +
        '<input id="outcome-input" name="text" autocomplete="off" placeholder="What happened? (optional)" data-testid="done-outcome-input">' +
        '<button class="btn btn-small btn-secondary" type="submit" data-testid="done-outcome-save">Add</button></form>';
    } else {
      out += '<p class="quiet outcome-saved" data-testid="done-outcome-saved">Added to the Log.</p>';
    }
    (p.suggestedEvents || []).filter(function (es) { return es.step === sid; }).forEach(function (es) {
      out += eventSuggestHtml(st.project, es, 'outcome-event-suggestion');
    });
    return out;
  }

  // ---------- home ----------
  function forYouSteps() {
    var given = [], taken = [];
    visibleProjects().forEach(function (pid) {
      project(pid).plan.forEach(function (sid) {
        var st = state.steps[sid];
        if (st.done) return;
        if (st.givenTo === VIEWER) given.push(sid);
        else if (st.takenBy === VIEWER) taken.push(sid);
      });
    });
    return given.concat(taken);
  }
  function fitsSteps(ctx) {
    var mine = forYouSteps();
    return visibleProjects().map(nextStepId).filter(function (sid) {
      if (!sid) return false;
      var st = state.steps[sid];
      return st.ctx === ctx && !isOthers(st) && mine.indexOf(sid) < 0;
    });
  }
  function doneCards(where) {
    return Object.keys(ui.justDone).filter(function (sid) { return ui.justDone[sid] === where && state.steps[sid] && state.steps[sid].done; }).map(function (sid) {
      var st = state.steps[sid];
      return '<li class="done-card" data-testid="done-card-' + sid + '"><p class="done-line"><span aria-hidden="true">✓</span> Done: ' + esc(st.title) + '</p>' +
        (ui.lastDone === sid ? outcomeHtml(sid) : '') + '</li>';
    }).join('');
  }
  function forYouCard(sid, m, preview) {
    var st = state.steps[sid], p = project(st.project);
    var inner = '<span class="batch-project">' + esc(p.title) + '</span>' +
      '<span class="fy-title"><span aria-hidden="true">' + CTX[st.ctx].icon + '</span> ' + esc(st.title) + '</span>' +
      '<span class="fy-who">' + esc(stepStatus(st, m)) + '</span>';
    if (preview) return '<div class="fy-card ctx-' + st.ctx + '">' + inner + '</div>';
    return '<li class="fy-card ctx-' + st.ctx + '" data-testid="foryou-item-' + sid + '"><button class="fy-open" data-action="open-step" data-id="' + sid + '" data-testid="foryou-step-' + sid + '">' + inner + '</button></li>';
  }
  function forYouHtml() {
    var items = forYouSteps(), since = sinceHtml(), done = DESK ? '' : doneCards('foryou');
    var body = items.length || done ? '<ul class="fy-list">' + done + items.map(function (sid) { return forYouCard(sid, VIEWER); }).join('') + '</ul>' : '';
    return '<section class="for-you" data-testid="for-you" aria-label="For you"><h2 class="section-title">For you</h2>' + since + body +
      (!items.length && !since && !done ? '<p class="quiet" data-testid="for-you-empty">Nothing for you right now.</p>' : '') + '</section>';
  }
  function fitsHtml() {
    var cur = state.ctx[VIEWER] || null;
    var chips = Object.keys(CTX).map(function (k) {
      return '<button class="chip' + (cur === k ? ' is-on' : '') + '" aria-pressed="' + (cur === k) + '" data-action="ctx" data-id="' + k + '" data-testid="ctx-chip-' + k + '"><span aria-hidden="true">' + CTX[k].icon + '</span> ' + CTX[k].chip + '</button>';
    }).join('');
    var body = '';
    if (cur) {
      var list = fitsSteps(cur), done = DESK ? '' : doneCards('fits');
      body = list.length || done ? '<ul class="batch" data-testid="fits-list">' + done + list.map(function (sid) {
        var st = state.steps[sid], status = stepStatus(st);
        return '<li class="batch-item ctx-' + st.ctx + '" data-testid="fits-item-' + sid + '">' +
          '<button class="batch-project link-plain" data-action="open-project" data-id="' + st.project + '">' + esc(project(st.project).title) + '</button>' +
          '<button class="batch-title" data-action="open-step" data-id="' + sid + '" data-testid="fits-step-' + sid + '">' + esc(st.title) + ' <span aria-hidden="true" class="chev">›</span></button>' +
          (status !== 'Anyone can do this' ? '<p class="step-meta">' + esc(status) + '</p>' : '') +
          (DESK ? '' : '<div class="batch-brief">' + briefingHtml(sid, { inline: true }) + '</div>' +
            '<div class="batch-actions"><button class="btn btn-done btn-done-small" data-action="step-done" data-id="' + sid + '" data-where="fits" data-testid="fits-done-' + sid + '">Done</button></div>') +
          '</li>';
      }).join('') + '</ul>' : '';
      if (!list.length) body += '<p class="quiet" data-testid="fits-empty">Nothing else fits that right now.</p>';
    }
    return '<section class="fits" data-testid="fits" aria-label="What fits now"><h2 class="section-title">What fits now</h2><div class="chips">' + chips + '</div>' + body + '</section>';
  }
  function everythingList() {
    return '<ul class="proj-list">' + visibleProjects().map(function (pid) {
      var p = project(pid), sid = nextStepId(pid), st = sid && state.steps[sid];
      var stepPart = st
        ? '<button class="row-step" data-action="open-step" data-id="' + sid + '" data-testid="everything-step-' + sid + '">' +
          '<span class="row-ctx" aria-hidden="true">' + CTX[st.ctx].icon + '</span><span>' + esc(st.title) +
          (st.takenBy || st.givenTo ? '<span class="row-who">' + esc(stepStatus(st)) + '</span>' : '') + '</span></button>'
        : '<p class="row-none">' + (p.suggestedStep ? 'A first Step is suggested' : 'No Next Step yet') + '</p>';
      return '<li class="proj-row" data-testid="everything-project-' + pid + '">' +
        '<button class="row-title" data-action="open-project" data-id="' + pid + '" data-testid="project-open-' + pid + '">' + esc(p.title) + '</button>' +
        hiddenBadge(p) + stepPart + '</li>';
    }).join('') + '</ul>';
  }
  function everythingScreen() {
    return '<div class="screen everything-screen" data-testid="everything-view">' + backBtn() + '<h1 class="project-title">Everything</h1>' + everythingList() + '</div>';
  }

  // ---------- screens ----------
  function backBtn() {
    var b = '<button class="back" data-action="back" data-testid="back"><span aria-hidden="true">‹</span> ' + (DESK ? 'Close' : 'Back') + '</button>';
    return DESK ? b : '<div class="screen-top">' + b + whoami() + '</div>';
  }

  function stepScreen(sid) {
    var st = state.steps[sid], p = project(st.project);
    var others = MEMBERS.filter(function (m) { return m !== VIEWER && m !== st.givenTo; });
    var actions;
    if (st.done) {
      actions = '<div class="step-actions is-done"><p class="done-note" data-testid="step-done-note"><span aria-hidden="true">✓</span> Done by ' + esc(who(st.done.by)) + ', ' + esc(st.done.day) + '</p>' +
        outcomeHtml(sid) +
        '<button class="btn btn-quiet btn-wide" data-action="step-reopen" data-id="' + sid + '" data-testid="step-reopen">Not done after all</button></div>';
    } else {
      var second = '';
      if (st.takenBy === VIEWER) second = '<button class="btn btn-secondary" data-action="step-letgo" data-id="' + sid + '" data-testid="step-letgo">Let it go</button>';
      else if (!st.takenBy && !st.givenTo) second = '<button class="btn btn-secondary" data-action="step-take" data-id="' + sid + '" data-testid="step-take">Take it</button>';
      var giving = ui.giving === sid;
      actions = '<div class="step-actions"><div class="action-row"><button class="btn btn-done" data-action="step-done" data-id="' + sid + '" data-where="step" data-testid="step-done">Done</button>' + second +
        '<button class="btn btn-secondary" aria-expanded="' + giving + '" data-action="step-give" data-id="' + sid + '" data-testid="step-give">Give to…</button></div>' +
        (giving ? '<div class="give-row" role="group" aria-label="Give to"><span class="hide-label">Give to</span>' + others.map(function (m) {
          return '<button class="mchip" data-action="give-to" data-id="' + sid + '" data-member="' + m + '" data-testid="give-to-' + m + '">' + esc(name(m)) + '</button>';
        }).join('') + '</div>' : '') + '</div>';
    }
    var ctxLine = '<p class="step-meta">' + CTX[st.ctx].icon + ' ' + CTX[st.ctx].short +
      ' <button class="link-quiet" data-action="ctx-edit" data-id="' + sid + '" data-testid="step-ctx-change" aria-label="Change the context">Change</button>' +
      ' · <span data-testid="step-status">' + esc(stepStatus(st)) + '</span></p>';
    if (ui.ctxEdit === sid) {
      ctxLine += '<div class="give-row" role="group" aria-label="Context">' + Object.keys(CTX).map(function (k) {
        return '<button class="mchip' + (st.ctx === k ? ' is-on' : '') + '" aria-pressed="' + (st.ctx === k) + '" data-action="ctx-set" data-id="' + sid + '" data-ctx="' + k + '" data-testid="step-ctx-' + k + '">' + CTX[k].icon + ' ' + CTX[k].short + '</button>';
      }).join('') + '</div>';
    }
    var preview = '';
    if (DESK && st.givenTo && st.givenTo !== VIEWER && !st.done) {
      preview = '<section class="preview" data-testid="give-preview"><h2 class="section-title">What ' + esc(name(st.givenTo)) + ' will see</h2>' +
        '<p class="quiet small">At the top of ' + esc(name(st.givenTo)) + '\'s home, under For you:</p>' + forYouCard(sid, st.givenTo, true) +
        '<p class="quiet small">When ' + esc(name(st.givenTo)) + ' opens it, the Briefing:</p>' + briefingHtml(sid, { ro: true }) + '</section>';
    }
    var blocked = DESK && p.blocks && p.blocks[sid] ? '<p class="quiet small">' + esc(p.blocks[sid]) + '</p>' : '';
    return '<div class="screen step-screen" data-testid="step-view" data-step="' + sid + '">' + backBtn() +
      '<button class="card-project" data-action="open-project" data-id="' + st.project + '" data-testid="step-project-link">' + esc(p.title) + '</button>' +
      '<h1 class="step-title big">' + esc(st.title) + '</h1>' + ctxLine + blocked +
      '<h2 class="section-title">Briefing</h2>' + briefingHtml(sid, { more: true }) + preview + actions + '</div>';
  }

  function logHtml(p) {
    var lastDoneIdx = {};
    p.log.forEach(function (e, i) { if (e.kind === 'done' && !e.reopened && lastDoneIdx[e.step] == null) lastDoneIdx[e.step] = i; });
    return '<ol class="log" data-testid="project-log">' + p.log.map(function (e, i) {
      var meta = esc(who(e.by)) + ', ' + esc(e.day);
      if (e.kind === 'done') {
        var st = state.steps[e.step];
        var canReopen = st && st.done && lastDoneIdx[e.step] === i;
        return '<li class="log-entry is-sys" data-testid="log-entry-' + i + '"><p class="log-sys"><span aria-hidden="true">✓</span> Done: ' + esc(e.title || (st && st.title)) +
          (e.reopened ? ' <span class="quiet">(reopened by ' + esc(who(e.reopened.by)) + ')</span>' : '') + ' · ' + meta +
          (canReopen ? ' · <button class="link-quiet" data-action="step-reopen" data-id="' + e.step + '" data-testid="log-reopen-' + e.step + '">Not done after all</button>' : '') + '</p></li>';
      }
      if (e.kind === 'sys') return '<li class="log-entry is-sys" data-testid="log-entry-' + i + '"><p class="log-sys">' + esc(e.text) + ' · ' + meta + '</p></li>';
      return '<li class="log-entry" data-testid="log-entry-' + i + '">' + (e.photo ? photoTile(e.photo) : '<p>' + esc(e.text) + '</p>') +
        '<p class="log-who">' + meta + (e.note ? '. ' + esc(e.note) : '') + '</p></li>';
    }).join('') + '</ol>';
  }

  function projectScreen(pid) {
    var p = project(pid), sid = nextStepId(pid), parts = [];
    parts.push(backBtn());
    parts.push('<h1 class="project-title">' + esc(p.title) + '</h1>');
    if (p.hiddenFrom && p.hiddenFrom.length) parts.push('<p>' + hiddenBadge(p, 'project-hidden-badge') + '</p>');
    if (DESK) {
      var chips = [];
      (p.tags || []).forEach(function (t) { chips.push('<span class="tag">' + esc(t) + '</span>'); });
      (p.related || []).forEach(function (r) {
        if (projectVisible(r)) chips.push('<button class="tag tag-link" data-action="open-project" data-id="' + r + '">Related: ' + esc(project(r).title) + '</button>');
      });
      if (chips.length) parts.push('<div class="tags">' + chips.join('') + '</div>');
    }
    var evs = (p.events || []).slice().sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
    evs.forEach(function (e, i) {
      parts.push('<p class="event" data-testid="project-event-' + i + '"><span class="event-date">' + esc(fmtDate(e.date, e.time)) + '</span> ' + esc(e.what) + '</p>');
    });
    (p.suggestedEvents || []).forEach(function (es) { parts.push(eventSuggestHtml(pid, es, 'event-suggestion-' + es.id)); });
    if (p.lastTouched) parts.push('<p class="pickup" data-testid="project-pickup">Here is where this was left on ' + esc(p.lastTouched) + '. The next Step is small.</p>');

    parts.push('<h2 class="section-title">Next Step</h2>');
    if (sid) {
      var st = state.steps[sid];
      parts.push('<button class="next-card ctx-' + st.ctx + '" data-action="open-step" data-id="' + sid + '" data-testid="project-next-step">' +
        '<span class="step-title">' + esc(st.title) + '</span><span class="step-meta">' + CTX[st.ctx].icon + ' ' + CTX[st.ctx].short + '. ' + esc(stepStatus(st)) + '</span></button>');
    } else if (p.suggestedStep) {
      var s = p.suggestedStep;
      parts.push('<div class="suggest-card" data-testid="suggested-step"><p><span class="suggest-mark">Suggestion</span> for a first Step, drafted by the Drawer from ' + esc(s.source) + '</p>' +
        '<p class="step-title">' + esc(s.title) + '</p>' +
        '<div class="suggest-actions"><button class="btn btn-suggest" data-action="suggest-accept" data-id="' + pid + '" data-testid="suggestion-accept">Accept</button>' +
        '<button class="btn btn-quiet" data-action="suggest-reject" data-id="' + pid + '" data-testid="suggestion-reject">Not this</button></div></div>');
    } else {
      parts.push('<p class="quiet" data-testid="project-no-step">No Next Step yet.</p>');
    }
    // Add a Step / Add an Event
    if (ui.adding === 'step:' + pid) {
      parts.push('<form class="inline-form" data-form="add-step" data-id="' + pid + '"><label class="visually-hidden" for="add-step">A small Step</label>' +
        '<input id="add-step" name="text" autocomplete="off" placeholder="A small Step, e.g. Call Ridgeway Garage" data-testid="step-add-input">' +
        '<button class="btn btn-secondary" type="submit" data-testid="step-add-submit">Add</button></form>');
    } else if (ui.adding === 'event:' + pid) {
      parts.push('<form class="inline-form event-form" data-form="add-event" data-id="' + pid + '">' +
        '<label class="visually-hidden" for="add-event-date">Date</label><input id="add-event-date" type="date" name="date" value="' + SEED.today + '" data-testid="event-add-date">' +
        '<label class="visually-hidden" for="add-event-what">What</label><input id="add-event-what" name="what" autocomplete="off" placeholder="What, e.g. Car booked in 9am" data-testid="event-add-what">' +
        '<button class="btn btn-secondary" type="submit" data-testid="event-add-submit">Add</button></form>');
    } else {
      parts.push('<p class="add-links"><button class="link" data-action="add-open" data-id="step:' + pid + '" data-testid="step-add-open">Add a Step</button>' +
        '<button class="link" data-action="add-open" data-id="event:' + pid + '" data-testid="event-add-open">Add an Event</button></p>');
    }

    parts.push('<h2 class="section-title">Log</h2>');
    parts.push('<form class="inline-form" data-form="log" data-id="' + pid + '"><label class="visually-hidden" for="log-input">Add to the Log</label>' +
      '<input id="log-input" name="text" autocomplete="off" placeholder="Add a note" data-testid="log-add-input">' +
      '<button type="button" class="icon-btn" data-action="log-photo" data-id="' + pid + '" data-testid="log-add-photo" aria-label="Add a photo">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="2.5" y="6" width="19" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 6l1.5-2.5h4L15.5 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>' +
      '<button class="btn btn-secondary" type="submit" data-testid="log-add-submit">Add</button></form>');
    parts.push(logHtml(p));

    var things = p.things.filter(function (t) { return thing(t) && canSee(thing(t)) && (DESK || !thing(t).retired); });
    if (things.length) {
      parts.push('<h2 class="section-title">Things used</h2><ul class="things">' + things.map(function (t) {
        var th = thing(t);
        return '<li><button class="thing' + (th.retired ? ' is-retired' : '') + '" data-action="open-thing" data-id="' + t + '" data-testid="thing-' + t + '">' + esc(th.name) +
          (th.retired ? '<span class="retired">Retired</span>' : th.preferred ? '<span class="retired">The one to use</span>' : '') + '</button></li>';
      }).join('') + '</ul>');
    }

    if (DESK) parts.push(deskProjectTools(pid));
    return '<div class="screen project-screen" data-testid="project-view" data-project="' + pid + '">' + parts.join('') + '</div>';
  }

  // Desk-only depth: plan, who it's hidden from, Merge, Things.
  function deskProjectTools(pid) {
    var p = project(pid), out = '<div class="desk-tools">';
    if (p.plan.length) {
      var open = !!ui.planOpen[pid];
      out += '<button class="btn btn-quiet" aria-expanded="' + open + '" data-action="toggle-plan" data-id="' + pid + '" data-testid="show-plan">' + (open ? 'Hide plan' : 'Show plan') + '</button>';
      if (open) {
        out += '<ol class="plan" data-testid="plan">' + p.plan.map(function (id) {
          var s2 = state.steps[id];
          var block = p.blocks && p.blocks[id] ? '<span class="plan-note">' + esc(p.blocks[id]) + '</span>' : '';
          return '<li class="' + (s2.done ? 'is-done' : '') + '"><button class="link" data-action="open-step" data-id="' + id + '" data-testid="plan-step-' + id + '">' + esc(s2.title) + '</button>' + (s2.done ? '<span class="plan-note">Done</span>' : '') + block + '</li>';
        }).join('') + '</ol>';
      }
    }
    out += '<h2 class="section-title">Hidden from</h2><div class="give-row" role="group" aria-label="Hidden from">' + MEMBERS.filter(function (m) { return m !== VIEWER; }).map(function (m) {
      var on = (p.hiddenFrom || []).indexOf(m) >= 0;
      return '<button class="mchip' + (on ? ' is-on' : '') + '" aria-pressed="' + on + '" data-action="hide-toggle" data-id="' + pid + '" data-member="' + m + '" data-testid="hide-toggle-' + m + '">' + esc(name(m)) + '</button>';
    }).join('') + '</div><p class="quiet small">Hidden Projects, their Steps and Log never show for those people, not even in Ask.</p>';

    var others = visibleProjects().filter(function (x) { return x !== pid; });
    out += '<h2 class="section-title">Merge</h2><form class="inline-form" data-form="merge" data-id="' + pid + '">' +
      '<label class="visually-hidden" for="merge-select">Merge another Project into this one</label><select id="merge-select" name="from" data-testid="merge-select"><option value="">Merge another Project into this one…</option>' +
      others.map(function (x) { return '<option value="' + x + '">' + esc(project(x).title) + '</option>'; }).join('') +
      '</select><button class="btn btn-secondary" type="submit" data-testid="merge-submit">Merge</button></form>';

    out += '<h2 class="section-title">Add a Thing</h2><form class="inline-form" data-form="add-thing" data-id="' + pid + '">' +
      '<label class="visually-hidden" for="thing-add">Thing name</label><input id="thing-add" name="text" autocomplete="off" placeholder="e.g. Ridgeway Garage" data-testid="thing-add-input">' +
      '<button class="btn btn-secondary" type="submit" data-testid="thing-add-submit">Add</button></form>';
    return out + '</div>';
  }

  function thingScreen(tid) {
    var th = thing(tid);
    var fids = Object.keys(state.facts).filter(function (f) { return state.facts[f].thing === tid && factVisible(f); });
    var used = state.order.filter(function (pid) { return projectVisible(pid) && project(pid).things.indexOf(tid) >= 0; });
    var tools = '';
    if (DESK) {
      tools = '<div class="desk-tools">' +
        (th.retired
          ? '<button class="btn btn-secondary" data-action="thing-unretire" data-id="' + tid + '" data-testid="thing-unretire">Bring it back</button>'
          : '<button class="btn btn-secondary" data-action="thing-retire" data-id="' + tid + '" data-testid="thing-retire">Retire</button>' +
            (th.role && !th.preferred ? ' <button class="btn btn-primary" data-action="thing-prefer" data-id="' + tid + '" data-testid="thing-prefer">Make this the ' + esc(th.role) + ' to use</button>' : '')) +
        '<h2 class="section-title">Add a Fact</h2><form class="inline-form" data-form="add-fact" data-id="' + tid + '">' +
        '<label class="visually-hidden" for="fact-add-label">What</label><input id="fact-add-label" name="label" autocomplete="off" placeholder="e.g. Phone" data-testid="fact-add-label">' +
        '<label class="visually-hidden" for="fact-add-value">Value</label><input id="fact-add-value" name="value" autocomplete="off" placeholder="e.g. 01632 000 631" data-testid="fact-add-value">' +
        '<button class="btn btn-secondary" type="submit" data-testid="fact-add-submit">Add</button></form></div>';
    }
    return '<div class="screen thing-screen" data-testid="thing-view" data-thing="' + tid + '">' + backBtn() +
      '<h1 class="project-title">' + esc(th.name) + '</h1>' +
      (th.preferred && !th.retired ? '<p><span class="badge-use" data-testid="thing-preferred">The ' + esc(th.role) + ' to use</span></p>' : '') +
      (th.retired ? '<p class="pickup" data-testid="thing-retired">Retired. The Drawer won\'t suggest it any more, but its history stays.</p>' : '') +
      '<h2 class="section-title">Facts</h2>' + (fids.length ? '<ul class="briefing">' + fids.map(function (f) { return factHtml(f); }).join('') + '</ul>' : '<p class="quiet">No Facts yet.</p>') +
      (used.length ? '<h2 class="section-title">Used by</h2><ul class="things">' + used.map(function (pid) {
        return '<li><button class="thing" data-action="open-project" data-id="' + pid + '">' + esc(project(pid).title) + '</button></li>';
      }).join('') + '</ul>' : '') + tools + '</div>';
  }

  function inboxScreen(withBack) {
    var ideas = state.ideas.filter(function (i) { return !i.snoozed && !i.dismissed && canSee(i); });
    var rows = ideas.map(function (i) {
      var match = matchProject(i.text, i.hiddenFrom);
      var main = match
        ? '<button class="btn btn-primary" data-action="idea-add" data-id="' + i.id + '" data-pid="' + match + '" data-testid="idea-add-' + i.id + '">Add to ' + esc(project(match).title) + '</button>'
        : '<button class="btn btn-primary" data-action="promote" data-id="' + i.id + '" data-testid="idea-promote-' + i.id + '">Make it a Project</button>';
      var menu = '';
      if (ui.snoozeFor === i.id) {
        menu = '<div class="idea-actions"><span class="quiet">Snooze until</span>' + [['tomorrow', 'Tomorrow'], ['week', 'Next week'], ['month', 'Next month']].map(function (o) {
          return '<button class="btn btn-small btn-secondary" data-action="snooze-pick" data-id="' + i.id + '" data-when="' + o[0] + '" data-testid="snooze-option-' + o[0] + '">' + o[1] + '</button>';
        }).join('') + '</div>';
      } else if (ui.menuFor === i.id) {
        menu = '<div class="idea-actions idea-menu">' +
          (match ? '<button class="btn btn-small btn-secondary" data-action="promote" data-id="' + i.id + '" data-testid="idea-promote-' + i.id + '">Make it a Project</button>' : '') +
          '<button class="btn btn-small btn-secondary" data-action="snooze" data-id="' + i.id + '" data-testid="idea-snooze-' + i.id + '">Snooze</button>' +
          '<button class="btn btn-small btn-quiet" data-action="dismiss" data-id="' + i.id + '" data-testid="idea-dismiss-' + i.id + '">Dismiss</button></div>';
      }
      return '<li class="idea" data-testid="inbox-item-' + i.id + '"><p class="idea-text">' + esc(i.text) + '</p>' +
        '<p class="log-who">' + esc(who(i.by)) + ', ' + esc(i.day) + ' ' + hiddenBadge(i) + '</p>' +
        '<div class="idea-actions">' + main + '<button class="btn btn-quiet btn-more" aria-expanded="' + (ui.menuFor === i.id) + '" aria-label="More for this Idea" data-action="idea-more" data-id="' + i.id + '" data-testid="idea-more-' + i.id + '">…</button></div>' +
        menu + '</li>';
    }).join('');
    return '<div class="screen inbox-screen" data-testid="inbox-view">' + (withBack ? backBtn() : '') +
      '<h1 class="project-title">Inbox</h1>' +
      (rows ? '<ul class="ideas">' + rows + '</ul>' : '<p class="quiet" data-testid="inbox-empty">The Inbox is clear. New Ideas land here.</p>') + '</div>';
  }

  // ---------- render ----------
  var root = document.getElementById('app');
  // Resolve a route to something this person may see. Hidden or missing things look like nothing exists.
  function resolve(r) {
    if (r.name === 'step') {
      var st = state.steps[r.id];
      if (st && project(st.project) && project(st.project).mergedInto) st = null;
      if (!st || !projectVisible(st.project)) return { name: 'home' };
    } else if (r.name === 'project') {
      var p = project(r.id);
      if (p && p.mergedInto && projectVisible(p.mergedInto)) return { name: 'project', id: p.mergedInto, moved: true };
      if (!p || !projectVisible(r.id)) return { name: 'home' };
    } else if (r.name === 'thing') {
      if (!thing(r.id) || !canSee(thing(r.id))) return { name: 'home' };
    } else if (['home', 'inbox', 'everything'].indexOf(r.name) < 0) return { name: 'home' };
    return r;
  }
  function render() {
    var r0 = route(), r = resolve(r0);
    if (r.name !== r0.name || r.id !== r0.id) replaceRoute(r.name, r.id);
    // keep what was being typed across re-renders
    var keep = {}, focusId = document.activeElement && document.activeElement.id, rkey = r.name + '/' + r.id;
    if (ui.routeKey === rkey) root.querySelectorAll('input[id]').forEach(function (i) { if (i.type !== 'date') keep[i.id] = i.value; });
    else focusId = null;
    ui.routeKey = rkey;

    var html;
    document.body.classList.toggle('is-desk', DESK);
    if (DESK) {
      var detail = r.name === 'step' ? stepScreen(r.id) : r.name === 'project' ? projectScreen(r.id) : r.name === 'thing' ? thingScreen(r.id)
        : '<p class="quiet detail-empty">Open a Step or a Project to see it here.</p>';
      html = '<header class="desk-head"><p class="wordmark">Drawer</p>' + whoami() + '</header><div class="desk">' +
        '<aside class="desk-col desk-left">' + captureHtml() + inboxScreen(false) + '</aside>' +
        '<main class="desk-col desk-mid">' + forYouHtml() + fitsHtml() +
        '<section aria-label="Everything"><h2 class="section-title">Everything</h2>' + everythingList() + '</section>' + askHtml() + '</main>' +
        '<section class="desk-col desk-right" data-testid="detail">' + detail + '</section></div>';
    } else if (r.name === 'step') html = stepScreen(r.id);
    else if (r.name === 'project') html = projectScreen(r.id);
    else if (r.name === 'thing') html = thingScreen(r.id);
    else if (r.name === 'inbox') html = inboxScreen(true);
    else if (r.name === 'everything') html = everythingScreen();
    else {
      html = '<header class="phone-head"><p class="wordmark">Drawer</p>' + whoami() + '</header>' + captureHtml() + forYouHtml() + fitsHtml() +
        '<button class="btn btn-secondary btn-wide" data-action="open-everything" data-testid="everything-link">Everything, by Project</button>' +
        askHtml() + '<footer class="foot"><button class="link" data-action="open-inbox" data-testid="inbox-link">Inbox</button></footer>';
    }
    root.innerHTML = '<div data-testid="app" data-view="' + (DESK ? 'desk' : 'phone') + '" data-as="' + VIEWER + '">' + html + '</div>' + toastHtml();
    Object.keys(keep).forEach(function (id) { var i = document.getElementById(id); if (i && !i.value && keep[id]) i.value = keep[id]; });
    var cap0 = document.getElementById('capture-input');
    if (cap0 && cap0.value) cap0.form.classList.add('has-text');
    var f = (ui.fixing && document.getElementById('fix-input')) || (focusId && document.getElementById(focusId));
    if (f && f.focus) f.focus({ preventScroll: true });
    save();
  }

  function toastHtml() {
    if (!ui.toast) return '';
    return '<div class="toast" role="status" data-testid="toast"><span>' + esc(ui.toast.text) + '</span>' +
      (ui.toast.undo ? '<button class="toast-undo" data-action="toast-undo" data-testid="toast-undo">Undo</button>' : '') + '</div>';
  }
  var toastTimer;
  // undo: a snapshot of the state before the action, restored by the Undo button.
  function toast(text, undo, keepOnNav) {
    ui.toast = { text: text, undo: undo || null, keep: !!keepOnNav };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast = null; render(); }, 6000);
  }

  // ---------- Ask: plain code over accepted Facts, Events and the Log ----------
  var ATTRS = [
    { re: /\breg\b|registration|number ?plate/i, label: /^reg$/i, noun: 'reg' },
    { re: /\bpassport\b.*\bnumber\b|\bnumber\b.*\bpassport\b/i, label: /passport number/i, noun: 'passport number' },
    { re: /\bref\b|reference/i, label: /reference/i, noun: 'reference' },
    { re: /\b(number|phone|call|ring|tel)\b/i, label: /^phone$/i, noun: 'number' },
    { re: /\b(address|where is|where's|wheres|postcode)\b/i, label: /^address$/i, noun: 'address' },
    { re: /\b(open|opening|hours|close|closing)\b/i, label: /^open$/i, noun: 'opening time' },
    { re: /mileage|\bmiles\b/i, label: /mileage/i, noun: 'mileage' },
    { re: /\b(make|model|what car)\b/i, label: /make and model/i, noun: 'make and model' },
    { re: /warranty|guarantee/i, label: /warranty/i, noun: 'warranty' },
    { re: /last service|serviced/i, label: /last service/i, noun: 'last service' }
  ];
  function mentionedThings(lq) {
    var hits = [];
    Object.keys(state.things).forEach(function (tid) {
      var th = thing(tid);
      if (!canSee(th)) return;
      var strength = 0;
      (th.aliases || []).forEach(function (a) {
        if (new RegExp('\\b' + a + '\\b').test(lq)) strength = Math.max(strength, a === th.role ? 1 : 2);
      });
      if (strength) hits.push({ id: tid, s: strength });
    });
    if (!hits.length) return [];
    var max = Math.max.apply(null, hits.map(function (h) { return h.s; }));
    var ids = hits.filter(function (h) { return h.s === max; }).map(function (h) { return h.id; });
    if (max === 1) { // only named by role ("the garage"): use the one to use
      var g = preferredGarage();
      if (g && ids.indexOf(g) >= 0) return [g];
      ids = ids.filter(function (t) { return !thing(t).retired; });
    }
    return ids;
  }
  function answerFact(q, fid) {
    var f = state.facts[fid];
    return { q: q, text: f.label + ': ' + f.value, from: factSource(f), open: f.thing ? ['open-thing', f.thing] : ['open-project', f.project], who: who(f.by) + ', ' + f.day };
  }
  function notYet(q, extra) { return { q: q, text: 'Not in the Drawer yet.' + (extra || '') }; }
  function ask(q) {
    var lq = q.toLowerCase();
    var things = mentionedThings(lq);
    var attr = ATTRS.filter(function (a) { return a.re.test(lq); })[0];
    if (attr) {
      var pool = things.length ? things.slice() : null;
      var pick = function (pl) {
        return Object.keys(state.facts).filter(function (fid) {
          var f = state.facts[fid];
          if (!factVisible(fid) || !attr.label.test(f.label)) return false;
          if (!pl) return true;
          if (f.thing) return pl.indexOf(f.thing) >= 0;
          // a Project's own Facts count for the Things it uses ("council reference")
          return project(f.project).things.some(function (t) { return pl.indexOf(t) >= 0; });
        });
      };
      var cands = pick(pool);
      if (!cands.length && pool) { // "the boiler number" means the company used with it
        state.order.forEach(function (pid) {
          if (!projectVisible(pid)) return;
          var pt = project(pid).things;
          if (pt.some(function (t) { return pool.indexOf(t) >= 0; })) pt.forEach(function (t) { if (pool.indexOf(t) < 0 && thing(t) && !thing(t).retired) pool.push(t); });
        });
        cands = pick(pool);
      }
      var accepted = cands.filter(function (fid) { return !state.facts[fid].suggestion; });
      if (accepted.length) return answerFact(q, accepted[0]);
      if (cands.length) {
        var sf = state.facts[cands[0]];
        return { q: q, text: "Not in the Drawer yet. There's a suggested " + attr.noun + ', not yet checked.', from: factSource(sf), open: sf.thing ? ['open-thing', sf.thing] : ['open-project', sf.project], who: 'open it to check' };
      }
      if (things.length) return notYet(q);
    }
    var qw = words(q);
    // "when" questions: Events of Projects the question names
    if (/\bwhen\b/i.test(q) && qw.length) {
      var hit = visibleProjects().filter(function (pid) {
        var p = project(pid);
        if (!(p.events || []).length) return false;
        var kw = words((p.keywords || []).join(' ') + ' ' + p.title);
        return qw.some(function (w) { return kw.indexOf(w) >= 0; });
      })[0];
      if (hit) {
        var p = project(hit);
        var evs = p.events.slice().sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
        return { q: q, text: evs.map(function (e) { return fmtDate(e.date, e.time) + ': ' + e.what; }).join('; '), from: p.title + ' (Events)', open: ['open-project', hit] };
      }
    }
    if (!qw.length) return notYet(q);
    // One content word must match; with two or more, at least two must (so "car insurance" never returns a car note).
    var need = qw.length === 1 ? 1 : Math.max(2, Math.ceil(qw.length * 0.6));
    var best = null, bestScore = 0;
    function consider(body, cand, rank, label) {
      var bw = words(body), lw = label ? words(label) : [];
      var hits = qw.filter(function (w) { return bw.indexOf(w) >= 0 || lw.indexOf(w) >= 0; });
      if (hits.length < need) return;
      var score = hits.length * 2 + hits.filter(function (w) { return lw.indexOf(w) >= 0; }).length;
      if (score > bestScore || (score === bestScore && best && rank > best.rank)) { bestScore = score; cand.rank = rank; best = cand; }
    }
    Object.keys(state.facts).forEach(function (fid) {
      var f = state.facts[fid];
      if (!factVisible(fid) || f.suggestion || f.type === 'photo') return;
      consider(f.value, { fact: fid }, 2, f.label);
    });
    visibleProjects().forEach(function (pid) {
      var p = project(pid);
      p.log.forEach(function (e) { if (e.text && !e.kind) consider(e.text, { log: e, pid: pid }, 1); });
      (p.events || []).forEach(function (e) { consider(e.what, { event: e, pid: pid }, 1); });
    });
    if (!best) return notYet(q);
    if (best.fact) return answerFact(q, best.fact);
    if (best.event) return { q: q, text: fmtDate(best.event.date, best.event.time) + ': ' + best.event.what, from: project(best.pid).title + ' (Events)', open: ['open-project', best.pid] };
    return { q: q, text: '"' + best.log.text + '"', from: 'the Log of ' + project(best.pid).title, open: ['open-project', best.pid], who: who(best.log.by) + ', ' + best.log.day };
  }

  // ---------- actions ----------
  function addIdea(text, hiddenFrom) {
    var id = 'i-new-' + (state.seq++);
    var idea = { id: id, text: text, by: VIEWER, day: 'today' };
    if (hiddenFrom && hiddenFrom.length) idea.hiddenFrom = hiddenFrom.slice();
    state.ideas.unshift(idea);
    return idea;
  }
  function findIdea(id) { return state.ideas.filter(function (i) { return i.id === id; })[0]; }
  function addToLog(pid, entry) {
    var p = project(pid);
    p.log.unshift(entry);
    p.lastTouched = null;
  }
  function promote(iid) {
    var idea = findIdea(iid);
    if (!idea) return;
    var before = snap();
    var pid = newId('p-new-');
    var fs = SEED.firstSteps.filter(function (f) { return f.match.test(idea.text); })[0];
    var isCar = /car|garage|noise|rattle|mot|brake/i.test(idea.text);
    var g = preferredGarage();
    var title = fs.title, source = fs.source;
    if (/\{garage\}/.test(title)) {
      if (g) { title = title.replace('{garage}', thingShort(g)); source = source.replace('{garage}', thingShort(g)); }
      else { title = 'Find a garage that can look at it'; source = 'no garage is marked as the one to use'; }
    }
    state.projects[pid] = {
      title: cap(idea.text), createdBy: VIEWER, things: isCar ? ['car'].concat(g ? [g] : []) : [],
      keywords: words(idea.text), hiddenFrom: idea.hiddenFrom ? idea.hiddenFrom.slice() : undefined,
      plan: [], suggestedStep: { title: title, ctx: guessCtx(title), source: source },
      log: [
        { by: VIEWER, day: 'today', kind: 'sys', text: 'Made this a Project from the Inbox' },
        { by: idea.by, day: idea.day, text: idea.text, note: 'The Idea' }
      ]
    };
    state.order.unshift(pid);
    idea.dismissed = true;
    idea.promotedTo = pid;
    ui.snoozeFor = null; ui.menuFor = null;
    record({ kind: 'project', project: pid });
    toast('Made it a Project.', before, true);
    go('project', pid);
  }
  function doDone(sid, where) {
    var before = snap();
    var st = state.steps[sid], p = project(st.project);
    st.done = { by: VIEWER, day: 'today' };
    st.takenBy = null;
    addToLog(st.project, { by: VIEWER, day: 'today', kind: 'done', step: sid, title: st.title });
    var a = record({ kind: 'done', step: sid });
    st.doneAct = a.t;
    ui.justDone[sid] = where;
    ui.lastDone = sid;
    delete ui.outcomeSaved[sid];
    ui.giving = null;
    void p;
    toast('Done', before);
  }
  function doReopen(sid) {
    var before = snap();
    var st = state.steps[sid];
    if (!st.done) return;
    delete st.done;
    var p = project(st.project);
    for (var i = 0; i < p.log.length; i++) {
      var e = p.log[i];
      if (e.kind === 'done' && e.step === sid && !e.reopened) { e.reopened = { by: VIEWER }; break; }
    }
    state.activity.forEach(function (a) { if (a.t === st.doneAct) a.void = true; });
    record({ kind: 'reopen', step: sid });
    delete ui.justDone[sid];
    toast('Reopened. It is a Step again.', before);
  }
  function merge(intoId, fromId) {
    var a = project(intoId), b = project(fromId);
    b.plan.forEach(function (sid) {
      var s = state.steps[sid];
      var dup = !s.done && a.plan.some(function (x) { return !state.steps[x].done && state.steps[x].title.toLowerCase() === s.title.toLowerCase(); });
      if (dup) return;
      s.project = intoId;
      a.plan.push(sid);
    });
    b.log.forEach(function (e) { var c = clone(e); if (!c.kind) c.note = (c.note ? c.note + '. ' : '') + 'From ' + b.title; a.log.push(c); });
    a.log.unshift({ by: VIEWER, day: 'today', kind: 'sys', text: 'Merged ' + b.title + ' into this Project' });
    (b.things || []).forEach(function (t) { if (a.things.indexOf(t) < 0) a.things.push(t); });
    a.events = (a.events || []).concat(b.events || []);
    a.suggestedEvents = (a.suggestedEvents || []).concat(b.suggestedEvents || []);
    a.keywords = (a.keywords || []).concat(b.keywords || []);
    a.tags = (a.tags || []).concat((b.tags || []).filter(function (t) { return (a.tags || []).indexOf(t) < 0; }));
    var hf = (a.hiddenFrom || []).slice();
    (b.hiddenFrom || []).forEach(function (m) { if (hf.indexOf(m) < 0) hf.push(m); });
    if (hf.length) a.hiddenFrom = hf;
    if (!a.plan.length && b.suggestedStep && !a.suggestedStep) a.suggestedStep = b.suggestedStep;
    Object.keys(state.facts).forEach(function (fid) { if (state.facts[fid].project === fromId) state.facts[fid].project = intoId; });
    b.closed = true;
    b.mergedInto = intoId;
    record({ kind: 'merge', project: intoId, from: b.title });
  }

  function clearTransient() {
    ui.fixing = null; ui.giving = null; ui.menuFor = null; ui.snoozeFor = null; ui.adding = null; ui.ctxEdit = null;
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-action]');
    if (!el || el.tagName === 'SELECT' || el.closest('.proto-switch')) return;
    var a = el.getAttribute('data-action'), id = el.getAttribute('data-id');
    var before;
    switch (a) {
      case 'open-step': go('step', id); return;
      case 'open-project': go('project', id); return;
      case 'open-thing': go('thing', id); return;
      case 'open-inbox': go('inbox'); return;
      case 'open-everything': go('everything'); return;
      case 'back':
        if (!DESK && nav.depth > 0) { nav.depth--; nav.backing = true; history.back(); }
        else { replaceRoute('home'); onNavigate(); render(); }
        return;
      case 'since-open': case 'since-ok': {
        var t = +id, act = state.activity.filter(function (x) { return x.t === t; })[0];
        (state.seen[VIEWER] = state.seen[VIEWER] || []).push(t);
        if (a === 'since-open' && act) {
          var st0 = act.step && state.steps[act.step];
          if (st0 && !st0.done && projectVisible(st0.project)) go('step', act.step);
          else go('project', activityProject(act));
          return;
        }
        break;
      }
      case 'mic':
        if (ui.listening) return;
        ui.listening = true; render();
        setTimeout(function () {
          ui.listening = false; render();
          var inp = document.getElementById('capture-input');
          if (inp) { inp.value = SEED.dictation; inp.form.classList.add('has-text'); inp.focus(); }
        }, 900);
        return;
      case 'capture-hide': {
        var k = ui.captureHide.indexOf(id);
        if (k >= 0) ui.captureHide.splice(k, 1); else ui.captureHide.push(id);
        el.classList.toggle('is-on', k < 0);
        el.setAttribute('aria-pressed', String(k < 0));
        return; // no re-render, so typing isn't disturbed
      }
      case 'dup-add': {
        var d = ui.dupOffer; if (!d) return;
        before = snap();
        addToLog(d.pid, { by: VIEWER, day: 'today', text: d.text, note: 'Captured' });
        record({ kind: 'note', project: d.pid });
        toast('Added to ' + project(d.pid).title + '.', before);
        ui.dupOffer = null; ui.captureHide = [];
        break;
      }
      case 'dup-keep': {
        var d2 = ui.dupOffer; if (!d2) return;
        before = snap();
        addIdea(d2.text, d2.hiddenFrom);
        toast('In the Inbox.' + (d2.hiddenFrom.length ? ' Hidden from ' + names(d2.hiddenFrom) + '.' : ''), before);
        ui.dupOffer = null; ui.captureHide = [];
        break;
      }
      case 'ctx': state.ctx[VIEWER] = state.ctx[VIEWER] === id ? null : id; ui.justDone = {}; break;
      case 'toggle-more': ui.moreOpen[id] = !ui.moreOpen[id]; break;
      case 'toggle-plan': ui.planOpen[id] = !ui.planOpen[id]; break;
      case 'fact-accept': {
        before = snap();
        var f = state.facts[id]; delete f.suggestion; f.by = VIEWER; f.day = 'today';
        record({ kind: 'accept', project: f.project || firstProjectUsing(f.thing), label: f.label, source: factSource(f) });
        toast('Accepted. ' + f.label + ' is now a Fact.', before);
        break;
      }
      case 'fact-fix': ui.fixing = id; break;
      case 'fact-fix-cancel': ui.fixing = null; break;
      case 'fact-remove': {
        before = snap();
        state.facts[id].rejected = true; ui.fixing = null;
        toast('Removed that Suggestion.', before);
        break;
      }
      case 'step-done': doDone(id, el.getAttribute('data-where') || 'step'); break;
      case 'step-reopen': doReopen(id); break;
      case 'step-take': {
        before = snap();
        state.steps[id].takenBy = VIEWER;
        record({ kind: 'take', step: id });
        toast("Taken. Others will see you're on it.", before);
        break;
      }
      case 'step-letgo': before = snap(); state.steps[id].takenBy = null; toast('Let go. Anyone can do it now.', before); break;
      case 'step-give': ui.giving = ui.giving === id ? null : id; break;
      case 'give-to': {
        before = snap();
        var m = el.getAttribute('data-member'), sg0 = state.steps[id];
        sg0.givenTo = m; sg0.givenBy = VIEWER; sg0.takenBy = null;
        record({ kind: 'give', step: id, to: m });
        ui.giving = null;
        toast('Given to ' + name(m) + '.', before);
        break;
      }
      case 'ctx-edit': ui.ctxEdit = ui.ctxEdit === id ? null : id; break;
      case 'ctx-set': state.steps[id].ctx = el.getAttribute('data-ctx'); ui.ctxEdit = null; break;
      case 'add-open': ui.adding = id; break;
      case 'suggest-accept': {
        before = snap();
        var pp = project(id), sg = pp.suggestedStep, sid = newId('s-new-');
        var gm = sg.title.match(/^Call (.+)$/), brief = [];
        if (gm) {
          var gt = Object.keys(state.things).filter(function (t) { return thingShort(t) === gm[1]; })[0];
          if (gt) {
            brief = Object.keys(state.facts).filter(function (fid) { return state.facts[fid].thing === gt && state.facts[fid].label === 'Phone'; });
            if (pp.things.indexOf('car') >= 0) brief = brief.concat(['car-reg', 'car-lasttime']);
          }
        }
        state.steps[sid] = { project: id, title: sg.title, ctx: sg.ctx, briefing: brief };
        pp.plan.push(sid); delete pp.suggestedStep;
        toast('Accepted as the Next Step.', before);
        break;
      }
      case 'suggest-reject': delete project(id).suggestedStep; ui.adding = 'step:' + id; break;
      case 'event-accept': case 'event-reject': {
        before = snap();
        var pe = project(id), esId = el.getAttribute('data-es');
        var es = (pe.suggestedEvents || []).filter(function (x) { return x.id === esId; })[0];
        pe.suggestedEvents = (pe.suggestedEvents || []).filter(function (x) { return x.id !== esId; });
        if (es && a === 'event-accept') {
          (pe.events = pe.events || []).push({ date: es.date, time: es.time, what: es.what, by: VIEWER });
          record({ kind: 'event', project: id });
          toast('Added as an Event.', before);
        }
        break;
      }
      case 'log-photo': {
        before = snap();
        addToLog(id, { by: VIEWER, day: 'today', photo: 'New photo' });
        record({ kind: 'photo', project: id });
        toast('Photo added to the Log.', before);
        break;
      }
      case 'promote': promote(id); return;
      case 'idea-add': {
        before = snap();
        var ia = findIdea(id), tp = el.getAttribute('data-pid');
        addToLog(tp, { by: ia.by, day: ia.day, text: ia.text, note: 'From the Inbox' });
        ia.dismissed = true; ia.addedTo = tp;
        record({ kind: 'note', project: tp });
        ui.menuFor = null;
        toast('Added to ' + project(tp).title + '.', before);
        break;
      }
      case 'idea-more': ui.menuFor = ui.menuFor === id ? null : id; ui.snoozeFor = null; break;
      case 'snooze': ui.snoozeFor = id; ui.menuFor = null; break;
      case 'snooze-pick': {
        before = snap();
        var idea = findIdea(id);
        var label = { tomorrow: 'tomorrow', week: 'next week', month: 'next month' }[el.getAttribute('data-when')];
        idea.snoozed = label; ui.snoozeFor = null;
        toast('Snoozed until ' + label + '.', before);
        break;
      }
      case 'dismiss': {
        before = snap();
        findIdea(id).dismissed = true; ui.menuFor = null;
        toast('Dismissed.', before);
        break;
      }
      case 'hide-toggle': {
        before = snap();
        var hp = project(id), hm = el.getAttribute('data-member');
        hp.hiddenFrom = (hp.hiddenFrom || []).slice();
        var hi = hp.hiddenFrom.indexOf(hm);
        if (hi >= 0) hp.hiddenFrom.splice(hi, 1); else hp.hiddenFrom.push(hm);
        toast(hi >= 0 ? name(hm) + ' can see it again.' : 'Hidden from ' + name(hm) + '.', before);
        break;
      }
      case 'thing-retire': case 'thing-unretire': {
        before = snap();
        var th = thing(id);
        th.retired = a === 'thing-retire';
        if (th.retired) th.preferred = false;
        toast(th.retired ? 'Retired. It won\'t be suggested, and its history stays.' : 'Brought back.', before);
        break;
      }
      case 'thing-prefer': {
        before = snap();
        var tp2 = thing(id);
        Object.keys(state.things).forEach(function (t) { if (thing(t).role === tp2.role) thing(t).preferred = false; });
        tp2.preferred = true;
        toast(tp2.name + ' is now the ' + tp2.role + ' to use.', before);
        break;
      }
      case 'toast-undo': if (ui.toast && ui.toast.undo) { restore(ui.toast.undo); ui.justDone = {}; clearTransient(); } ui.toast = null; break;
      default: return;
    }
    render();
  });
  function firstProjectUsing(tid) {
    return state.order.filter(function (pid) { return project(pid) && project(pid).things.indexOf(tid) >= 0 && !project(pid).closed; })[0];
  }

  document.addEventListener('input', function (ev) {
    if (ev.target.id === 'capture-input') ev.target.form.classList.toggle('has-text', !!ev.target.value || ui.captureHide.length > 0);
  });

  document.addEventListener('submit', function (ev) {
    var form = ev.target, kind = form.getAttribute('data-form');
    if (!kind) return;
    ev.preventDefault();
    var id = form.getAttribute('data-id');
    var input = form.querySelector('input[name=text], input[name=q], input[name=what], input[name=value]');
    var text = input ? input.value.trim() : '';
    var before = snap();
    if (kind === 'merge') {
      var from = form.querySelector('select').value;
      if (!from) return;
      var fromTitle = project(from).title;
      merge(id, from);
      toast('Merged ' + fromTitle + ' into this Project.', before);
      render();
      return;
    }
    if (kind === 'add-fact') {
      var lab = form.querySelector('[name=label]').value.trim();
      if (!lab || !text) { (lab ? input : form.querySelector('[name=label]')).focus(); return; }
      var fid = newId('f-new-');
      state.facts[fid] = { thing: id, label: cap(lab), value: text, by: VIEWER, day: 'today', type: /^phone$/i.test(lab) ? 'tel' : undefined };
      toast('Added. ' + cap(lab) + ' is a Fact.', before);
      input.value = ''; form.querySelector('[name=label]').value = '';
      render();
      return;
    }
    if (!text) { input.focus(); return; }
    input.value = '';
    if (kind === 'capture') {
      var hide = ui.captureHide.slice();
      var match = matchProject(text, hide);
      if (match) { ui.dupOffer = { text: text, hiddenFrom: hide, pid: match }; }
      else {
        addIdea(text, hide);
        ui.captureHide = [];
        toast('In the Inbox.' + (hide.length ? ' Hidden from ' + names(hide) + '.' : ''), before);
      }
    } else if (kind === 'ask') {
      ui.askAnswer = ask(text);
      input.value = text;
    } else if (kind === 'log') {
      addToLog(id, { by: VIEWER, day: 'today', text: text });
      record({ kind: 'note', project: id });
    } else if (kind === 'fact-fix') {
      var f = state.facts[id];
      f.was = { value: f.value, by: f.by || null, suggestion: !!f.suggestion };
      f.value = text; delete f.suggestion; f.by = VIEWER; f.day = 'today';
      ui.fixing = null;
      record({ kind: 'fact', project: f.project || firstProjectUsing(f.thing), label: f.label, source: factSource(f) });
      toast('Saved. ' + f.label + ' is now ' + text + '.', before);
    } else if (kind === 'add-step') {
      var sid = newId('s-new-');
      var ctx = guessCtx(text);
      state.steps[sid] = { project: id, title: cap(text), ctx: ctx, briefing: [] };
      project(id).plan.push(sid);
      delete project(id).suggestedStep;
      ui.adding = null;
      record({ kind: 'step', project: id });
      toast('Step added: ' + CTX[ctx].icon + ' ' + CTX[ctx].short + '.', before);
    } else if (kind === 'add-thing') {
      var lt = text.toLowerCase();
      var tid = Object.keys(state.things).filter(function (t) {
        var x = thing(t);
        return canSee(x) && (x.name.toLowerCase() === lt || (x.short || '').toLowerCase() === lt || lt.indexOf((x.short || x.name).toLowerCase()) === 0);
      })[0];
      if (!tid) {
        tid = newId('t-new-');
        state.things[tid] = { name: cap(text), short: cap(text), kind: 'Thing', role: /garage/i.test(text) ? 'garage' : undefined, aliases: words(text) };
      }
      var pt = project(id);
      if (pt.things.indexOf(tid) < 0) pt.things.push(tid);
      toast(thing(tid).name + ' is used by this Project.', before, true);
      go('thing', tid);
      return;
    } else if (kind === 'add-event') {
      var date = form.querySelector('[name=date]').value;
      if (!date) { form.querySelector('[name=date]').focus(); input.value = text; return; }
      var w = parseWhen(text);
      (project(id).events = project(id).events || []).push({ date: date, time: w && w.time ? w.time : undefined, what: cap(text), by: VIEWER });
      ui.adding = null;
      record({ kind: 'event', project: id });
      toast('Event added.', before);
    } else if (kind === 'outcome') {
      var st = state.steps[id];
      addToLog(st.project, { by: VIEWER, day: 'today', text: text, note: 'What happened' });
      record({ kind: 'note', project: st.project });
      var when = parseWhen(text);
      if (when) {
        var pq = project(st.project);
        (pq.suggestedEvents = pq.suggestedEvents || []).push({ id: newId('es-'), step: id, date: when.date, time: when.time, what: cap(text) });
      }
      ui.outcomeSaved[id] = true;
    }
    render();
  });

  function onNavigate() {
    if (ui.toast && ui.toast.keep) ui.toast.keep = false; else ui.toast = null;
    clearTransient();
    ui.justDone = {}; ui.lastDone = null; ui.dupOffer = null;
  }
  window.addEventListener('hashchange', function () {
    if (nav.pending) { nav.depth++; nav.pending = false; }
    else if (nav.backing) nav.backing = false;
    else nav.depth = Math.max(0, nav.depth - 1);
    onNavigate();
    render();
    if (!DESK) window.scrollTo(0, 0);
  });
  render();
})();
