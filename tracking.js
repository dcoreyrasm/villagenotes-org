/* ============================================================
   Village Notes (villagenotes.org): click tracking.

   Sends two kinds of events to Google Analytics (and names them in
   Microsoft Clarity), only when the visitor has not opted out of analytics:

   - vn_resource_click: someone opened a listing's website or tapped its
     phone number. Carries the listing name, its town, and whether it was
     the website or the phone link.
   - vn_print_list: someone printed or saved the list, from the
     "Print / save list" button or the browser's own Print command.
     Carries how many listings matched and the "Who you're caring for"
     choice. It never sends what the visitor typed in the search box.

   Kept apart from script.js so that file can still be copied over from
   daricecorey.com unchanged.
   ============================================================ */
(function () {
  'use strict';

  function send(name, params) {
    if (window.__daOptOut) return;
    try { if (typeof window.gtag === 'function') window.gtag('event', name, params); } catch (e) {}
    try { if (typeof window.clarity === 'function') window.clarity('event', name); } catch (e) {}
  }

  function text(root, sel) {
    var n = root && root.querySelector(sel);
    return n ? n.textContent.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
  }

  // Listing links: the website link and any tel: links on a card, plus the
  // links in the hand-written featured listing.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.vn-card-links a, .vn-featured a');
    if (!a) return;
    var card = a.closest('.vn-card, .vn-featured');
    var href = a.getAttribute('href') || '';
    var phone = /^tel:/i.test(href);
    send('vn_resource_click', {
      resource_name: text(card, '.vn-card-name, .vn-featured-name'),
      resource_town: text(card, '.vn-card-town'),
      link_type: phone ? 'phone' : 'website',
      link_domain: phone ? '' : (a.hostname || ''),
      transport_type: 'beacon'
    });
  }, true);

  // Printing. The button and the browser's Print command both end in
  // beforeprint, so the button only marks where it came from.
  var fromButton = false;
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#vn-print')) fromButton = true;
  }, true);

  window.addEventListener('beforeprint', function () {
    var line = document.getElementById('vn-resultline');
    var count = line ? (line.textContent.replace(/,/g, '').match(/\d+/) || [''])[0] : '';
    var who = document.getElementById('vn-track');
    send('vn_print_list', {
      print_method: fromButton ? 'button' : 'browser',
      results_count: count,
      who_for: who && who.value ? who.value : 'Anyone',
      page_path: location.pathname,
      transport_type: 'beacon'
    });
    fromButton = false;
  });
})();
