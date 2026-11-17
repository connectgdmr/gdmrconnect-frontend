import React, { useEffect, useState } from "react";
import { TbDownload, TbFileTypePdf, TbFileTypeXls } from "react-icons/tb";
import { escHtml } from "../utils/security";
import { Field, inp, grid2, Notice, Empty, fmtDT, todayISO, addDays } from "./salesShared";

// ───────────────────────── Reports (filters + Excel / PDF) ─────────────────────────
export function ReportsTab({ call, me }) {
  const [list, setList] = useState([]);
  const [kind, setKind] = useState("daily_activity");
  const [f, setF] = useState({ from: addDays(todayISO(), -29), to: todayISO(), employee_id: "", department: "", manager_id: "", lead_status: "", meeting_status: "", client: "", location: "" });
  const [people, setPeople] = useState([]);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { call("GET", "/sales/people").then(r => r.ok && setPeople(r.data)); }, [call]);
  const depts = [...new Set(people.map(p => p.department).filter(Boolean))].sort();
  const managers = people.filter(p => p.role === "manager" || p.role === "admin" || p.role === "owner");
  const qs = (extra = "") => { const p = new URLSearchParams(); Object.entries(f).forEach(([k, v]) => v && p.set(k, v)); return p.toString() + extra; };

  const run = async (exporting = false) => {
    setBusy(true); setErr("");
    const r = await call("GET", `/sales/reports/${kind}?${qs(exporting ? "&export=1" : "")}`);
    setBusy(false);
    if (!r.ok) { setErr(r.data?.message || "Could not run the report."); return null; }
    setData(r.data); setList(r.data.list); return r.data;
  };
  useEffect(() => { run(); }, [kind]);   // eslint-disable-line react-hooks/exhaustive-deps

  const table = (d, head, cell) => `<table style="border-collapse:collapse;width:100%"><thead><tr>${d.columns.map(h => `<th style="${head}">${escHtml(h)}</th>`).join("")}</tr></thead><tbody>${d.rows.map(r => `<tr>${r.map(c => `<td style="${cell}">${escHtml(String(c ?? ""))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const sub = (d) => `${d.from} to ${d.to}`;
  const toExcel = async () => {
    const d = await run(true); if (!d) return;
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><h3>${escHtml(d.title)}</h3><p>${escHtml(sub(d))}</p>${table(d, "background:#e2e8f0;border:1px solid #94a3b8;padding:4px 8px;text-align:left", "border:1px solid #cbd5e1;padding:4px 8px")}</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿", html], { type: "application/vnd.ms-excel;charset=utf-8" }));
    a.download = `${kind}-${todayISO()}.xls`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const toPdf = async () => {
    const d = await run(true); if (!d) return;
    const w = window.open("", "_blank", "width=1100,height=800");
    if (!w) { setErr("Allow pop-ups for this site to download the PDF."); return; }
    w.document.write(`<html><head><title>${escHtml(d.title)}</title></head><body style="font-family:Arial,sans-serif;padding:18px;color:#0f172a"><h2 style="margin:0 0 4px">${escHtml(d.title)}</h2><div style="color:#64748b;font-size:12px;margin-bottom:12px">${escHtml(sub(d))} · ${d.rows.length} row(s)</div>${table(d, "text-align:left;padding:6px 6px;border-bottom:2px solid #334155;font-size:10.5px;text-transform:uppercase;color:#475569", "padding:5px 6px;border-bottom:1px solid #e5e7eb;font-size:11px;vertical-align:top")}</body></html>`);
    w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 300);
  };
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  return (
    <div className="card">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 10 }}>
        <Field label="Report"><select className="modern-input" style={{ ...inp, minWidth: 280 }} value={kind} onChange={e => setKind(e.target.value)}>{(list.length ? list : [{ key: "daily_activity", title: "Daily Sales Activity Report" }]).map(r => <option key={r.key} value={r.key}>{r.title}</option>)}</select></Field>
        <Field label="From"><input className="modern-input" style={inp} type="date" value={f.from} onChange={set("from")} /></Field>
        <Field label="To"><input className="modern-input" style={inp} type="date" value={f.to} onChange={set("to")} /></Field>
      </div>
      <div style={{ ...grid2, marginBottom: 10 }}>
        {me.can_review && <Field label="Employee"><select className="modern-input" style={inp} value={f.employee_id} onChange={set("employee_id")}><option value="">All</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        {me.can_review && <Field label="Department"><select className="modern-input" style={inp} value={f.department} onChange={set("department")}><option value="">All</option>{depts.map(d => <option key={d}>{d}</option>)}</select></Field>}
        {me.can_review && <Field label="Reporting manager"><select className="modern-input" style={inp} value={f.manager_id} onChange={set("manager_id")}><option value="">All</option>{managers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        <Field label="Lead status"><select className="modern-input" style={inp} value={f.lead_status} onChange={set("lead_status")}><option value="">All</option>{me.lists.lead_statuses.map(s => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Meeting status"><select className="modern-input" style={inp} value={f.meeting_status} onChange={set("meeting_status")}><option value="">All</option>{["Scheduled", "Rescheduled", "Cancelled", "Completed", "In Progress", "Checked In", "Report Pending", "Submitted", "Approved", "Rejected"].map(s => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Client / company"><input className="modern-input" style={inp} value={f.client} onChange={set("client")} /></Field>
        <Field label="Location"><input className="modern-input" style={inp} value={f.location} onChange={set("location")} /></Field>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button className="btn" onClick={() => run()} disabled={busy}>{busy ? "Running…" : "Run report"}</button>
        <button className="btn ghost" onClick={toExcel} style={{ display: "flex", gap: 6, alignItems: "center" }}><TbFileTypeXls /> Excel</button>
        <button className="btn ghost" onClick={toPdf} style={{ display: "flex", gap: 6, alignItems: "center" }}><TbFileTypePdf /> PDF</button>
      </div>
      {err && <Notice kind="err">{err}</Notice>}
      {data && (
        <>
          <div style={{ fontWeight: 800 }}>{data.title} <span className="small" style={{ fontWeight: 400 }}>· {data.rows.length} row(s)</span></div>
          <div style={{ overflowX: "auto", marginTop: 6 }}>
            {data.rows.length === 0 ? <Empty>No data for these filters.</Empty> : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ textAlign: "left", color: "#64748b", fontSize: 11.5, textTransform: "uppercase" }}>{data.columns.map(c => <th key={c} style={{ padding: "7px 8px", whiteSpace: "nowrap" }}>{c}</th>)}</tr></thead>
                <tbody>{data.rows.slice(0, 300).map((r, i) => <tr key={i} style={{ borderTop: "1px solid #f1f5f9" }}>{r.map((c, j) => <td key={j} style={{ padding: "6px 8px", verticalAlign: "top" }}>{String(c ?? "")}</td>)}</tr>)}</tbody>
              </table>
            )}
          </div>
          {data.rows.length > 300 && <div className="small" style={{ marginTop: 6 }}>Showing the first 300 rows. The Excel / PDF export has all {data.rows.length}.</div>}
        </>
      )}
      <div className="small" style={{ color: "#94a3b8", marginTop: 10 }}><TbDownload /> Exports of location data are logged in the audit trail.</div>
    </div>
  );
}

// ───────────────────────── Settings (admin) ─────────────────────────
export function SettingsTab({ call, say }) {
  const [c, setC] = useState(null);
  const [audit, setAudit] = useState([]);
  const [err, setErr] = useState("");
  const load = () => { call("GET", "/sales/settings").then(r => r.ok && setC(r.data)); call("GET", "/sales/audit?limit=100").then(r => r.ok && setAudit(r.data)); };
  useEffect(load, [call]);
  if (!c) return <Empty>Loading…</Empty>;
  const save = async () => {
    setErr("");
    const { geofence_radius_m, require_selfie, require_report, email_notifications, retention_days, target_leads_per_month, target_meetings_per_month, consent_text } = c;
    const r = await call("PUT", "/sales/settings", { geofence_radius_m, require_selfie, require_report, email_notifications, retention_days, target_leads_per_month, target_meetings_per_month, consent_text });
    if (r.ok) { setC(r.data); say("Settings saved."); load(); } else setErr(r.data?.message || "Could not save.");
  };
  const num = (k) => (e) => setC({ ...c, [k]: e.target.value === "" ? "" : Number(e.target.value) });
  const chk = (k, label) => <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5 }}><input type="checkbox" checked={!!c[k]} onChange={e => setC({ ...c, [k]: e.target.checked })} /> {label}</label>;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="card">
        <div style={{ fontWeight: 800, marginBottom: 10 }}>Field visit rules</div>
        <div style={grid2}>
          <Field label="Geofence radius (metres)" hint="How close to the client location a check-in must be (100–200 m is typical)."><input className="modern-input" style={inp} type="number" min="10" max="5000" value={c.geofence_radius_m} onChange={num("geofence_radius_m")} /></Field>
          <Field label="Keep location & selfie records for (days)"><input className="modern-input" style={inp} type="number" min="30" value={c.retention_days} onChange={num("retention_days")} /></Field>
          <Field label="Monthly lead target (default)"><input className="modern-input" style={inp} type="number" min="0" value={c.target_leads_per_month} onChange={num("target_leads_per_month")} /></Field>
          <Field label="Monthly meeting target (default)"><input className="modern-input" style={inp} type="number" min="0" value={c.target_meetings_per_month} onChange={num("target_meetings_per_month")} /></Field>
        </div>
        <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
          {chk("require_selfie", "Live selfie is mandatory at check-in")}
          {chk("require_report", "A visit is not complete until the meeting report is submitted")}
          {chk("email_notifications", "Also send notifications by email")}
        </div>
        <Field label="Consent text shown to employees" wide><textarea className="modern-input" style={{ ...inp, minHeight: 90, marginTop: 10 }} value={c.consent_text} onChange={e => setC({ ...c, consent_text: e.target.value })} /></Field>
        {err && <Notice kind="err">{err}</Notice>}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button className="btn" onClick={save}>Save settings</button>
          <button className="btn ghost" onClick={async () => { if (window.confirm("Remove selfies, evidence and GPS points older than the retention period now?")) { const r = await call("POST", "/sales/purge"); say(r.ok ? `Cleaned ${r.data.purged} old visit(s).` : "Failed."); load(); } }}>Run retention clean-up</button>
        </div>
      </div>
      <div className="card" style={{ overflowX: "auto" }}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Audit trail <span className="small" style={{ fontWeight: 400 }}>(latest 100)</span></div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
          <thead><tr style={{ textAlign: "left", color: "#64748b", fontSize: 11, textTransform: "uppercase" }}><th style={{ padding: 6 }}>When</th><th>Who</th><th>Action</th><th>On</th><th>Detail</th></tr></thead>
          <tbody>{audit.map(a => <tr key={a.id} style={{ borderTop: "1px solid #f1f5f9" }}><td style={{ padding: 6, whiteSpace: "nowrap" }}>{fmtDT(a.at)}</td><td>{a.user_name}</td><td>{a.action}</td><td>{a.entity}</td><td className="small">{Object.keys(a.detail || {}).length ? JSON.stringify(a.detail) : ""}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
