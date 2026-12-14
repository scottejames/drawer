// Prototype-only control bar: who you are, phone/desk layout, and reset the fake data.
// Choices go in the URL and in localStorage (for hosts that drop query strings).
(function () {
  var KEY = 'fb-proto-switch';
  var ov = {};
  try { ov = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { /* ignore */ }
  var q = new URLSearchParams(location.search);
  var as = q.get('as') || ov.as || 'sam';
  var view = q.get('view') || ov.view || 'phone';
  function set(k, val) {
    ov[k] = val;
    try { localStorage.setItem(KEY, JSON.stringify(ov)); } catch (e) { /* ignore */ }
    var nq = new URLSearchParams(location.search);
    nq.delete('reset');
    if (k === 'reset') { nq.set('reset', '1'); location.hash = ''; }
    else nq.set(k, val);
    location.href = location.pathname + '?' + nq.toString() + location.hash;
  }
  var bar = document.createElement('div');
  bar.className = 'proto-switch';
  bar.setAttribute('aria-label', 'Prototype controls');
  var html = '<span>You are</span>';
  [['sam', 'Sam'], ['jo', 'Jo'], ['izzy', 'Izzy']].forEach(function (x) {
    html += '<button data-k="as" data-val="' + x[0] + '" data-testid="proto-as-' + x[0] + '"' + (as === x[0] ? ' aria-pressed="true"' : '') + '>' + x[1] + '</button>';
  });
  html += '<span class="proto-gap"></span>';
  html += '<button data-k="view" data-val="' + (view === 'desk' ? 'phone' : 'desk') + '" data-testid="proto-view">' + (view === 'desk' ? 'Phone' : 'Desk') + '</button>';
  html += '<button data-k="reset" data-val="1" data-testid="reset">Reset</button>';
  bar.innerHTML = html;
  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    set(b.dataset.k, b.dataset.val);
  });
  document.body.insertBefore(bar, document.body.firstChild);
})();
