# Cloudflare Tunnel for Gateway Wake Server

## Prerequisites

### Domain Requirements

Cloudflare requires a **root domain** (2 segments: `name.tld`), NOT a subdomain:

| ❌ Will be rejected | ✅ Accepted |
|---------------------|-------------|
| `www.example.com` | `example.com` |
| `lin0shan.qd.je` (3 segments) | `qd.je` |
| `mail.abc.xyz` | `abc.xyz` |

If you only have a third-level domain (e.g., from a free subdomain service like `qd.je`), you cannot host it on Cloudflare. Buy a proper root domain instead (`.top`, `.xyz`, `.cn`, `.tech` are cheap options from Alibaba Cloud / Tencent Cloud / Namecheap).

### Adding Domain to Cloudflare

1. Go to https://dash.cloudflare.com → **Add a domain**
2. Enter the root domain (e.g., `lin0shan.tech`)
3. Select **Free** plan
4. Cloudflare scans existing DNS records, then gives you **two nameservers**:
   - e.g., `adam.ns.cloudflare.com`
   - e.g., `elisa.ns.cloudflare.com`
5. Go to your domain registrar (the site where you bought the domain):
   - Find "DNS settings" or "Nameserver settings"
   - Replace existing NS records with Cloudflare's two servers
   - Save and wait (minutes to 48 hours for propagation)
6. Cloudflare dashboard shows **Status: Active** when done

> ⚠️ **#1 困惑点：NS 记录不是填在 Cloudflare 里的！** Cloudflare 给你 NS 地址后，你必须去**买域名的网站**（域名注册商）修改，不是在 Cloudflare 页面本身操作。Cloudflare 页面只是"等待检测"——它每隔一段时间检查你的域名 NS 是否已指向 Cloudflare，检测到就自动变 Active。

### 各注册商修改 NS 入口速查

| 注册商 | 操作路径 |
|:---|------|
| 阿里云(万网) | 控制台 → 域名 → 管理 → DNS修改 → 自定义DNS |
| 腾讯云(DNSPod) | 控制台 → 域名管理 → 更多 → DNS修改 → 自定义 |
| 华为云 | 域名管理 → 修改DNS服务器 |
| Namecheap | Domain List → Manage → Nameservers → Custom DNS |
| GoDaddy | Domain Settings → Manage DNS → Nameservers → Change |
| 西部数码 | 域名管理 → 修改DNS |
| 新网 | 域名管理 → 修改域名DNS |
| Porkbun | Domain → Details → Name Servers → Change |

操作：删掉原有 NS → 填入 Cloudflare 给的 2 个地址 → 保存。生效时间几分钟到 48 小时不等。

## Installing cloudflared on Windows

### Option A: winget (if available)
```powershell
winget install cloudflare.cloudflared
```

### Option B: Manual download
```powershell
# Download latest release
Invoke-WebRequest -Uri https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe -OutFile cloudflared.exe

# Move to a permanent location
mkdir C:\Tools\cloudflared -Force
Move-Item cloudflared.exe C:\Tools\cloudflared\
```

## Tunnel Setup

### 1. Authenticate
```bash
cloudflared tunnel login
# Opens browser → authorize with your Cloudflare account
# Downloads cert.pem to ~/.cloudflared/
```

### 2. Create the tunnel
```bash
cloudflared tunnel create hermes-wake
# Output:
# Created tunnel hermes-wake with id <UUID>
# Credentials written to ~/.cloudflared/<UUID>.json
```

### 3. Configure the tunnel

Create `~/.cloudflared/config.yml`:
```yaml
tunnel: <tunnel-id-from-step-2>
credentials-file: C:\Users\<user>\.cloudflared\<tunnel-id>.json

ingress:
  - hostname: wake.<your-domain>.com
    service: http://localhost:9876
  - service: http_status:404
```

Replace `<tunnel-id>` with the UUID from step 2, and `<your-domain>` with your root domain.

### 4. Route DNS
```bash
cloudflared tunnel route dns hermes-wake wake.<your-domain>.com
```

This creates a CNAME record `wake.<your-domain>.com → <tunnel-id>.cfargotunnel.com` in Cloudflare DNS.

### 5. Run as Windows service (24/7, auto-start)
```bash
cloudflared service install
# Starts immediately and on every boot
```

### 6. Verify
```bash
curl https://wake.<your-domain>.com/health
# Should return: {"ok": true, "time": "..."}
```

## Wake URLs After Setup

| Endpoint | URL |
|----------|-----|
| Wake up gateway | `https://wake.<your-domain>.com/wake` (POST) |
| Check status | `https://wake.<your-domain>.com/status` (GET) |
| Health check | `https://wake.<your-domain>.com/health` (GET) |

The wake URL is a **stable, permanent address** (unlike ngrok's random subdomains). You can bookmark it on your phone.

## Comparison: ngrok vs Cloudflare Tunnel

| Feature | ngrok Free | Cloudflare Tunnel |
|---------|------------|-------------------|
| Cost | Free | Free |
| Custom domain | ❌ (random subdomain) | ✅ (your own domain) |
| Stability in China | ❌ (unreliable) | ✅ (good) |
| URL persistence | ❌ (changes on restart) | ✅ (permanent) |
| Setup complexity | Simple | Requires domain + DNS config |
| Concurrent tunnels | 1 | Unlimited |

## Troubleshooting

### "Connection refused" after cloudflared service install
Check if the wake server is running:
```bash
curl http://localhost:9876/health
```
If not, start it:
```bash
schtasks /run /tn Hermes_Wake_Server
```

### "No such host" on wake URL
- Verify the CNAME record exists in Cloudflare DNS dashboard
- Wait up to 5 minutes for DNS propagation
- Run `cloudflared tunnel route dns hermes-wake wake.<domain>.com` again

### Tunnel status
```bash
cloudflared tunnel info hermes-wake
cloudflared tunnel list
```
