(function (global) {
  const STORAGE_KEY = "shiyanliu-integration-v1";

  const defaults = {
    deeptutor: {
      enabled: true,
      httpBase: "http://127.0.0.1:8001",
      wsBase: "ws://127.0.0.1:8001",
      timeoutMs: 2500
    },
    bridge: {
      enabled: true,
      base: "http://127.0.0.1:8766",
      timeoutMs: 3500
    },
    tutor: {
      defaultMode: "diagnose",
      maxLocalResults: 8
    }
  };

  function normalizeConfig(input) {
    const raw = input && typeof input === "object" ? input : {};
    return {
      deeptutor: {
        enabled: raw.deeptutor && typeof raw.deeptutor.enabled === "boolean" ? raw.deeptutor.enabled : defaults.deeptutor.enabled,
        httpBase: String((raw.deeptutor && raw.deeptutor.httpBase) || defaults.deeptutor.httpBase).replace(/\/+$/, ""),
        wsBase: String((raw.deeptutor && raw.deeptutor.wsBase) || defaults.deeptutor.wsBase).replace(/\/+$/, ""),
        timeoutMs: Number((raw.deeptutor && raw.deeptutor.timeoutMs) || defaults.deeptutor.timeoutMs)
      },
      bridge: {
        enabled: raw.bridge && typeof raw.bridge.enabled === "boolean" ? raw.bridge.enabled : defaults.bridge.enabled,
        base: String((raw.bridge && raw.bridge.base) || defaults.bridge.base).replace(/\/+$/, ""),
        timeoutMs: Number((raw.bridge && raw.bridge.timeoutMs) || defaults.bridge.timeoutMs)
      },
      tutor: {
        defaultMode: String((raw.tutor && raw.tutor.defaultMode) || defaults.tutor.defaultMode),
        maxLocalResults: Number((raw.tutor && raw.tutor.maxLocalResults) || defaults.tutor.maxLocalResults)
      }
    };
  }

  function load() {
    try {
      return normalizeConfig(JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"));
    } catch (error) {
      return normalizeConfig({});
    }
  }

  function save(config) {
    const next = normalizeConfig(config);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  function reset() {
    localStorage.removeItem(STORAGE_KEY);
    return normalizeConfig({});
  }

  global.HRWF_INTEGRATION = { defaults, normalizeConfig, load, save, reset };
})(window);
