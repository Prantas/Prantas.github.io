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
.github/workflows/   CI (PRs to main, pushes to develop) and deploy (push to main)
```

## Branching and releases

`develop` is the integration branch; `main` **deploys to production on push**.
Open a pull request from `develop` into `main`, merge it once CI passes, then tag
the release (tags look like `0.1.0`, no `v` prefix). Bump `<Version>` in
[Prantas.Web.csproj](src/Prantas.Web/Prantas.Web.csproj) and update the changelog
together. The footer shows the version and links to its tag on GitHub; it is also
exposed in the page `<head>` as `<meta name="app-version">`.

## Deployment

[deploy.yml](.github/workflows/deploy.yml) publishes the app and ships its
`wwwroot` to GitHub Pages. It can also be run by hand from the Actions tab.

It depends on these repository settings, under **Settings → Pages**:

- **Source** is **GitHub Actions**, not "Deploy from a branch".
- **Custom domain** is `prantas.com`, with **Enforce HTTPS** on. DNS points the
  apex at GitHub Pages (`A` records `185.199.108.153`, `185.199.109.153`,
  `185.199.110.153`, `185.199.111.153`) and `www` at `prantas.github.io`
  (`CNAME`). A `CNAME` file in the repository is ignored by Actions deployments.

To roll back, revert the change on `main`.
