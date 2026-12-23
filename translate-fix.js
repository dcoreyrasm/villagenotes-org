/* Runs before Google Translate, only when a visitor has picked another
   language. Two jobs:
   1. Keep the names Village Notes, Instagram and Threads as they are.
   2. Keep the emergency buttons correct. Google was joining the number and
      its label into one sentence ("Peligro del 911"). Spanish uses wording
      written by hand; other languages translate the label on its own. */
(function () {
  var m = document.cookie.match(/(?:^|; )googtrans=\/en\/([a-z-]+)/i);
  if (!m || m[1] === 'en' || document.documentElement.lang === 'es') return;
  var lang = m[1];
  function keep(el) { el.setAttribute('translate', 'no'); el.classList.add('notranslate'); }

  var ES = {
    'tel:911': 'peligro o emergencia',
    'tel:988': 'crisis emocional: llame y oprima el 2, o mande AYUDA por texto',
    'tel:211': 'oprima el 1 para una crisis de salud mental'
  };
  document.querySelectorAll('.vn-crisis-pill').forEach(function (pill) {
    var label = pill.querySelector('span');
    var number = pill.firstChild;
    if (!label || !number || number.nodeType !== 3) return;
    var es = lang === 'es' && ES[pill.getAttribute('href')];
    if (es) {
      label.textContent = es;
      pill.lang = 'es';
      pill.style.whiteSpace = 'normal';
      keep(pill);
      return;
    }
    var n = document.createElement('b');
    n.textContent = number.nodeValue.trim();
    n.style.cssText = 'display:inline-block;font-weight:inherit;margin-right:.05em';
    keep(n);
    label.style.display = 'inline-block';
    pill.replaceChild(n, number);
    pill.insertBefore(document.createTextNode(' '), label);
  });

  document.querySelectorAll('.nav-name, .vn-hero-logo').forEach(keep);

  var NAMES = /(Village Notes|Instagram|Threads)/;
  function protect(root) {
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (t) {
        var p = t.parentElement;
        return NAMES.test(t.nodeValue) && p && !p.closest('script,style,noscript,option,textarea,.notranslate,[translate="no"]')
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var found = [];
    while (walk.nextNode()) found.push(walk.currentNode);
    found.forEach(function (t) {
      var parts = t.nodeValue.split(NAMES);
      var frag = document.createDocumentFragment();
      parts.forEach(function (part, i) {
        if (!part) return;
        if (i % 2) {
          var s = document.createElement('span');
          s.textContent = part; keep(s); frag.appendChild(s);
        } else frag.appendChild(document.createTextNode(part));
      });
      t.parentNode.replaceChild(frag, t);
    });
  }
  protect(document.body);

  /* The browser tab title and screen reader labels can't be split up, so
     in Spanish the name is put back after Google changes it. */
  if (lang === 'es') {
    var WRONG = /(las )?notas del pueblo/gi;
    var ATTRS = ['aria-label', 'alt', 'title'];
    var fixAttr = function (el, a) {
      var v = el.getAttribute && el.getAttribute(a);
      if (v && v.search(WRONG) > -1) el.setAttribute(a, v.replace(WRONG, 'Village Notes'));
    };
    new MutationObserver(function (list) {
      list.forEach(function (c) { if (c.type === 'attributes') fixAttr(c.target, c.attributeName); });
      var t = document.title.replace(WRONG, 'Village Notes');
      if (t !== document.title) document.title = t;
    }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
})();
