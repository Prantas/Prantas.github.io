# Deployment

`develop` is the integration branch. `release` is protected and deploys to production.

```
PR develop -> release   CI builds (required status check). No deploy.
merge into release      Deploy workflow builds and ships to the web container.
```

## One-time setup

### 1. Web container (nginx)

```bash
# Deploy account. No password login; key only.
adduser --disabled-password --gecos "" deploy
mkdir -p /var/www/prantas/releases
chown -R deploy:deploy /var/www/prantas

install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
```

Confirm nginx knows the wasm MIME type (present since nginx 1.21.5, so Debian 12+
is fine):

```bash
grep wasm /etc/nginx/mime.types || echo 'MISSING - add: application/wasm wasm;'
```

Install the site config:

```bash
cp deploy/nginx/prantas.com.conf /etc/nginx/sites-available/prantas.com
ln -sf /etc/nginx/sites-available/prantas.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

`gzip_static` needs `nginx-full` or `nginx-extras`. `brotli_static` needs
`libnginx-mod-http-brotli` — drop that line if you skip it.

### 2. Deploy key

Generate on any trusted machine, **not** on the runner:

```bash
ssh-keygen -t ed25519 -f prantas-deploy -C "forgejo-deploy" -N ""
```

Public half onto the web container:

```bash
cat prantas-deploy.pub >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
```

Host fingerprint for pinning (avoids trust-on-first-use in CI):

```bash
ssh-keyscan -t ed25519 <web-container-ip>
```

### 3. Forgejo secrets

Repo → Settings → Actions → Secrets:

| Name | Value |
|---|---|
| `DEPLOY_SSH_KEY` | contents of `prantas-deploy` (the private half) |
| `DEPLOY_KNOWN_HOSTS` | output of the `ssh-keyscan` above |
| `DEPLOY_HOST` | web container IP or hostname |
| `DEPLOY_USER` | `deploy` |

And under Variables:

| Name | Value |
|---|---|
| `SITE_URL` | `https://prantas.com` |

Delete the local private key once it is stored in Forgejo.

### 4. Runner

The workflows need a runner with the `docker` label and the Docker backend —
they run inside `mcr.microsoft.com/dotnet/sdk:10.0`, which the host backend
cannot do.

#### 4a. Create the LXC (run on the Proxmox host)

`nesting=1,keyctl=1` is mandatory. Without it Docker will not start in an
unprivileged container, and the failure looks like an unrelated storage-driver
error.

```bash
pveam update
pveam available --section system | grep debian    # pick the newest
pveam download local <template-filename>

pct create 210 local:vztmpl/<template-filename> \
  --hostname forgejo-runner \
  --unprivileged 1 \
  --features nesting=1,keyctl=1 \
  --cores 4 --memory 4096 --swap 1024 \
  --rootfs local-lvm:24 \
  --net0 name=eth0,bridge=vmbr0,ip=dhcp \
  --onboot 1 --start 1

pct enter 210
```

24 GB disk is sized for the SDK image (~1 GB), the NuGet cache, and retained
build output.

#### 4b. Docker (inside the LXC)

```bash
apt update && apt install -y ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt update && apt install -y docker-ce docker-ce-cli containerd.io

docker run --rm hello-world     # must pass before continuing
```

#### 4c. Runner binary

```bash
V=12.13.1
cd /tmp
curl -fsSLO https://code.forgejo.org/forgejo/runner/releases/download/v$V/forgejo-runner-$V-linux-amd64
curl -fsSLO https://code.forgejo.org/forgejo/runner/releases/download/v$V/forgejo-runner-$V-linux-amd64.sha256
sha256sum -c forgejo-runner-$V-linux-amd64.sha256
install -m 755 forgejo-runner-$V-linux-amd64 /usr/local/bin/forgejo-runner
forgejo-runner --version
```

#### 4d. Register

Get the token from
`https://forge.filoxenio.org/Prantas/com.prantas/settings/actions/runners`
→ "Create new runner". Treat it as a credential.

```bash
useradd -m -s /bin/bash runner
usermod -aG docker runner

su - runner -c "forgejo-runner register --no-interactive \
  --instance https://forge.filoxenio.org \
  --token '<PASTE_TOKEN_HERE>' \
  --name prantas-runner \
  --labels 'docker:docker://node:22-bookworm'"

su - runner -c "forgejo-runner generate-config > /home/runner/config.yml"
```

The label's image is `node:22-bookworm` rather than something smaller on
purpose: forgejo-runner executes JavaScript actions by running `node` **inside
the job container**, so any job that omits `container:` and uses an action like
`actions/checkout` needs node present. Our two workflows override this with
`container: mcr.microsoft.com/dotnet/sdk:10.0` and avoid JS actions entirely
(see the hand-rolled Checkout steps), but a node-based default keeps future
workflows from breaking mysteriously.

#### 4e. Service

```bash
cat > /etc/systemd/system/forgejo-runner.service <<'EOF'
[Unit]
Description=Forgejo Runner
After=docker.service network-online.target
Requires=docker.service

[Service]
Type=simple
User=runner
WorkingDirectory=/home/runner
ExecStart=/usr/local/bin/forgejo-runner daemon --config /home/runner/config.yml
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now forgejo-runner
systemctl status forgejo-runner --no-pager
```

The runner should now show as idle on the runners page.

### 5. Protect `release`

Repo → Settings → Branches → Branch Protection → new rule for `release`:

- Block direct pushes (whitelist nobody)
- Enable "Require status checks" and select the `build` check
- Block merge on outdated branch

Leave **required approvals at 0** unless someone besides you has repo access —
Forgejo will not let you approve your own PR, so a nonzero value locks you out
of your own release branch.

The `build` status check only appears in the dropdown after the CI workflow has
run at least once. Open a throwaway PR to `release` first, then set the rule.

## Rollback

Releases are kept on the container; the last five are retained.

```bash
ssh deploy@<host>
ls -1dt /var/www/prantas/releases/*/     # newest first
ln -sfn /var/www/prantas/releases/<previous> /var/www/prantas/current.tmp
mv -T /var/www/prantas/current.tmp /var/www/prantas/current
```

No nginx reload required.
