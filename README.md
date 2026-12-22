# FM Playbook

A searchable reference for UK facilities managers, covering legislation, guidance, compliance checks and leases, with the Scotland differences. It works without a signal once it has been opened.

## Put it on your phone

1. Open the site while you have signal.
2. iPhone: in Safari, tap Share, then Add to Home Screen. Android: in Chrome, open the menu, then Install app.
3. Open it once from the new icon while you still have signal, and wait for "Ready to use offline".

## How it stays up to date

Every morning a GitHub Action (`.github/workflows/daily.yml`) checks GOV.UK, HSE's press site and legislation.gov.uk. It:

- adds relevant new items to the app's front page
- flags any entry whose GOV.UK source page has changed since the entry was checked
- republishes the app

It never rewrites an entry. A person reviews each flagged entry, edits `site/content.js`, and adds `checked:"YYYY-MM-DD"` to it, which clears the flag.

Phones pick up new versions by themselves the next time the app is opened with signal.

## Please note

This is a summary, not legal advice. Entries were last checked on 16 December 2026. Open the linked official source and check it applies to your building before relying on it. Source links need a connection.

Saved entries stay on your own device. The app collects no data.
