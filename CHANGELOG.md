# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
the project uses [Semantic Versioning](https://semver.org/). The current version
is set in `src/Prantas.Web/Prantas.Web.csproj` and exposed in the page
`<head>` as `<meta name="app-version">`.

## [Unreleased]

### Changed
- The repository moved from forge.filoxenio.org to GitHub
  (`Prantas/Prantas.github.io`). The footer's version link points to the tag on
  GitHub.
- GitHub Actions deploys the site to GitHub Pages on push to `main`, replacing
  the Forgejo workflows and the rsync deploy to nginx.

### Removed
- `deploy/` (self-hosting docs and nginx configs).

## [0.6.0] - 2026-10-12

### Added
- "Σε Απλά Ελληνικά" venture (coming soon): Greek-only explainers, courses and a
  learning community.
- The footer shows the current version (v0.6.0) and links to its release page on
  Forgejo. The version is read from the built app, so it always matches
  `Prantas.Web.csproj`.
- New favicon set from the Prantas mark: `favicon.svg`, 16 and 32 px PNGs,
  `favicon.ico`, a 180 px Apple touch icon and 192/512 px icons for the web app
  manifest.

### Changed
- Prantas is described as an initiative rather than a small studio (hero line
  and page description).
- The footer reads "Made with a heart in Greece" (English and Greek) instead of
  "Made with care and a little mischief", with a small animated heart.
- Copy updates: new About heading ("Two people, a wealth of creations"), reworded
  Greek venture intro and About text, and updated venture tags (eutu_xia and
  Yanis Uncut are "Social Networks", Filoxenio is "Initiative", YanisWrites is
  "Συγγραφή" in Greek).
- The ventures grid stretches a partly filled last row, so two leftover cards
  share it equally.

### Fixed
- Horizontal scrolling on iPhone and iPad: the decorative blobs and the ribbon
  stuck out past the screen edge, which iOS Safari does not hide with
  `overflow-x: hidden`. Overflow is now clipped on `html`, `body` and `main`.
- The hero headline's minimum size is smaller, so long Greek words fit on narrow
  phones.
- The web app manifest pointed at icon files that did not exist and had an empty
  name; it now references the real icons and is named "Prantas".

## [0.5.0] - 2026-10-12

### Added
- New Prantas logo: the original swirl, traced to vector, in a night-sky circle
  with Earth and Moon (`logo-universe.svg`), a lockup with the wordmark in
  Bricolage Grotesque outlines (`logo-universe-lockup.svg`) and a 1024x1024
  transparent PNG (`logo-universe-1024.png`).
- The navbar shows the new mark next to the "Prantas" text. On hover or focus it
  animates (swirl sways, Earth bobs, Moon rocks, sparkles twinkle); on click it
  squashes, springs up, spins the swirl and scrolls to the top. Animations are
  skipped for `prefers-reduced-motion`.

## [0.4.0] - 2026-10-12

### Added
- New corporate home page: playful colour palette, rotating headline, scrolling
  ribbon, services, ventures, principles, about and contact sections.
- Ventures grid with a link or "Coming soon" button per venture: eutu_xia,
  YanisWrites, Yanis Uncut, Filoxenio, YAMMA, Physio and Prantas ID.
- English and Greek translations with a language toggle; defaults to the
  browser language and remembers the visitor's choice.

### Removed
- The WebGL cosmic intro, constellation landing page, three.js and planet
  textures.

## [0.3.0] - 2026-09-28

### Added
- Replaced the "Coming soon" splash with a two-sided landing page for Yanis
  and Eftyxia, each with their own brands laid out as an interconnected
  αστερισμοί-style constellation (WebGL) over a shared starfield - ambient
  dust, flickering candle-suns, and a bridge line joining both sides into
  one sky.
- Each brand is a real, accessible link with a short description on hover;
  hovering dollies the shared camera in on that star like approaching a sun,
  with a tether line from every other star's label tracking its live
  position (even off-screen) so the zoom never loses its footing.

### Changed
- The Prantas logo now floats directly in the shared starfield instead of
  sitting on a separate header background.

## [0.2.0] - 2026-09-24

### Added
- Motion blur during the camera flight (afterimage pass) and 4x MSAA antialiasing
  for the intro animation.
- Neutral loading spinner shown while the intro loads.
- App version exposed as `<meta name="app-version">` (not shown in the UI).

### Changed
- The Prantas logo is no longer shown before the intro; it appears only once the
  intro has formed it (or immediately if the intro can't run).
- The intro now ends on the real logo image, crossfading over the finished
  particle logo, instead of ending on aligned particles alone.
- Camera eases in (slow start on Earth, faster finish), and the intro's ending
  no longer freezes or drifts out of alignment with the page logo.

### Fixed
- Page can no longer get stuck on the loader if the intro module fails to load
  (guaranteed fallback reveal).

## [0.1.0] - 2026-09-23

### Added
- Blazor WebAssembly "Coming soon" site (migrated from the initial static page).
- Forgejo Actions CI (build and publish validation on PRs to `release`) and
  deploy (publish and rsync to production on push to `release`).
- Deploy documentation and nginx configs.
- Three.js cosmic intro: camera pulls away from Earth through the solar system
  to a galaxy that morphs into the Prantas logo, with a skip button, reduced-motion
  and no-WebGL fallbacks, and vendored three.js (no CDN).

### Changed
- Home page vertically centered.

[Unreleased]: https://github.com/Prantas/Prantas.github.io/compare/0.6.0...develop
[0.6.0]: https://github.com/Prantas/Prantas.github.io/compare/0.5.0...0.6.0
[0.5.0]: https://github.com/Prantas/Prantas.github.io/compare/0.4.0...0.5.0
[0.4.0]: https://github.com/Prantas/Prantas.github.io/compare/0.3.0...0.4.0
[0.3.0]: https://github.com/Prantas/Prantas.github.io/compare/0.2.0...0.3.0
[0.2.0]: https://github.com/Prantas/Prantas.github.io/compare/0.1.0...0.2.0
[0.1.0]: https://github.com/Prantas/Prantas.github.io/releases/tag/0.1.0
