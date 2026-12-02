#!/usr/bin/env node
/*
  Builds the town, county and care-type landing pages for villagenotes.org
  from the same listings the directory uses.

  Usage:
    node scripts/build-place-pages.js [path-or-url-to-resources.json] [--only=slug,slug] [--noindex]

  Defaults to the live data file on daricecorey.com, which the Village Notes
  sync refreshes from Airtable every six hours. Nothing here is edited by
  hand: change a listing in Airtable and the next build updates every page it
  belongs on.

  The town matching below mirrors script.js (COUNTY_TOWNS, VILLAGE_TOWN,
  townsIn, townsOf, statewideOf). If that logic changes there, change it here,
  so a town page and the town filter never disagree about what is in a town.
*/
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_SRC = 'https://www.daricecorey.com/village-notes/data/resources.json';

// A town gets its own page once this many listings sit in it or say they
// serve it (statewide programs not counted). Below that a page would be
// mostly empty, which helps neither a family nor search. Towns cross the line
// on their own as listings are added; nothing needs switching on.
const TOWN_MIN = 8;

/* ---------- places (mirrors script.js) ---------- */

const COUNTY_TOWNS = {
  'Fairfield': ['Bethel', 'Bridgeport', 'Brookfield', 'Danbury', 'Darien', 'Easton', 'Fairfield', 'Greenwich', 'Monroe', 'New Canaan', 'New Fairfield', 'Newtown', 'Norwalk', 'Redding', 'Ridgefield', 'Shelton', 'Sherman', 'Stamford', 'Stratford', 'Trumbull', 'Weston', 'Westport', 'Wilton'],
  'Hartford': ['Avon', 'Berlin', 'Bloomfield', 'Bristol', 'Burlington', 'Canton', 'East Granby', 'East Hartford', 'East Windsor', 'Enfield', 'Farmington', 'Glastonbury', 'Granby', 'Hartford', 'Hartland', 'Manchester', 'Marlborough', 'New Britain', 'Newington', 'Plainville', 'Rocky Hill', 'Simsbury', 'South Windsor', 'Southington', 'Suffield', 'West Hartford', 'Wethersfield', 'Windsor', 'Windsor Locks'],
  'Litchfield': ['Barkhamsted', 'Bethlehem', 'Bridgewater', 'Canaan', 'Colebrook', 'Cornwall', 'Goshen', 'Harwinton', 'Kent', 'Litchfield', 'Morris', 'New Hartford', 'New Milford', 'Norfolk', 'North Canaan', 'Plymouth', 'Roxbury', 'Salisbury', 'Sharon', 'Thomaston', 'Torrington', 'Warren', 'Washington', 'Watertown', 'Winchester', 'Woodbury'],
  'Middlesex': ['Chester', 'Clinton', 'Cromwell', 'Deep River', 'Durham', 'East Haddam', 'East Hampton', 'Essex', 'Haddam', 'Killingworth', 'Middlefield', 'Middletown', 'Old Saybrook', 'Portland', 'Westbrook'],
  'New Haven': ['Ansonia', 'Beacon Falls', 'Bethany', 'Branford', 'Cheshire', 'Derby', 'East Haven', 'Guilford', 'Hamden', 'Madison', 'Meriden', 'Middlebury', 'Milford', 'Naugatuck', 'New Haven', 'North Branford', 'North Haven', 'Orange', 'Oxford', 'Prospect', 'Seymour', 'Southbury', 'Wallingford', 'Waterbury', 'West Haven', 'Wolcott', 'Woodbridge'],
  'New London': ['Bozrah', 'Colchester', 'East Lyme', 'Franklin', 'Griswold', 'Groton', 'Lebanon', 'Ledyard', 'Lisbon', 'Lyme', 'Montville', 'New London', 'North Stonington', 'Norwich', 'Old Lyme', 'Preston', 'Salem', 'Sprague', 'Stonington', 'Voluntown', 'Waterford'],
  'Tolland': ['Andover', 'Bolton', 'Columbia', 'Coventry', 'Ellington', 'Hebron', 'Mansfield', 'Somers', 'Stafford', 'Tolland', 'Union', 'Vernon', 'Willington'],
  'Windham': ['Ashford', 'Brooklyn', 'Canterbury', 'Chaplin', 'Eastford', 'Hampton', 'Killingly', 'Plainfield', 'Pomfret', 'Putnam', 'Scotland', 'Sterling', 'Thompson', 'Windham', 'Woodstock'],
};
const VILLAGE_TOWN = {
  'Lakeville': 'Salisbury', 'Moodus': 'East Haddam', 'Mystic': 'Stonington',
  'Pawcatuck': 'Stonington', 'South Windham': 'Windham', 'Storrs': 'Mansfield',
  'West Cornwall': 'Cornwall', 'Willimantic': 'Windham', 'Winsted': 'Winchester',
};
const STATEWIDE = 'Statewide (all of Connecticut)';
const COUNTIES = Object.keys(COUNTY_TOWNS).sort();
const COUNTY_OF = {};
COUNTIES.forEach(c => COUNTY_TOWNS[c].forEach(t => { COUNTY_OF[t] = c; }));
const ALL_TOWNS = [].concat(...COUNTIES.map(c => COUNTY_TOWNS[c])).sort();

const escRe = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COUNTY_RUN = new RegExp('(?:' + COUNTIES.map(escRe).join('|') + ')(?:\\s*(?:,|/|and|,\\s*and)\\s*(?:' +
  COUNTIES.map(escRe).join('|') + '))*\\s+count(?:y|ies)\\b', 'gi');
const PLACE_PATTERNS = ALL_TOWNS.concat(Object.keys(VILLAGE_TOWN))
  .sort((a, b) => b.length - a.length)
  .map(name => ({ town: VILLAGE_TOWN[name] || name, re: new RegExp('(^|[^A-Za-z])' + escRe(name) + '(?![A-Za-z])', 'g') }));

function townsIn(text) {
  let rest = ' ' + String(text || '').replace(COUNTY_RUN, ' ') + ' ';
  const out = [];
  PLACE_PATTERNS.forEach(p => {
    p.re.lastIndex = 0;
    if (!p.re.test(rest)) return;
    if (!out.includes(p.town)) out.push(p.town);
    p.re.lastIndex = 0;
    rest = rest.replace(p.re, '$1 ');
  });
  return out;
}
const served = r => (Array.isArray(r.townsServed) ? r.townsServed : []);
const isStatewide = r => served(r).includes(STATEWIDE) || /^\s*(connecticut\s+)?statewide\b/i.test(r.town || '');
function townsOf(r) {
  const out = townsIn(r.town);
  served(r).forEach(t => {
    const town = VILLAGE_TOWN[t] || t;
    if (ALL_TOWNS.includes(town) && !out.includes(town)) out.push(town);
  });
  return out;
}

/* ---------- care types ---------- */

// One page per directory section (the "who" filter). Slugs are what a parent
// would type; the label is what the directory calls the section.
const CARE = [
  { track: 'Family & Childcare', slug: 'childcare', h1: 'Childcare, camps and family support in Connecticut',
    short: 'childcare, camps and family support' },
  { track: 'Elder Care', slug: 'elder-care', h1: 'Elder care and caregiver support in Connecticut', short: 'elder care' },
  { track: 'Food & Basic Needs', slug: 'food-help', h1: 'Food help and basic needs in Connecticut', short: 'food help and basic needs' },
  { track: 'Health & Dental', slug: 'health-and-dental', h1: 'Free and low-cost health and dental care in Connecticut', short: 'health and dental care' },
  { track: 'Teens & High School', slug: 'teens', h1: 'High schools and teen programs in Connecticut', short: 'high schools and teen programs' },
  { track: 'Pet Care & Resources', slug: 'pet-care', h1: 'Pet care and pet help in Connecticut', short: 'pet care' },
];
const TRACK_ORDER = CARE.map(c => c.track);

/* ---------- helpers ---------- */

const slugify = s => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const has = v => v != null && String(v).trim() !== '';
function safeUrl(u) {
  if (!has(u)) return null;
  let s = String(u).trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { const x = new URL(s); return /^https?:$/.test(x.protocol) ? x.href : null; } catch (e) { return null; }
}
function clip(s, n) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 20)).replace(/[,;:.\s]+$/, '') + '…';
}
const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
function search(params) {
  const q = new URLSearchParams();
  Object.keys(params).forEach(k => { if (params[k]) q.set(k, params[k]); });
  return '/?' + q.toString() + '#vn-search-heading';
}
function longDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return null;
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
}

/* ---------- page parts ---------- */

// First phone number in the contact field. The field often carries a
// provider's own name or an email beside the number; a printed list only
// needs the number to call.
function phoneOf(r) {
  const m = String(r.contact || '').match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?:\s*(?:ext\.?|x)\s*\d+)?/i);
  return m ? m[0].trim() : null;
}
const telOf = p => 'tel:' + p.replace(/(?:ext\.?|x).*$/i, '').replace(/[^\d+]/g, '');

const REPORT_FORM = 'https://airtable.com/appxUByKs5ULrDZQp/pagCu728SVD6iFVnQ/form';
function listItem(r, extra) {
  const url = safeUrl(r.website);
  const phone = phoneOf(r);
  const name = url
    ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.name) + '<span class="vn-visually-hidden"> (opens in a new tab)</span></a>'
    : esc(r.name);
  const meta = [r.category, r.town].filter(has).map(esc).join(' &middot; ');
  return '<li class="vn-place-item' + (extra ? ' vn-place-extra' : '') + '">' +
    '<p class="vn-place-name">' + name + '</p>' +
    (meta ? '<p class="vn-place-meta">' + meta + '</p>' : '') +
    (has(r.specificType) ? '<p class="vn-place-desc">' + esc(clip(r.specificType, 170)) + '</p>' : '') +
    (phone ? '<p class="vn-place-phone"><a href="' + esc(telOf(phone)) + '">' + esc(phone) + '</a></p>' : '') +
    (longDate(r.lastVerified) ? '<p class="vn-place-checked">Last checked ' + esc(longDate(r.lastVerified + 'T12:00:00')) + '</p>' : '') +
    (url ? '<p class="vn-place-url">' + esc(url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</p>' : '') +
    '<p class="vn-place-report"><a href="' + esc(REPORT_FORM + '?prefill_Listing=' + encodeURIComponent(r.name || '') + '&prefill_Town=' + encodeURIComponent(r.town || '') + '&prefill_Listing%20ID=' + encodeURIComponent(r.id || '') + '&hide_Listing%20ID=true') + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc('Report a problem: ' + r.name + ' (opens in a new tab)') + '">Report a problem</a></p>' +
  '</li>';
}

// One section per directory track, capped so a page stays readable. The
// "see all" link opens the full directory with the same filters, where the
// complete cards (hours, cost, waitlist notes) live.
function trackSections(rows, filterFor, cap) {
  const groups = {};
  rows.forEach(r => { (groups[r.track] = groups[r.track] || []).push(r); });
  return TRACK_ORDER.filter(t => groups[t]).map(t => {
    const list = groups[t].sort(byName);
    const shown = list.slice(0, cap);
    const care = CARE.find(c => c.track === t);
    // Every listing is in the page; past the cap they are hidden on screen
    // (the "see all" link opens the full directory) but print, so a printed
    // town page is the complete list.
    return '<section class="vn-place-section" aria-labelledby="sec-' + care.slug + '">' +
      '<h2 class="vn-intro-heading" id="sec-' + care.slug + '">' + esc(t) + ' <span class="vn-place-count">(' + list.length + ')</span></h2>' +
      '<ul class="vn-place-list">' + list.map((r, i) => listItem(r, i >= cap)).join('') + '</ul>' +
      (list.length > shown.length
        ? '<p class="vn-place-more"><a href="' + esc(filterFor(t)) + '">See all ' + list.length + ' with hours, costs and waitlist notes &rarr;</a></p>'
        : '<p class="vn-place-more"><a href="' + esc(filterFor(t)) + '">Open these in the directory for hours, costs and waitlist notes &rarr;</a></p>') +
    '</section>';
  }).join('');
}

function jumpLinks(rows) {
  const counts = {};
  rows.forEach(r => { counts[r.track] = (counts[r.track] || 0) + 1; });
  const items = TRACK_ORDER.filter(t => counts[t]).map(t => {
    const care = CARE.find(c => c.track === t);
    return '<li><a href="#sec-' + care.slug + '">' + esc(t) + ' <span class="vn-place-count">' + counts[t] + '</span></a></li>';
  });
  return items.length ? '<nav class="vn-place-jump" aria-label="On this page"><ul>' + items.join('') + '</ul></nav>' : '';
}

function addCta(where) {
  return '<aside class="vn-place-cta">' +
    '<h2 class="vn-intro-heading">Know a place ' + esc(where) + ' that should be here?</h2>' +
    '<p>Village Notes grows from what families and caregivers share. Real hours, honest waitlist times and what it actually costs help the next family the most.</p>' +
    '<p><a class="btn-primary" href="/add-a-resource/">Add a resource</a> <a class="btn-ghost" href="/updates/">Get free updates</a></p>' +
  '</aside>';
}

const HELP_NOW = '<p class="vn-place-help">Need help today? See <a href="/need-help-now/">crisis lines and urgent help</a>, or call <a href="tel:211">211</a> any time for food, housing, utilities and other basic needs.</p>';

/* ---------- template ---------- */

const TEMPLATE = fs.readFileSync(path.join(ROOT, 'about', 'index.html'), 'utf8');

function page({ url, title, description, label, h1, lede, body, noindex, crumbs }) {
  let html = TEMPLATE;
  const swap = (re, to) => {
    if (!re.test(html)) throw new Error('Template changed; could not find ' + re);
    html = html.replace(re, to);
  };
  swap(/<meta name="description" content="[^"]*" \/>/, '<meta name="description" content="' + esc(description) + '" />');
  swap(/<title>[^<]*<\/title>/, '<title>' + esc(title) + '</title>');
  swap(/<meta name="robots" content="[^"]*" \/>/, '<meta name="robots" content="' + (noindex ? 'noindex, follow' : 'index, follow') + '" />');
  swap(/<link rel="canonical" href="[^"]*" \/>/, '<link rel="canonical" href="https://villagenotes.org' + url + '" />');
  swap(/<meta property="og:title" content="[^"]*" \/>/, '<meta property="og:title" content="' + esc(title) + '" />');
  swap(/<meta property="og:description" content="[^"]*" \/>/, '<meta property="og:description" content="' + esc(description) + '" />');
  swap(/<meta property="og:url" content="[^"]*" \/>/, '<meta property="og:url" content="https://villagenotes.org' + url + '" />');
  swap(/<meta name="twitter:title" content="[^"]*" \/>/, '<meta name="twitter:title" content="' + esc(title) + '" />');
  swap(/<meta name="twitter:description" content="[^"]*" \/>/, '<meta name="twitter:description" content="' + esc(description) + '" />');

  // The template is the About page, so move the "you are here" mark from
  // About to Browse by Town.
  swap(/<a class="nav-top active" href="\/about\/" aria-current="page">About<\/a>/, '<a class="nav-top" href="/about/">About</a>');
  swap(/<a class="nav-top" href="\/browse\/">Browse by Town<\/a>/, '<a class="nav-top active" href="/browse/"' + (url === '/browse/' ? ' aria-current="page"' : '') + '>Browse by Town</a>');

  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c[0], item: 'https://villagenotes.org' + c[1] })),
  };
  swap(/<\/head>/, '  <script type="application/ld+json">' + JSON.stringify(ld) + '</script>\n</head>');

  swap(/<p class="section-label">About<\/p>/, '<p class="section-label">' + esc(label) + '</p>');
  swap(/<h1 class="vn-page-title">[^<]*<\/h1>/, '<h1 class="vn-page-title">' + esc(h1) + '</h1>');
  swap(/<p class="vn-hero-lede">[^<]*<\/p>/, '<p class="vn-hero-lede">' + lede + '</p>');

  const crumbHtml = '<nav class="vn-place-crumbs" aria-label="Breadcrumb"><ol>' +
    crumbs.map((c, i) => i === crumbs.length - 1
      ? '<li aria-current="page">' + esc(c[0]) + '</li>'
      : '<li><a href="' + esc(c[1]) + '">' + esc(c[0]) + '</a></li>').join('') + '</ol></nav>';

  swap(/<section class="vn-intro-section" aria-label="About Village Notes">[\s\S]*?<\/section>/,
    '<section class="vn-intro-section vn-place" aria-label="' + esc(h1) + '">\n      <div class="container">\n' +
    '<div class="vn-place-printhead" aria-hidden="true"><p class="vn-place-printtitle">' + esc(h1) + '</p>' +
      '<p>Village Notes &middot; villagenotes.org' + esc(url) + ' &middot; Details change, so please call before you go.</p></div>' +
    crumbHtml + body + '\n      </div>\n    </section>');

  const out = path.join(ROOT, url.replace(/^\//, ''), 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  return out;
}

/* ---------- one-page town handout ---------- */

// Statewide programs worth printing on every town's sheet, if they are in the
// directory. Matched by name so a renamed or unpublished listing simply drops
// off rather than printing stale details.
const HANDOUT_STATEWIDE = ['Care 4 Kids', 'HUSKY Health Connecticut', 'Connecticut Energy Assistance Program (CEAP)', 'Connecticut WIC Local Agencies'];

// What to put on a single sheet: listings based in the town first, then the
// ones with the most a family can act on (a phone number above all).
function handoutScore(r, town) {
  let n = 0;
  if (townsIn(r.town).includes(town)) n += 4;
  if (phoneOf(r)) n += 3;
  ['hours', 'cost', 'ages', 'availability', 'website'].forEach(f => { if (has(r[f])) n += 1; });
  if (has(r.submittedBy) && !/research|state|import/i.test(r.submittedBy)) n += 1;
  return n;
}

async function handout(t, rows, statewide, updated) {
  const QRCode = require('qrcode');
  const pageUrl = 'https://villagenotes.org/towns/' + slugify(t) + '/';
  const qr = await QRCode.toString(pageUrl + '?utm_source=handout&utm_medium=print&utm_campaign=town-handout',
    { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });

  const PER_TRACK = 3, MAX_LOCAL = 15;
  let budget = MAX_LOCAL;
  const blocks = TRACK_ORDER.map(track => {
    if (budget <= 0) return '';
    const picks = rows.filter(r => r.track === track && phoneOf(r))
      .sort((a, b) => handoutScore(b, t) - handoutScore(a, t) || byName(a, b))
      .slice(0, Math.min(PER_TRACK, budget));
    if (!picks.length) return '';
    budget -= picks.length;
    const total = rows.filter(r => r.track === track).length;
    return '<section class="h-block"><h2>' + esc(track) + ' <span>' + total + ' listed</span></h2><ul>' +
      picks.map(r => '<li><strong>' + esc(r.name) + '</strong> <span class="h-phone">' + esc(phoneOf(r)) + '</span>' +
        '<br><span class="h-desc">' + esc([r.category, clip(r.specificType, 80)].filter(has).join(': ')) + '</span></li>').join('') +
      '</ul></section>';
  }).join('');

  const sw = HANDOUT_STATEWIDE.map(n => statewide.find(r => r.name === n)).filter(r => r && phoneOf(r));
  const swBlock = sw.length
    ? '<section class="h-block h-statewide"><h2>Statewide help anyone in ' + esc(t) + ' can use</h2><ul>' +
      sw.map(r => '<li><strong>' + esc(r.name) + '</strong> <span class="h-phone">' + esc(phoneOf(r)) + '</span></li>').join('') + '</ul></section>'
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(t)} care and family help: printable handout | Village Notes</title>
  <meta name="robots" content="noindex, follow" />
  <link rel="canonical" href="${pageUrl}" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600&family=DM+Sans:wght@400;600&display=swap" />
  <script>window.__daOptOut=(function(){try{return localStorage.getItem('da-analytics-optout')==='1'}catch(e){return false}})();</script>
  <script>
    window.dataLayer = window.dataLayer || [];
    if (!window.__daOptOut) {
      (function(){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=GTM-PKZWKR76';document.head.appendChild(s);})();
    }
    function gtag(){dataLayer.push(arguments);}
    window.addEventListener('beforeprint', function () { gtag('event', 'vn_print_handout', { town: ${JSON.stringify(t)} }); });
  </script>
  <style>
    @page { size: letter; margin: 0.45in; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #e9e6ef; font-family: "DM Sans", Arial, Helvetica, sans-serif; color: #111; }
    .h-bar { max-width: 7.6in; margin: 1rem auto; display: flex; gap: .75rem; align-items: center; justify-content: space-between; font-size: 15px; }
    .h-bar button { font: inherit; font-weight: 600; padding: .6rem 1.1rem; border: 0; border-radius: 6px; background: #FDB926; color: #16131F; cursor: pointer; }
    .h-bar a { color: #3d1a78; }
    .sheet { width: 7.6in; min-height: 10.1in; margin: 0 auto 2rem; background: #fff; padding: .35in .4in; display: flex; flex-direction: column; font-size: 9.5pt; line-height: 1.3; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #5b2a9e; padding-bottom: .5rem; margin-bottom: .55rem; }
    header h1 { font-family: "Playfair Display", Georgia, serif; font-size: 20pt; line-height: 1.1; margin: 0; }
    header p { margin: .2rem 0 0; font-size: 9pt; }
    .h-brand { text-align: right; font-size: 9pt; }
    .h-brand strong { display: block; font-family: "Playfair Display", Georgia, serif; font-size: 14pt; color: #5b2a9e; }
    .h-urgent { border: 2px solid #111; padding: .4rem .6rem; margin-bottom: .55rem; display: flex; flex-wrap: wrap; gap: .25rem 1.2rem; font-size: 9.5pt; }
    .h-urgent strong { margin-right: .3rem; }
    .h-cols { columns: 2; column-gap: .35in; flex: 1; }
    .h-block { break-inside: avoid; margin: 0 0 .5rem; }
    .h-block h2 { font-size: 10.5pt; margin: 0 0 .2rem; padding-bottom: .1rem; border-bottom: 1px solid #999; }
    .h-block h2 span { font-weight: 400; font-size: 8.5pt; color: #444; }
    .h-block ul { list-style: none; padding: 0; margin: 0; }
    .h-block li { margin: 0 0 .3rem; }
    .h-phone { white-space: nowrap; }
    .h-desc { color: #333; font-size: 8.5pt; }
    footer { display: flex; gap: .3in; align-items: center; border-top: 3px solid #5b2a9e; padding-top: .5rem; margin-top: .4rem; }
    .h-qr { width: 1.15in; height: 1.15in; flex: 0 0 auto; }
    .h-qr svg { width: 100%; height: 100%; display: block; }
    footer p { margin: 0 0 .25rem; }
    .h-url { font-weight: 700; font-size: 11pt; }
    .h-small { font-size: 8pt; color: #333; }
    @media screen and (max-width: 8in) {
      .h-bar { margin: .75rem; flex-wrap: wrap; }
      .sheet { width: auto; min-height: 0; margin: 0 .5rem 1.5rem; padding: 1rem; font-size: 11pt; }
      header { flex-direction: column; align-items: flex-start; gap: .5rem; }
      .h-brand { text-align: left; }
      .h-cols { columns: 1; }
      footer { flex-wrap: wrap; gap: 1rem; }
      .h-phone { white-space: normal; }
    }
    @media print {
      body { background: #fff; }
      .h-bar { display: none; }
      .sheet { margin: 0; padding: 0; width: auto; min-height: 0; height: 10.05in; }
    }
  </style>
</head>
<body>
  <div class="h-bar"><a href="${'/towns/' + slugify(t) + '/'}">&larr; Back to the ${esc(t)} page</a><button type="button" onclick="window.print()">Print this handout</button></div>
  <main class="sheet">
    <header>
      <div><h1>Care and family help in ${esc(t)}</h1><p>A few places to start, picked from ${rows.length} local listings. Please call before you go.</p></div>
      <div class="h-brand"><strong>Village Notes</strong>Free, community-built directory<br>for Connecticut families</div>
    </header>
    <div class="h-urgent" role="note"><span><strong>Need help now?</strong></span><span><strong>911</strong> danger</span><span><strong>988</strong> crisis, call or text</span><span><strong>211</strong> food, housing, utilities, 24/7 (press 1 for mobile crisis)</span></div>
    <div class="h-cols">${blocks}${swBlock}</div>
    <footer>
      <div class="h-qr" role="img" aria-label="QR code for ${pageUrl}">${qr}</div>
      <div>
        <p>Scan for all ${rows.length} ${esc(t)} listings, plus statewide programs, with hours, costs and waitlist notes:</p>
        <p class="h-url">villagenotes.org/towns/${slugify(t)}</p>
        <p class="h-small">Know a place that should be listed? Add it at villagenotes.org/add-a-resource. Updated ${esc(updated)}. Listings are not endorsements, and details change. Village Notes is a free project of Darice Corey, LLC.</p>
      </div>
    </footer>
  </main>
</body>
</html>
`;
  const out = path.join(ROOT, 'towns', slugify(t), 'handout', 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  return out;
}

/* ---------- build ---------- */

async function load(src) {
  if (/^https?:/.test(src)) {
    const res = await fetch(src, { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not fetch ' + src + ': HTTP ' + res.status);
    return res.json();
  }
  return JSON.parse(fs.readFileSync(src, 'utf8'));
}

async function main() {
  const args = process.argv.slice(2);
  const src = args.find(a => !a.startsWith('--')) || DEFAULT_SRC;
  const only = (args.find(a => a.startsWith('--only=')) || '').replace('--only=', '').split(',').filter(Boolean);
  const noindex = args.includes('--noindex');
  const want = slug => !only.length || only.includes(slug);

  const data = await load(src);
  const all = (data.resources || []).filter(r => has(r.name));
  if (all.length < 100) throw new Error('Only ' + all.length + ' listings found; refusing to build from what looks like a bad pull.');
  const updated = longDate(data.generated) || longDate(new Date().toISOString());

  all.forEach(r => {
    r._statewide = isStatewide(r);
    r._towns = r._statewide ? [] : townsOf(r);
    const cs = new Set(r._towns.map(t => COUNTY_OF[t]).filter(Boolean));
    r._counties = [...cs];
  });
  const statewide = all.filter(r => r._statewide);
  const local = all.filter(r => !r._statewide);

  const townRows = {};
  ALL_TOWNS.forEach(t => { townRows[t] = local.filter(r => r._towns.includes(t)); });
  const townPages = ALL_TOWNS.filter(t => townRows[t].length >= TOWN_MIN);
  // With --only (a preview build), pages that were not built link to the
  // directory search instead, so the preview has no dead links.
  const townHref = t => want('town-' + slugify(t)) ? '/towns/' + slugify(t) + '/' : search({ town: t });
  const countyHref = c => want('county-' + slugify(c)) ? '/counties/' + slugify(c) + '-county/' : search({ county: c });
  const careHref = c => want('care-' + c.slug) ? '/care/' + c.slug + '/' : search({ who: c.track });
  const updatedLine = '<p class="vn-place-updated">Listings updated ' + esc(updated) + '. Details change, so please confirm with each place before you go.</p>';
  const written = [];

  // Towns
  townPages.filter(t => want('town-' + slugify(t))).forEach(t => {
    const rows = townRows[t];
    const county = COUNTY_OF[t];
    const inTown = rows.filter(r => townsIn(r.town).includes(t)).length;
    const neighbors = COUNTY_TOWNS[county].filter(n => n !== t && townPages.includes(n));
    const tracks = TRACK_ORDER.filter(tr => rows.some(r => r.track === tr)).map(tr => CARE.find(c => c.track === tr).short);
    const body =
      '<div class="vn-place-summary">' +
        '<p><strong>' + rows.length + ' local listings</strong> are in ' + esc(t) + ' or say they serve it' +
        (inTown ? ' (' + inTown + ' based in town)' : '') + ', plus <strong>' + statewide.length +
        ' statewide programs</strong> open to ' + esc(t) + ' families.</p>' +
        '<p class="vn-place-actions"><a class="btn-primary" href="' + esc(search({ town: t })) + '">Search and filter ' + esc(t) + ' listings</a> ' +
          '<a class="btn-ghost" href="handout/">One-page handout</a> ' + '<button type="button" class="btn-ghost vn-place-printbtn" onclick="window.print()">Print this page</button>' + '</p>' +
        HELP_NOW +
      '</div>' +
      jumpLinks(rows) +
      trackSections(rows, tr => search({ town: t, who: tr }), 15) +
      '<section class="vn-place-section" aria-labelledby="sec-statewide">' +
        '<h2 class="vn-intro-heading" id="sec-statewide">Statewide programs <span class="vn-place-count">(' + statewide.length + ')</span></h2>' +
        '<p>Many of the most useful programs, like Care 4 Kids, WIC, HUSKY Health and the Connecticut Energy Assistance Program, are run statewide. They are included when you <a href="' + esc(search({ town: t })) + '">search ' + esc(t) + ' in the directory</a>.</p>' +
      '</section>' +
      (neighbors.length
        ? '<section class="vn-place-section"><h2 class="vn-intro-heading">Nearby in ' + esc(county) + ' County</h2><ul class="vn-place-chips">' +
          neighbors.map(n => '<li><a href="' + townHref(n) + '">' + esc(n) + '</a></li>').join('') +
          '<li><a href="' + countyHref(county) + '">All of ' + esc(county) + ' County</a></li></ul></section>'
        : '<p><a href="' + countyHref(county) + '">See all of ' + esc(county) + ' County</a></p>') +
      addCta('in ' + t) + updatedLine;
    written.push(page({
      url: '/towns/' + slugify(t) + '/', noindex,
      title: t + ', CT childcare, elder care and family resources | Village Notes',
      description: rows.length + ' local resources in or serving ' + t + ', Connecticut: ' + tracks.slice(0, 4).join(', ') + ' and more, with real hours and waitlist notes.',
      label: county + ' County',
      h1: 'Care and family resources in ' + t,
      lede: esc(cap(tracks.length > 1 ? tracks.slice(0, -1).join(', ') + ' and ' + tracks[tracks.length - 1] : tracks[0] || 'Local resources')) + ' in or serving ' + esc(t) + ', Connecticut.',
      body,
      crumbs: [['Village Notes', '/'], [county + ' County', countyHref(county)], [t, '/towns/' + slugify(t) + '/']],
    }));
  });

  // One-page printable handout per town, for libraries, schools, doctors'
  // offices and partners to post or hand out. Kept out of search (it repeats
  // the town page) and out of the sitemap.
  for (const t of townPages.filter(t => want('town-' + slugify(t)))) {
    written.push(await handout(t, townRows[t], statewide, updated));
  }

  // Counties
  COUNTIES.filter(c => want('county-' + slugify(c))).forEach(c => {
    const rows = local.filter(r => r._counties.includes(c));
    const towns = COUNTY_TOWNS[c];
    const withPages = towns.filter(t => townPages.includes(t));
    const others = towns.filter(t => !townPages.includes(t));
    const body =
      '<div class="vn-place-summary">' +
        '<p><strong>' + rows.length + ' local listings</strong> are in or serve ' + esc(c) + ' County towns, plus <strong>' +
        statewide.length + ' statewide programs</strong> open to every family in the county.</p>' +
        '<p class="vn-place-actions"><a class="btn-primary" href="' + esc(search({ county: c })) + '">Search and filter ' + esc(c) + ' County listings</a> ' + '<button type="button" class="btn-ghost vn-place-printbtn" onclick="window.print()">Print this page</button>' + '</p>' +
        HELP_NOW +
      '</div>' +
      '<section class="vn-place-section"><h2 class="vn-intro-heading">Towns in ' + esc(c) + ' County</h2>' +
        (withPages.length ? '<ul class="vn-place-chips">' + withPages.map(t => '<li><a href="' + townHref(t) + '">' + esc(t) + ' <span class="vn-place-count">' + townRows[t].length + '</span></a></li>').join('') + '</ul>' : '') +
        (others.length ? '<p class="vn-place-meta">Also in the county: ' + others.map(t => '<a href="' + esc(search({ town: t })) + '">' + esc(t) + '</a>').join(', ') + '.</p>' : '') +
      '</section>' +
      jumpLinks(rows) +
      trackSections(rows, tr => search({ county: c, who: tr }), 10) +
      addCta('in ' + c + ' County') + updatedLine;
    written.push(page({
      url: '/counties/' + slugify(c) + '-county/', noindex,
      title: c + ' County, CT childcare, elder care and family resources | Village Notes',
      description: rows.length + ' local resources across ' + c + ' County, Connecticut: childcare, camps, elder care, food help, health and dental care, teen programs and pet care.',
      label: 'Connecticut',
      h1: 'Care and family resources in ' + c + ' County',
      lede: 'Childcare, camps, elder care, food help, health and dental care, teen programs and pet care across ' + esc(c) + ' County, Connecticut.',
      body,
      crumbs: [['Village Notes', '/'], [c + ' County', '/counties/' + slugify(c) + '-county/']],
    }));
  });

  // Care types
  CARE.filter(care => want('care-' + care.slug)).forEach(care => {
    const rows = all.filter(r => r.track === care.track);
    const cats = {};
    rows.forEach(r => { if (has(r.category)) cats[r.category] = (cats[r.category] || 0) + 1; });
    const catList = Object.keys(cats).sort((a, b) => cats[b] - cats[a] || a.localeCompare(b));
    const perCounty = COUNTIES.map(c => [c, rows.filter(r => !r._statewide && r._counties.includes(c)).length]);
    const sw = rows.filter(r => r._statewide);
    const body =
      '<div class="vn-place-summary">' +
        '<p><strong>' + rows.length + ' listings</strong> across Connecticut, including <strong>' + sw.length + ' statewide programs</strong>.</p>' +
        '<p class="vn-place-actions"><a class="btn-primary" href="' + esc(search({ who: care.track })) + '">Search and filter ' + esc(care.short) + '</a> ' + '<button type="button" class="btn-ghost vn-place-printbtn" onclick="window.print()">Print this page</button>' + '</p>' +
        HELP_NOW +
      '</div>' +
      '<section class="vn-place-section"><h2 class="vn-intro-heading">By county</h2><ul class="vn-place-chips">' +
        perCounty.filter(p => p[1]).map(p => '<li><a href="' + esc(search({ who: care.track, county: p[0] })) + '">' + esc(p[0]) + ' County <span class="vn-place-count">' + p[1] + '</span></a></li>').join('') +
      '</ul></section>' +
      '<section class="vn-place-section"><h2 class="vn-intro-heading">By type</h2><ul class="vn-place-chips">' +
        catList.map(k => '<li><a href="' + esc(search({ who: care.track, need: k })) + '">' + esc(k) + ' <span class="vn-place-count">' + cats[k] + '</span></a></li>').join('') +
      '</ul></section>' +
      (sw.length
        ? '<section class="vn-place-section" aria-labelledby="sec-sw"><h2 class="vn-intro-heading" id="sec-sw">Statewide programs <span class="vn-place-count">(' + sw.length + ')</span></h2>' +
          '<ul class="vn-place-list">' + sw.sort(byName).map((r, i) => listItem(r, i >= 15)).join('') + '</ul>' +
          (sw.length > 15 ? '<p class="vn-place-more"><a href="' + esc(search({ who: care.track })) + '">See them all in the directory &rarr;</a></p>' : '') +
          '</section>'
        : '') +
      '<section class="vn-place-section"><h2 class="vn-intro-heading">Towns with the most listings</h2><ul class="vn-place-chips">' +
        townPages.map(t => [t, townRows[t].filter(r => r.track === care.track).length]).filter(p => p[1])
          .sort((a, b) => b[1] - a[1]).slice(0, 20)
          .map(p => '<li><a href="' + townHref(p[0]) + '">' + esc(p[0]) + ' <span class="vn-place-count">' + p[1] + '</span></a></li>').join('') +
      '</ul></section>' +
      addCta('for ' + care.short) + updatedLine;
    written.push(page({
      url: '/care/' + care.slug + '/', noindex,
      title: care.h1 + ' | Village Notes',
      description: rows.length + ' Connecticut listings for ' + care.short + ', by town and county, with the real hours, costs and waitlist notes official directories leave out.',
      label: care.track,
      h1: care.h1,
      lede: 'Every ' + esc(care.short) + ' listing in Village Notes, by county and by type.',
      body,
      crumbs: [['Village Notes', '/'], [care.track, '/care/' + care.slug + '/']],
    }));
  });

  // Browse: one page that links every place page, so families and search
  // engines can reach all of them from the menu and footer.
  if (!only.length || want('browse')) {
    const chips = list => '<ul class="vn-place-chips">' + list.join('') + '</ul>';
    const body =
      '<div class="vn-place-summary"><p>Pick a type of care, a county or a town to see what Village Notes has listed there. Every page links back to the full directory, where you can filter by age, cost, hours and more.</p>' +
        '<p><a class="btn-primary" href="/#find-help">Search the whole directory</a></p>' + HELP_NOW + '</div>' +
      '<section class="vn-place-section"><h2 class="vn-intro-heading">By type of care</h2>' +
        chips(CARE.map(c => '<li><a href="' + careHref(c) + '">' + esc(c.track) + ' <span class="vn-place-count">' + all.filter(r => r.track === c.track).length + '</span></a></li>')) +
      '</section>' +
      '<section class="vn-place-section"><h2 class="vn-intro-heading">By county</h2>' +
        chips(COUNTIES.map(c => '<li><a href="' + countyHref(c) + '">' + esc(c) + ' County <span class="vn-place-count">' + local.filter(r => r._counties.includes(c)).length + '</span></a></li>')) +
      '</section>' +
      '<section class="vn-place-section"><h2 class="vn-intro-heading">By town</h2>' +
        COUNTIES.map(c => {
          const ts = COUNTY_TOWNS[c].filter(t => townPages.includes(t));
          return ts.length ? '<h3 class="vn-place-sub">' + esc(c) + ' County</h3>' +
            chips(ts.map(t => '<li><a href="' + townHref(t) + '">' + esc(t) + ' <span class="vn-place-count">' + townRows[t].length + '</span></a></li>')) : '';
        }).join('') +
        '<p class="vn-place-meta">Don&rsquo;t see your town? Towns get their own page once they have ' + TOWN_MIN + ' or more listings. Until then, choose your town in the <a href="/#find-help">directory search</a>, which also shows statewide programs open to you.</p>' +
      '</section>' +
      addCta('near you') + updatedLine;
    written.push(page({
      url: '/browse/', noindex,
      title: 'Browse Connecticut care resources by town, county and type | Village Notes',
      description: 'Browse Village Notes by town, county or type of care: childcare, camps, elder care, food help, health and dental care, teen programs and pet care across Connecticut.',
      label: 'Browse',
      h1: 'Browse by town, county or type of care',
      lede: 'Find care and family resources close to home, anywhere in Connecticut.',
      body,
      crumbs: [['Village Notes', '/'], ['Browse', '/browse/']],
    }));
  }

  // Full builds only: remove pages for towns that have dropped below the
  // line, then rewrite the sitemap so it lists exactly what exists.
  if (!only.length) {
    const manifestPath = path.join(ROOT, 'scripts', 'place-pages.json');
    const now = written.map(f => '/' + path.relative(ROOT, path.dirname(f)).split(path.sep).join('/') + '/');
    let before = [];
    try { before = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).pages || []; } catch (e) {}
    before.filter(u => !now.includes(u) && /^\/(towns|counties|care|browse)\//.test(u)).forEach(u => {
      fs.rmSync(path.join(ROOT, u), { recursive: true, force: true });
      console.log('removed ' + u);
    });
    fs.writeFileSync(manifestPath, JSON.stringify({ note: 'Written by build-place-pages.js. Lists the pages it owns so it can remove ones that no longer qualify.', pages: now.sort() }, null, 2) + '\n');

    const smPath = path.join(ROOT, 'sitemap.xml');
    const keep = (fs.readFileSync(smPath, 'utf8').match(/<loc>[^<]+<\/loc>/g) || [])
      .map(l => l.replace(/<\/?loc>/g, ''))
      .filter(u => !/^https:\/\/villagenotes\.org\/(towns|counties|care|browse)\//.test(u));
    const urls = keep.concat(noindex ? [] : now.filter(u => !/\/handout\/$/.test(u)).map(u => 'https://villagenotes.org' + u));
    fs.writeFileSync(smPath, '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map(u => '  <url><loc>' + u + '</loc></url>').join('\n') + '\n</urlset>\n');
    console.log('sitemap: ' + urls.length + ' urls');
  }

  console.log('Town pages eligible: ' + townPages.length + ' (' + TOWN_MIN + '+ local listings)');
  written.forEach(f => console.log('wrote ' + path.relative(ROOT, f)));
}

main().catch(e => { console.error(e.message); process.exit(1); });
