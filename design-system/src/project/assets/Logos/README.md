# Logos

The app's mark. There is no wordmark: the product name is always set in plain type next to the mark (see the ChromeStrip component and the brand book), so the name can change without touching the artwork.

- `logo_znak.webp` (512 × 512, transparent; in the repository root) is the mark the app loads. The chrome strip renders it at 38 × 38 px (`.chrome-brand-logo`), the auth card at `max-width: 92px`, 76 px on phones (`.vilda-auth-logo`, `alt="Waga i wzrost — Vilda Clinic"`), and the site footer at 22 × 22 px as a `data:` URI.
- `logo_vilda.webp` (480 × 293) is the previous mark. It stays only for older cached versions of the app; do not use it in new work.
- `logo_vilda.jpeg` (1696 × 1034) is the operator's logo referenced in JSON-LD.

What the mark shows: a cross built from four identical modules turned by 90°, in four steps of teal (`#006A73`, `#009997`, `#23B2A5`, `#138993`).

Rules: never redraw, recolour or stretch the mark; place it on `bg` (#ffffff) or `card`, not on a teal fill.
