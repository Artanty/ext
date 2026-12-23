// disc remote — drop files/links, pick a provider, upload; browse per-disc.
// classic-transform + shared-lane style: named imports from the shared CJS
// react bundle are unreliable in the ext host — destructure the default
import React from "react";
const { useCallback, useEffect, useMemo, useState } = React;
import {
  fmtSize,
  itemsFromDataTransfer,
  loadSettings,
  makeApi,
  saveSettings,
} from "./api.js";

const ICONS = {
  image: "🖼", video: "🎬", audio: "🎵", pdf: "📄", text: "📝", archive: "🗜", other: "📦",
};

function iconFor(mime = "", name = "") {
  const m = mime.toLowerCase();
  if (m.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(name)) return ICONS.image;
  if (m.startsWith("video/") || /\.(mp4|mkv|webm|mov|avi)$/i.test(name)) return ICONS.video;
  if (m.startsWith("audio/") || /\.(mp3|flac|ogg|wav)$/i.test(name)) return ICONS.audio;
  if (m === "application/pdf" || /\.pdf$/i.test(name)) return ICONS.pdf;
  if (m.startsWith("text/") || /\.(txt|md|csv|json)$/i.test(name)) return ICONS.text;
  if (/zip|tar|rar|7z/.test(m) || /\.(zip|tar|rar|7z)$/i.test(name)) return ICONS.archive;
  return ICONS.other;
}

function nameFromUrl(url) {
  try {
    const p = new URL(url).pathname.split("/").filter(Boolean).pop();
    return decodeURIComponent(p || new URL(url).hostname);
  } catch {
    return url;
  }
}

function mimeFromUrl(url) {
  const ext = (nameFromUrl(url).split(".").pop() || "").toLowerCase();
  const map = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
    webp: "image/webp", svg: "image/svg+xml", mp4: "video/mp4", webm: "video/webm",
    mov: "video/quicktime", mp3: "audio/mpeg", pdf: "application/pdf",
    txt: "text/plain", json: "application/json", zip: "application/zip",
  };
  return map[ext] || "";
}

// --- settings --------------------------------------------------------------

function Settings({ settings, onChange }) {
  const set = (k) => (e) => {
    const next = { ...settings, [k]: e.target.value };
    saveSettings(next);
    onChange(next);
  };
  return (
    <div className="settings">
      <label>
        API base URL
        <input value={settings.baseUrl} onChange={set("baseUrl")} placeholder="http://localhost:3021" />
      </label>
      <label>
        API key
        <input value={settings.apiKey} onChange={set("apiKey")} placeholder="X-API-Key" type="password" />
      </label>
      <label>
        Admin token (optional — move/replicate)
        <input value={settings.adminToken} onChange={set("adminToken")} placeholder="X-Admin-Token" type="password" />
      </label>
      <p className="hint">Stored in this browser's localStorage only.</p>
    </div>
  );
}

// --- drop + decision -------------------------------------------------------

function ItemCard({ item, discs, onChange, onRemove }) {
  const status = item.status || "ready"; // ready|uploading|done|error
  const upd = (patch) => onChange({ ...item, ...patch });
  return (
    <div className={"card st-" + status}>
      <div className="card-head">
        <span className="icon">{iconFor(item.mime, item.name)}</span>
        <input
          className="name"
          value={item.name}
          placeholder="filename"
          onChange={(e) => upd({ name: e.target.value })}
          disabled={status === "uploading"}
        />
        <button className="ghost" onClick={onRemove} disabled={status === "uploading"} title="Remove">✕</button>
      </div>
      <div className="card-meta">
        {item.kind === "url" ? (
          <span className="url" title={item.url}>{item.url}</span>
        ) : (
          <span>{fmtSize(item.size)}</span>
        )}
      </div>
      <div className="card-row">
        <label>
          to
          <select value={item.discId || ""} onChange={(e) => upd({ discId: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Auto (router)</option>
            {discs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name || d.discType + " #" + d.id}
              </option>
            ))}
          </select>
        </label>
        <label>
          visibility
          <select value={item.visibility || "private"} onChange={(e) => upd({ visibility: e.target.value })}>
            <option value="private">private</option>
            <option value="public">public</option>
          </select>
        </label>
        <label>
          path
          <input value={item.path || ""} placeholder="/" onChange={(e) => upd({ path: e.target.value })} />
        </label>
      </div>
      {status === "done" && item.result && (
        <div className="card-result">
          ✓ stored on {(item.result.disc && (item.result.disc.name || "#" + item.result.discId)) || ("disc #" + item.result.discId)} ·{" "}
          <a href={item.result.downloadUrl} target="_blank" rel="noreferrer">download</a>
        </div>
      )}
      {status === "error" && <div className="card-error">{item.error}</div>}
    </div>
  );
}

function DropPane({ settings }) {
  const [items, setItems] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const api = useMemo(() => makeApi(settings), [settings]);
  const [discs, setDiscs] = useState([]);
  const [discsError, setDiscsError] = useState("");

  useEffect(() => {
    api.listDiscs().then((d) => { setDiscs(d); setDiscsError(""); })
      .catch((e) => setDiscsError(String(e.message || e)));
  }, [api]);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    const got = itemsFromDataTransfer(e.dataTransfer).map((it) => ({
      ...it,
      name: it.name || nameFromUrl(it.url),
      mime: it.mime || (it.kind === "url" ? mimeFromUrl(it.url) : ""),
      discId: null,
      visibility: "private",
      path: "",
      status: "ready",
    }));
    setItems((prev) => [...prev, ...got]);
  }, []);

  const update = (i) => (patch) => setItems((p) => p.map((it, j) => (j === i ? patch : it)));

  async function uploadAll() {
    setBusy(true);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.status !== "ready") continue;
      update(i)({ ...it, status: "uploading" });
      try {
        const opts = { discId: it.discId, visibility: it.visibility, path: it.path };
        const body = it.kind === "file"
          ? await api.uploadFile(new File([it.file], it.name, { type: it.mime || it.file.type }), opts)
          : await api.uploadByUrl(it.url, opts);
        const disc = discs.find((d) => d.id === body.file.discId);
        update(i)({ ...it, status: "done", result: { ...body.file, disc } });
      } catch (err) {
        update(i)({ ...it, status: "error", error: String(err.message || err) });
      }
    }
    setBusy(false);
  }

  const ready = items.filter((i) => i.status === "ready").length;

  return (
    <div
      className={"dropzone" + (dragging ? " drag" : "")}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      {items.length === 0 && (
        <div className="dz-empty">
          <div className="dz-big">⬇</div>
          <p>Drop files, links, images, videos here</p>
          {discsError && <p className="card-error">discs: {discsError}</p>}
          {!discsError && discs.length > 0 && (
            <p className="hint">
              {discs.length} disc{discs.length > 1 ? "s" : ""} online ·{" "}
              {discs.map((d) => (d.name || d.discType + "#" + d.id) + " (" + fmtSize((d.quota && d.quota.freeBytes) || 0) + " free)").join(", ")}
            </p>
          )}
        </div>
      )}
      {items.map((it, i) => (
        <ItemCard key={i} item={it} discs={discs} onChange={update(i)} onRemove={() => setItems((p) => p.filter((_, j) => j !== i))} />
      ))}
      {ready > 0 && (
        <button className="primary" onClick={uploadAll} disabled={busy}>
          {busy ? "Uploading…" : "Upload " + ready + " item" + (ready > 1 ? "s" : "")}
        </button>
      )}
    </div>
  );
}

// --- files browser ---------------------------------------------------------

function FileRow({ f, discs, api, onChanged, baseUrl }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [target, setTarget] = useState("");
  const act = async (label, fn) => {
    setErr(""); setBusy(label);
    try { await fn(); onChanged(); } catch (e) { setErr(String(e.message || e)); } finally { setBusy(""); }
  };
  const downloadHref = baseUrl.replace(/\/$/, "") + f.downloadUrl;
  return (
    <div className="frow">
      <span className="icon">{iconFor(f.mimeType, f.filename)}</span>
      <div className="fmain">
        <a className="fname" href={downloadHref} target="_blank" rel="noreferrer" title={f.path || ""}>{f.filename}</a>
        <span className="fmeta">{fmtSize(f.sizeBytes)} · {f.mimeType || "?"} · disc #{f.discId}{f.visibility === "public" ? " · public" : ""}</span>
        {err && <span className="card-error"> {err}</span>}
      </div>
      <div className="facts">
        <select value={target} onChange={(e) => setTarget(e.target.value)} title="target disc for move/replicate">
          <option value="">→ disc…</option>
          {discs.filter((d) => d.id !== f.discId).map((d) => (
            <option key={d.id} value={d.id}>{d.name || d.discType + " #" + d.id}</option>
          ))}
        </select>
        <button disabled={!target || busy} onClick={() => act("move", () => api.moveFile(f.publicId, Number(target)))}>Move</button>
        <button disabled={!target || busy} onClick={() => act("repl", () => api.replicateFile(f.publicId, Number(target)))}>Copy</button>
        <button disabled={busy} onClick={() => act("del", () => api.deleteFile(f.publicId))}>Delete</button>
      </div>
    </div>
  );
}

function FilesPane({ settings }) {
  const api = useMemo(() => makeApi(settings), [settings]);
  const [discs, setDiscs] = useState([]);
  const [discId, setDiscId] = useState("");
  const [files, setFiles] = useState(null);
  const [err, setErr] = useState("");
  const [offset, setOffset] = useState(0);
  const LIMIT = 50;

  useEffect(() => { api.listDiscs().then(setDiscs).catch((e) => setErr(String(e.message || e))); }, [api]);
  const reload = useCallback(() => {
    setErr("");
    api.listFiles(new URLSearchParams({ limit: LIMIT, offset, ...(discId ? { discId } : {}) }))
      .then(setFiles)
      .catch((e) => { setFiles(null); setErr(String(e.message || e)); });
  }, [api, discId, offset]);
  useEffect(reload, [reload]);

  return (
    <div className="files">
      <div className="fbar">
        <select value={discId} onChange={(e) => { setDiscId(e.target.value); setOffset(0); }}>
          <option value="">All discs</option>
          {discs.map((d) => (
            <option key={d.id} value={d.id}>{d.name || d.discType + " #" + d.id}</option>
          ))}
        </select>
        <button className="ghost" onClick={reload}>↻</button>
        {files && <span className="hint">{files.total} file{files.total === 1 ? "" : "s"}</span>}
      </div>
      {err && <div className="card-error">{err}</div>}
      {files && files.files.map((f) => (
        <FileRow key={f.publicId} f={f} discs={discs} api={api} onChanged={reload} baseUrl={settings.baseUrl} />
      ))}
      {files && (offset > 0 || files.files.length === LIMIT) && (
        <div className="fbar">
          <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>← prev</button>
          <button disabled={files.files.length < LIMIT} onClick={() => setOffset(offset + LIMIT)}>next →</button>
        </div>
      )}
    </div>
  );
}

// --- shell -----------------------------------------------------------------

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [tab, setTab] = useState("drop");

  // minimal featBus presence, like sibling remotes
  useEffect(() => {
    const bus = typeof window !== "undefined" && window.featBus;
    if (!bus || !bus.serve) return;
    const off = bus.serve("remote/disc/ping", () => ({ remote: "disc", ok: true }));
    return () => { if (off && off.dispose) off.dispose(); };
  }, []);

  return (
    <div className="disc-app">
      <header>
        <h1>disc</h1>
        <nav>
          <button className={tab === "drop" ? "on" : ""} onClick={() => setTab("drop")}>Drop</button>
          <button className={tab === "files" ? "on" : ""} onClick={() => setTab("files")}>Files</button>
          <button className={tab === "settings" ? "on" : ""} onClick={() => setTab("settings")}>⚙</button>
        </nav>
      </header>
      {tab === "drop" && <DropPane settings={settings} />}
      {tab === "files" && <FilesPane settings={settings} />}
      {tab === "settings" && <Settings settings={settings} onChange={setSettings} />}
    </div>
  );
}
