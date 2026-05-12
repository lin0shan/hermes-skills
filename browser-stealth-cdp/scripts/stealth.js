/**
 * Hermes CDP Stealth Script
 * Injected via Page.addScriptToEvaluateOnNewDocument before any page script runs.
 * Hides common headless/automation fingerprints from JavaScript detection.
 */
(() => {
  if (window.__hermesStealthInstalled) return;
  window.__hermesStealthInstalled = true;

  // ── 1. Navigator overrides ──────────────────────────────────────────

  // Kill the #1 headless giveaway
  Object.defineProperty(Navigator.prototype, 'webdriver', {
    get: () => false,
    configurable: true,
    enumerable: true,
  });

  // Fake plugins — headless Chrome has none, real Chrome has 5+ PDF/Chrome plugins
  Object.defineProperty(Navigator.prototype, 'plugins', {
    get: () => {
      const arr = [1, 2, 3, 4, 5];
      arr.item = (i) => arr[i] || null;
      arr.namedItem = () => null;
      arr.refresh = () => {};
      Object.setPrototypeOf(arr, PluginArray.prototype);
      return arr;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(Navigator.prototype, 'mimeTypes', {
    get: () => {
      const arr = [1, 2, 3, 4];
      arr.item = (i) => arr[i] || null;
      arr.namedItem = () => null;
      Object.setPrototypeOf(arr, MimeTypeArray.prototype);
      return arr;
    },
    configurable: true,
    enumerable: true,
  });

  // Languages
  Object.defineProperty(Navigator.prototype, 'languages', {
    get: () => ['zh-CN', 'zh', 'en-US', 'en'],
    configurable: true,
    enumerable: true,
  });

  // Platform
  Object.defineProperty(Navigator.prototype, 'platform', {
    get: () => 'Win32',
    configurable: true,
    enumerable: true,
  });

  // Hardware concurrency (real machines usually have 4-16 cores)
  Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', {
    get: () => 8,
    configurable: true,
    enumerable: true,
  });

  // Device memory
  Object.defineProperty(Navigator.prototype, 'deviceMemory', {
    get: () => 8,
    configurable: true,
    enumerable: true,
  });

  // Max touch points
  Object.defineProperty(Navigator.prototype, 'maxTouchPoints', {
    get: () => 0,
    configurable: true,
    enumerable: true,
  });

  // Vendor
  Object.defineProperty(Navigator.prototype, 'vendor', {
    get: () => 'Google Inc.',
    configurable: true,
    enumerable: true,
  });

  // Product sub
  try {
    Object.defineProperty(Navigator.prototype, 'productSub', {
      get: () => '20030107',
      configurable: true,
      enumerable: true,
    });
  } catch (e) { /* not always configurable */ }

  // ── 2. window.chrome — must exist in real Chrome ─────────────────────

  window.chrome = {
    runtime: {},
    loadTimes: () => {},
    csi: () => {},
    app: {},
  };

  // ── 3. Permissions ──────────────────────────────────────────────────

  const originalQuery = window.navigator.permissions.query;
  window.navigator.permissions.query = (parameters) => {
    if (parameters.name === 'notifications') {
      return Promise.resolve({
        state: Notification.permission,
        onchange: null,
      });
    }
    return originalQuery(parameters);
  };

  // ── 4. Notification permission ──────────────────────────────────────

  try {
    Object.defineProperty(Notification, 'permission', {
      get: () => 'default',
      configurable: true,
      enumerable: true,
    });
  } catch (e) { /* ignore */ }

  // ── 5. Screen properties ────────────────────────────────────────────

  try {
    Object.defineProperty(Screen.prototype, 'availWidth', {
      get: () => 1920,
      configurable: true,
      enumerable: true,
    });
    Object.defineProperty(Screen.prototype, 'availHeight', {
      get: () => 1080,
      configurable: true,
      enumerable: true,
    });
    Object.defineProperty(Screen.prototype, 'colorDepth', {
      get: () => 24,
      configurable: true,
      enumerable: true,
    });
    Object.defineProperty(Screen.prototype, 'pixelDepth', {
      get: () => 24,
      configurable: true,
      enumerable: true,
    });
  } catch (e) { /* ignore */ }

  // ── 6. WebGL vendor/renderer — headless often exposes "Google SwiftShader" ──

  const getParameterProxyHandler = {
    apply(target, ctx, args) {
      const param = args[0];
      // UNMASKED_VENDOR_WEBGL
      if (param === 37445) return 'Google Inc. (Intel)';
      // UNMASKED_RENDERER_WEBGL
      if (param === 37446) return 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)';
      return Reflect.apply(target, ctx, args);
    },
  };

  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    const context = originalGetContext.apply(this, args);
    if (args[0] === 'webgl' || args[0] === 'webgl2') {
      try {
        if (context && context.getParameter) {
          context.getParameter = new Proxy(context.getParameter, getParameterProxyHandler);
        }
      } catch (e) { /* ignore */ }
    }
    return context;
  };

  // ── 7. Canvas fingerprint randomization ─────────────────────────────

  const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
  const originalToBlob = HTMLCanvasElement.prototype.toBlob;
  const originalGetImageData = CanvasRenderingContext2D.prototype.getImageData;

  // Very subtle noise — tiny per-pixel perturbation that survives common
  // anti-fingerprinting checks (which detect totally blanked canvases).
  const addNoise = (ctx, width, height) => {
    const imageData = originalGetImageData.call(ctx, 0, 0, width, height);
    const data = imageData.data;
    // Only touch ~2% of pixels with ±1 jitter in lowest bit
    for (let i = 0; i < data.length; i += 4) {
      if (Math.random() < 0.02) {
        data[i]     ^= 1;  // R
        data[i + 1] ^= 1;  // G
        data[i + 2] ^= 1;  // B
      }
    }
    return imageData;
  };

  HTMLCanvasElement.prototype.toDataURL = function (...args) {
    try {
      const ctx = this.getContext('2d');
      if (ctx) {
        const imgData = addNoise(ctx, this.width, this.height);
        // Put modified data back, call original
        ctx.putImageData(imgData, 0, 0);
      }
    } catch (e) { /* best-effort */ }
    return originalToDataURL.apply(this, args);
  };

  HTMLCanvasElement.prototype.toBlob = function (...args) {
    try {
      const ctx = this.getContext('2d');
      if (ctx) {
        const imgData = addNoise(ctx, this.width, this.height);
        ctx.putImageData(imgData, 0, 0);
      }
    } catch (e) { /* best-effort */ }
    return originalToBlob.apply(this, args);
  };

  // ── 8. Extra headless-specific detection bypasses ────────────────────

  // Some sites check if outerWidth/outerHeight === 0
  try {
    Object.defineProperty(window, 'outerWidth', {
      get: () => window.innerWidth,
      configurable: true,
      enumerable: true,
    });
    Object.defineProperty(window, 'outerHeight', {
      get: () => window.innerHeight,
      configurable: true,
      enumerable: true,
    });
  } catch (e) { /* ignore */ }

  // Kill "__nightmare" and similar automation markers
  delete window.__nightmare;
  delete window.__webdriver_evaluate;
  delete window.__webdriver_script_func;
  delete window.__webdriver_script_fn;
  delete window.__webdriver_script_function;
  delete window.__webdriver_unwrapped;
  delete window.__fxdriver_evaluate;
  delete window.__driver_evaluate;
  delete window.__selenium_evaluate;
  delete window.__selenium_unwrapped;
  delete window.__webdriverFunc;
  delete window.__webdriver_script;
  delete window.__$webdriverAsyncExecutor;
  delete window.__lastWatirAlert;
  delete window.__lastWatirConfirm;
  delete window.__lastWatirPrompt;

  // ── 9. Override the "AutomationControlled" blink feature (belt-and-suspenders) ──

  // If the --disable-blink-features=AutomationControlled flag wasn't passed,
  // Chrome sets navigator.webdriver=true and adds other markers.
  // This script handles the JS side; the flag handles the C++ side.

  // ── 10. connection.rtt / downlink for network info ───────────────────

  try {
    Object.defineProperty(Navigator.prototype, 'connection', {
      get: () => ({
        effectiveType: '4g',
        rtt: 50,
        downlink: 10,
        saveData: false,
        onchange: null,
      }),
      configurable: true,
      enumerable: true,
    });
  } catch (e) { /* ignore */ }

  // ── 11. Battery API — some fingerprinters use this ───────────────────

  try {
    if (navigator.getBattery) {
      const origGetBattery = navigator.getBattery.bind(navigator);
      navigator.getBattery = () => origGetBattery().then((battery) => {
        Object.defineProperty(battery, 'charging', {
          get: () => true,
          configurable: true,
        });
        Object.defineProperty(battery, 'level', {
          get: () => 1,
          configurable: true,
        });
        return battery;
      });
    }
  } catch (e) { /* ignore */ }

  // ── 12. Media devices — some headless setups return empty ────────────

  try {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      const origEnumerate = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
      navigator.mediaDevices.enumerateDevices = () =>
        origEnumerate().then((devices) => {
          if (devices.length === 0) {
            return [
              { deviceId: 'default', kind: 'audioinput', label: '', groupId: 'default' },
              { deviceId: 'default', kind: 'audiooutput', label: '', groupId: 'default' },
            ];
          }
          return devices;
        });
    }
  } catch (e) { /* ignore */ }

  console.debug('[Hermes] CDP stealth injected');
})();
