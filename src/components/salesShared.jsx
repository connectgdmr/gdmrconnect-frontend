/* eslint-disable react-refresh/only-export-components -- shared helpers + small components for the Sales module */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TbX } from "react-icons/tb";
import { API_URL } from "../api";

// ───────── API helper with an offline "save as draft" queue ─────────
// Leads, appointments, follow-ups and check-ins made without a connection are kept on this device and
// sent automatically when the connection is back (the server stamps its own time; the device time is kept as a note).
const QKEY = "gdmr_sales_queue_v1";
const QUEUEABLE = [/^\/sales\/leads$/, /^\/sales\/appointments$/, /^\/sales\/followups$/, /^\/sales\/visits\/checkin$/];
const readQ = () => { try { return JSON.parse(localStorage.getItem(QKEY) || "[]"); } catch { return []; } };
const writeQ = (q) => { try { localStorage.setItem(QKEY, JSON.stringify(q)); return true; } catch { return false; } };

export function useSalesApi(token) {
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);
  const [queue, setQueue] = useState(readQ);
  const syncing = useRef(false);

  const call = useCallback(async (method, path, body, { queue: canQueue = false } = {}) => {
    try {
      const r = await fetch(`${API_URL}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
      let data = null;
      try { data = await r.json(); } catch { /* empty body */ }
      return { ok: r.ok, status: r.status, data };
    } catch {
      if (method === "POST" && canQueue && QUEUEABLE.some(rx => rx.test(path))) {
        const item = { id: Date.now() + Math.random().toString(36).slice(2, 6), path, body: { ...body, device_ts: new Date().toISOString() }, at: new Date().toISOString() };
        const q = [...readQ(), item];
        if (writeQ(q)) { setQueue(q); return { ok: true, status: 0, queued: true, data: { message: "No connection — saved on this device. It will be sent automatically when you are back online." } }; }
      }
      return { ok: false, status: 0, data: { message: "Could not reach the server. Check your connection and try again." } };
    }
  }, [headers]);

  const sync = useCallback(async () => {
    if (syncing.current) return 0;
    const q = readQ();
    if (!q.length || !navigator.onLine) return 0;
    syncing.current = true;
    let sent = 0;
    const left = [];
    for (const item of q) {
      try {
        const r = await fetch(`${API_URL}${item.path}`, { method: "POST", headers, body: JSON.stringify(item.body) });
        if (r.ok) { sent++; continue; }
        if (r.status >= 500 || r.status === 401) { left.push(item); continue; }
        let m = ""; try { m = (await r.json()).message; } catch { /* ignore */ }
        left.push({ ...item, error: m || "Rejected by the server" });      // e.g. duplicate lead — shown so the person can fix or discard
      } catch { left.push(item); }
    }
    writeQ(left); setQueue(left); syncing.current = false;
    return sent;
  }, [headers]);

  useEffect(() => {
    sync();
    const on = () => sync();
    window.addEventListener("online", on);
    const id = setInterval(sync, 60000);
    return () => { window.removeEventListener("online", on); clearInterval(id); };
  }, [sync]);

  const discard = (id) => { const q = readQ().filter(i => i.id !== id); writeQ(q); setQueue(q); };
  return { call, queue, sync, discard };
}

// ───────── GPS + camera ─────────
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("This device does not support GPS.")); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), gps_ts: new Date(p.timestamp).toISOString() }),
      (e) => reject(new Error(e.code === 1 ? "Location permission is blocked. Allow location for this site in your browser settings, then try again." : e.code === 3 ? "Getting your location took too long. Move to an open area and try again." : "Could not get your location.")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}

// Live camera only (no gallery upload) — the photo is taken in the moment.
export function SelfieCapture({ onCapture, label = "Take selfie" }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [state, setState] = useState("idle");        // idle | live | error
  const [err, setErr] = useState("");
  const [shot, setShot] = useState(null);

  const stop = () => { streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null; };
  useEffect(() => stop, []);
  const start = async () => {
    setErr(""); setShot(null); onCapture(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 } }, audio: false });
      streamRef.current = s; setState("live");
      setTimeout(() => { if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); } }, 30);
    } catch {
      setState("error"); setErr("Camera permission is blocked or no camera was found. Allow camera access for this site and try again.");
    }
  };
  const snap = () => {
    const v = videoRef.current; if (!v || !v.videoWidth) return;
    const w = Math.min(640, v.videoWidth), h = Math.round(v.videoHeight * (w / v.videoWidth));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(v, 0, 0, w, h);
    const url = c.toDataURL("image/jpeg", 0.72);
    stop(); setState("idle"); setShot(url); onCapture(url);
  };
  return (
    <div>
      {shot && (
        <div style={{ position: "relative", display: "inline-block" }}>
          <img src={shot} alt="Your selfie" style={{ width: 220, maxWidth: "100%", borderRadius: 10, border: "2px solid #16a34a" }} />
          <button type="button" className="btn ghost" style={{ marginTop: 8, fontSize: 12, padding: "6px 12px", display: "block" }} onClick={start}>Retake</button>
        </div>
      )}
      {state === "live" && (
        <div>
          <video ref={videoRef} playsInline muted style={{ width: 260, maxWidth: "100%", borderRadius: 10, background: "#000", transform: "scaleX(-1)" }} />
          <div style={{ marginTop: 8 }}><button type="button" className="btn" onClick={snap}>Capture</button> <button type="button" className="btn ghost" onClick={() => { stop(); setState("idle"); }}>Cancel</button></div>
        </div>
      )}
      {!shot && state !== "live" && <button type="button" className="btn ghost" onClick={start}>{label}</button>}
      {err && <div style={{ color: "#b91c1c", fontSize: 12.5, marginTop: 6 }}>{err}</div>}
    </div>
  );
}

// ───────── map ─────────
export function MapEmbed({ lat, lng, height = 200 }) {
  if (lat == null || lng == null) return <div className="small" style={{ color: "#94a3b8" }}>No GPS point recorded.</div>;
  const d = 0.004;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  return (
    <div>
      <iframe title="Location map" src={src} style={{ width: "100%", height, border: "1px solid #e2e8f0", borderRadius: 8 }} loading="lazy" />
      <a className="small" href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">Open in Google Maps ↗</a>
    </div>
  );
}

// ───────── small UI pieces ─────────
export function Modal({ title, onClose, children, width = 560 }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "var(--surface, #fff)", width, maxWidth: "calc(100vw - 24px)", maxHeight: "92vh", overflowY: "auto", borderRadius: 14, padding: "20px 22px", boxShadow: "0 24px 60px rgba(15,23,42,.35)", textAlign: "left" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>{title}</h3>
          <button onClick={onClose} aria-label="Close" style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 20, color: "#64748b" }}><TbX /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, hint, wide }) {
  return (
    <label style={{ display: "block", gridColumn: wide ? "1 / -1" : undefined }}>
      <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 3 }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: 11.5, color: "#94a3b8" }}>{hint}</span>}
    </label>
  );
}

export const inp = { width: "100%", margin: 0 };
export const grid2 = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 };

export function Notice({ kind = "info", children }) {
  const c = { info: ["#eff6ff", "#1d4ed8", "#bfdbfe"], ok: ["#f0fdf4", "#166534", "#bbf7d0"], err: ["#fef2f2", "#b91c1c", "#fecaca"], warn: ["#fffbeb", "#b45309", "#fde68a"] }[kind];
  return <div style={{ background: c[0], color: c[1], border: `1px solid ${c[2]}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, margin: "8px 0" }}>{children}</div>;
}

export function Tile({ label, value, sub, color = "var(--brand)", onClick, alert }) {
  return (
    <div onClick={onClick} className="card" style={{ padding: 14, cursor: onClick ? "pointer" : "default", borderTop: `3px solid ${alert ? "#dc2626" : color}` }}>
      <div style={{ fontSize: 26, fontWeight: 800, color: alert ? "#dc2626" : "#0f172a", lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "#475569", marginTop: 4 }}>{label}</div>
      {sub && <div style={{ fontSize: 11.5, color: "#94a3b8" }}>{sub}</div>}
    </div>
  );
}

export function Badge({ text, tone = "slate" }) {
  const t = { slate: ["#f1f5f9", "#475569"], green: ["#dcfce7", "#166534"], red: ["#fee2e2", "#b91c1c"], amber: ["#fef3c7", "#b45309"], blue: ["#dbeafe", "#1d4ed8"], purple: ["#ede9fe", "#6d28d9"] }[tone];
  return <span style={{ background: t[0], color: t[1], borderRadius: 6, padding: "2px 8px", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" }}>{text}</span>;
}

const TONES = { "New Lead": "blue", Contacted: "slate", Interested: "purple", "Appointment Scheduled": "amber", "Proposal Shared": "purple", Negotiation: "amber", Converted: "green", Lost: "red", "On Hold": "slate",
  Scheduled: "blue", Rescheduled: "amber", Cancelled: "red", Completed: "green", "In Progress": "amber", Missed: "red",
  "Checked In": "amber", "Report Pending": "red", Submitted: "blue", "Clarification Requested": "amber", Approved: "green", Rejected: "red", Pending: "amber" };
export const StatusBadge = ({ s }) => <Badge text={s} tone={TONES[s] || "slate"} />;

export const fmtDate = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtDT = (s) => (s ? new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
export const fmtMin = (m) => (m == null ? "—" : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`);
export const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

export function Empty({ children }) {
  return <div style={{ textAlign: "center", color: "#94a3b8", padding: "26px 10px", fontSize: 13.5 }}>{children}</div>;
}
