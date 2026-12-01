# villagenotes.org

The Village Notes page, served at https://villagenotes.org.

- The page, styles, scripts and images here are a copy of `village-notes/` from the daricecorey.com repository (dcoreyrasm/dcoreyrasm.github.io).
- The directory listings are not copied. The page reads them live from https://www.daricecorey.com/village-notes/data/, which the Village Notes sync refreshes every six hours, so listings stay current here without any extra step.
- The styling matches daricecorey.com, but the header and footer navigation are Village Notes's own: Find Help, Need Help Now, About, Connect (Contact, Get Updates, Instagram, Threads), and an Add a Resource button. The footer links back to daricecorey.com under "Created by Darice Corey."
- When copying page changes over from daricecorey.com, keep this site's own `<nav>` and footer instead of the daricecorey.com ones.

## Pages

| Address | What is on it |
|---|---|
| `/` | Find Help: the directory, the "Need help now?" box, scholarships and the coloring book |
| `/about/` | About Village Notes |
| `/need-help-now/` | Crisis and urgent support numbers |
| `/add-a-resource/` | How to add a listing, with the Submit a Resource and Suggest a Correction buttons |
| `/updates/` | The Village Notes updates email signup |
| `/contact/` | Contact form. Posts to the same Formspree form as daricecorey.com/contact.html (Darice Corey, LLC inbox), with "Village Notes:" reasons and its own subject line. `?reason=correction` preselects "Correct or update a listing". |

The "Need help now?" box is on both `/` and `/need-help-now/`. If the numbers change, change both.

## Click tracking

`tracking.js` (on every page) sends these events to the villagenotes.org Google Tag Manager container (GTM-PKZWKR76), which feeds its own Google Analytics property, separate from daricecorey.com, and names them in Microsoft Clarity. Nothing is sent for visitors who opted out of analytics.

- `vn_resource_click`: a listing's website or phone link was clicked. Parameters: `resource_name`, `resource_town`, `link_type` (website or phone), `link_domain`.
- `vn_print_list`: the list was printed or saved, from the button or the browser's Print command. Parameters: `print_method` (button or browser), `results_count`, `who_for`. The search text is never sent.

To see the names in GA4 reports, register `resource_name`, `resource_town`, `link_type`, `print_method` and `who_for` as event-scoped custom dimensions (Admin, Custom definitions).
- If the page, its styles or its scripts change on daricecorey.com, copy the changed files here too.
