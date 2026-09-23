# Deployment

`develop` is the integration branch. `release` is protected and deploys to
production.

```
PR develop -> release   CI builds (required status check). No deploy.
merge into release      Deploy workflow builds and ships to the web container.
```

Traffic path once live:

```
browser --HTTPS--> bouncer.prantas.com (nginx, TLS terminates here)
  --HTTP--> home WAN IP/DDNS:<NAT_PORT> --Omada NAT--> <WEB_LXC_IP>:80
```

Two Proxmox LXCs are involved and are easy to mix up - keep them straight:

| | Runner LXC | Web LXC |
|---|---|---|
| Purpose | Executes CI/CD jobs | Serves the built site |
| Needs Docker | Yes | No |
| Needs `nesting=1` | Yes (for Docker) | Yes (systemd 257+ requires it even without Docker - see Troubleshooting) |
| Needs `keyctl=1` | Yes | No |

## One-time setup

### 1. Runner LXC

#### 1a. Create the LXC (on the Proxmox host)

```bash
pveam update
pveam available --section system | grep -i debian
pveam download local <template-filename>

pct create <RUNNER_CTID> local:vztmpl/<template-filename> \
  --hostname forgejo-runner \
  --unprivileged 1 \
  --features nesting=1,keyctl=1 \
  --cores 4 --memory 4096 --swap 1024 \
  --rootfs local-lvm:24 \
  --net0 name=eth0,bridge=vmbr0,ip=dhcp \
  --onboot 1 --start 1

pct enter <RUNNER_CTID>
```

`nesting=1,keyctl=1` is mandatory - without it Docker fails to start in an
unprivileged container, and the error looks like an unrelated storage-driver
problem, not "nesting is off." 24 GB is sized for the SDK image (~1 GB), the
NuGet cache, and retained build output.

If you're using the Proxmox web UI instead: create the container normally,
then **Options → Features → Edit → check Nesting and keyctl**, then reboot
the container (features don't apply live). If your UI version has no `keyctl`
checkbox, use the node's **Shell** button and run
`pct set <RUNNER_CTID> --features nesting=1,keyctl=1`.

#### 1b. Docker (inside the LXC)

```bash
apt update && apt install -y ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt update && apt install -y docker-ce docker-ce-cli containerd.io

docker run --rm hello-world     # must pass before continuing - this is what
                                 # fails silently if nesting wasn't really set
```

#### 1c. Runner user

Don't run the daemon as root. One unprivileged account is enough - there's no
real privilege separation to be had between "the account that runs docker
commands" and "the account that runs the daemon," since `docker` group
membership is already root-equivalent on this host either way. The security
boundary that matters is the LXC itself being single-purpose.

```bash
useradd -m -s /bin/bash runner
usermod -aG docker runner
```

#### 1d. Runner binary

Download and verify as the **unprivileged user** - never run an unverified
downloaded binary as root. Only the final `install` step (writing into
`/usr/local/bin`, which is root-owned) needs root.

```bash
su - runner
V=13.2.0   # check https://code.forgejo.org/forgejo/runner/releases for current
mkdir -p ~/tmp && cd ~/tmp
curl -fsSLO https://code.forgejo.org/forgejo/runner/releases/download/v$V/forgejo-runner-$V-linux-amd64
curl -fsSLO https://code.forgejo.org/forgejo/runner/releases/download/v$V/forgejo-runner-$V-linux-amd64.sha256
sha256sum -c forgejo-runner-$V-linux-amd64.sha256   # must print OK
exit
```

```bash
install -m 755 /home/runner/tmp/forgejo-runner-$V-linux-amd64 /usr/local/bin/forgejo-runner
forgejo-runner --version
rm -rf /home/runner/tmp
```

#### 1e. Register

> **The `forgejo-runner register` subcommand is deprecated** as of runner
> v13 and can fail with `invalid_argument: runner registration token not
> found` even with a fresh token. The current supported way is to declare
> the connection directly in the runner's config file - there is no separate
> register step at all.

Go to `https://forge.filoxenio.org/Prantas/com.prantas/settings/actions/runners`
(repo-level; org/admin-level pages work too and cover this repo either way)
→ **Create new runner** → name it, hit Create. The page displays **two
values** - copy both:

- **UUID**
- **Token**

As `runner`:

```bash
su - runner
mkdir -p ~/forgejo-runner && cd ~/forgejo-runner
forgejo-runner generate-config > config.yml
```

Edit `config.yml`, find the `server:` block, and fill in `connections:`:

```yaml
server:
  connections:
    prantas:
      url: https://forge.filoxenio.org/
      uuid: <PASTE_UUID_HERE>
      token: <PASTE_TOKEN_HERE>
      labels:
        - "docker:docker://node:22-bookworm"
```

The label's image is `node:22-bookworm`, not something smaller, on purpose:
forgejo-runner executes JavaScript actions (e.g. the common
`actions/checkout`) by running `node` **inside whatever container image the
job specifies**. Our workflows avoid JS actions entirely (see the hand-rolled
`git`-based Checkout steps in `ci.yml`/`deploy.yml` - the .NET SDK image has
no `node`, so `actions/checkout` would fail there), but a node-capable
default label keeps future workflows from hitting the same failure silently.

Test before wiring up a service:

```bash
forgejo-runner daemon --config /home/runner/forgejo-runner/config.yml
```

Confirm it connects with no token errors, then `Ctrl+C`.

#### 1f. systemd service

Back to root (`exit` from the `runner` shell) - `/etc/systemd/system/` is
root-owned:

```bash
cat > /etc/systemd/system/forgejo-runner.service <<'EOF'
[Unit]
Description=Forgejo Runner
After=docker.service network-online.target
Requires=docker.service

[Service]
Type=simple
User=runner
WorkingDirectory=/home/runner/forgejo-runner
ExecStart=/usr/local/bin/forgejo-runner daemon --config /home/runner/forgejo-runner/config.yml
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now forgejo-runner
systemctl status forgejo-runner --no-pager
```

Refresh the runners page - it should show `prantas-runner` as **idle**.

### 2. Web LXC

#### 2a. Create the LXC

```bash
pct create <WEB_CTID> local:vztmpl/<template-filename> \
  --hostname prantas-web \
  --unprivileged 1 \
  --features nesting=1 \
  --cores 2 --memory 1024 --swap 512 \
  --rootfs local-lvm:8 \
  --net0 name=eth0,bridge=vmbr0,ip=dhcp \
  --onboot 1 --start 1
```

**`nesting=1` is needed here too**, even though this box never touches
Docker - see Troubleshooting below for why. `keyctl` is not needed (Docker-only
requirement).

#### 2b. nginx + rsync

```bash
apt update && apt install -y nginx rsync
```

`rsync` is easy to forget since only `nginx` feels "obviously" needed here -
but the deploy workflow rsyncs the build output over SSH, and `rsync` needs
its binary present on **both** ends of that transfer, not just the runner
side.

Confirm nginx knows the wasm MIME type (present since nginx 1.21.5, so any
current Debian is fine):

```bash
grep wasm /etc/nginx/mime.types || echo 'MISSING - add: application/wasm wasm;'
```

Deploy account and directory layout:

```bash
adduser --disabled-password --gecos "" deploy
mkdir -p /var/www/prantas/releases
chown -R deploy:deploy /var/www/prantas
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
```

**Create `authorized_keys` even though it's empty for now** - an easy trap is
leaving this step out entirely (the directory exists, the file doesn't), which
produces the exact same `Permission denied (publickey,password)` error as an
actually-wrong key, and looks identical in the logs. Confirm it explicitly:

```bash
touch /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
```

Install the site vhost:

```bash
cp deploy/nginx/prantas.com.conf /etc/nginx/sites-available/prantas.com
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/prantas.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

`gzip_static` needs `nginx-full` or `nginx-extras`. `brotli_static` needs
`libnginx-mod-http-brotli` - comment that directive out if you skip it. TLS is
**not** configured on this vhost at all, on purpose - it terminates at
bouncer (see §4). This vhost only ever sees plain HTTP.

### 3. Deploy key

Generate it anywhere **except the web LXC itself** - the private key's whole
job is letting something outside that box prove its identity to it, so a
standing copy on the target defeats the point. Beyond that, the location
doesn't matter much; a jump host with LAN access to the web LXC is a
convenient, low-friction choice since you can verify the connection
immediately without hopping machines.

```bash
ssh-keygen -t ed25519 -f ~/prantas-deploy -C "forgejo-deploy" -N ""
```

Push the public half to the web LXC:

```bash
cat ~/prantas-deploy.pub | ssh deploy@<WEB_LXC_IP> \
  "cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

(Enter the `deploy` account's password once here if it has one set, or do it
via `pct enter <WEB_CTID>` → `su - deploy` if login is locked down.)

**Verify before touching Forgejo at all:**

```bash
ssh -i ~/prantas-deploy deploy@<WEB_LXC_IP> "echo connected"
```

Do not proceed until this prints `connected` with no password prompt.

Host fingerprint for pinning (avoids trust-on-first-use in the CI job):

```bash
ssh-keyscan -t ed25519 <WEB_LXC_IP>
```

> **Windows note:** `ssh-keyscan.exe` on Windows has a known bug where it can
> fail with `choose_kex: unsupported KEX method
> sntrup761x25519-sha512@openssh.com`, even though a normal `ssh` connection
> from the same machine works fine. Either add
> `-o KexAlgorithms=curve25519-sha256` to the `ssh-keyscan` command, or just
> run it from any Linux box that can reach the web LXC (the runner LXC works
> well for this) - the host key it returns is a property of the server, not
> of whichever machine asks for it.

Once verified, put the **private** key into the Forgejo secret (§5) and
delete the local copies:

```bash
shred -u ~/prantas-deploy ~/prantas-deploy.pub
```

### 4. bouncer (public reverse proxy)

`bouncer.prantas.com` is the actual internet-facing TLS endpoint; DNS for
`prantas.com` points directly at it (no Cloudflare proxying in front). It
terminates HTTPS and proxies plain HTTP onward to the home network's public
address, which Omada NATs through to the web LXC on port 80.

Deploy `deploy/nginx/bouncer-prantas.com.conf` **as plain HTTP first** (no
`listen 443`/cert lines - they don't exist yet):

```bash
cp deploy/nginx/bouncer-prantas.com.conf /etc/nginx/sites-available/prantas.com
ln -sf /etc/nginx/sites-available/prantas.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

Fill in the file's `<HOME_WAN_IP_OR_DDNS>` placeholder and NAT port before
copying it over.

Test the plain-HTTP path end-to-end before adding TLS - this confirms
bouncer → Omada → web LXC actually works before layering encryption on top
of an unverified chain:

```bash
curl -H "Host: prantas.com" http://localhost/
```

Should return the Blazor `index.html`. Once confirmed, get the cert (assumes
certbot is already installed and used for other sites on bouncer):

```bash
certbot --nginx -d prantas.com -d www.prantas.com
```

certbot's nginx plugin edits the file itself - it adds `listen 443 ssl;` plus
the cert directives to the existing block, and creates a small separate
port-80 block that 301s to HTTPS. It also wires up auto-renewal against
whatever it writes, so don't hand-edit the SSL portion afterward.

```bash
curl -I http://prantas.com     # expect a 301 to https
curl -I https://prantas.com    # expect 200
```

Two things this doesn't cover, done separately:

- **Omada's NAT rule** (WAN:`<NAT_PORT>` → `<WEB_LXC_IP>`:80) - set in the
  Omada controller, not here
- **DNS** - `prantas.com` needs its A/CNAME record pointed at bouncer's
  public IP

### 5. Forgejo secrets

Repo → Settings → Actions → Secrets:

| Name | Value |
|---|---|
| `DEPLOY_SSH_KEY` | contents of `prantas-deploy` (the private half) |
| `DEPLOY_KNOWN_HOSTS` | output of the `ssh-keyscan` above |
| `DEPLOY_HOST` | web LXC's IP or hostname |
| `DEPLOY_USER` | `deploy` |

And under Variables:

| Name | Value |
|---|---|
| `SITE_URL` | `http://<WEB_LXC_IP>/` until DNS/TLS are live, then `https://prantas.com` |

The smoke check in `deploy.yml` curls whatever `SITE_URL` points at - keep it
on the LAN address while testing so a deploy's own health check doesn't fail
against a domain that isn't cut over yet, and flip it once it is.

### 6. Protect `release`

Repo → Settings → Branches → Branch Protection → new rule for `release`:

- Block direct pushes (whitelist nobody)
- Enable "Require status checks" and select the `build` check
- Block merge on outdated branch

Leave **required approvals at 0** unless someone besides you has repo access
- Forgejo will not let you approve your own PR, so a nonzero value locks you
out of your own release branch.

The `build` status check only appears in the dropdown once `ci.yml` has
completed at least one run (any trigger - a `develop` push counts, not just
a PR into `release`, since status-check contexts are global per repo, not
scoped to the event that produced them).

## Troubleshooting log

Kept because these all looked like different problems until diagnosed, and
are easy to hit again on a rebuild:

- **`Permission denied (publickey,password)` despite the correct key** - the
  server's `~/.ssh/authorized_keys` file didn't exist at all (directory
  existed, file didn't). Same symptom as a genuinely wrong key. Always
  confirm the file exists and has the right fingerprint, not just that you
  ran the "add key" step at some point.
- **`bash: line 1: rsync: command not found`** during deploy, after SSH auth
  started working - `rsync` was installed on the runner's job container but
  never on the web LXC. It's needed on both ends of the transfer.
- **`invalid_argument: runner registration token not found`** on
  `forgejo-runner register` - that subcommand is deprecated in runner v13+.
  Use the `server.connections` block in `config.yml` instead (§1e).
- **`choose_kex: unsupported KEX method
  sntrup761x25519-sha512@openssh.com`** from `ssh-keyscan.exe` on Windows -
  a client bug specific to that binary; regular `ssh.exe` isn't affected. Run
  `ssh-keyscan` from Linux instead, or pin `-o KexAlgorithms=curve25519-sha256`.
- **`WARN: Systemd 257 detected. You may need to enable nesting.`** when
  creating a Debian 13 LXC - as of systemd 242+, this is required for
  systemd's own namespace creation, not just for running Docker. Applies to
  *any* Debian 13 container, including ones that never touch Docker (like
  the web LXC).
- **`actions/checkout@v4` would fail with `node: not found`** inside the
  `mcr.microsoft.com/dotnet/sdk:10.0` container - forgejo-runner executes
  JavaScript actions by running `node` inside whatever container image the
  job uses, and the SDK image has none. Both workflows use a hand-rolled
  `git`-based checkout step instead, avoiding the dependency entirely.

## Rollback

Releases are kept on the web LXC; the last five are retained.

```bash
ssh deploy@<WEB_LXC_IP>
ls -1dt /var/www/prantas/releases/*/     # newest first
ln -sfn /var/www/prantas/releases/<previous> /var/www/prantas/current.tmp
mv -T /var/www/prantas/current.tmp /var/www/prantas/current
```

No nginx reload required.
