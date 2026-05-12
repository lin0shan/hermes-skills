---
name: gateway-auto-schedule
description: Use when setting up Hermes Gateway auto-start/stop schedule, health checks, and remote wake-up on Windows. Covers Scheduled Tasks (07:00-01:00 daily), health monitoring, and 24/7 wake HTTP server with ngrok/Cloudflare external access.
version: 1.1.0
author: Hermes Agent
license: MIT
platforms: [windows]
metadata:
  hermes:
    tags: [gateway, scheduled-tasks, windows, auto-start, wake-server, health-check, ngrok, cloudflare]
    related_skills: [hermes-agent]
---

# Gateway Auto Schedule (Windows)

## Overview

Configures Hermes Gateway to run on a fixed schedule on Windows:
- **Active hours**: 07:00–01:00 (gateway fully online, QQ messages processed immediately)
- **Sleep hours**: 01:00–07:00 (gateway stopped to save resources)
- **Health check**: every 10 minutes during active hours (auto-restart if dead)
- **Remote wake-up**: a 24/7 lightweight HTTP server accepts wake-up calls to temporarily start the gateway during sleep hours
- **External access**: ngrok or Cloudflare Tunnel exposes the wake endpoint

## ⚠️ MANDATORY: Deployment Context Verification (DO THIS FIRST)

**Before applying any part of this skill, verify the host machine's deployment context.** This skill's remote-wake architecture has a fundamental constraint:

| Capability | ✅ Desktop (always-on) | ❌ Laptop (sleep-capable) |
|:---|:---:|:---:|
| Remote wake via Cloudflare Tunnel | ✅ Works | ❌ **Broken** — tunnel dies when laptop sleeps |
| Remote wake via ngrok | ✅ Works | ❌ **Broken** — same reason |
| Wake-on-LAN (WOL) | ✅ Possible (fixed LAN) | ❌ **Broken** — no fixed router in mobile WiFi |
| Wake-on-Wireless (WoWLAN) | N/A | ❌ **Unreliable** — depends on router/AP support, rarely works |

**Ask the user explicitly before proceeding:**
1. Is this a desktop or a laptop?
2. If laptop: will the machine ever sleep/hibernate, or will it stay always-on with only the display off?
3. Is the network a fixed home/office LAN, or mobile WiFi?

**If the answer is laptop + sleep-capable:** This skill's remote-wake architecture does NOT work. The only viable approach is to keep the laptop always-on (power settings: never sleep, only turn off display). If the user insists on sleep, WOL/WoWLAN are the only options and require additional always-on hardware on the same LAN. Do not proceed with tunnel setup until this is resolved.

**If the answer is desktop or laptop-always-on:** Proceed with the steps below.

## When to Use

- You use QQ Bot (or any gateway platform) as primary interface
- You want the gateway to run on a fixed daily schedule
- You need to conserve resources during off-hours (gateway stopped, but host must stay ON)
- You need a way to remotely start the gateway during sleep hours
- **Prerequisite: the host machine stays powered on 24/7** (sleep/hibernate defeats the architecture)

## Architecture

```
Windows Scheduled Tasks (schtasks):
├── Hermes_Gateway         Main gateway process (triggered on-demand)
├── Hermes_Gateway_Start   Daily 07:00 → triggers gateway start
├── Hermes_Gateway_Stop    Daily 01:00 → stops gateway gracefully
├── Hermes_Gateway_Health  Every 10min 07:00-01:00 → checks + restarts
├── Hermes_Wake_Server     24/7 → pythonw.exe HTTP server on :9876
└── Hermes_Ngrok           24/7 → ngrok tunnel to :9876

Wake Server (localhost:9876):
  GET  /health  → {"ok": true}
  GET  /status  → {"gateway_running": true/false}
  POST /wake    → starts gateway via schtasks

External Access:
  https://<ngrok-subdomain>.ngrok-free.dev/wake  (ngrok free tier)
  https://wake.<your-domain>.com/wake             (Cloudflare Tunnel, recommended)
```

## Files Created

All scripts live in `~/.hermes/gateway-service/`:

| File | Purpose |
|------|---------|
| `Hermes_Gateway.cmd` | Gateway launch script (uses pythonw.exe, no console) |
| `wake_server.py` | 24/7 HTTP wake server (port 9876) |
| `health_check.py` | Gateway health check + auto-restart |
| `stop_gateway.py` | Graceful gateway stop |
| `ngrok.yml` | ngrok tunnel config |
| `setup_tasks.bat` | One-shot setup for all Scheduled Tasks |
| `run_health.bat` | Wrapper for health check (called by schtasks) |
| `run_wake.bat` | Wrapper for wake server (called by schtasks) |
| `run_ngrok.bat` | Wrapper for ngrok (called by schtasks) |

Template copies with `<user>` placeholders: `templates/gateway-launch.cmd`, `templates/run-wake.bat`, `templates/run-health.bat`, `templates/run-ngrok.bat`.

## Setup Steps

### Step 1: Create gateway launch script (pythonw.exe, no console)

File: `~/.hermes/gateway-service/Hermes_Gateway.cmd`
```batch
@echo off
cd /d C:\Users\<user>\AppData\Local\hermes\hermes-agent
set "HERMES_HOME=C:\Users\<user>\.hermes"
set "PYTHONIOENCODING=utf-8"
set "HERMES_GATEWAY_DETACHED=1"
C:\Users\<user>\AppData\Local\Programs\Python\Python311\pythonw.exe -m hermes_cli.main gateway run --replace
```

### Step 2: Create wake server

File: `~/.hermes/gateway-service/wake_server.py`
```python
"""24/7 lightweight wake-up server. Port 9876."""
import subprocess, json
from http.server import HTTPServer, BaseHTTPRequestHandler
from datetime import datetime

PORT = 9876

def gateway_running():
    try:
        result = subprocess.run(
            ["wmic", "process", "where", "commandline like '%gateway run%'", "get", "processid"],
            capture_output=True, text=True, timeout=10
        )
        for word in result.stdout.split():
            if word.isdigit():
                return True
        return False
    except Exception:
        return False

def start_gateway():
    try:
        subprocess.run(["schtasks", "/run", "/tn", "Hermes_Gateway"],
                       capture_output=True, text=True, timeout=15)
        return True, "started"
    except Exception as e:
        return False, str(e)

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _json(self, code, data):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode())
    def do_GET(self):
        if self.path == "/status":
            self._json(200, {"gateway_running": gateway_running(), "time": datetime.now().strftime("%H:%M:%S")})
        elif self.path == "/health":
            self._json(200, {"ok": True, "time": datetime.now().isoformat()})
        else:
            self._json(404, {"error": "not found"})
    def do_POST(self):
        if self.path == "/wake":
            was = gateway_running()
            ok, msg = start_gateway()
            self._json(200 if ok else 500, {"success": ok, "message": msg, "was_running": was})

if __name__ == "__main__":
    HTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
```

### Step 3: Create health check

File: `~/.hermes/gateway-service/health_check.py`
```python
"""Check gateway health every 10 min, restart if dead."""
import subprocess, sys
from datetime import datetime

LOG = r"C:\Users\<user>\.hermes\logs\health_check.log"

def log(msg):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}\n")

def gateway_running():
    try:
        r = subprocess.run(["wmic", "process", "where", "commandline like '%gateway run%'", "get", "processid"],
                          capture_output=True, text=True, timeout=10)
        return any(w.isdigit() for w in r.stdout.split())
    except Exception as e:
        log(f"ERROR: {e}")
        return False

if __name__ == "__main__":
    if gateway_running():
        log("OK")
    else:
        log("DEAD — restarting")
        subprocess.run(["schtasks", "/run", "/tn", "Hermes_Gateway"], timeout=15)
        log("restart triggered")
```

### Step 4: Create Scheduled Tasks

Use `schtasks` to create all tasks:

```batch
:: Start gateway daily at 07:00
schtasks /create /tn "Hermes_Gateway_Start" /tr "schtasks /run /tn Hermes_Gateway" /sc daily /st 07:00 /f

:: Stop gateway daily at 01:00
schtasks /create /tn "Hermes_Gateway_Stop" /tr "C:\Users\<user>\AppData\Local\Programs\Python\Python311\Scripts\hermes gateway stop" /sc daily /st 01:00 /f

:: Health check every 10 min from 07:00 to 01:00 (18h duration)
schtasks /create /tn "Hermes_Gateway_Health" /tr "C:\Users\<user>\.hermes\gateway-service\run_health.bat" /sc daily /st 07:00 /ri 10 /du 18:00 /f

:: Wake server auto-start on boot
schtasks /create /tn "Hermes_Wake_Server" /tr "C:\Users\<user>\.hermes\gateway-service\run_wake.bat" /sc onstart /f

:: ngrok tunnel auto-start on boot
schtasks /create /tn "Hermes_Ngrok" /tr "C:\Users\<user>\.hermes\gateway-service\run_ngrok.bat" /sc onstart /f
```

### Step 5: Set up external access

**Option A: ngrok (free tier, simple)**

```yaml
# ~/.hermes/gateway-service/ngrok.yml
version: "3"
agent:
    authtoken: <your-ngrok-token>
tunnels:
  hermes-wake:
    addr: 9876
    proto: http
```

Start: `ngrok start --config ngrok.yml hermes-wake`

Get URL: `curl -s http://localhost:4040/api/tunnels | jq -r '.tunnels[0].public_url'`

ngrok free tier limitations:
- Random subdomain (changes on restart)
- Browser warning interstitial page
- 1 online ngrok agent, 1 tunnel max
- Unstable in mainland China

**Option B: Cloudflare Tunnel (free, stable, recommended for China)**

Requirements: Cloudflare account + a **root domain** managed by Cloudflare (e.g., `example.com`, NOT `sub.example.com` or `a.b.example.com`).

Full step-by-step guide: see `references/cloudflare-tunnel-setup.md` (load with `skill_view('gateway-auto-schedule', file_path='references/cloudflare-tunnel-setup.md')`).

Quick install:
```bash
# Install cloudflared
winget install cloudflare.cloudflared

# Authenticate (opens browser)
cloudflared tunnel login

# Create + configure tunnel
cloudflared tunnel create hermes-wake
cloudflared tunnel route dns hermes-wake wake.<your-domain>.com
cloudflared service install
```

After setup, the wake URL is: `https://wake.<your-domain>.com/wake`

## Usage

### Wake up the gateway (from phone, another device, etc.)

```bash
curl -X POST https://<your-url>/wake
# Response: {"success": true, "message": "started", "was_running": false}
```

### Check gateway status remotely

```bash
curl https://<your-url>/status
# Response: {"gateway_running": true, "time": "03:15:42"}
```

### Manual control

```bash
hermes gateway start    # Start immediately
hermes gateway stop     # Stop immediately
hermes gateway status   # Check status

# Trigger Scheduled Tasks manually
schtasks /run /tn Hermes_Gateway_Start
schtasks /run /tn Hermes_Gateway_Stop
schtasks /run /tn Hermes_Gateway_Health
```

### View health check logs

```bash
tail -f ~/.hermes/logs/health_check.log
```

## Common Pitfalls

1. **Gateway dies when CMD window closed** — Always use `pythonw.exe` in the launch script, not `python.exe`. The Scheduled Task script at `Hermes_Gateway.cmd` must use `pythonw.exe`.

2. **taskkill /f /im pythonw.exe kills ALL pythonw processes** — This kills both gateway and wake server. Never run this command. Use `hermes gateway stop` instead.

3. **ngrok free tier unstable in China** — The ngrok edge server IP resolves to a Chinese IP (221.228.x.x) that may have connectivity issues. Use Cloudflare Tunnel instead for reliability.

4. **Scheduled Task /et (end time) format** — On Windows 10, `/et 01:00` fails if 01:00 is already in the past. Use `/ri <minutes> /du <hh:mm>` for duration-based repetition instead.

5. **schtasks /tr quoting issues via cmd //c** — Paths with spaces in `/tr` arguments often fail when called through `cmd //c` from bash. Workaround: use a wrapper `.bat` file as the `/tr` target.

6. **Wake server detects gateway incorrectly** — Use `wmic process where "commandline like '%gateway run%'"` for process detection. `schtasks /query` only checks task scheduler state, not actual process liveness.

7. **ngrok msix (Windows Store) version vs Scheduled Task** — The Store version of ngrok may fail to launch from a Scheduled Task. Download the standalone `.exe` from ngrok.com/download instead.

0. **⚠️ 致命逻辑陷阱：不能在要休眠的设备上部署唤醒服务** — 休眠后CPU停→所有进程死→网络断。wake server 如果跑在要休眠的机器上，休眠后它自己也死了，外部请求根本到不了。唤醒方案必须依赖外部常开设备（另一台机器、路由器等）。出方案前先推演：休眠后哪些组件还活着？只有活着的组件才能参与唤醒链。\n\n8. **Cloudflare requires root domains only** — Cloudflare rejects subdomains like `lin0shan.qd.je` (3 segments) or `www.example.com` (3 segments) with "Please ensure you are providing the root domain." You need a 2-segment domain (`name.tld`) like `mysite.tech`. If your domain has more than two dot-separated parts (e.g., `x.y.z.com`), it's a subdomain and you don't control the nameservers — buy a proper root domain first.

9. **`schtasks` from Git Bash/MSYS mangles path-looking arguments** — When running `schtasks /create` from a Git Bash (MSYS) shell, arguments like `/create`, `/run`, `/tn` get interpreted as Unix paths and converted (e.g., `/create` → `D:/Git/create`). The fix: prefix every schtasks command with `MSYS_NO_PATHCONV=1`:
   ```bash
   MSYS_NO_PATHCONV=1 schtasks /create /tn "TaskName" /tr "C:\path\to\script.bat" /sc onstart /f
   ```
   This applies to ALL schtasks operations from Git Bash: create, delete, run, query, change. Every single one needs the prefix.

10. **cloudflared download is slow from China** — Both `winget install cloudflare.cloudflared` and direct `curl` from GitHub releases are extremely slow (~100 KB/s for a 62 MB binary, ~10+ minutes). Workaround: use a background terminal call with `notify_on_complete=true` and a generous timeout (900s):
    ```bash
    # Use terminal(background=true, notify_on_complete=true, timeout=900)
    curl -L -o "$HOME/cloudflared.exe" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    ```
    After download completes, move `$HOME/cloudflared.exe` to a permanent location and add to PATH. The background approach lets you do other setup (scripts, scheduled tasks) while waiting.

11. **🚨 Laptop sleep/hibernate defeats the entire remote-wake architecture** — This is the most critical pitfall. When a laptop sleeps or hibernates, ALL processes stop (including wake_server.py, cloudflared, and ngrok). The external tunnel dies. No request can reach the machine. Wake-on-LAN (WOL) requires a fixed Ethernet connection and a router that forwards magic packets — useless on mobile WiFi. Wake-on-Wireless (WoWLAN) is unreliable and rarely works across different access points. **The only viable option for laptops is to disable sleep entirely** (power settings: never sleep, only turn off display). If the user refuses, do NOT proceed — the architecture is fundamentally broken. Ask the Mandatory Deployment Context Verification questions in the pre-check section before any setup.

12. **WiFi adapter WoWLAN ≠ reliable remote wake** — Even though `Get-NetAdapterPowerManagement` may show `WakeOnMagicPacket: Enabled` on a WiFi adapter, this only works within the same access point and depends on the router forwarding WoWLAN frames. In practice, this is unreliable for internet-to-laptop wake. Do not promise WoWLAN as a solution.

## Verification Checklist

- [ ] `hermes gateway status` shows "Gateway process running"
- [ ] `curl http://localhost:9876/health` returns `{"ok": true}`
- [ ] `curl http://localhost:9876/status` shows `"gateway_running": true`
- [ ] All 5 Scheduled Tasks visible in `schtasks /query`
- [ ] `Hermes_Gateway_Start` next run time is tomorrow 07:00
- [ ] `Hermes_Gateway_Stop` next run time is tomorrow 01:00
- [ ] `Hermes_Gateway_Health` next run time is within next 10 min
- [ ] `Hermes_Wake_Server` runs on system startup
- [ ] External wake URL is accessible from another device
- [ ] `POST /wake` successfully starts gateway when stopped
- [ ] `~/.hermes/logs/health_check.log` has recent entries

## One-Shot: Quick Rebuild

To rebuild everything from scratch:

```batch
:: Stop everything
hermes gateway stop
cmd /c "taskkill /f /im pythonw.exe"

:: Delete old tasks
schtasks /delete /tn Hermes_Gateway_Start /f
schtasks /delete /tn Hermes_Gateway_Stop /f
schtasks /delete /tn Hermes_Gateway_Health /f
schtasks /delete /tn Hermes_Wake_Server /f
schtasks /delete /tn Hermes_Ngrok /f

:: Re-create all (run setup_tasks.bat)
C:\Users\<user>\.hermes\gateway-service\setup_tasks.bat

:: Start services
schtasks /run /tn Hermes_Wake_Server
hermes gateway start
schtasks /run /tn Hermes_Ngrok
```
