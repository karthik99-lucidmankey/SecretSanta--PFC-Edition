# Santa.Invite — backlog (v2.1.0, 16 Dec 2026)

## v2.1.0 — pre-launch audit fixes
- Organiser: spelling check of every name (exact case) before the draw; "Sent to X?" confirmation after WhatsApp/Copy instead of auto-ticking; "Wrong chat" path to a redraw; warning when the organiser page is a preview copy (links would not work for others); message adds "Don't forward it."
- Chit page: "Are you X?" check before the first shake (remembered per phone); shaking blocked until confirmed; "Nope" path tells them to close and inform the person.
- WhatsApp link preview: title, description and image (og.png). The image address assumes the repo is karthik99-lucidmankey/santa-invite.
- Names: titles like Dr./Mr./Ms. skipped when picking a first name.

## v2.0.0 — "Chit Jar"
- New look: blush, cocoa, red gift paper, gold; Anton poster type; sunburst, drifting outlined words, floating doodles.
- Chit page: three shakes (phone shake, finger swing, or button). Shake 1 jumbles, shake 2 lifts your chit and rattles the lid, shake 3 pops the lid and throws the chit out. Drag it open like a card; name inks in; chime, confetti, Android vibration. Back into the jar after 8 s (hold to keep), on app switch, or "Put it back".
- Organiser: "Fill the jar" — names as mini chits; the draw flies them into a jar, shakes it three times and seals the lid; send list, fixes, backup.
- Same engine, link format and storage keys as v1: v1 links still open in v2.

## Shipped in v1.0.0 and kept
- Single-circle draw, sealed links with check code, WhatsApp/Copy send list, dropout/late-join/redraw fixes, backup/restore, settings.json (cancel old draws, update budget/date/venue), error screens, rules sheet, privacy fold, reduced motion, storage-blocked mode.

## Known limits (lite build, by design)
- No server: a determined person can decode their own link. Names are scrambled, not encrypted.
- Dropout/late-join fixes reveal one pairing to the organiser.
- An opened wrong link can only be fixed with a full redraw.
- "Older chit" detection only works on the same phone and browser.
- Phone shake needs motion access: iPhone asks once; WhatsApp's in-app browser on iPhone may not ask. Finger swing and button always work.
- iPhone web pages can't vibrate.

## Ideas (not planned)
- "Who's my Santa?" reveal on party day.
- Wishlist line per person.
