# Prantas

Source for [prantas.com](https://prantas.com): a Blazor WebAssembly corporate
site for Prantas and its ventures, in English and Greek.

See [CHANGELOG.md](CHANGELOG.md) for release history.

## Requirements

- .NET SDK 10 (see [global.json](global.json))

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

## Languages

The site is available in English and Greek. All copy lives in
[Strings.cs](src/Prantas.Web/Localization/Strings.cs) as keyed (English, Greek)
pairs. The first visit follows the browser language (Greek if preferred, English
otherwise); the nav toggle switches it and the choice is remembered in
`localStorage`. To add or change text, edit both columns of the entry.

Scroll reveals and card tilt are a progressive enhancement in
[site.js](src/Prantas.Web/wwwroot/js/site.js) and are skipped for
`prefers-reduced-motion`.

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
