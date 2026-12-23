// disc back API client. Settings (base URL, keys) live in localStorage so
// they survive remounts inside the side panel.

const LS_KEY = "disc.remote.settings";

export const defaultSettings = {
  baseUrl: "http://localhost:3021",
  apiKey: "",
  adminToken: "",
};

export function loadSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") };
  } catch {
    return { ...defaultSettings };
  }
}

export function saveSettings(s) {
  localStorage.setItem(LS_KEY, JSON.stringify(s));
}

function makeCall(settings) {
  return async function call(path, init = {}) {
    const headers = { ...(init.headers || {}) };
    if (settings.apiKey) headers["X-API-Key"] = settings.apiKey;
    if (settings.adminToken) headers["X-Admin-Token"] = settings.adminToken;
    const r = await fetch(settings.baseUrl.replace(/\/$/, "") + path, {
      ...init,
      headers,
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) {
      const msg =
        body && (body.message || body.error) ? body.message || body.error : "HTTP " + r.status;
      throw new Error(msg);
    }
    return body;
  };
}

export function makeApi(settings) {
  const call = makeCall(settings);
  return {
    listDiscs: () => call("/discs").then((b) => b.discs || []),
    listFiles: (qs) => call("/files" + (qs ? "?" + qs : "")).then((b) => b),
    uploadFile: (file, { discId, visibility, path }) => {
      const fd = new FormData();
      fd.append("file", file, file.name);
      if (discId) fd.append("discId", String(discId));
      if (visibility) fd.append("visibility", visibility);
      if (path) fd.append("path", path);
      return call("/files", { method: "POST", body: fd });
    },
    uploadByUrl: (url, { discId, visibility, path }) =>
      call("/files/by-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, discId, visibility, path }),
      }),
    deleteFile: (publicId) => call("/files/" + publicId, { method: "DELETE" }),
    moveFile: (publicId, discId) =>
      call("/files/" + publicId + "/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discId }),
      }),
    replicateFile: (publicId, discId) =>
      call("/files/" + publicId + "/replicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discId }),
      }),
  };
}

// Turn a drop event's DataTransfer into upload items. Files come straight
// from the OS; links/images dragged from a page arrive as text flavors.
export function itemsFromDataTransfer(dt) {
  const out = [];
  if (dt.files && dt.files.length) {
    for (const f of dt.files) {
      out.push({ kind: "file", file: f, name: f.name, size: f.size, mime: f.type });
    }
    return out;
  }
  const uri = dt.getData("text/uri-list") || dt.getData("text/plain");
  if (/^https?:\/\//i.test(uri.trim())) {
    out.push({ kind: "url", url: uri.trim(), name: "", size: null, mime: "" });
    return out;
  }
  const html = dt.getData("text/html");
  if (html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const img = doc.querySelector("img[src]");
    const href = img ? img.getAttribute("src") : (doc.querySelector("a[href]") || {}).href;
    if (/^https?:\/\//i.test(href || "")) {
      out.push({ kind: "url", url: href, name: "", size: null, mime: "" });
    }
  }
  return out;
}

export function fmtSize(n) {
  if (n == null) return "";
  if (n < 1024) return n + " B";
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let v = n;
  let i = -1;
  do {
    v /= 1024;
    i++;
  } while (v >= 1024 && i < units.length - 1);
  return v.toFixed(v >= 10 ? 0 : 1) + " " + units[i];
}
