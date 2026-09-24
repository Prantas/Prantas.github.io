# Prantas

Source for [prantas.com](https://prantas.com): a Blazor WebAssembly "Coming soon"
page with a WebGL intro animation. The camera pulls away from Earth, through the
solar system, to a galaxy that morphs into the Prantas logo, then crossfades into
the real page.

See [CHANGELOG.md](CHANGELOG.md) for release history.

## Requirements

- .NET SDK 10 (see [global.json](global.json))
- A browser with WebGL 2 (the site falls back to the static logo without it)

## Run locally

```bash
dotnet run --project src/Prantas.Web/Prantas.Web.csproj --launch-profile http
```

Then open <http://localhost:5147>. To reach it from another device on your network,
add `--urls "http://0.0.0.0:5147"` (this exposes the dev server on your LAN).

Build and publish, as CI does:

```bash
dotnet build Prantas.slnx -c Release
dotnet publish src/Prantas.Web/Prantas.Web.csproj -c Release -o publish
```

## The intro animation

The animation lives in [src/Prantas.Web/wwwroot/js/cosmic-intro.js](src/Prantas.Web/wwwroot/js/cosmic-intro.js)
and is started from [Home.razor](src/Prantas.Web/Pages/Home.razor). It is a
progressive enhancement: the page never depends on it.

- Skipped entirely when the OS reports `prefers-reduced-motion`, when WebGL is
  unavailable, or on any init failure. The static logo is shown instead.
- Append `?intro=force` to the URL to play it despite reduced-motion (handy for testing).
- The "Skip intro" button jumps to the end.
- three.js and its post-processing addons are vendored in `wwwroot/lib/three`
  (no CDN); Earth/Moon textures are in `wwwroot/assets/textures`. The addon files
  are patched to import three.js by relative path.
- The logo particles are sampled from `assets/img/logo.2021.png`, and the camera's
  final framing is measured from the real `#mainLogo` element so the particle logo
  lands exactly on the page logo.

## Project layout

```
src/Prantas.Web/     Blazor WebAssembly app (pages, layout, wwwroot assets)
deploy/              Deployment docs and nginx configs
.forgejo/workflows/  CI (PRs to release) and deploy (push to release)
```

## Branching and releases

`develop` is the integration branch; `release` is protected and **deploys to
production on merge**. Open a PR from `develop` into `release` (CI must pass),
merge it, then tag the release (tags look like `0.1.0`, no `v` prefix). Bump
`<Version>` in [Prantas.Web.csproj](src/Prantas.Web/Prantas.Web.csproj) and update
the changelog together. The version is exposed in the page `<head>` as
`<meta name="app-version">` and is not shown in the UI.

Infrastructure setup and troubleshooting are in [deploy/README.md](deploy/README.md).
