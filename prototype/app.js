// Drawer prototype, round 10 (inference at entry, one metaphor for adding and changing a line). Plain JS, no build step, works from file://.
// Tabs: Ideas | Projects | Ask. A project's page is a list of lines. Each line's meaning (its kind, date, who has it to do,
// who it's waiting on) is worked out once, from the words, as they are typed, shown in a live label, then stored as fields.
// Nothing reads the words again later to decide what a line means (principle 19).
// ?as=sam|jo|izzy, ?view=desk, ?reset=1.
(function () {
  'use strict';

  var SEED = window.FB_SEED;
  var STORE_KEY = 'fb-proto-r10';
  var SWITCH_KEY = 'fb-proto-switch';
  var params = new URLSearchParams(location.search);
  try {
    var ov = JSON.parse(localStorage.getItem(SWITCH_KEY) || '{}');
    ['as', 'view', 'reset'].forEach(function (k) { if (ov[k] && !params.get(k)) params.set(k, ov[k]); });
    if (ov.reset) { delete ov.reset; localStorage.setItem(SWITCH_KEY, JSON.stringify(ov)); }
  } catch (e) { /* ignore */ }
  var MEMBERS = Object.keys(SEED.members);
  var VIEWER = MEMBERS.indexOf(params.get('as')) >= 0 ? params.get('as') : 'sam';
  var DESK = params.get('view') === 'desk';
  var ORDER = ['p-xmas', 'p-bike', 'p-security', 'p-car', 'p-boiler', 'p-bins', 'p-dentist', 'p-sf', 'p-jopresent', 'p-izzy21', 'p-passport'];

  // ---------- dates (plain code, never AI) ----------
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAYFULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONFULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function isoToDate(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dateToIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  var TODAY = isoToDate(SEED.today);
  // Always with the weekday and the year: "Fri 18 Dec 2026".
  function fmtFull(iso) { var d = isoToDate(iso); return DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtDate(iso) { var d = isoToDate(iso); return DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]; }
  // Short form for "Jo, Tue": the weekday within the last six days, otherwise the date.
  function shortDay(iso) {
    if (!iso) return '';
    var d = isoToDate(iso), n = Math.round((TODAY - d) / 864e5);
    if (n === 0) return 'today';
    return n > 0 && n < 7 ? DAY[d.getDay()] : d.getDate() + ' ' + MON[d.getMonth()];
  }
  function monthIndex(w) {
    w = w.toLowerCase();
    for (var i = 0; i < 12; i++) if (MONFULL[i] === w || MONFULL[i].slice(0, 3) === w || (i === 8 && w === 'sept')) return i;
    return -1;
  }
  function weekdayIndex(w) {
    w = String(w || '').toLowerCase().replace(/\.$/, '');
    for (var i = 0; i < 7; i++) if (DAYFULL[i].toLowerCase() === w || DAY[i].toLowerCase() === w || (w.length >= 3 && DAYFULL[i].toLowerCase().indexOf(w) === 0)) return i;
    return -1;
  }
  // Reads one date from a line. UK order always. Counts only:
  //   a day and a month name, with or without a year ("Fri 18 Dec", "18 December", "18th Dec 2026"), or
  //   d/m/yyyy with the year in full ("1/1/2027").
  // Never: numbers without a year ("24/7", "10/12", "9.40"), relative words ("next Friday", "tomorrow").
  // Returns null (no date), or { iso, match, start, end, two, bad, mismatch, past }.
  var RE_WORDS = /(?:\b(mon|monday|tue|tues|tuesday|wed|weds|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday)\b,?\s+)?\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b(?:,?\s+(\d{4})\b)?/gi;
  var RE_SLASH = /(?:\b(mon|monday|tue|tues|tuesday|wed|weds|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday)\b,?\s+)?\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/gi;
  function readDate(text, todayIso) {
    var today = todayIso ? isoToDate(todayIso) : TODAY;
    var s = String(text), found = [], m;
    RE_WORDS.lastIndex = 0;
    while ((m = RE_WORDS.exec(s))) found.push({ wd: m[1], d: +m[2], mo: monthIndex(m[3]), y: m[4] ? +m[4] : null, match: m[0], start: m.index });
    RE_SLASH.lastIndex = 0;
    while ((m = RE_SLASH.exec(s))) found.push({ wd: m[1], d: +m[2], mo: +m[3] - 1, y: +m[4], match: m[0], start: m.index });
    if (!found.length) return null;
    if (found.length > 1) return { two: true };
    var f = found[0], out = { match: f.match, start: f.start, end: f.start + f.match.length };
    if (f.mo < 0 || f.mo > 11) return { bad: f.match };
    var y = f.y;
    if (y == null) { // no year: the nearest one, backwards or forwards (this year unless that's more than about 6 months away)
      var ty = today.getFullYear(), best = null;
      [ty - 1, ty, ty + 1].forEach(function (yy) {
        var diff = Math.abs(new Date(yy, f.mo, f.d) - today);
        if (!best || diff < best.diff) best = { y: yy, diff: diff };
      });
      y = best.y;
    }
    var date = new Date(y, f.mo, f.d);
    if (date.getMonth() !== f.mo || date.getDate() !== f.d) return { bad: f.match };
    out.iso = dateToIso(date);
    if (f.wd && weekdayIndex(f.wd) !== date.getDay()) out.mismatch = f.d + ' ' + MON[f.mo] + ' ' + y + ' is a ' + DAYFULL[date.getDay()];
    if (date < today) out.past = true;
    return out;
  }
  // Move date: write the new date the way the old one was written ("Tue 5 Jan" becomes "Tue 12 Jan").
  // It reads only the stored date text (a field), never the rest of the words.
  function restyleDate(old, iso) {
    var d = isoToDate(iso), m, wd = '', res;
    var words = new RegExp(RE_WORDS.source, 'i'), slash = new RegExp(RE_SLASH.source, 'i');
    function day(w) { return w.length > 3 ? DAYFULL[d.getDay()] : DAY[d.getDay()]; }
    function sep(w) { return old.charAt(old.indexOf(w) + w.length) === ',' ? ', ' : ' '; }
    if ((m = slash.exec(old))) {
      if (m[1]) wd = day(m[1]) + sep(m[1]);
      return wd + d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
    }
    if (!(m = words.exec(old))) return fmtFull(iso);
    if (m[1]) wd = day(m[1]) + sep(m[1]);
    var n = d.getDate(), ord = /\d(st|nd|rd|th)/i.test(old) ? (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th') : '';
    var mon = m[3].length > 3 && m[3].toLowerCase() !== 'sept' ? cap(MONFULL[d.getMonth()]) : MON[d.getMonth()];
    res = wd + n + ord + ' ' + mon + (m[4] ? ' ' + d.getFullYear() : '');
    var back = readDate(res);
    if (!m[4] && (!back || back.iso !== iso)) res += ' ' + d.getFullYear(); // the year only when it's needed
    return res;
  }

  // ---------- state ----------
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var seq = 1;
  function lid() { return 'l' + (seq++); }
  function memberByName(n) { var l = String(n).trim().toLowerCase(); return MEMBERS.filter(function (m) { return SEED.members[m].name.toLowerCase() === l; })[0] || null; }
  function dayIso(w) { // seed only: "Tue" (most recent), "7 Dec", or ISO
    w = String(w).trim();
    if (/^\d{4}-\d\d-\d\d$/.test(w)) return w;
    var wi = weekdayIndex(w);
    if (/^[a-z]{3}$/i.test(w) && wi >= 0) { var d = new Date(TODAY); d.setDate(d.getDate() - ((TODAY.getDay() - wi + 7) % 7)); return dateToIso(d); }
    var m = w.match(/^(\d{1,2}) ([A-Za-z]{3})/);
    if (m) return dateToIso(new Date(TODAY.getFullYear(), monthIndex(m[2]), +m[1]));
    return null;
  }
  // Reads one line of the seed shorthand into a line with fields. Load time only.
  function seedLine(raw, p) {
    var s = raw.trim(), L = { id: lid(), addedBy: p.by || 'sam', added: p.since || '2026-12-05', at: 0 };
    if (/^→\s*/.test(s)) { L.pin = true; s = s.replace(/^→\s*/, ''); }
    var mk = (s.match(/^(##|☐|✓|✗|⏳|📅)\s*/) || [])[1];
    var segs = (mk ? s.replace(/^(##|☐|✓|✗|⏳|📅)\s*/, '') : s).split(' · ');
    var rest = [];
    segs.slice(1).forEach(function (g) { // who added it, and whether it's new to Sam
      var a = g.match(/^\+(\w+)(?: (.+))?$/);
      if (a) { L.addedBy = a[1]; if (a[2]) L.added = dayIso(a[2]); }
      else if (g === 'new') L.at = 60;
      else rest.push(g);
    });
    L.text = segs[0];
    if (mk === '##') { L.k = 'h'; return L; }
    if (mk === '☐' || mk === '✓') {
      L.k = 'tick';
      var by = null, day = null, extra = [];
      rest.forEach(function (g) {
        if (memberByName(g)) by = memberByName(g);
        else if (mk === '✓' && dayIso(g)) day = dayIso(g);
        else extra.push(g);
      });
      if (extra.length) L.text += ', ' + extra.join(', ');
      if (mk === '✓') L.done = { by: by || L.addedBy, day: day || L.added }; else if (by) L.todo = by;
    } else if (mk === '⏳') {
      L.k = 'wait'; L.waitOn = segs[0]; L.text = '';
      rest.forEach(function (g) { var m = g.match(/^(since|chased) (.+)$/); if (m) L[m[1]] = dayIso(m[2]); else L.text = g; });
      L.since = L.since || L.added;
    } else if (mk === '📅') {
      L.k = 'date'; L.date = segs[0]; L.text = '';
      rest.forEach(function (g) { var m = g.match(/^agree (\w+)$/); if (m) L.agree = memberByName(m[1]); else L.text = g; });
      var rd = readDate(L.text); if (rd && rd.iso === L.date) L.dateText = rd.match;
    } else if (mk === '✗') {
      L.k = 'text'; L.dropped = { reason: rest.join(', ') };
    } else {
      L.k = 'text'; if (rest.length) L.text += ', ' + rest.join(', ');
    }
    return L;
  }
  function fresh() {
    var projects = clone(SEED.projects), seen = {};
    Object.keys(projects).forEach(function (pid) {
      var p = projects[pid];
      p.lines = p.text.split('\n').filter(function (r) { return r.trim(); }).map(function (r) { return seedLine(r, p); });
      delete p.text;
      p.log.forEach(function (e) {
        e.id = 'n' + (seq++); e.at = e.at || 0;
        e.replies = (e.replies || []).map(function (r) { r.at = r.at || 0; return r; });
      });
    });
    MEMBERS.forEach(function (m) { seen[m] = {}; ORDER.forEach(function (pid) { seen[m][pid] = 50; }); });
    return { projects: projects, ideas: clone(SEED.ideas), seq: seq, order: ORDER.slice(), clock: 60, seen: seen };
  }
  function load() {
    if (params.get('reset') === '1') {
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
      params.delete('reset');
      try { var q = params.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* ignore */ }
    }
    try { var raw = localStorage.getItem(STORE_KEY); if (raw) { var s = JSON.parse(raw); seq = s.seq; return s; } } catch (e) { /* storage unavailable: run in memory */ }
    return fresh();
  }
  var state = load();
  function save() { state.seq = seq; try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
  // ui: screen-only state, never saved.
  var ui = { ideaOpen: null, laterFor: null, promoting: null, lineEdit: null, adding: null, happened: null, sug: null, adminOpen: false,
    renaming: false, whoOpen: false, movingDate: null, replyTo: null, showDropped: false, askAnswer: null, toast: null, listening: false,
    askAgree: null, seenAtOpen: {}, lastTouched: {} };
  // Undo is the inverse of one change, never a restore of a saved copy of everything, so later work is never lost.
  // A Change records just what an action touched (fields on an object, lines or notes it added, a line's place) and undoes only that.
  function Change() { this.fns = []; }
  Change.prototype.keys = function (o, keys) {
    var prev = keys.map(function (k) { return o[k] === undefined ? undefined : clone(o[k]); });
    this.fns.push(function () { keys.forEach(function (k, i) { if (prev[i] === undefined) delete o[k]; else o[k] = clone(prev[i]); }); });
    return this;
  };
  Change.prototype.added = function (pid, ids) {
    this.addedIds = (this.addedIds || []).concat(ids);
    this.fns.push(function () { var p = project(pid); if (p) p.lines = p.lines.filter(function (L) { return ids.indexOf(L.id) < 0; }); });
    return this;
  };
  Change.prototype.note = function (pid, nid) {
    this.fns.push(function () { var p = project(pid); if (p) p.log = p.log.filter(function (e) { return e.id !== nid; }); });
    return this;
  };
  Change.prototype.place = function (pid, L) { // where a line sits, by the line before it
    var ls = project(pid).lines, i = ls.indexOf(L), prevId = i > 0 ? ls[i - 1].id : null;
    this.fns.push(function () {
      var xs = project(pid).lines, j = xs.indexOf(L); if (j < 0) return;
      xs.splice(j, 1); xs.splice(prevId && lineAt(pid, prevId) >= 0 ? lineAt(pid, prevId) + 1 : 0, 0, L);
    });
    return this;
  };
  Change.prototype.also = function (fn) { this.fns.push(fn); return this; };
  Change.prototype.undo = function () { for (var i = this.fns.length - 1; i >= 0; i--) this.fns[i](); };
  var LINE_KEYS = ['k', 'text', 'todo', 'waitOn', 'since', 'chased', 'date', 'dateText', 'was', 'agree', 'agreed', 'done', 'dropped', 'pin', 'changedBy', 'changed'];
  function tickClock() { state.clock = (state.clock || 0) + 1; return state.clock; }

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function name(id) { return SEED.members[id] ? SEED.members[id].name : id; }
  function who(id) { return id === VIEWER ? 'You' : name(id); }
  function joinAnd(n) { return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; }
  function canSee(item, m) { return !item || !item.onlyFor || item.onlyFor.indexOf(m || VIEWER) >= 0; }
  function onlyForText(list) {
    var rest = list.filter(function (m) { return m !== VIEWER; }).map(name);
    return 'Only for ' + joinAnd((list.indexOf(VIEWER) >= 0 ? ['you'] : []).concat(rest));
  }
  function project(id) { return state.projects[id]; }
  function audience(pid) { return project(pid).onlyFor || MEMBERS; }
  function projectVisible(pid, m) { var p = project(pid); return !!p && !p.closed && canSee(p, m); }
  function visibleProjects() { return state.order.filter(function (id) { return projectVisible(id); }); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function telHref(v) { return 'tel:' + v.replace(/[^0-9+]/g, ''); }
  var TEL_RE = /\b(0\d{4} \d{3} \d{3})\b/g;
  function hasTel(s) { TEL_RE.lastIndex = 0; var r = TEL_RE.test(s); TEL_RE.lastIndex = 0; return r; }
  // Display only: phone numbers are tappable. It changes no meaning.
  function rich(s) { return esc(s).replace(TEL_RE, function (t) { return '<a class="tel" href="' + telHref(t) + '" data-testid="tel">' + t + '</a>'; }); }
  function lineAt(pid, id) { var ls = project(pid).lines; for (var i = 0; i < ls.length; i++) if (ls[i].id === id) return i; return -1; }
  function line(pid, id) { return project(pid).lines[lineAt(pid, id)]; }
  function pinOf(pid) { return project(pid).lines.filter(function (L) { return L.pin && !L.done && !L.dropped; })[0] || null; }
  function isOpen(L) { return (L.k === 'tick') && !L.done && !L.dropped; }
  function isHead(L) { return L.k === 'h' && !L.dropped; }
  function headings(pid) { return project(pid).lines.filter(isHead); }
  // Where a new line goes: '' = the very top of the page, '_end' = the end, a heading id = the end of that section.
  function sectionEnd(pid, hid) {
    var ls = project(pid).lines;
    if (hid === '_end') return ls.length;
    if (!hid) return 0;
    var i = lineAt(pid, hid) + 1;
    if (i === 0) return ls.length; // heading gone: the end
    while (i < ls.length && !isHead(ls[i])) i++;
    return i;
  }
  function firstSection(pid) { var h = headings(pid)[0]; return h ? h.id : ''; }
  function whereText(pid, under) { return !under ? 'at the top' : under === '_end' ? 'at the end' : 'under ' + line(pid, under).text; }
  function todoText(m) { return m === VIEWER ? 'You to do' : name(m) + ' to do'; }

  // ---------- what's new since you looked ----------
  function seenAt(pid) { return ui.seenAtOpen[pid] != null ? ui.seenAtOpen[pid] : ((state.seen[VIEWER] || {})[pid] || 0); }
  function isNew(pid, item, byKey) { return (item.at || 0) > seenAt(pid) && item[byKey] !== VIEWER; }
  function newCount(pid) {
    var p = project(pid), n = 0;
    p.lines.forEach(function (L) { if (isNew(pid, L, 'addedBy')) n++; });
    p.log.forEach(function (e) { if (e.removed) return; if (isNew(pid, e, 'by')) n++; (e.replies || []).forEach(function (r) { if (!r.removed && isNew(pid, r, 'by')) n++; }); });
    return n;
  }
  function markSeen(pid) {
    if (ui.seenAtOpen[pid] == null) ui.seenAtOpen[pid] = (state.seen[VIEWER] || {})[pid] || 0;
    state.seen[VIEWER] = state.seen[VIEWER] || {};
    state.seen[VIEWER][pid] = state.clock;
  }
  var NEW = '<span class="new-mark" data-testid="new-mark">new</span>';

  // ---------- inferring a line's meaning (principle 19: at entry only, shown in the label, then stored as fields) ----------
  // One metaphor: the kind comes from the line's own words and the section it goes under. Nothing to pick.
  // Cues, in order: a date; "waiting on/for" at the start; @Name or "Name to …"; "Heading:"; the section; a short verb list.
  // The only escapes are Plain and Tick, by tapping the label.
  var VERBS = ['pick up', 'fill in', 'call', 'ring', 'phone', 'text', 'email', 'buy', 'get', 'collect', 'send', 'pay', 'take', 'bring', 'pack', 'fix', 'ask', 'chase', 'print', 'renew', 'cancel', 'return'];
  var VERB_RE = new RegExp('^(' + VERBS.join('|').replace(/ /g, '\\s+') + ')\\s+[A-Za-z£@]', 'i'); // a verb, then a word (not ":" or a digit)
  // The section rule. Counts the Tick and Plain lines in the section a line is going into (dropped included).
  // Done ticks are left out: a section of finished ticks is a record, and what's added there is usually information
  // ("Priya says the excess is £250" under The claim). Change SECTION_COUNTS_DONE to count them, as first proposed.
  var SECTION_COUNTS_DONE = false;
  function sectionOf(pid, under) { // { name, lines } or null for "Top of the page"
    if (!under) return null;
    var ls = project(pid).lines, hid = under;
    if (under === '_end') { hid = null; ls.forEach(function (L) { if (isHead(L)) hid = L.id; }); }
    var i = hid ? lineAt(pid, hid) + 1 : 0, out = [];
    if (hid && i === 0) return null;
    for (; i < ls.length && !isHead(ls[i]); i++) out.push(ls[i]);
    return { name: hid ? line(pid, hid).text : 'the page', lines: out };
  }
  function sectionOpinion(pid, under) { // 'tick', 'text' or null. At least 3 lines and a strict majority; ties and empty sections say nothing.
    var sec = sectionOf(pid, under);
    if (!sec) return null;
    var t = 0, p = 0;
    sec.lines.forEach(function (L) {
      if (L.k === 'tick' && (SECTION_COUNTS_DONE || !L.done)) t++;
      else if (L.k === 'text') p++;
    });
    if (t + p < 3 || t === p) return null;
    return { k: t > p ? 'tick' : 'text', name: sec.name };
  }
  // The waiting-on name stops at "to", "about", "for", "re", "since", "until", a comma, or 4 words. Only a name is stored: one starting with
  // a capital, a Member's name, or "the …" kept whole up to the stop word ("the man from the market stall").
  function waitName(rest) {
    var m = rest.match(/^(.+?)(\s+(?:to|about|for|re|since|until)\b.*|,.*)?$/i);
    var nm = (m ? m[1] : rest).trim(), more = m && m[2] ? m[2].replace(/^,\s*/, '').trim() : '';
    if (/^the\s+\S/i.test(nm)) return { who: nm, text: more };
    var first = nm.split(/\s+/)[0], mem = memberByName(first);
    if (!/^[A-Z]/.test(nm) && !mem) return null;
    var w = nm.split(/\s+/);
    if (w.length > 4) { more = (w.slice(4).join(' ') + ' ' + more).trim(); nm = w.slice(0, 4).join(' '); }
    if (mem && w.length === 1) nm = name(mem);
    return { who: nm, text: more };
  }
  // Words that look like a date the reader doesn't take ("17/12", "Thursday", "tomorrow"). Used only so that the
  // label never blames the section for a date it couldn't read.
  var DATEISH = /\b(\d{1,2}\/\d{1,2}(\/\d{2})?|mon(day)?|tues?(day)?|wed(nesday)?|thur?s?(day)?|fri(day)?|sat(urday)?|sun(day)?|today|tonight|tomorrow|next (week|month))\b/i;
  // raw: the words. under: where it's going ('' top, heading id, '_end'). escape: null, 'text' or 'tick' (the person's tap).
  // Returns { k, text, date, dateText, todo, waitOn, why, because, cue, label }. cue says which rule decided.
  function infer(raw, pid, under, escape) {
    var text = String(raw).trim(), out = { k: 'text', text: text, why: [], cue: null };
    if (!text) { // nothing typed yet: only what the section would say
      var op0 = escape ? null : sectionOpinion(pid, under);
      if (escape === 'tick' || (op0 && op0.k === 'tick')) { out.k = 'tick'; if (op0) out.because = op0.name; }
      return (out.label = labelFor(out), out);
    }
    function done() { out.label = labelFor(out); return out; }
    if (escape === 'text') { out.cue = 'escape'; return done(); } // Plain: the words exactly, no fields
    // Someone's to do: "@Jo" anywhere or "Jo to …" at the start, both kept as typed. Only Members who can see the page.
    var at = text.match(/(^|\s)@([A-Za-z]+)\b/), nt = text.match(/^([A-Za-z]+)\s+to\s+(\S.*)$/);
    var cand = at ? memberByName(at[2]) : nt ? memberByName(nt[1]) : null;
    if (cand && audience(pid).indexOf(cand) >= 0) out.todo = cand;
    else if (cand) out.why.push(name(cand) + " can't see this page");
    else if (at) out.why.push('no one called ' + cap(at[2]) + ' here');
    var verbWords = text.replace(/^@[A-Za-z]+\s+/, '');
    if (nt && memberByName(nt[1])) verbWords = nt[2];
    var verb = VERB_RE.test(verbWords);
    // With a future date, book, order and check count too ("Book a van for Sat 9 Jan"); alone they misfire ("Order number 4471").
    var dateVerb = verb || /^(book|order|check)\s+[A-Za-z£@]/i.test(verbWords);
    var d = readDate(text);
    if (escape === 'tick') {
      out.k = 'tick'; out.cue = 'escape';
      if (d && d.iso && !d.past && !d.mismatch) { out.date = d.iso; out.dateText = d.match; }
      return done();
    }
    // 1. Waiting on, at the start. It comes before the date, so "waiting on Priya since 12 Dec" stays a Waiting on.
    var w = text.match(/^waiting\s+(?:on|for)\s+(.+)$/i), wn = w && waitName(w[1]);
    if (wn) { out.k = 'wait'; out.waitOn = wn.who; out.text = wn.text; out.cue = 'wait'; delete out.todo; return done(); }
    // 2. A date. A past date or a weekday that doesn't match keeps the line Plain, and nothing else is tried.
    if (d && (d.mismatch || (d.iso && d.past))) {
      out.cue = 'stop'; out.stopDate = d.iso; delete out.todo; out.why = [d.mismatch || fmtFull(d.iso) + ' is past'];
      return done();
    }
    if (d && d.two) out.why.push('two dates, so no Date');
    else if (d && d.bad) out.why.push(d.bad + " isn't a real date");
    else if (d && d.iso) { // a cue verb makes it a Tick with a date; otherwise a Date
      out.k = dateVerb ? 'tick' : 'date'; out.date = d.iso; out.dateText = d.match; out.cue = 'date';
      return done();
    }
    // 3. Someone's to do, with nothing else: a Tick.
    if (out.todo) { out.k = 'tick'; out.cue = 'todo'; return done(); }
    // 4. A heading: one to four words ending in ":" and nothing after.
    var h = !at && text.match(/^([^\s:@][^:]*?):$/);
    if (h && h[1].trim().split(/\s+/).length <= 4) { out.k = 'h'; out.text = h[1].trim(); out.cue = 'h'; return done(); }
    // 5. The section. 6. The verb list, only when the section has no opinion.
    var op = sectionOpinion(pid, under), blame = !d && !DATEISH.test(text);
    if (op && op.k === 'tick') { out.k = 'tick'; out.cue = 'section'; if (blame) out.because = op.name; }
    else if (op && op.k === 'text') { out.cue = 'section'; if (verb && blame) out.because = op.name; } // named only when it overruled the verb
    else if (verb) { out.k = 'tick'; out.cue = 'verb'; }
    return done();
  }
  function labelFor(o) {
    var KIND = { text: 'Plain', tick: 'Tick', wait: 'Waiting on', date: 'Date', h: 'Heading' };
    var s = KIND[o.k];
    if (o.k === 'date') s = 'Date: ' + fmtFull(o.date);
    if (o.k === 'tick' && o.date) s = 'Tick · ' + fmtFull(o.date);
    if (o.k === 'wait') s = 'Waiting on: ' + (o.waitOn || 'who?');
    if (o.k === 'h') s = 'Heading: ' + o.text;
    if (o.because) s += ' (like the rest of ' + o.because + ')';
    if (o.todo) s += ' · ' + todoText(o.todo);
    if (o.why.length) s += ' · ' + o.why.join(' · ');
    if (o.note) s += ' · ' + o.note;
    return s;
  }
  function lineFromInfer(o) {
    var L = { id: lid(), k: o.k, text: o.text, addedBy: VIEWER, added: SEED.today, at: tickClock() };
    if (o.todo) L.todo = o.todo;
    if (o.k === 'wait') { L.waitOn = o.waitOn || ''; L.since = SEED.today; }
    if (o.date) { L.date = o.date; L.dateText = o.dateText; }
    return L;
  }
  // The line editor uses the same inference, starting from the line as it is. A weak cue (the section, the verb list,
  // or no cue) never changes a saved line's kind; only a cue in the words does, and it shows in the label before Save.
  function inferEdit(pid, e, L) {
    var o = infer(e.text, pid, e.under, e.escape);
    if (!e.escape) {
      var keep = o.cue === 'section' || o.cue === 'verb' || o.cue === null ||
        (o.cue === 'stop' && o.stopDate && o.stopDate === L.date) || (o.cue === 'h' && L.k === 'h');
      if (keep) {
        o.k = L.k; o.because = null; o.why = o.why.filter(function (x) { return !/ is past$/.test(x); });
        if (L.k === 'wait') { o.waitOn = L.waitOn; }
        if (L.date) { o.date = L.date; o.dateText = L.dateText; }
        if (o.cue === 'stop') { o.todo = undefined; o.why = []; }
      } else if (o.cue === 'date' && L.k === 'tick') o.k = 'tick'; // a date added to a Tick gives a Tick with a date
    }
    if (L.done && o.k !== 'tick') o.note = 'no longer ticked (was done by ' + who(L.done.by) + ')';
    o.label = labelFor(o);
    return o;
  }

  // ---------- words (search for Ask and for "Add to") ----------
  var STOP = {};
  ('the a an and or to of for in on at with from by my our your his her their is are was were be been it its this that these those ' +
    'what whats when where who how which why do does did done get gets getting got need needs want wants have has had i me we us you ' +
    'am can could should would will about thing things some any just again still also really there here please tell know say said up ' +
    'out off over not no yes very more most much many dont one go going let lets ok okay last night').split(' ').forEach(function (w) { STOP[w] = 1; });
  function stem(w) { return w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; }
  function words(text) {
    var list = (String(text).toLowerCase().replace(/['’]s\b/g, '').match(/[a-z0-9]+/g) || []), out = [];
    list.forEach(function (w) {
      if (STOP[w] || (w.length < 3 && !/\d/.test(w))) return;
      w = stem(w);
      if (out.indexOf(w) < 0) out.push(w);
    });
    return out;
  }
  // The words of a line for search: its own words plus its stored fields (never the other way round).
  function lineWords(L) { return [L.text, L.waitOn, L.date ? fmtFull(L.date) : '', L.todo ? name(L.todo) : ''].join(' '); }
  function matchProject(text, onlyFor) {
    var iw = words(text).filter(function (w) { return MEMBERS.indexOf(w) < 0; }), best = null, bestScore = 0, allowed = onlyFor || MEMBERS;
    visibleProjects().forEach(function (pid) {
      var p = project(pid);
      if ((p.onlyFor || MEMBERS).some(function (m) { return allowed.indexOf(m) < 0; })) return;
      var kw = words(p.title + ' ' + p.lines.map(lineWords).join(' '));
      var score = iw.filter(function (w) { return kw.indexOf(w) >= 0; }).length;
      if (score > bestScore) { bestScore = score; best = pid; }
    });
    return best;
  }

  // ---------- routing ----------
  function route() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    var tab = ['ideas', 'projects', 'ask'].indexOf(h[0]) >= 0 ? h[0] : 'projects';
    var id = tab === 'projects' && h[1] ? decodeURIComponent(h[1]) : null;
    if (tab === 'projects' && id && !projectVisible(id)) id = null; // private or missing: looks like nothing is there
    return { tab: tab, id: id };
  }
  function hashFor(tab, id) { return '#/' + tab + (id ? '/' + encodeURIComponent(id) : ''); }
  function go(tab, id) { var h = hashFor(tab, id); if (location.hash === h) { render(); return; } location.hash = h; }

  // ---------- shared pieces ----------
  function photoTile(caption, file) {
    var icon = file
      ? '<svg viewBox="0 0 30 36" width="26" height="32"><path d="M3 2h16l8 8v24H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M19 2v8h8" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
      : '<svg viewBox="0 0 40 30" width="40" height="30"><rect x="1" y="5" width="38" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="17" r="6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="1" width="14" height="5" rx="2" fill="currentColor"/></svg>';
    return '<figure class="photo"><div class="photo-img" aria-hidden="true">' + icon + '</div><figcaption>' + esc(caption) + '</figcaption></figure>';
  }
  var MIC = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var CAMERA = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="2.5" y="6" width="19" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 6l1.5-2.5h4L15.5 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  function row(tid, action, id, title, sub, extraClass) {
    return '<li><button class="row' + (extraClass || '') + '" data-action="' + action + '" data-id="' + id + '" data-testid="' + tid + '">' +
      '<span class="row-title">' + title + '</span><span class="row-sub">' + sub + '</span></button></li>';
  }
  function tabsHtml(tab) {
    return '<nav class="tabs" aria-label="Sections">' + [['ideas', 'Ideas'], ['projects', 'Projects'], ['ask', 'Ask']].map(function (t) {
      var on = t[0] === tab;
      return '<button class="tab' + (on ? ' is-on' : '') + '"' + (on ? ' aria-current="page"' : '') + ' data-action="tab" data-id="' + t[0] + '" data-testid="tab-' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav>';
  }
  function chip(action, val, label, on, tid, extra) {
    return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" aria-pressed="' + !!on + '" data-action="' + action + '" data-id="' + esc(val) + '"' + (extra || '') + ' data-testid="' + tid + '">' + esc(label) + '</button>';
  }
  function whoChips(action, chosen, tidPrefix, pid) { // Everyone, or pick people. You are always in.
    var aud = chosen || MEMBERS;
    return '<div class="chips" role="group" aria-label="Who can see this">' + chip(action, '_all', 'Everyone', !chosen, tidPrefix + 'all') +
      MEMBERS.filter(function (m) { return m !== VIEWER; }).map(function (m) {
        return chip(action, m, name(m), !!chosen && aud.indexOf(m) >= 0, tidPrefix + m, pid ? ' data-pid="' + pid + '"' : '');
      }).join('') + '</div>';
  }

  // ---------- Ideas ----------
  function findIdea(id) { return state.ideas.filter(function (i) { return i.id === id; })[0]; }
  function myIdeas() { return state.ideas.filter(function (i) { return i.by === VIEWER && !i.later && !i.dismissed; }); }
  function ideaChoices(i) {
    if (ui.laterFor === i.id) {
      return '<div class="choices" data-testid="idea-choices"><span class="quiet">Back</span>' + [['tomorrow', 'Tomorrow'], ['week', 'Next week'], ['month', 'Next month']].map(function (o) {
        return '<button class="btn btn-secondary" data-action="later-pick" data-id="' + i.id + '" data-when="' + o[0] + '" data-testid="later-option-' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</div>';
    }
    if (ui.promoting && ui.promoting.id === i.id) { // "Who can see this?" before it becomes a project
      return '<div class="choices promote" data-testid="promote-who"><p class="happened-q">Who can see this?</p>' + whoChips('promote-who', ui.promoting.onlyFor, 'promote-who-') +
        '<p class="quiet small">' + esc(ui.promoting.onlyFor ? onlyForText(ui.promoting.onlyFor) : 'Everyone in Home') + '</p>' +
        '<div class="btn-row"><button class="btn btn-primary" data-action="promote-go" data-id="' + i.id + '" data-testid="promote-go">Make it a project</button>' +
        '<button class="btn btn-quiet" data-action="promote-cancel" data-testid="promote-cancel">Cancel</button></div></div>';
    }
    var match = matchProject(i.text, i.onlyFor);
    return '<div class="choices" data-testid="idea-choices">' +
      '<button class="btn btn-secondary" data-action="promote" data-id="' + i.id + '" data-testid="idea-promote-' + i.id + '">Make it a project</button>' +
      (match ? '<button class="btn btn-secondary" data-action="idea-add" data-id="' + i.id + '" data-pid="' + match + '" data-testid="idea-add-' + i.id + '">Add to ' + esc(project(match).title) + '</button>' : '') +
      '<button class="btn btn-secondary" data-action="later" data-id="' + i.id + '" data-testid="idea-later-' + i.id + '">Later</button>' +
      '<button class="btn btn-secondary" data-action="dismiss" data-id="' + i.id + '" data-testid="idea-delete-' + i.id + '">Delete</button></div>';
  }
  function ideasList() {
    var form = '<form class="field-row new-idea" data-form="idea" data-testid="idea-form"><label class="visually-hidden" for="idea-input">New idea</label>' +
      '<input id="idea-input" name="text" autocomplete="off" placeholder="' + (ui.listening ? 'Listening…' : '+ New idea…') + '" data-testid="idea-input">' +
      '<button type="button" class="icon-btn' + (ui.listening ? ' is-listening' : '') + '" data-action="mic" data-testid="idea-mic" aria-label="Speak an idea">' + MIC + '</button>' +
      '<button type="submit" class="btn btn-secondary" data-testid="idea-submit">Add</button></form>' +
      '<p class="hint">Only you can see your ideas until you sort them.</p>';
    var rows = myIdeas().map(function (i) {
      var open = ui.ideaOpen === i.id;
      var html = row('idea-row-' + i.id, 'idea-open', i.id, esc(i.text), esc(who(i.by)) + ', ' + esc(i.day), open ? ' is-open' : '');
      if (open && !DESK) html = html.replace(/<\/li>$/, ideaChoices(i) + '</li>');
      return html;
    }).join('');
    return '<section class="list" data-testid="ideas">' + form +
      (rows ? '<ul class="rows" data-testid="ideas-list">' + rows + '</ul>' : '<p class="quiet empty" data-testid="ideas-empty">No ideas to sort.</p>') + '</section>';
  }
  function ideaPanel() {
    var i = findIdea(ui.ideaOpen);
    if (!i || i.by !== VIEWER || i.dismissed || i.later) return null;
    return '<div class="page" data-testid="idea-view"><h1 class="page-title">' + esc(i.text) + '</h1>' +
      '<p class="quiet">' + esc(who(i.by)) + ', ' + esc(i.day) + '</p>' + ideaChoices(i) + '</div>';
  }

  // ---------- Projects list ----------
  // From fields only: the next step if pinned, otherwise "n to do · waiting on X (since Tue)". "n for you" counts open Ticks that are yours, never Dates.
  function forYouCount(pid) { return project(pid).lines.filter(function (L) { return L.k === 'tick' && L.todo === VIEWER && !L.done && !L.dropped; }).length; }
  function rowSub(pid) {
    var pin = pinOf(pid), parts = [];
    if (pin) parts.push(esc(pin.text));
    else {
      var ls = project(pid).lines, n = ls.filter(isOpen).length;
      if (n) parts.push(n + ' to do');
      ls.filter(function (L) { return L.k === 'wait' && !L.dropped; }).forEach(function (w) { parts.push('waiting on ' + esc(w.waitOn) + ' (since ' + esc(shortDay(w.since)) + ')'); });
    }
    var fy = forYouCount(pid), nn = newCount(pid);
    return '<span data-testid="row-sub-' + pid + '">' + (parts.length ? parts.join(' · ') : 'Nothing open') + '</span>' +
      (fy ? ' <span class="for-you" data-testid="for-you-' + pid + '">· ' + fy + ' for you</span>' : '') +
      (nn ? ' <span class="new-mark" data-testid="row-new-' + pid + '">new</span>' : '');
  }
  function sortedProjects() {
    var list = visibleProjects();
    return list.map(function (pid, i) { return { pid: pid, r: forYouCount(pid) ? 0 : 1, i: i }; })
      .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (x) { return x.pid; });
  }
  function projectsList(openId) {
    var rows = sortedProjects().map(function (pid) {
      return row('project-row-' + pid, 'open-project', pid, esc(project(pid).title), rowSub(pid), pid === openId ? ' is-open' : '');
    }).join('');
    return '<section class="list" data-testid="projects"><ul class="rows" data-testid="projects-list">' + rows + '</ul></section>';
  }

  // ---------- Add a line: one box and a live label. Nothing to pick; tapping the label offers Plain or Tick. ----------
  function addState(pid) { return ui.adding && ui.adding.pid === pid ? ui.adding : null; }
  // After an Add, the box sits directly under the line just added, so you can see it and type the next one (P20).
  function inlineAfter(pid) {
    var a = addState(pid);
    if (!a || !a.anchor || lineAt(pid, a.anchor) < 0) return null;
    var L = line(pid, a.anchor), pin = pinOf(pid);
    if ((pin && pin.id === L.id) || L.dropped) return null;
    return L.id;
  }
  function currentInfer(pid) {
    var a = addState(pid), inp = document.getElementById('add-line');
    return infer(inp ? inp.value : (a.text || ''), pid, a.under, a.escape);
  }
  // The escapes: Plain and Tick, whichever isn't what the line is now (both if it's something else).
  function escapesHtml(o, action) {
    var offer = o.k === 'text' ? ['tick'] : o.k === 'tick' ? ['text'] : ['text', 'tick'];
    return '<span class="quiet small">Save it as</span> ' + offer.map(function (k) {
      return '<button type="button" class="chip" data-action="' + action + '" data-id="' + k + '" data-testid="' + action + '-' + k + '">' + (k === 'text' ? 'Plain' : 'Tick') + '</button>';
    }).join(' ');
  }
  function labelButton(o, open, idPrefix, tid) {
    return '<button type="button" class="kind-label" data-action="' + idPrefix + '-toggle" aria-expanded="' + !!open + '" data-testid="' + tid + '"><span class="kind-label-text" id="' + idPrefix + '-label-text">' + esc(o.label) + '</span><span class="kind-label-change" aria-hidden="true">' + (open ? '▴' : '▾') + '</span></button>' +
      (open ? '<div class="escapes" id="' + idPrefix + '-escapes" data-testid="' + idPrefix + '-escapes">' + escapesHtml(o, idPrefix + '-escape') + '</div>' : '');
  }
  function whereSelect(pid, id, value, tid, skipId) {
    return '<select id="' + id + '" name="under" class="line-input" data-testid="' + tid + '"><option value=""' + (!value ? ' selected' : '') + '>Top of the page</option>' +
      headings(pid).filter(function (h) { return h.id !== skipId; }).map(function (h) { return '<option value="' + h.id + '"' + (value === h.id ? ' selected' : '') + '>Under ' + esc(h.text) + '</option>'; }).join('') +
      '<option value="_end"' + (value === '_end' ? ' selected' : '') + '>At the end</option></select>';
  }
  function addLineHtml(pid) {
    var a = addState(pid);
    if (!a) return '<button class="link add-open" data-action="add-open" data-id="' + pid + '" data-testid="add-line-open">+ Add a line</button>';
    var o = infer(a.text || '', pid, a.under, a.escape);
    return '<form class="add-form" data-form="add-line" data-id="' + pid + '"><label class="visually-hidden" for="add-line">Add a line</label>' +
      '<div class="field-row"><input id="add-line" class="line-input" name="text" autocomplete="off" placeholder="Type it as you like" value="' + esc(a.text || '') + '" data-testid="add-line-input">' +
      '<button class="btn btn-primary" type="submit" data-testid="add-line-submit">Add</button></div>' +
      labelButton(o, a.panel, 'add', 'add-label') +
      (headings(pid).length ? '<div class="add-where"><label class="field-label" for="add-under">Where</label>' + whereSelect(pid, 'add-under', a.under, 'add-under') +
        '<button class="btn btn-quiet" type="button" data-action="add-cancel" data-testid="add-line-cancel">Close</button></div>'
        : '<div class="btn-row"><button class="btn btn-quiet" type="button" data-action="add-cancel" data-testid="add-line-cancel">Close</button></div>') + '</form>';
  }
  // Live: update the label as the person types or changes Where, without re-rendering (keeps the keyboard up).
  function refreshLabel(pid) {
    var a = addState(pid), el = document.getElementById('add-label-text');
    if (!a || !el) return;
    var inp = document.getElementById('add-line'), u = document.getElementById('add-under');
    a.text = inp ? inp.value : '';
    if (u && u.value !== a.under) { a.under = u.value; a.after = null; a.escape = null; } // a new place: the escape and the run end
    var o = currentInfer(pid);
    el.textContent = o.label;
    var ex = document.getElementById('add-escapes');
    if (ex) ex.innerHTML = escapesHtml(o, 'add-escape');
  }
  function refreshEditLabel() {
    var e = ui.lineEdit, el = document.getElementById('ed-label-text');
    if (!e || !el) return;
    var o = inferEdit(e.pid, e, line(e.pid, e.id));
    el.textContent = o.label;
    var ex = document.getElementById('ed-escapes');
    if (ex) ex.innerHTML = escapesHtml(o, 'ed-escape');
  }

  // ---------- Project page: one line ----------
  // The line editor: the words, with the same live label and Plain/Tick escape as Add. No kind, to-do or date pickers:
  // to change who it's for, edit "@Jo" in the words; to change the date, edit the words or use Move date.
  function editWords(L) {
    var t = L.text || '';
    if (L.k === 'wait') t = 'Waiting on ' + L.waitOn + (t ? ' ' + t : '');
    if (L.todo && t.indexOf('@' + name(L.todo)) < 0 && t.indexOf(name(L.todo) + ' to ') !== 0) t = '@' + name(L.todo) + ' ' + t;
    return t;
  }
  function lineEditor(pid, L) {
    var e = ui.lineEdit;
    var html = '<li class="ln ln-editing" data-testid="line-editor"><form data-form="line" data-id="' + pid + '">';
    if (e.dropping) {
      return html + '<p class="field-label">' + esc(L.text || L.waitOn || '') + '</p><label class="field-label" for="drop-reason">Why? (so nobody suggests it again)</label>' +
        '<input id="drop-reason" class="line-input" name="reason" autocomplete="off" placeholder="e.g. out of stock, he already has it" data-testid="drop-reason">' +
        '<div class="btn-row"><button class="btn btn-primary" type="button" data-action="drop-confirm" data-testid="drop-confirm">Drop it</button>' +
        '<button class="btn btn-quiet" type="button" data-action="line-cancel" data-testid="line-cancel">Cancel</button></div></form></li>';
    }
    var o = inferEdit(pid, e, L);
    html += '<label class="visually-hidden" for="line-input">Words</label><input id="line-input" class="line-input" name="text" value="' + esc(e.text) + '" autocomplete="off" data-testid="line-input">' +
      labelButton(o, e.panel, 'ed', 'ed-label');
    if (L.k !== 'h' && headings(pid).length) html += '<label class="field-label" for="move-under">Where</label>' + whereSelect(pid, 'move-under', e.under, 'move-under', L.id);
    html += '<div class="btn-row wrap"><button class="btn btn-primary" type="submit" data-testid="line-save">Save</button>' +
      (L.k === 'tick' && !L.done && !L.dropped ? '<button class="btn btn-secondary" type="button" data-action="line-pin" data-testid="line-pin">' + (L.pin ? 'Not the next step' : 'Next step') + '</button>' : '') +
      (L.dropped ? '<button class="btn btn-secondary" type="button" data-action="line-undrop" data-testid="line-undrop">Bring back</button>'
        : '<button class="btn btn-secondary" type="button" data-action="line-drop" data-testid="line-drop">Drop</button>' +
          '<button class="btn btn-quiet" type="button" data-action="line-delete" data-testid="line-delete">Delete</button>') +
      '<button class="btn btn-quiet" type="button" data-action="line-cancel" data-testid="line-cancel">Cancel</button></div></form></li>';
    return html;
  }
  // Who and when, quiet: "added by Izzy, Tue" once for a run of lines one person added together, and "changed by Jo".
  function byHtml(pid, L, meta) {
    var bits = [];
    meta = meta || {};
    if (L.done) bits.push('<span data-testid="done-by-' + L.id + '">done by ' + esc(who(L.done.by)) + ', ' + esc(shortDay(L.done.day)) + '</span>');
    else if (L.todo && !L.dropped) bits.push('<span class="' + (L.todo === VIEWER ? 'for-you' : '') + '" data-testid="todo-' + L.id + '">' + esc(todoText(L.todo)) + '</span>');
    if (meta.added) bits.push('<span data-testid="added-by-' + L.id + '">added by ' + esc(who(L.addedBy).replace(/^You$/, 'you')) + ', ' + esc(shortDay(L.added)) + (meta.more ? ' (' + (meta.more + 1) + ' lines)' : '') + '</span>');
    if (L.changedBy && L.changedBy !== L.addedBy) bits.push('<span data-testid="changed-by-' + L.id + '">changed by ' + esc(who(L.changedBy).replace(/^You$/, 'you')) + '</span>');
    var nw = meta.isNew ? ' ' + NEW : '';
    return bits.length || nw ? '<span class="ln-meta small">' + bits.join(' · ') + nw + '</span>' : '';
  }
  function dateChip(pid, L) { // a Tick's date, small; tapping it moves the date
    return ' <button class="tick-date" data-action="move-date" data-id="' + pid + '" data-line="' + L.id + '" data-testid="tick-date-' + L.id + '"><span>' + esc(fmtDate(L.date)) + (isoToDate(L.date).getFullYear() !== TODAY.getFullYear() ? ' ' + isoToDate(L.date).getFullYear() : '') + '</span></button>';
  }
  function moveForm(pid, L) {
    return '<form class="field-row move-form" data-form="move-date" data-id="' + pid + '"><label class="visually-hidden" for="move-date-input">New day</label><input id="move-date-input" type="date" name="date" value="' + esc(L.date) + '" data-testid="move-date-input">' +
      '<button class="btn btn-primary" type="submit" data-testid="move-date-save">Move</button><button class="btn btn-quiet" type="button" data-action="move-cancel" data-testid="move-date-cancel">Cancel</button></form>';
  }
  function movedHtml(L) { return L.was ? '<p class="small quiet" data-testid="moved-' + L.id + '"><s>' + esc(fmtFull(L.was)) + '</s> moved</p>' : ''; }
  function lineHtml(pid, L, meta) {
    if (ui.lineEdit && ui.lineEdit.pid === pid && ui.lineEdit.id === L.id) return lineEditor(pid, L);
    var tid = 'line-' + L.id;
    var edit = function (inner) { return '<button class="ln-text" data-action="line-edit" data-id="' + pid + '" data-line="' + L.id + '" data-testid="edit-' + tid + '">' + inner + '</button>'; };
    var moving = ui.movingDate && ui.movingDate.pid === pid && ui.movingDate.id === L.id;
    if (L.dropped) {
      if (L.k === 'wait' && L.dropped.over) {
        return '<li class="ln ln-dropped" data-testid="' + tid + '"><div class="ln-body">' + edit('<span class="label">No longer waiting on</span> <s>' + esc(L.waitOn) + (L.text ? ' ' + rich(L.text) : '') + '</s>') + '</div></li>';
      }
      return '<li class="ln ln-dropped" data-testid="' + tid + '"><div class="ln-body">' + edit('<span class="label">Dropped</span> <s>' + rich(L.text || L.waitOn || '') + '</s>' + (L.dropped.reason ? ' <span class="small">· ' + esc(L.dropped.reason) + '</span>' : '')) + '</div></li>';
    }
    if (L.k === 'h') return '<li class="ln ln-h" data-testid="' + tid + '"><h3>' + edit(esc(L.text)) + (meta && meta.isNew ? ' ' + NEW : '') + '</h3></li>';
    if (L.k === 'tick') {
      var on = !!L.done;
      return '<li class="ln ln-tick' + (on ? ' is-done' : '') + '" data-testid="' + tid + '">' +
        '<button class="tick-btn" data-action="tick" data-id="' + pid + '" data-line="' + L.id + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Untick ' : 'Tick ') + esc(L.text) + '" data-testid="tick-' + tid + '"><span class="tick-box' + (on ? ' is-on' : '') + '" aria-hidden="true">' + (on ? '✓' : '') + '</span></button>' +
        '<div class="ln-body">' + edit(rich(L.text)) + (L.date ? dateChip(pid, L) : '') + movedHtml(L) + (moving ? moveForm(pid, L) : '') + byHtml(pid, L, meta) + '</div></li>' + sugBox(pid, L.id);
    }
    if (L.k === 'wait') {
      var openHere = ui.happened && ui.happened.pid === pid && ui.happened.id === L.id;
      return '<li class="ln ln-wait" data-testid="' + tid + '"><div class="ln-body">' + edit('<span class="label">Waiting on:</span> <strong data-testid="wait-on-' + L.id + '">' + esc(L.waitOn) + '</strong>' + (L.text ? ' ' + rich(L.text) : '')) +
        '<p class="wait-meta small" data-testid="wait-meta-' + L.id + '">Since ' + esc(fmtDate(L.since)) + ' · ' + (L.chased ? 'last chased ' + esc(fmtDate(L.chased)) : 'not chased yet') +
          (L.chasedBy === VIEWER ? ' · <button class="link-quiet" data-action="unchase" data-id="' + pid + '" data-line="' + L.id + '" data-testid="unchase-' + L.id + '">Take back</button>' : '') + '</p>' + byHtml(pid, L, meta) +
        (openHere ? happenedBox(ui.happened) : '<p class="wait-actions"><button class="btn btn-secondary btn-small" data-action="chase" data-id="' + pid + '" data-line="' + L.id + '" data-testid="chase-' + L.id + '">I chased them</button>' +
          '<button class="btn btn-secondary btn-small" data-action="replied" data-id="' + pid + '" data-line="' + L.id + '" data-testid="replied-' + L.id + '">They replied</button></p>') + '</div></li>';
    }
    if (L.k === 'date') {
      var d = isoToDate(L.date), past = d < TODAY, agree = '';
      if (L.agree && !L.agreed) {
        agree = L.agree === VIEWER
          ? ' <button class="btn btn-secondary btn-small" data-action="agree" data-id="' + pid + '" data-line="' + L.id + '" data-testid="agree-' + L.id + '">Fine by me</button>'
          : ' <span class="quiet small" data-testid="agree-wait-' + L.id + '">' + esc(name(L.agree)) + ' hasn\'t said yet</span> <button class="link-quiet" data-action="ask-cancel" data-id="' + pid + '" data-line="' + L.id + '" data-testid="ask-cancel-' + L.id + '">Cancel the ask</button>';
      } else if (L.agree && L.agreed) {
        agree = '<span class="quiet small" data-testid="agreed-' + L.id + '">Agreed by ' + esc(who(L.agree)) + '</span>' +
          (L.agree === VIEWER ? ' <button class="link-quiet" data-action="unagree" data-id="' + pid + '" data-line="' + L.id + '" data-testid="unagree-' + L.id + '">Take back</button>' : '');
      }
      var others = audience(pid).filter(function (m) { return m !== VIEWER; });
      var asking = ui.askAgree && ui.askAgree.pid === pid && ui.askAgree.id === L.id;
      if (!L.agree && !past && others.length) { // a quiet tap, never typed, and never for a past date
        agree = asking
          ? '<span class="chips ask-agree" role="group" aria-label="Ask to agree">' + others.map(function (m) { return chip('ask-agree', m, 'Ask ' + name(m), false, 'ask-agree-' + m); }).join('') +
            '<button class="link-quiet" data-action="ask-agree-cancel" data-testid="ask-agree-cancel">Cancel</button></span>'
          : '<button class="link-quiet" data-action="ask-agree-open" data-id="' + pid + '" data-line="' + L.id + '" data-testid="ask-agree-open-' + L.id + '">Ask someone to agree</button>';
      }
      // The words as typed; the stored date in the calendar block (with the year when it isn't this year).
      return '<li class="ln ln-date' + (past ? ' is-past' : '') + '" data-testid="' + tid + '">' +
        '<div class="date-block" data-testid="date-' + L.id + '"><span class="visually-hidden">' + esc(fmtFull(L.date)) + '</span><span aria-hidden="true"><span class="db-day">' + DAY[d.getDay()] + '</span><span class="db-num">' + d.getDate() + '</span><span class="db-mon">' + MON[d.getMonth()] + (d.getFullYear() !== TODAY.getFullYear() ? ' ' + d.getFullYear() : '') + '</span></span></div>' +
        '<div class="ln-body">' + edit('<span class="label">' + (L.agree && !L.agreed ? 'Date to agree' : 'Date') + '</span> ' + (L.text ? rich(L.text) : esc(fmtFull(L.date)))) +
        movedHtml(L) + (past ? '<p class="small quiet">In the past</p>' : '') +
        '<p class="date-actions">' + agree +
        (moving || asking ? '' : ' <button class="link-quiet" data-action="move-date" data-id="' + pid + '" data-line="' + L.id + '" data-testid="move-date-' + L.id + '">Move date</button>') + '</p>' +
        (moving ? moveForm(pid, L) : '') + byHtml(pid, L, meta) + '</div></li>';
    }
    return '<li class="ln ln-p" data-testid="' + tid + '"><div class="ln-body">' + edit(rich(L.text)) + byHtml(pid, L, meta) + '</div></li>';
  }
  // The one kept Suggestion: after ticking the headphones, batteries. "Suggested · not checked yet", with Looks right or No thanks.
  function sugBox(pid, afterId) {
    var s = ui.sug;
    if (!s || s.pid !== pid || s.after !== afterId) return '';
    return '<li class="sugs" data-testid="sugs"><span class="suggested">Suggested · not checked yet</span><span class="sug-text">' + esc(s.text) + '</span>' +
      '<span class="btn-row"><button class="btn btn-secondary btn-small" data-action="sug-accept" data-testid="sug-accept">Looks right</button><button class="link-quiet" data-action="sug-close" data-testid="sug-close">No thanks</button></span></li>';
  }
  function happenedBox(h) {
    if (!h.saved) {
      var opt = h.mode === 'done';
      return '<form class="happened" data-form="happened"><label class="happened-q" for="happened-input">What happened?' + (opt ? ' <span class="quiet">(optional)</span>' : '') + '</label>' +
        '<textarea id="happened-input" name="text" rows="2" data-testid="happened-input"></textarea>' +
        '<div class="btn-row"><button class="btn btn-primary" type="submit" data-testid="happened-save">Save</button>' +
        '<button class="btn btn-quiet" type="button" data-action="happened-close" data-testid="happened-cancel">' + (opt ? 'Skip' : 'Cancel') + '</button></div></form>';
    }
    if (h.mode === 'replied') {
      return '<p class="quiet saved-line" data-testid="happened-saved">Saved to Notes. Still waiting on ' + esc(h.who) + '?</p>' +
        '<div class="btn-row"><button class="btn btn-secondary" data-action="happened-close" data-testid="still-waiting">Still waiting</button>' +
        '<button class="btn btn-secondary" data-action="wait-over" data-testid="wait-over">Not any more</button></div>';
    }
    return '<p class="quiet saved-line" data-testid="happened-saved">Saved to Notes.</p>' +
      '<div class="btn-row"><button class="btn btn-secondary" data-action="happened-close" data-testid="happened-close">Close</button></div>';
  }
  // The pinned next step, when there is one. If none, nothing. (The round-7 phone-number guess is cut.)
  function pinCard(pid) {
    var h = ui.happened && ui.happened.pid === pid && (ui.happened.mode === 'done' || ui.happened.mode === 'notyet') ? ui.happened : null;
    if (h && h.mode === 'done') {
      return '<section class="card pin" data-testid="pin-card"><p class="card-label">Done · <button class="link-quiet" data-action="pin-undo" data-testid="pin-undo">Undo</button></p>' +
        '<h2 class="card-title">' + esc(h.title) + '</h2>' + happenedBox(h) + '</section>';
    }
    var pin = pinOf(pid);
    if (!pin) return '';
    if (ui.lineEdit && ui.lineEdit.pid === pid && ui.lineEdit.id === pin.id) return '<ul class="pg">' + lineEditor(pid, pin) + '</ul>';
    var html = '<section class="card pin" data-testid="pin-card"><p class="card-label">Next step' + (pin.todo ? ' · <span class="' + (pin.todo === VIEWER ? 'for-you' : '') + '">' + esc(todoText(pin.todo)) + '</span>' : '') + '</p>' +
      '<h2 class="card-title" data-testid="pin-title">' + rich(pin.text) + '</h2>';
    if (h && h.mode === 'notyet') return html + happenedBox(h) + '</section>';
    return html + '<div class="btn-row"><button class="btn btn-primary btn-done" data-action="pin-done" data-id="' + pid + '" data-line="' + pin.id + '" data-testid="pin-done">Done</button>' +
      '<button class="btn btn-secondary" data-action="pin-notyet" data-id="' + pid + '" data-line="' + pin.id + '" data-testid="pin-notyet">Not yet</button>' +
      '<button class="btn btn-quiet" data-action="line-edit" data-id="' + pid + '" data-line="' + pin.id + '" data-testid="pin-edit">Change</button></div></section>';
  }
  function pageBody(pid) {
    var pin = pinOf(pid), ls = project(pid).lines;
    var dropped = ls.filter(function (L) { return L.dropped; });
    var fold = dropped.length > 2 && !ui.showDropped;
    var shown = ls.filter(function (L) { return !(pin && L.id === pin.id) && !(fold && L.dropped); });
    // Runs: lines one person added one after another, without a heading between. "added by" and "new" show once per run.
    var meta = {}, run = null;
    shown.forEach(function (L) {
      if (L.k === 'h' || L.dropped) { run = null; meta[L.id] = { isNew: L.k === 'h' && isNew(pid, L, 'addedBy') }; return; }
      if (run && run.by === L.addedBy && run.day === L.added) { run.first.more++; meta[L.id] = {}; if (isNew(pid, L, 'addedBy')) run.first.isNew = true; return; }
      var m = { added: L.addedBy !== VIEWER, more: 0, isNew: isNew(pid, L, 'addedBy') };
      meta[L.id] = m; run = { by: L.addedBy, day: L.added, first: m };
    });
    Object.keys(meta).forEach(function (id) { if (meta[id].added === false) { meta[id].added = false; meta[id].more = 0; } });
    var inl = inlineAfter(pid);
    var html = shown.map(function (L) {
      return lineHtml(pid, L, meta[L.id]) + (L.id === inl ? '<li class="ln-add" data-testid="add-inline">' + addLineHtml(pid) + '</li>' : '');
    }).join('');
    var foldRow = dropped.length > 2 ? '<button class="link-quiet dropped-toggle" data-action="dropped-toggle" data-testid="dropped-toggle">' + (fold ? dropped.length + ' dropped' : 'Hide dropped') + '</button>' : '';
    return '<ul class="pg" data-testid="page">' + html + '</ul>' + foldRow;
  }
  function avatar(m) { return '<span class="avatar av-' + esc(m) + '" aria-hidden="true">' + esc(name(m).charAt(0)) + '</span>'; }
  // Notes, open: newest first. Replies at one level, as many as people need.
  function notesHtml(pid) {
    var p = project(pid);
    var form = '<form class="field-row" data-form="note" data-id="' + pid + '"><label class="visually-hidden" for="note-input">Add a note</label>' +
      '<input id="note-input" name="text" autocomplete="off" placeholder="Add a note" data-testid="note-input">' +
      '<button type="button" class="icon-btn" data-action="note-photo" data-id="' + pid + '" data-testid="note-photo" aria-label="Add a photo">' + CAMERA + '</button>' +
      '<button class="btn btn-secondary" type="submit" data-testid="note-submit">Add</button></form>';
    function removedHtml(x, tid, act) { // a removed note or reply leaves a trace; its writer can bring it back
      return '<p class="quiet small note-removed" data-testid="' + tid + '-removed">Note removed' + (x.by === VIEWER ? ' · <button class="link-quiet" data-action="' + act + '" data-testid="' + tid + '-bring-back">Bring back</button>' : '') + '</p>';
    }
    function removeBtn(x, act, extra, tid) {
      return x.by === VIEWER ? ' <button class="link-quiet note-remove" data-action="' + act + '"' + extra + ' data-testid="' + tid + '">Remove</button>' : '';
    }
    var items = p.log.map(function (e) {
      if (e.removed) return '<li class="note" data-testid="note-' + e.id + '">' + avatar(e.by) + '<div class="note-main">' + removedHtml(e, 'note-' + e.id, 'note-back" data-id="' + e.id) + '</div></li>';
      var body = e.photo ? photoTile(e.photo) : e.file ? photoTile(e.file, true) : '<p class="' + (e.kind === 'sys' ? 'note-sys' : '') + '">' + rich(e.text) + '</p>';
      var replies = (e.replies || []).map(function (r, ri) {
        var rt = 'reply-' + e.id + '-' + ri;
        if (r.removed) return '<li class="reply" data-testid="' + rt + '">' + avatar(r.by) + '<div class="note-main">' + removedHtml(r, rt, 'reply-back" data-id="' + e.id + '" data-reply="' + ri) + '</div></li>';
        return '<li class="reply" data-testid="' + rt + '">' + avatar(r.by) + '<div class="note-main"><p class="note-who"><strong>' + esc(who(r.by)) + '</strong>, ' + esc(r.day) + (isNew(pid, r, 'by') ? ' ' + NEW : '') +
          removeBtn(r, 'reply-remove', ' data-id="' + e.id + '" data-reply="' + ri + '"', rt + '-remove') + '</p><p>' + rich(r.text) + '</p></div></li>';
      }).join('');
      var replyUi = '';
      if (e.kind !== 'sys') {
        replyUi = ui.replyTo === e.id
          ? '<form class="field-row reply-form" data-form="reply" data-id="' + pid + '" data-note="' + e.id + '"><label class="visually-hidden" for="reply-input">Reply</label>' +
            '<input id="reply-input" name="text" autocomplete="off" placeholder="Reply" data-testid="reply-input">' +
            '<button class="btn btn-secondary" type="submit" data-testid="reply-submit">Reply</button>' +
            '<button class="btn btn-quiet" type="button" data-action="reply-cancel" data-testid="reply-cancel">Cancel</button></form>'
          : '<button class="link-quiet reply-open" data-action="reply-open" data-id="' + e.id + '" data-testid="reply-open-' + e.id + '">Reply</button>';
      }
      return '<li class="note" data-testid="note-' + e.id + '">' + avatar(e.by) + '<div class="note-main"><p class="note-who"><strong>' + esc(who(e.by)) + '</strong>, ' + esc(e.day) + (isNew(pid, e, 'by') ? ' ' + NEW : '') +
        (e.kind === 'sys' ? '' : removeBtn(e, 'note-remove', ' data-id="' + e.id + '"', 'note-' + e.id + '-remove')) + '</p>' + body +
        (replies ? '<ul class="replies">' + replies + '</ul>' : '') + replyUi + '</div></li>';
    }).join('');
    return '<section class="section notes-sec" data-testid="notes"><h2 class="section-title">Notes</h2>' + form + '<ol class="notes">' + items + '</ol></section>';
  }
  function seeAlsoHtml(pid) {
    var p = project(pid), ids = (p.related || []).slice();
    visibleProjects().forEach(function (x) { if ((project(x).related || []).indexOf(pid) >= 0 && ids.indexOf(x) < 0) ids.push(x); });
    ids = ids.filter(function (x) { return projectVisible(x); });
    if (!ids.length) return '';
    return '<p class="quiet small related" data-testid="related">See also: ' + ids.map(function (x) {
      return '<button class="link-quiet" data-action="open-project" data-id="' + x + '" data-testid="related-' + x + '">' + esc(project(x).title) + '</button>';
    }).join(', ') + '</p>';
  }
  function titleHtml(pid) {
    var p = project(pid);
    if (ui.renaming) {
      return '<form class="field-row rename" data-form="rename" data-id="' + pid + '"><label class="visually-hidden" for="rename-input">Project name</label>' +
        '<input id="rename-input" class="line-input" name="text" value="' + esc(ui.renameText != null ? ui.renameText : p.title) + '" autocomplete="off" data-testid="rename-input">' +
        '<button class="btn btn-primary" type="submit" data-testid="rename-save">Save</button><button class="btn btn-quiet" type="button" data-action="rename-cancel" data-testid="rename-cancel">Cancel</button></form>';
    }
    return '<div class="page-head"><h1 class="page-title"><button class="title-btn" data-action="rename" data-id="' + pid + '" data-testid="project-title" aria-label="Rename ' + esc(p.title) + '">' + esc(p.title) + '</button></h1>' +
      (DESK ? '<button class="btn btn-quiet btn-more" aria-expanded="' + ui.adminOpen + '" aria-label="More for this project" data-action="admin" data-testid="project-admin">…</button>' : '') + '</div>';
  }
  function whoLine(pid) {
    var p = project(pid);
    var line = '<p class="quiet only-line small" data-testid="project-only">' + esc(p.onlyFor ? onlyForText(p.onlyFor) : 'Everyone can see this') +
      ' · <button class="link-quiet" data-action="who-toggle" data-testid="who-change">' + (ui.whoOpen ? 'Done' : 'Change') + '</button></p>';
    return line + (ui.whoOpen ? '<div class="admin" data-testid="who-panel"><p class="happened-q">Who can see this?</p>' + whoChips('only-set', p.onlyFor, 'only-', pid) +
      (!DESK ? unpromoteBtn(pid) : '') + '</div>' : '');
  }
  function adminHtml(pid) {
    return '<div class="admin" data-testid="project-admin-menu"><div class="btn-row wrap">' +
      '<button class="btn btn-secondary" data-action="rename" data-id="' + pid + '" data-testid="admin-rename">Rename</button>' +
      '<button class="btn btn-secondary" data-action="who-toggle" data-testid="admin-who">Who can see this?</button>' + unpromoteBtn(pid) + '</div></div>';
  }
  // A project made from your Idea can go back to being an Idea (it is hidden, not deleted, and Undo brings it back).
  function unpromoteBtn(pid) {
    var p = project(pid), i = p.fromIdea && findIdea(p.fromIdea);
    return i && i.by === VIEWER ? '<button class="btn btn-secondary" data-action="unpromote" data-id="' + pid + '" data-testid="project-unpromote">Put back as an Idea</button>' : '';
  }
  function projectPage(pid) {
    return '<div class="page" data-testid="project-view" data-project="' + pid + '">' +
      (DESK ? '' : '<button class="back" data-action="back" data-testid="back"><span aria-hidden="true">‹</span> Projects</button>') +
      titleHtml(pid) + (DESK && ui.adminOpen ? adminHtml(pid) : '') + whoLine(pid) + seeAlsoHtml(pid) +
      pinCard(pid) + (inlineAfter(pid) ? '' : addLineHtml(pid)) + pageBody(pid) + notesHtml(pid) + '</div>';
  }

  // ---------- Ask ----------
  function askScreen() {
    var a = ui.askAnswer, ans = '';
    if (a) {
      ans = '<div class="answer" data-testid="ask-answer" aria-live="polite"><p class="answer-text">' + (a.html || esc(a.text)) + '</p>' +
        (a.from ? '<p class="answer-from" data-testid="ask-from">' + esc(a.from) + (a.pid ? ' · <button class="link-quiet" data-action="open-project" data-id="' + a.pid + '" data-testid="ask-open">' + esc(project(a.pid).title) + '</button>' : '') + '</p>' : '') + '</div>';
    }
    return '<section class="list ask" data-testid="ask"><form class="field-row" data-form="ask"><label class="visually-hidden" for="ask-input">Ask a question</label>' +
      '<input id="ask-input" name="q" autocomplete="off" placeholder="e.g. What\'s the crime reference?" data-testid="ask-input">' +
      '<button type="submit" class="btn btn-secondary" data-testid="ask-submit">Ask</button></form>' + ans + '</section>';
  }
  // Searches every line (its words and stored fields) and note you can see. Word matching standing in for the AI; it decides no line's meaning.
  function lineShown(L) {
    if (L.k === 'wait') return 'Waiting on: ' + L.waitOn + (L.text ? ' ' + L.text : '');
    if (L.date && L.dateText && L.text.indexOf(L.dateText) >= 0) return L.text + (L.todo ? ' · ' + todoText(L.todo) : ''); // the date is in the words already
    if (L.k === 'date') return fmtFull(L.date) + (L.text ? ' · ' + L.text : '');
    return L.text + (L.todo ? ' · ' + todoText(L.todo) : '');
  }
  function ask(q) {
    var qw = words(q), wantTel = qw.some(function (w) { return w === 'number' || w === 'phone'; });
    qw = qw.filter(function (w) { return w !== 'number' && w !== 'phone'; });
    if (!qw.length) return { text: "We don't have that yet." };
    var best = null, bestScore = 0;
    visibleProjects().forEach(function (pid) {
      var head = '';
      project(pid).lines.forEach(function (L) {
        if (L.k === 'h') { head = L.text; return; }
        var bw = words(lineWords(L) + ' ' + head + ' ' + project(pid).title);
        var hits = qw.filter(function (w) { return bw.indexOf(w) >= 0; }).length;
        if (!hits) return;
        var score = hits * 2 + (wantTel && hasTel(L.text) ? 2 : 0) - (L.dropped ? 1 : 0);
        if (score > bestScore) { bestScore = score; best = { pid: pid, L: L }; }
      });
      project(pid).log.forEach(function (e) {
        [e].concat(e.replies || []).forEach(function (x) {
          if (!x.text || x.removed || e.removed) return;
          var hits = qw.filter(function (w) { return words(x.text).indexOf(w) >= 0; }).length;
          if (hits && hits * 2 > bestScore) { bestScore = hits * 2; best = { pid: pid, note: x }; }
        });
      });
    });
    if (!best || bestScore < (qw.length === 1 ? 2 : 4)) return { text: "We don't have that yet." };
    if (best.note) return { html: rich('"' + best.note.text + '"'), from: 'From a note by ' + who(best.note.by) + ', ' + best.note.day + ', on', pid: best.pid };
    var html = best.L.dropped ? '<s>' + rich(best.L.text) + '</s> (dropped)' : rich(lineShown(best.L));
    if (wantTel) html = html.replace('class="tel"', 'class="tel tel-big"');
    return { html: html, from: 'From the page', pid: best.pid };
  }

  // ---------- render ----------
  var root = document.getElementById('app');
  function render() {
    var r = route();
    if (location.hash !== hashFor(r.tab, r.id)) {
      try { history.replaceState(null, '', location.pathname + location.search + hashFor(r.tab, r.id)); } catch (e) { /* ignore */ }
    }
    var keep = {}, focusId = document.activeElement && document.activeElement.id, rkey = r.tab + '/' + r.id;
    var same = ui.routeKey === rkey;
    // Re-rendering replaces the page; keep the scroll where it was (the desk's right pane scrolls by itself).
    var deskPane = root.querySelector('.desk-right'), deskTop = same && deskPane ? deskPane.scrollTop : 0, winY = same ? window.scrollY : 0;
    if (same) root.querySelectorAll('input[id], textarea[id]').forEach(function (i) { if (['line-input', 'add-line', 'rename-input'].indexOf(i.id) < 0 && i.type !== 'date') keep[i.id] = i.value; });
    else focusId = null;
    ui.routeKey = rkey;
    if (r.id) markSeen(r.id);
    var body;
    if (r.tab === 'ideas') body = DESK ? split(ideasList(), ideaPanel() || '<p class="quiet empty-panel">Tap an idea to sort it.</p>') : ideasList();
    else if (r.tab === 'ask') body = askScreen();
    else {
      var page = r.id ? projectPage(r.id) : null;
      body = DESK ? split(projectsList(r.id), page || '<p class="quiet empty-panel">Open a project to see it here.</p>') : (page || projectsList());
    }
    document.body.classList.toggle('is-desk', DESK);
    root.innerHTML = '<div class="shell" data-testid="app" data-view="' + (DESK ? 'desk' : 'phone') + '" data-as="' + VIEWER + '">' + tabsHtml(r.tab) + body + '</div>' + toastHtml();
    Object.keys(keep).forEach(function (id) { var i = document.getElementById(id); if (i && !i.value && keep[id]) i.value = keep[id]; });
    if (same) {
      var pane = root.querySelector('.desk-right'); if (pane) pane.scrollTop = deskTop;
      if (window.scrollY !== winY) window.scrollTo(0, winY);
    }
    var f = focusId && document.getElementById(focusId);
    if (f && f.focus) { f.focus({ preventScroll: true }); if (f.setSelectionRange && f.type === 'text') { var n = f.value.length; f.setSelectionRange(n, n); } }
    placeToast();
    save();
  }
  function split(left, right) { return '<div class="desk"><div class="desk-left">' + left + '</div><div class="desk-right" data-testid="detail">' + right + '</div></div>'; }
  function toastHtml() {
    if (!ui.toast) return '';
    return '<div class="toast" role="status" data-testid="toast"><span>' + esc(ui.toast.text) + '</span>' +
      (ui.toast.undo ? '<button class="toast-undo" data-action="toast-undo" data-testid="toast-undo">Undo</button>' : '') + '</div>';
  }
  // The toast never covers an open form (editor, add box, reply, rename, What happened?, Move date), nor the line or note just changed:
  // it sits at the bottom unless the form is in the lower half of the screen, then at the top.
  function placeToast() {
    var t = root.querySelector('.toast'); if (!t) return;
    var forms = [].slice.call(root.querySelectorAll('.ln-editing, .add-form, .reply-form, .rename, .happened, .move-form, .ask-agree, [data-testid=who-panel]')), top = false;
    var acted = ui.actedOn && root.querySelector('[data-testid="' + ui.actedOn + '"]'); // nor what you just acted on
    if (acted) forms.push(acted);
    forms.forEach(function (f) { var r = f.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight && (r.top + r.bottom) / 2 > innerHeight / 2) top = true; });
    t.classList.toggle('toast-top', top);
  }
  document.addEventListener('scroll', placeToast, true);
  // Scroll only as much as needed so that everything from first to last is in view (the first wins if both can't fit).
  function reveal(first, last) {
    if (!first) return;
    last = last || first;
    var pane = DESK ? root.querySelector('.desk-right') : null;
    var tabs = root.querySelector('.tabs'), tabsH = tabs ? tabs.getBoundingClientRect().bottom : 0;
    var viewTop = pane ? pane.getBoundingClientRect().top : Math.max(0, tabsH), viewBottom = pane ? pane.getBoundingClientRect().bottom : innerHeight;
    var a = first.getBoundingClientRect(), b = last.getBoundingClientRect(), dy = 0;
    if (b.bottom > viewBottom - 8) dy = b.bottom - viewBottom + 8;
    if (a.top - dy < viewTop + 8) dy = a.top - viewTop - 8;
    if (!dy) return;
    if (pane) pane.scrollTop += dy; else window.scrollBy(0, dy);
  }
  function focusField(id) { var f = document.getElementById(id); if (f) { f.focus({ preventScroll: true }); reveal(f); } }
  var toastTimer;
  function toast(text, change, keepOnNav) {
    ui.toast = { text: text, undo: change || null, keep: !!keepOnNav };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast = null; render(); }, 6000);
  }

  // ---------- actions ----------
  function addToLog(pid, entry) { entry.id = 'n' + (seq++); entry.replies = []; entry.at = tickClock(); project(pid).log.unshift(entry); return entry.id; }
  function sysNote(c, pid, text) { c.note(pid, addToLog(pid, { by: VIEWER, day: 'today', kind: 'sys', text: text })); }
  // "Make it a project": the Idea's own words become the title and a plain line. No guessed first step.
  function promote(iid, onlyFor) {
    var idea = findIdea(iid);
    if (!idea) return;
    var pid = 'p-new-' + (seq++), c = new Change().keys(idea, ['dismissed', 'promotedTo']);
    if (onlyFor && onlyFor.indexOf(VIEWER) < 0) onlyFor.push(VIEWER);
    state.projects[pid] = {
      title: cap(idea.text), onlyFor: onlyFor || undefined, fromIdea: iid,
      lines: [{ id: lid(), k: 'text', text: cap(idea.text), addedBy: idea.by, added: SEED.today, at: tickClock() }],
      log: [{ id: 'n' + (seq++), by: VIEWER, day: 'today', kind: 'sys', text: 'Made this a project', replies: [], at: tickClock() }]
    };
    state.order.unshift(pid);
    c.also(function () { delete state.projects[pid]; state.order = state.order.filter(function (x) { return x !== pid; }); });
    idea.dismissed = true; idea.promotedTo = pid;
    ui.ideaOpen = null; ui.laterFor = null; ui.promoting = null;
    toast('Made it a project.', c, true);
    go('projects', pid);
  }
  function clearTransient() {
    ui.lineEdit = null; ui.adding = null; ui.happened = null; ui.sug = null; ui.adminOpen = false; ui.laterFor = null; ui.replyTo = null;
    ui.showDropped = false; ui.renaming = false; ui.whoOpen = false; ui.movingDate = null; ui.promoting = null; ui.askAgree = null;
  }
  function lineIdOf(el) { return el.getAttribute('data-line'); }
  function readEditor() { // keep what is typed in the line editor across re-renders
    var e = ui.lineEdit; if (!e) return;
    var i = document.getElementById('line-input'), u = document.getElementById('move-under');
    if (i) e.text = i.value; if (u) e.under = u.value;
  }
  function readAdd() {
    var a = ui.adding; if (!a) return;
    var i = document.getElementById('add-line'), u = document.getElementById('add-under');
    if (i) a.text = i.value;
    if (u && u.value !== a.under) { a.under = u.value; a.after = null; a.escape = null; }
  }
  function headingAbove(pid, id) {
    var ls = project(pid).lines, h = '';
    for (var i = 0; i < ls.length && ls[i].id !== id; i++) if (isHead(ls[i])) h = ls[i].id;
    return h;
  }
  // New lines go after the last line added in this go (so a list keeps its order), otherwise at the end of the chosen section.
  function insertAt(pid, a) {
    var ls = project(pid).lines;
    if (a.after && lineAt(pid, a.after) >= 0) {
      var after = line(pid, a.after);
      if (a.after === a.under || headingAbove(pid, a.after) === a.under) return lineAt(pid, a.after) + 1;
      if (!a.under && !headingAbove(pid, a.after) && !isHead(after)) return lineAt(pid, a.after) + 1;
    }
    return a.under === '' ? 0 : sectionEnd(pid, a.under);
  }
  function addLines(pid, newLines, a) {
    var ls = project(pid).lines, at = insertAt(pid, a);
    ls.splice.apply(ls, [at, 0].concat(newLines));
    a.after = newLines[newLines.length - 1].id;
    ui.lastTouched[pid] = a.after;
  }
  // Taking someone off a page clears what was waiting on them there (their "to do", an open ask), with a note.
  function clearFor(c, pid, gone) {
    var p = project(pid), cleared = [];
    gone.forEach(function (m) {
      var todos = 0, asks = 0;
      p.lines.forEach(function (L) {
        if (L.todo === m && !L.done) { c.keys(L, ['todo']); delete L.todo; todos++; }
        if (L.agree === m && !L.agreed) { c.keys(L, ['agree', 'agreed']); delete L.agree; delete L.agreed; asks++; }
      });
      if (todos || asks) cleared.push(name(m) + ': ' + [todos ? todos + ' to do' : '', asks ? asks + ' ask' + (asks > 1 ? 's' : '') : ''].filter(Boolean).join(', '));
    });
    if (cleared.length) sysNote(c, pid, 'Took ' + joinAnd(gone.map(name)) + ' off this page. Cleared ' + cleared.join('; '));
    return cleared.length;
  }
  // Changing a date (Move date, or new words in the editor). The old one is kept, struck through. A past date never asks.
  function setDate(c, pid, L, nd, wordsDone) {
    c.keys(L, ['date', 'dateText', 'text', 'was', 'agree', 'agreed']);
    L.was = L.date; L.date = nd;
    if (!wordsDone && L.dateText && L.text.indexOf(L.dateText) >= 0) { var nt = restyleDate(L.dateText, nd); L.text = L.text.replace(L.dateText, nt); L.dateText = nt; }
    if (L.agree) {
      if (isoToDate(nd) < TODAY && !L.agreed) { sysNote(c, pid, 'No longer asking ' + name(L.agree) + ': the date is past'); delete L.agree; delete L.agreed; }
      else if (L.agreed) L.agreed = false; // a new day needs agreeing again
    }
    sysNote(c, pid, 'Moved ' + fmtFull(L.was) + ' to ' + fmtFull(nd));
  }

  // Changing "Where" changes the section, so the label is worked out again before Add.
  document.addEventListener('change', function (ev) {
    if (ev.target.id === 'add-under') { var r = route(); if (r.id) refreshLabel(r.id); }
    if (ev.target.id === 'move-under' && ui.lineEdit) { ui.lineEdit.under = ev.target.value; refreshEditLabel(); }
  });
  document.addEventListener('input', function (ev) {
    if (ev.target.id === 'add-line') { var r = route(); if (r.id) refreshLabel(r.id); }
    if (ev.target.id === 'line-input' && ui.lineEdit) { ui.lineEdit.text = ev.target.value; refreshEditLabel(); }
    if (ev.target.id === 'rename-input') ui.renameText = ev.target.value;
  });
  // A paste of several lines: every line is added as plain text, no guessing.
  document.addEventListener('paste', function (ev) {
    if (ev.target.id !== 'add-line') return;
    var t = (ev.clipboardData || window.clipboardData).getData('text');
    if (!/\n/.test(t)) return;
    ev.preventDefault();
    var pid = route().id; if (!pid) return;
    readAdd();
    var parts = t.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var nls = parts.map(function (s) { return { id: lid(), k: 'text', text: s, addedBy: VIEWER, added: SEED.today, at: tickClock() }; });
    var where = whereText(pid, ui.adding.under);
    addLines(pid, nls, ui.adding);
    ui.adding.anchor = ui.adding.after; ui.adding.text = '';
    toast('Added ' + parts.length + ' lines as plain text ' + where + '.', new Change().added(pid, nls.map(function (x) { return x.id; })));
    render();
    var pi = document.getElementById('add-line'); if (pi) pi.focus({ preventScroll: true });
    reveal(root.querySelector('[data-testid="line-' + nls[0].id + '"]'), root.querySelector('.add-form'));
  });

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-action]');
    if (!el || el.tagName === 'SELECT' || el.closest('.proto-switch')) return;
    var a = el.getAttribute('data-action'), id = el.getAttribute('data-id'), c, L;
    var holder = el.closest('li[data-testid], section[data-testid]');
    ui.actedOn = holder ? holder.getAttribute('data-testid') : null;
    readEditor(); readAdd();
    var pidNow = route().id;
    switch (a) {
      case 'tab': ui.ideaOpen = null; go(id); return;
      case 'open-project': go('projects', id); return;
      case 'back': go('projects'); return;
      case 'mic':
        if (ui.listening) return;
        ui.listening = true; render();
        setTimeout(function () {
          ui.listening = false; render();
          var inp = document.getElementById('idea-input');
          if (inp) { inp.value = SEED.dictation; inp.focus(); }
        }, 900);
        return;
      case 'idea-open': ui.ideaOpen = ui.ideaOpen === id ? null : id; ui.laterFor = null; ui.promoting = null; break;
      case 'promote': ui.promoting = { id: id, onlyFor: findIdea(id).onlyFor ? findIdea(id).onlyFor.slice() : null }; break;
      case 'promote-who': {
        var pr = ui.promoting;
        if (id === '_all') pr.onlyFor = null;
        else {
          var list = pr.onlyFor ? pr.onlyFor.slice() : [VIEWER], ix = list.indexOf(id);
          if (ix >= 0) list.splice(ix, 1); else list.push(id);
          if (list.indexOf(VIEWER) < 0) list.push(VIEWER);
          pr.onlyFor = list.length === MEMBERS.length ? null : list;
        }
        break;
      }
      case 'promote-go': promote(id, ui.promoting && ui.promoting.onlyFor ? ui.promoting.onlyFor.slice() : null); return;
      case 'promote-cancel': ui.promoting = null; break;
      case 'idea-add': {
        var ia = findIdea(id), tp = el.getAttribute('data-pid');
        var nl0 = { id: lid(), k: 'text', text: cap(ia.text), addedBy: ia.by, added: SEED.today, at: tickClock() };
        c = new Change().keys(ia, ['dismissed', 'addedTo']).added(tp, [nl0.id]);
        project(tp).lines.push(nl0);
        ia.dismissed = true; ia.addedTo = tp; ui.ideaOpen = null;
        toast('Added to ' + project(tp).title + '.', c);
        break;
      }
      case 'later': ui.laterFor = id; break;
      case 'later-pick': {
        var label = { tomorrow: 'tomorrow', week: 'next week', month: 'next month' }[el.getAttribute('data-when')];
        c = new Change().keys(findIdea(id), ['later']);
        findIdea(id).later = label; ui.laterFor = null; ui.ideaOpen = null;
        toast('Back ' + label + '.', c);
        break;
      }
      case 'dismiss': c = new Change().keys(findIdea(id), ['dismissed']); findIdea(id).dismissed = true; ui.ideaOpen = null; toast('Deleted.', c); break;
      case 'admin': ui.adminOpen = !ui.adminOpen; break;
      case 'rename': ui.renaming = true; ui.renameText = null; ui.adminOpen = false; break;
      case 'rename-cancel': ui.renaming = false; ui.renameText = null; break;
      case 'who-toggle': ui.whoOpen = !ui.whoOpen; ui.adminOpen = false; break;
      case 'only-set': {
        var opid = el.getAttribute('data-pid') || pidNow, op = project(opid), was = (op.onlyFor || MEMBERS).slice();
        c = new Change().keys(op, ['onlyFor']);
        if (id === '_all') op.onlyFor = undefined;
        else {
          var aud = (op.onlyFor || [VIEWER]).slice(), oi = aud.indexOf(id);
          if (oi >= 0) aud.splice(oi, 1); else aud.push(id);
          if (aud.indexOf(VIEWER) < 0) aud.push(VIEWER);
          op.onlyFor = aud.length === MEMBERS.length ? undefined : aud;
        }
        var now = op.onlyFor || MEMBERS, gone = was.filter(function (m) { return now.indexOf(m) < 0; });
        var n = clearFor(c, opid, gone);
        toast((op.onlyFor ? onlyForText(op.onlyFor) : 'Everyone can see it') + (n ? '. Cleared what was theirs here.' : '.'), c);
        break;
      }
      case 'tick': {
        L = line(id, lineIdOf(el));
        c = new Change().keys(L, ['done', 'pin']);
        if (!L.done) {
          L.done = { by: VIEWER, day: SEED.today };
          delete L.pin;
          // Canned AI at the moment of ticking, shown as Suggested: the batteries.
          var f = SEED.afterTick.filter(function (r) { return r.match.test(L.text); })[0];
          var have = f && project(id).lines.some(function (x) { return x.text === f.text; });
          ui.sug = f && !have ? { pid: id, after: L.id, text: f.text } : null;
          toast('Ticked.', c);
        } else { delete L.done; toast('Unticked.', c); }
        break;
      }
      case 'sug-accept': {
        var s = ui.sug; if (!s) return;
        var ns = { id: lid(), k: 'tick', text: s.text, addedBy: VIEWER, added: SEED.today, at: tickClock() };
        project(s.pid).lines.splice(lineAt(s.pid, s.after) + 1, 0, ns);
        ui.sug = null;
        toast('Added.', new Change().added(s.pid, [ns.id]));
        break;
      }
      case 'sug-close': ui.sug = null; break;
      case 'line-edit': {
        L = line(id, lineIdOf(el));
        ui.lineEdit = { pid: id, id: L.id, text: editWords(L), under: headingAbove(id, L.id), escape: null };
        ui.happened = null; ui.adding = null; ui.movingDate = null;
        break;
      }
      case 'ed-toggle': ui.lineEdit.panel = !ui.lineEdit.panel; break;
      case 'ed-escape': ui.lineEdit.escape = id; ui.lineEdit.panel = false; break;
      case 'line-cancel': ui.lineEdit = null; break;
      case 'line-drop': ui.lineEdit.dropping = true; break;
      case 'drop-confirm':
      case 'line-delete': { // Delete is a Drop with no reason asked: it leaves a trace, and Bring back undoes it at any time
        var e1 = ui.lineEdit, reason = a === 'drop-confirm' ? ((document.getElementById('drop-reason') || {}).value || '').trim() : '';
        L = line(e1.pid, e1.id);
        c = new Change().keys(L, ['dropped', 'pin']);
        L.dropped = { reason: reason, by: VIEWER, day: SEED.today };
        ui.actedOn = 'dropped-toggle'; // the line moves into the dropped fold: keep the toast off it
        delete L.pin;
        ui.lineEdit = null;
        toast(a === 'line-delete' ? 'Deleted. It stays as a trace (Bring back from the line).' : 'Dropped. It stays as a trace.', c);
        break;
      }
      case 'line-undrop': L = line(ui.lineEdit.pid, ui.lineEdit.id); c = new Change().keys(L, ['dropped']); delete L.dropped; ui.lineEdit = null; toast('Back on the page.', c); break;
      case 'line-pin': {
        var e2 = ui.lineEdit; L = line(e2.pid, e2.id);
        var wasPin = !!L.pin;
        c = new Change();
        project(e2.pid).lines.forEach(function (x) { if (x.pin) { c.keys(x, ['pin']); delete x.pin; } });
        if (!wasPin) { c.keys(L, ['pin']); L.pin = true; }
        ui.lineEdit = null;
        toast(wasPin ? 'No next step now.' : 'Pinned as the next step.', c);
        break;
      }
      case 'chase': {
        L = line(id, lineIdOf(el));
        c = new Change().keys(L, ['chased', 'chasedPrev', 'chasedBy', 'chasedNote']);
        L.chasedPrev = L.chased || null; L.chasedBy = VIEWER; L.chased = SEED.today;
        sysNote(c, id, 'Chased ' + L.waitOn);
        L.chasedNote = project(id).log[0].id;
        toast('Noted: chased today.', c);
        break;
      }
      case 'replied': L = line(id, lineIdOf(el)); ui.happened = { pid: id, id: L.id, mode: 'replied', title: L.waitOn, who: L.waitOn }; ui.lineEdit = null; break;
      case 'unchase': { // take back "I chased them", from the line, any time
        L = line(id, lineIdOf(el));
        c = new Change().keys(L, ['chased', 'chasedPrev', 'chasedBy', 'chasedNote']);
        if (L.chasedPrev) L.chased = L.chasedPrev; else delete L.chased;
        var log0 = project(id).log, ni0 = log0.map(function (x) { return x.id; }).indexOf(L.chasedNote);
        if (ni0 >= 0) { var gone0 = log0.splice(ni0, 1)[0]; c.also(function () { var l1 = project(id).log; l1.splice(Math.min(ni0, l1.length), 0, gone0); }); }
        delete L.chasedPrev; delete L.chasedBy; delete L.chasedNote;
        toast('Taken back.', c);
        break;
      }
      case 'ask-cancel': { // cancel the ask from the Date line
        L = line(id, lineIdOf(el));
        c = new Change().keys(L, ['agree', 'agreed']);
        sysNote(c, id, 'No longer asking ' + name(L.agree) + ' to agree to ' + fmtFull(L.date));
        delete L.agree; delete L.agreed;
        toast('Ask cancelled.', c);
        break;
      }
      case 'unpromote': {
        var up = project(id), ui0 = findIdea(up.fromIdea);
        c = new Change().keys(up, ['closed']).keys(ui0, ['dismissed', 'promotedTo']);
        up.closed = true; ui0.dismissed = false; delete ui0.promotedTo;
        toast('Put back in your Ideas.', c, true);
        go('ideas');
        return;
      }
      case 'note-remove':
      case 'note-back': {
        var nn = project(pidNow).log.filter(function (x) { return x.id === id; })[0];
        c = new Change().keys(nn, ['removed']);
        if (a === 'note-remove') nn.removed = { by: VIEWER, day: SEED.today }; else delete nn.removed;
        toast(a === 'note-remove' ? 'Note removed.' : 'Note back.', c);
        break;
      }
      case 'reply-remove':
      case 'reply-back': {
        var rn = project(pidNow).log.filter(function (x) { return x.id === id; })[0].replies[+el.getAttribute('data-reply')];
        c = new Change().keys(rn, ['removed']);
        if (a === 'reply-remove') rn.removed = { by: VIEWER, day: SEED.today }; else delete rn.removed;
        toast(a === 'reply-remove' ? 'Reply removed.' : 'Reply back.', c);
        break;
      }
      case 'wait-over': { // "Not any more" keeps the line as a trace: "No longer waiting on Priya"
        var hw = ui.happened; L = line(hw.pid, hw.id);
        c = new Change().keys(L, ['dropped']);
        L.dropped = { over: true, by: VIEWER, day: SEED.today };
        ui.happened = null;
        toast('No longer waiting on ' + L.waitOn + '.', c);
        break;
      }
      case 'agree':
      case 'unagree': {
        L = line(id, lineIdOf(el));
        c = new Change().keys(L, ['agreed']);
        L.agreed = a === 'agree';
        sysNote(c, id, a === 'agree' ? who(VIEWER) + ' agreed to ' + fmtFull(L.date) : who(VIEWER) + ' took back agreeing to ' + fmtFull(L.date));
        toast(a === 'agree' ? 'Agreed.' : 'Taken back.', c);
        break;
      }
      case 'move-date': ui.movingDate = { pid: id, id: lineIdOf(el) }; ui.lineEdit = null; ui.askAgree = null; break;
      case 'move-cancel': ui.movingDate = null; break;
      case 'pin-done': {
        L = line(id, lineIdOf(el));
        c = new Change().keys(L, ['done', 'pin']);
        L.done = { by: VIEWER, day: SEED.today }; delete L.pin;
        ui.happened = { pid: id, id: L.id, mode: 'done', title: L.text, change: c };
        toast('Done.', c);
        break;
      }
      case 'pin-undo': if (ui.happened && ui.happened.change) ui.happened.change.undo(); ui.happened = null; ui.toast = null; break; // undoes Done only
      case 'pin-notyet': L = line(id, lineIdOf(el)); ui.happened = { pid: id, id: L.id, mode: 'notyet', title: L.text }; break;
      case 'happened-close': ui.happened = null; break;
      case 'add-open': {
        var lt = ui.lastTouched[id] && lineAt(id, ui.lastTouched[id]) >= 0 ? line(id, ui.lastTouched[id]) : null;
        // Where: the section of the last line you added or changed here; otherwise the first section; otherwise the top.
        ui.adding = { pid: id, escape: null, text: '', under: lt ? (isHead(lt) ? lt.id : headingAbove(id, lt.id)) : firstSection(id), after: lt ? lt.id : null };
        ui.lineEdit = null;
        break;
      }
      case 'add-toggle': ui.adding.panel = !ui.adding.panel; break;
      case 'add-escape': ui.adding.escape = id; ui.adding.panel = false; break; // sticks for the next lines, until Where changes or the box closes
      case 'ask-agree-open': ui.askAgree = { pid: id, id: lineIdOf(el) }; ui.movingDate = null; ui.lineEdit = null; break;
      case 'ask-agree-cancel': ui.askAgree = null; break;
      case 'ask-agree': {
        var aa = ui.askAgree; L = line(aa.pid, aa.id);
        c = new Change().keys(L, ['agree', 'agreed']);
        L.agree = id; L.agreed = false;
        sysNote(c, aa.pid, 'Asked ' + name(id) + ' to agree to ' + fmtFull(L.date));
        ui.askAgree = null;
        toast('Asked ' + name(id) + '.', c);
        break;
      }
      case 'add-cancel': ui.adding = null; break;
      case 'dropped-toggle': ui.showDropped = !ui.showDropped; break;
      case 'reply-open': ui.replyTo = id; break;
      case 'reply-cancel': ui.replyTo = null; break;
      case 'note-photo': c = new Change(); c.note(id, addToLog(id, { by: VIEWER, day: 'today', photo: 'New photo' })); toast('Photo added to Notes.', c); break;
      case 'toast-undo': { // undoes that one change; open panels and typed words stay
        var t0 = ui.toast; ui.toast = null;
        if (!t0 || !t0.undo) break;
        // If the undo takes away the line the add box sits under, the box moves up to the line before it.
        var ad = ui.adding, prevOf = null;
        if (ad && ad.anchor && lineAt(ad.pid, ad.anchor) >= 0) {
          var ls0 = project(ad.pid).lines, li0 = lineAt(ad.pid, ad.anchor), gone = t0.undo.addedIds || [];
          while (li0 > 0 && gone.indexOf(ls0[li0 - 1].id) >= 0) li0--;
          prevOf = li0 > 0 ? ls0[li0 - 1].id : null;
        }
        t0.undo.undo();
        if (ad && ad.anchor && lineAt(ad.pid, ad.anchor) < 0) { ad.anchor = prevOf && lineAt(ad.pid, prevOf) >= 0 ? prevOf : null; }
        if (ad && ad.after && lineAt(ad.pid, ad.after) < 0) ad.after = ad.anchor;
        if (ad && ui.lastTouched[ad.pid] && lineAt(ad.pid, ui.lastTouched[ad.pid]) < 0) ui.lastTouched[ad.pid] = ad.anchor || ad.after;
        if (ui.lineEdit && lineAt(ui.lineEdit.pid, ui.lineEdit.id) < 0) ui.lineEdit = null;
        if (ui.happened && ui.happened.change === t0.undo) ui.happened = null;
        if (ui.sug && (lineAt(ui.sug.pid, ui.sug.after) < 0 || !line(ui.sug.pid, ui.sug.after).done)) ui.sug = null;
        if (pidNow && !projectVisible(pidNow)) { go('projects'); return; }
        break;
      }
      default: return;
    }
    render();
    // Focus goes into the field just opened; the view moves only to show the result (P20).
    if (a === 'add-open' || a === 'add-escape') { var ai = document.getElementById('add-line'); if (ai) ai.focus({ preventScroll: true }); }
    if (a === 'rename') focusField('rename-input');
    if (a === 'reply-open') focusField('reply-input');
    if (a === 'pin-done' || a === 'pin-notyet' || a === 'replied') focusField('happened-input');
    if (a === 'line-pin') reveal(root.querySelector('[data-testid=pin-card]'));
    if (a === 'line-edit' || a === 'ed-escape') { var li = document.getElementById('line-input'); if (li) li.focus({ preventScroll: true }); }
  });

  document.addEventListener('submit', function (ev) {
    var form = ev.target, kind = form.getAttribute('data-form');
    if (!kind) return;
    ev.preventDefault();
    var id = form.getAttribute('data-id');
    var input = form.querySelector('input[name=text], textarea[name=text], input[name=q]');
    var text = input ? input.value.trim() : '';
    var c = new Change();
    if (kind === 'rename') {
      if (!text) { input.focus(); return; }
      var old = project(id).title;
      c.keys(project(id), ['title']);
      project(id).title = text;
      sysNote(c, id, 'Renamed from "' + old + '"');
      ui.renaming = false; ui.renameText = null;
      toast('Renamed.', c);
      render(); return;
    }
    if (kind === 'move-date') {
      var nd = form.querySelector('[name=date]').value, md = ui.movingDate, L0 = line(md.pid, md.id);
      if (!nd || nd === L0.date) { ui.movingDate = null; render(); return; }
      setDate(c, md.pid, L0, nd);
      ui.movingDate = null;
      toast('Date moved.', c);
      render(); return;
    }
    if (kind === 'line') {
      readEditor();
      var e = ui.lineEdit, ls = project(e.pid).lines, L = line(e.pid, e.id);
      if (!text) { input.focus(); return; }
      e.text = text;
      var o = inferEdit(e.pid, e, L);
      c.keys(L, LINE_KEYS).place(e.pid, L);
      var oldDate = L.date;
      L.k = o.k; L.text = o.text;
      if (o.todo) L.todo = o.todo; else delete L.todo;
      if (o.k === 'wait') { L.waitOn = o.waitOn || 'someone'; L.since = L.since || SEED.today; } else delete L.waitOn;
      if (o.date && (o.k === 'date' || o.k === 'tick')) {
        L.dateText = o.dateText;
        if (oldDate && o.date !== oldDate) setDate(c, e.pid, L, o.date, true); // new words, new date: the old one is struck through
        else L.date = o.date;
      } else { delete L.date; delete L.dateText; delete L.was; delete L.agree; delete L.agreed; }
      if (L.k !== 'tick') { delete L.done; delete L.pin; }
      if (L.k !== 'date') { delete L.agree; delete L.agreed; }
      if (VIEWER !== L.addedBy) { L.changedBy = VIEWER; L.changed = SEED.today; }
      if (L.k !== 'h' && e.under !== headingAbove(e.pid, L.id)) { ls.splice(lineAt(e.pid, L.id), 1); ls.splice(e.under === '' ? 0 : sectionEnd(e.pid, e.under), 0, L); }
      ui.lastTouched[e.pid] = L.id;
      ui.lineEdit = null;
      toast('Saved: ' + o.label + '.', c);
      render(); return;
    }
    if (kind === 'add-line') {
      readAdd();
      var a = ui.adding;
      if (!text) { input.focus(); return; }
      var o2 = infer(text, id, a.under, a.escape);
      var nl = lineFromInfer(o2), where;
      c.added(id, [nl.id]);
      if (o2.k === 'h') { // a new heading goes at the end, and the next lines go under it
        project(id).lines.push(nl); a.under = nl.id; a.after = nl.id; a.escape = null; ui.lastTouched[id] = nl.id;
        where = 'Added the heading ' + nl.text;
      } else { where = 'Added ' + whereText(id, a.under); addLines(id, [nl], a); }
      ui.adding = { pid: id, escape: a.escape, under: a.under, after: a.after, text: '', anchor: a.after };
      toast(where + ': ' + o2.label + '.', c);
      render();
      var ni = document.getElementById('add-line'); if (ni) ni.focus({ preventScroll: true });
      reveal(root.querySelector('[data-testid="line-' + nl.id + '"]'), root.querySelector('.add-form'));
      return;
    }
    if (kind === 'reply') {
      if (!text) { input.focus(); return; }
      var nid = form.getAttribute('data-note'), ne = project(id).log.filter(function (x) { return x.id === nid; })[0];
      if (ne) {
        var rp = { by: VIEWER, day: 'today', text: text, at: tickClock() };
        ne.replies.push(rp);
        c.also(function () { ne.replies = ne.replies.filter(function (x) { return x !== rp; }); });
      }
      ui.replyTo = null;
      toast('Replied.', c);
      render(); return;
    }
    if (kind === 'happened') {
      var h = ui.happened;
      if (!text && h.mode === 'done') { ui.happened = null; render(); return; }
      if (!text) { input.focus(); return; }
      var prefix = h.mode === 'replied' ? h.who + ' replied: ' : h.mode === 'notyet' ? 'Not yet: ' + h.title + '. ' : 'Done: ' + h.title + '. ';
      c.note(h.pid, addToLog(h.pid, { by: VIEWER, day: 'today', text: prefix + text }));
      h.saved = true;
      toast('Saved to Notes.', c);
      render(); return;
    }
    if (!text) { if (input) input.focus(); return; }
    input.value = '';
    if (kind === 'idea') {
      var idea = { id: 'i-new-' + (seq++), text: text, by: VIEWER, day: 'today' };
      state.ideas.unshift(idea);
      toast('Added to your ideas.', c.also(function () { state.ideas = state.ideas.filter(function (x) { return x !== idea; }); }));
    } else if (kind === 'ask') {
      ui.askAnswer = ask(text); input.value = text;
    } else if (kind === 'note') {
      c.note(id, addToLog(id, { by: VIEWER, day: 'today', text: text }));
      toast('Note added.', c);
    }
    render();
    if (kind === 'idea') { var ii = document.getElementById('idea-input'); if (ii) ii.focus({ preventScroll: true }); }
  });

  window.addEventListener('hashchange', function () {
    if (ui.toast && ui.toast.keep) ui.toast.keep = false; else ui.toast = null;
    clearTransient();
    ui.seenAtOpen = {}; // "new" marks last for the visit, then clear
    ui.lastTouched = {}; // so does "the last line you added or changed"
    render();
    if (!DESK) window.scrollTo(0, 0);
  });
  // Test hooks: the plain date reader and the inference (pure functions).
  window.FB_readDate = readDate;
  window.FB_restyleDate = restyleDate;
  window.FB_infer = function (text, pid, under, escape) { return infer(text, pid || 'p-xmas', under || '', escape || null); };
  render();
})();
