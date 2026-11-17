import React, { useCallback, useEffect, useState } from "react";
import { TbMapPin, TbCheck } from "react-icons/tb";
import {
  Modal, Field, inp, grid2, Notice, Tile, StatusBadge, Badge, fmtDate, fmtDT, fmtMin, todayISO, addDays, Empty, getPosition, SelfieCapture, MapEmbed,
} from "./salesShared";

// ───────────────────────── Field visits list ─────────────────────────
export function VisitsTab({ call, me, tick, setOpenVisit, setCheckIn, setCheckOut }) {
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState(addDays(todayISO(), -30));
  const [to, setTo] = useState(todayISO());
  useEffect(() => {
    const p = new URLSearchParams({ from, to }); if (status) p.set("status", status); if (q) p.set("q", q);
    const id = setTimeout(() => call("GET", `/sales/visits?${p}`).then(r => r.ok && setRows(r.data)), q ? 250 : 0);
    return () => clearTimeout(id);
  }, [call, status, q, from, to, tick]);
  return (
    <div className="card">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        <input className="modern-input" style={{ margin: 0, flex: "1 1 160px" }} placeholder="Search client…" value={q} onChange={e => setQ(e.target.value)} />
        <select className="modern-input" style={{ margin: 0, maxWidth: 190 }} value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All statuses</option>{["Checked In", "Report Pending", "Submitted", "Clarification Requested", "Approved", "Rejected"].map(s => <option key={s}>{s}</option>)}
        </select>
        <input className="modern-input" style={{ margin: 0, maxWidth: 150 }} type="date" value={from} onChange={e => setFrom(e.target.value)} />
        <input className="modern-input" style={{ margin: 0, maxWidth: 150 }} type="date" value={to} onChange={e => setTo(e.target.value)} />
        <button className="btn" onClick={() => setCheckIn({})} style={{ display: "flex", gap: 6, alignItems: "center" }}><TbMapPin /> Check in</button>
      </div>
      {!rows ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No field visits in this period.</Empty> : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead><tr style={{ textAlign: "left", color: "#64748b", fontSize: 11.5, textTransform: "uppercase" }}><th style={{ padding: 8 }}>Client</th>{me.can_review && <th>Employee</th>}<th>Check-in</th><th>Time spent</th><th>Location</th><th>Status</th><th /></tr></thead>
            <tbody>{rows.map(v => (
              <tr key={v.id} style={{ borderTop: "1px solid #f1f5f9" }}>
                <td style={{ padding: 8, cursor: "pointer" }} onClick={() => setOpenVisit(v.id)}><b>{v.client_name}</b>{v.unscheduled && <div className="small">Unscheduled</div>}</td>
                {me.can_review && <td>{v.owner_name}</td>}
                <td>{fmtDT(v.checkin?.at)}</td>
                <td>{v.status === "Checked In" ? "In progress" : fmtMin(v.duration_min)}</td>
                <td>{v.geofence?.flag ? <Badge text={`Exception: ${v.geofence.status}`} tone={v.geofence.status === "Approved" ? "green" : v.geofence.status === "Rejected" ? "red" : "amber"} /> : v.checkin?.gps_verified ? <Badge text={v.checkin.distance_m != null ? `${v.checkin.distance_m} m away` : "GPS verified"} tone="green" /> : <Badge text="No GPS" tone="red" />}</td>
                <td><StatusBadge s={v.status} /></td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {v.status === "Checked In" && v.owner_id === me.user_id && <button className="btn" style={{ fontSize: 12, padding: "5px 12px" }} onClick={() => setCheckOut(v)}>Check out</button>}
                  {["Report Pending", "Clarification Requested"].includes(v.status) && v.owner_id === me.user_id && <button className="btn" style={{ fontSize: 12, padding: "5px 12px" }} onClick={() => setOpenVisit(v.id)}>Submit report</button>}
                  {" "}<button className="btn ghost" style={{ fontSize: 12, padding: "5px 12px" }} onClick={() => setOpenVisit(v.id)}>View</button>
                </td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ───────────────────────── Check-in ─────────────────────────
export function CheckInModal({ call, me, start, onClose, refresh, say }) {
  const [appts, setAppts] = useState([]);
  const [apptId, setApptId] = useState(start.appointment_id || "");
  const [client, setClient] = useState("");
  const [person, setPerson] = useState("");
  const [pos, setPos] = useState(null);
  const [posErr, setPosErr] = useState("");
  const [locating, setLocating] = useState(false);
  const [image, setImage] = useState(null);
  const [reason, setReason] = useState("");
  const [needReason, setNeedReason] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { call("GET", `/sales/appointments?from=${todayISO()}&to=${todayISO()}`).then(r => r.ok && setAppts(r.data.filter(a => ["Scheduled", "Rescheduled"].includes(a.status)))); }, [call]);
  const locate = useCallback(async () => {
    setLocating(true); setPosErr("");
    try { setPos(await getPosition()); } catch (e) { setPos(null); setPosErr(e.message); }
    setLocating(false);
  }, []);
  useEffect(() => { locate(); }, [locate]);

  const submit = async () => {
    setErr(""); setBusy(true);
    const body = { appointment_id: apptId || undefined, client_name: client, contact_person: person, ...(pos || {}), image, exception_reason: reason || undefined, device_ts: new Date().toISOString() };
    const r = await call("POST", "/sales/visits/checkin", body, { queue: !needReason && !!pos });
    setBusy(false);
    if (r.ok) { onClose(); say(r.queued ? r.data.message : r.data.message); refresh(); return; }
    if (r.status === 409 && r.data?.geofence) setNeedReason(r.data.message);
    else if (r.data?.gps_required) setNeedReason(r.data.message);
    else setErr(r.data?.message || "Could not check in.");
  };
  const canSend = (apptId || client.trim()) && (!me.config.require_selfie || image) && (!needReason || reason.trim().length >= 5);

  return (
    <Modal title="Check in at client location" onClose={onClose} width={560}>
      <div style={{ display: "grid", gap: 12 }}>
        <Field label="Which meeting?">
          <select className="modern-input" style={inp} value={apptId} onChange={e => setApptId(e.target.value)}>
            <option value="">Unscheduled visit (enter client below)</option>
            {appts.map(a => <option key={a.id} value={a.id}>{a.time} · {a.company}</option>)}
          </select>
        </Field>
        {!apptId && (
          <div style={grid2}>
            <Field label="Client / company *"><input className="modern-input" style={inp} value={client} onChange={e => setClient(e.target.value)} /></Field>
            <Field label="Person you are meeting"><input className="modern-input" style={inp} value={person} onChange={e => setPerson(e.target.value)} /></Field>
          </div>
        )}
        <div style={{ background: "#f8fafc", borderRadius: 10, padding: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>1. Your location</div>
          {locating ? <span className="small">Getting your GPS location…</span> : pos ? (
            <div className="small" style={{ color: "#166534" }}><TbCheck /> GPS captured · accuracy ±{pos.accuracy ?? "?"} m · {pos.lat.toFixed(5)}, {pos.lng.toFixed(5)} <button className="btn ghost" style={{ padding: "2px 8px", fontSize: 11, marginLeft: 6 }} onClick={locate}>Refresh</button></div>
          ) : (
            <div><span className="small" style={{ color: "#b91c1c" }}>{posErr || "Location not available."}</span> <button className="btn ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={locate}>Try again</button></div>
          )}
        </div>
        <div style={{ background: "#f8fafc", borderRadius: 10, padding: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>2. Live selfie at the client site{me.config.require_selfie ? " *" : ""}</div>
          <SelfieCapture onCapture={setImage} />
        </div>
        {needReason && (
          <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, padding: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: "#b45309" }}>{needReason}</div>
            <Field label="Exception reason (sent to your manager for approval)"><textarea className="modern-input" style={{ ...inp, minHeight: 60 }} value={reason} onChange={e => setReason(e.target.value)} /></Field>
          </div>
        )}
        {err && <Notice kind="err">{err}</Notice>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy || !canSend} onClick={submit}>{busy ? "Checking in…" : needReason ? "Send exception & check in" : "Check in"}</button>
        </div>
        <div className="small" style={{ color: "#94a3b8" }}>Time is recorded by the server. An address typed by hand does not count as GPS verification.</div>
      </div>
    </Modal>
  );
}

// ───────────────────────── Check-out, then report ─────────────────────────
export function CheckOutFlow({ call, me, visit, onClose, refresh, say }) {
  const [step, setStep] = useState(visit.status === "Checked In" ? "out" : "report");
  const [pos, setPos] = useState(null);
  const [posErr, setPosErr] = useState("");
  const [f, setF] = useState({ outcome: "", next_action: "", follow_up_date: addDays(todayISO(), 2) });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (step === "out") getPosition().then(setPos).catch(e => setPosErr(e.message)); }, [step]);
  const noFollowUp = ["Not Interested", "Meeting Cancelled"].includes(f.outcome);
  const checkout = async () => {
    setBusy(true); setErr("");
    const r = await call("POST", `/sales/visits/${visit.id}/checkout`, { ...f, follow_up_date: noFollowUp ? "" : f.follow_up_date, ...(pos || {}), device_ts: new Date().toISOString() });
    setBusy(false);
    if (r.ok) { refresh(); setStep("report"); say(`Checked out — ${fmtMin(r.data.duration_min)} at the client. Now the meeting report.`); } else setErr(r.data?.message || "Could not check out.");
  };
  if (step === "report") return <ReportForm call={call} visitId={visit.id} client={visit.client_name} onClose={onClose} onDone={(m) => { say(m); refresh(); onClose(); }} />;
  return (
    <Modal title={`Check out — ${visit.client_name}`} onClose={onClose} width={520}>
      <div style={{ display: "grid", gap: 12 }}>
        <div className="small">{pos ? <span style={{ color: "#166534" }}><TbCheck /> Exit GPS captured (±{pos.accuracy ?? "?"} m)</span> : <span style={{ color: "#b45309" }}>{posErr || "Getting your location…"} (check-out will be recorded without GPS if unavailable)</span>}</div>
        <Field label="Meeting outcome *"><select className="modern-input" style={inp} value={f.outcome} onChange={e => setF({ ...f, outcome: e.target.value })}><option value="">Select…</option>{me.lists.outcomes.map(o => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Next action *"><textarea className="modern-input" style={{ ...inp, minHeight: 56 }} value={f.next_action} onChange={e => setF({ ...f, next_action: e.target.value })} /></Field>
        {!noFollowUp && <Field label="Follow-up date *"><input className="modern-input" style={inp} type="date" min={todayISO()} value={f.follow_up_date} onChange={e => setF({ ...f, follow_up_date: e.target.value })} /></Field>}
        {err && <Notice kind="err">{err}</Notice>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}><button className="btn ghost" onClick={onClose}>Later</button><button className="btn" disabled={busy || !f.outcome || !f.next_action.trim()} onClick={checkout}>{busy ? "Saving…" : "Check out"}</button></div>
      </div>
    </Modal>
  );
}

export function ReportForm({ call, visitId, client, onClose, onDone }) {
  const [f, setF] = useState({ person_met: "", summary: "", client_requirements: "", interest_level: "", opportunity: "", expected_value: "", remarks: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await call("POST", `/sales/visits/${visitId}/report`, { ...f, expected_value: f.expected_value === "" ? null : Number(f.expected_value) });
    setBusy(false);
    if (r.ok) onDone("Meeting report submitted."); else setErr(r.data?.message || "Could not submit.");
  };
  return (
    <Modal title={`Meeting report — ${client}`} onClose={onClose} width={620}>
      <form onSubmit={submit}>
        <div style={grid2}>
          <Field label="Person met *"><input className="modern-input" style={inp} value={f.person_met} onChange={set("person_met")} required /></Field>
          <Field label="Interest level *"><select className="modern-input" style={inp} value={f.interest_level} onChange={set("interest_level")} required><option value="">Select…</option><option>Hot</option><option>Warm</option><option>Cold</option></select></Field>
          <Field label="Discussion summary *" wide><textarea className="modern-input" style={{ ...inp, minHeight: 70 }} value={f.summary} onChange={set("summary")} required /></Field>
          <Field label="Client requirements *" wide><textarea className="modern-input" style={{ ...inp, minHeight: 56 }} value={f.client_requirements} onChange={set("client_requirements")} required /></Field>
          <Field label="Business opportunity identified *"><input className="modern-input" style={inp} value={f.opportunity} onChange={set("opportunity")} required /></Field>
          <Field label="Expected business value (if any)"><input className="modern-input" style={inp} type="number" min="0" value={f.expected_value} onChange={set("expected_value")} /></Field>
          <Field label="Additional remarks" wide><input className="modern-input" style={inp} value={f.remarks} onChange={set("remarks")} /></Field>
        </div>
        <div className="small" style={{ marginTop: 6 }}>Outcome, next action and follow-up date come from your check-out.</div>
        {err && <Notice kind="err">{err}</Notice>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}><button type="button" className="btn ghost" onClick={onClose}>Later</button><button className="btn" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button></div>
      </form>
    </Modal>
  );
}

// ───────────────────────── Visit detail ─────────────────────────
export function VisitDetail({ call, me, id, onClose, refresh, say }) {
  const [v, setV] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [err, setErr] = useState("");
  const [evImage, setEvImage] = useState(null);
  const [evLabel, setEvLabel] = useState("");
  const [amend, setAmend] = useState(null);
  const [showReport, setShowReport] = useState(false);
  const load = useCallback(() => call("GET", `/sales/visits/${id}`).then(r => r.ok ? setV(r.data) : setErr(r.data?.message || "Could not open.")), [call, id]);
  useEffect(() => { load(); }, [load]);
  if (!v) return <Modal title="Field visit" onClose={onClose}>{err ? <Notice kind="err">{err}</Notice> : <Empty>Loading…</Empty>}</Modal>;
  const mine = v.owner_id === me.user_id;
  const ci = v.checkin || {}, co = v.checkout || {}, g = v.geofence || {}, rep = v.report;
  const post = async (path, body, okMsg) => { setErr(""); const r = await call("POST", `/sales/visits/${id}/${path}`, body); if (r.ok) { setRemarks(""); say(okMsg || r.data.message); await load(); refresh(); return true; } setErr(r.data?.message || "Failed."); return false; };
  const reviewer = me.can_review && !mine;
  return (
    <Modal title={`${v.client_name}`} onClose={onClose} width={760}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <StatusBadge s={v.status} />{v.amended && <Badge text="Amended" tone="purple" />}
        <span className="small">{v.owner_name} · {fmtDate(v.date)}{v.contact_person ? ` · meeting ${v.contact_person}` : ""}</span>
      </div>
      {g.flag && (
        <Notice kind={g.status === "Approved" ? "ok" : g.status === "Rejected" ? "err" : "warn"}>
          <b>Location exception — {g.status}.</b> {g.kind === "no_gps" ? "Checked in without GPS." : `Checked in ${g.distance_m} m from the client (allowed ${g.radius_m} m).`} Reason: {g.reason}
          {g.reviewed_by && <> · {g.reviewed_by}{g.remarks ? `: ${g.remarks}` : ""}</>}
        </Notice>
      )}
      <div style={grid2}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Check-in · {fmtDT(ci.at)}</div>
          <div className="small">{ci.address || (ci.gps_verified ? "GPS point recorded" : "No GPS")}{ci.accuracy != null ? ` · ±${ci.accuracy} m` : ""}{ci.distance_m != null ? ` · ${ci.distance_m} m from client` : ""}</div>
          <MapEmbed lat={ci.lat} lng={ci.lng} height={170} />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Live selfie</div>
          {ci.selfie_url ? <a href={ci.selfie_url} target="_blank" rel="noreferrer"><img src={ci.selfie_url} alt="Check-in selfie" style={{ width: 170, maxWidth: "100%", borderRadius: 10, border: "1px solid #e2e8f0" }} /></a> : <div className="small" style={{ color: "#94a3b8" }}>{v.purged ? "Removed after the retention period." : "No selfie recorded."}</div>}
          {ci.gps_ts && <div className="small" style={{ color: "#94a3b8" }}>GPS fix at {fmtDT(ci.gps_ts)}</div>}
        </div>
      </div>
      {v.checkout && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Check-out · {fmtDT(co.at)} · {fmtMin(v.duration_min)} at the client</div>
          <div className="small">{co.address || (co.gps_verified ? "GPS point recorded" : "No GPS at check-out")}</div>
          <div style={{ fontSize: 13.5, marginTop: 4 }}><b>Outcome:</b> {co.outcome} · <b>Next action:</b> {co.next_action}{co.follow_up_date ? <> · <b>Follow-up:</b> {fmtDate(co.follow_up_date)}</> : null}</div>
          {co.lat != null && <MapEmbed lat={co.lat} lng={co.lng} height={140} />}
        </div>
      )}
      {rep && (
        <div style={{ marginTop: 12, background: "#f8fafc", borderRadius: 10, padding: 12, fontSize: 13.5 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Meeting report <Badge text={`${rep.interest_level} interest`} tone={rep.interest_level === "Hot" ? "red" : rep.interest_level === "Warm" ? "amber" : "blue"} /></div>
          <div><b>Person met:</b> {rep.person_met}</div><div><b>Summary:</b> {rep.summary}</div><div><b>Client requirements:</b> {rep.client_requirements}</div>
          <div><b>Opportunity:</b> {rep.opportunity}{rep.expected_value != null ? ` · expected value ${rep.expected_value}` : ""}</div>
          {rep.remarks && <div><b>Remarks:</b> {rep.remarks}</div>}
        </div>
      )}
      {mine && ["Report Pending", "Clarification Requested"].includes(v.status) && <div style={{ marginTop: 10 }}><button className="btn" onClick={() => setShowReport(true)}>{v.status === "Report Pending" ? "Submit meeting report" : "Update & re-submit report"}</button></div>}
      {mine && v.status === "Checked In" && <Notice kind="warn">You are still checked in. Use <b>Check out</b> from the dashboard when the meeting ends.</Notice>}

      <div style={{ marginTop: 12 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Supporting photos / documents</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(v.evidence || []).length === 0 && <span className="small" style={{ color: "#94a3b8" }}>None added.</span>}
          {(v.evidence || []).map((e, i) => <a key={i} href={e.url} target="_blank" rel="noreferrer" style={{ textAlign: "center", fontSize: 11 }}><img src={e.url} alt={e.label} style={{ width: 90, height: 70, objectFit: "cover", borderRadius: 8, border: "1px solid #e2e8f0" }} /><div>{e.label}</div></a>)}
        </div>
        {mine && (
          <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
            <SelfieCaptureWrap onCapture={setEvImage} />
            {evImage && <><input className="modern-input" style={{ margin: 0, maxWidth: 200 }} placeholder="Label (e.g. business card)" value={evLabel} onChange={e => setEvLabel(e.target.value)} /><button className="btn" onClick={async () => { if (await post("evidence", { image: evImage, label: evLabel }, "Photo added.")) { setEvImage(null); setEvLabel(""); } }}>Add photo</button></>}
          </div>
        )}
      </div>

      {(v.review_history?.length > 0 || v.amendments?.length > 0) && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>History</div>
          {[...(v.review_history || [])].reverse().map((h, i) => <div key={i} style={{ borderLeft: "3px solid #cbd5e1", padding: "1px 0 6px 10px", fontSize: 13 }}><b>{h.action}</b>{h.remarks ? ` — ${h.remarks}` : ""}<div className="small" style={{ color: "#94a3b8" }}>{h.by} · {fmtDT(h.at)}</div></div>)}
          {(v.amendments || []).map((a, i) => <div key={i} style={{ borderLeft: "3px solid #7c3aed", padding: "1px 0 6px 10px", fontSize: 13 }}><b>Amended by {a.by}</b> — {a.reason}<div className="small">{Object.keys(a.after).map(k => `${k}: ${a.before[k]} → ${a.after[k]}`).join(" · ")} · {fmtDT(a.at)}</div></div>)}
        </div>
      )}

      {reviewer && (
        <div style={{ marginTop: 14, background: "#f0f9ff", borderRadius: 10, padding: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Manager actions</div>
          {g.status === "Pending" && (
            <div style={{ marginBottom: 8 }}>
              <div className="small" style={{ marginBottom: 4 }}>Geofence exception waiting for your decision:</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn" onClick={() => post("exception", { decision: "Approved", remarks }, "Exception approved.")}>Approve exception</button>
                <button className="btn danger" onClick={() => post("exception", { decision: "Rejected", remarks }, "Exception rejected.")}>Reject (add reason below)</button>
              </div>
            </div>
          )}
          <input className="modern-input" style={{ ...inp, marginBottom: 8 }} placeholder="Your remarks" value={remarks} onChange={e => setRemarks(e.target.value)} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {["Submitted", "Clarification Requested"].includes(v.status) && <>
              <button className="btn" onClick={() => post("review", { decision: "Approved", remarks }, "Report approved.")}>Approve report</button>
              <button className="btn ghost" onClick={() => post("review", { decision: "Clarification", remarks }, "Clarification requested.")}>Ask for more details</button>
              <button className="btn danger" onClick={() => post("review", { decision: "Rejected", remarks }, "Report rejected.")}>Reject</button>
            </>}
            <button className="btn ghost" onClick={() => post("review", { decision: "Remark", remarks }, "Remark added.")}>Add remark</button>
            <button className="btn ghost" onClick={() => setAmend({ client_name: v.client_name, contact_person: v.contact_person || "", duration_min: v.duration_min ?? "", reason: "" })}>Amend record</button>
          </div>
        </div>
      )}
      {mine && v.status !== "Checked In" && (
        <div style={{ marginTop: 10 }}><button className="btn ghost" style={{ fontSize: 12 }} onClick={() => { const t = window.prompt("What needs to be corrected? Your manager will review it."); if (t) post("amend-request", { text: t }, "Request sent to your manager."); }}>Request a correction</button></div>
      )}
      {err && <Notice kind="err">{err}</Notice>}
      {amend && (
        <Modal title="Amend visit record" onClose={() => setAmend(null)} width={460}>
          <div className="small" style={{ marginBottom: 8 }}>Check-in / check-out times, GPS and selfie can never be edited. Corrections are logged with the old and new values.</div>
          <div style={{ display: "grid", gap: 10 }}>
            <Field label="Client name"><input className="modern-input" style={inp} value={amend.client_name} onChange={e => setAmend({ ...amend, client_name: e.target.value })} /></Field>
            <Field label="Person met"><input className="modern-input" style={inp} value={amend.contact_person} onChange={e => setAmend({ ...amend, contact_person: e.target.value })} /></Field>
            <Field label="Time spent (minutes)"><input className="modern-input" style={inp} type="number" min="0" value={amend.duration_min} onChange={e => setAmend({ ...amend, duration_min: e.target.value })} /></Field>
            <Field label="Reason for amendment *"><textarea className="modern-input" style={{ ...inp, minHeight: 56 }} value={amend.reason} onChange={e => setAmend({ ...amend, reason: e.target.value })} /></Field>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}><button className="btn ghost" onClick={() => setAmend(null)}>Back</button><button className="btn" onClick={async () => { if (await post("amend", amend, "Amendment recorded.")) setAmend(null); }}>Save amendment</button></div>
        </Modal>
      )}
      {showReport && <ReportForm call={call} visitId={id} client={v.client_name} onClose={() => setShowReport(false)} onDone={(m) => { setShowReport(false); say(m); load(); refresh(); }} />}
    </Modal>
  );
}
const SelfieCaptureWrap = ({ onCapture }) => <SelfieCapture onCapture={onCapture} label="Take a photo (business card, document, site)" />;

// ───────────────────────── Team (managers / admins) ─────────────────────────
export function TeamTab({ call, tick, setOpenVisit }) {
  const [from, setFrom] = useState(addDays(todayISO(), -6));
  const [to, setTo] = useState(todayISO());
  const [d, setD] = useState(null);
  const [popup, setPopup] = useState(null);
  useEffect(() => { call("GET", `/sales/team?from=${from}&to=${to}`).then(r => r.ok && setD(r.data)); }, [call, from, to, tick]);
  if (!d) return <Empty>Loading…</Empty>;
  const t = d.total;
  const list = (title, rows) => (
    <div className="card" key={title}>
      <div style={{ fontWeight: 800, marginBottom: 6 }}>{title} <Badge text={rows.length} tone={rows.length ? "amber" : "slate"} /></div>
      {rows.length === 0 ? <Empty>Nothing waiting.</Empty> : rows.map(v => (
        <div key={v.id} onClick={() => setOpenVisit(v.id)} style={{ padding: "7px 0", borderTop: "1px solid #f1f5f9", cursor: "pointer", fontSize: 13.5, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <div><b>{v.owner_name}</b> · {v.client_name}<div className="small">{fmtDT(v.checkin?.at)}{v.geofence?.flag ? ` · ${v.geofence.kind === "no_gps" ? "no GPS" : `${v.geofence.distance_m} m away`}` : ""}</div></div>
          <StatusBadge s={v.status} />
        </div>))}
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="card" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <b>Period</b><input className="modern-input" style={{ margin: 0, maxWidth: 150 }} type="date" value={from} onChange={e => setFrom(e.target.value)} />
        <input className="modern-input" style={{ margin: 0, maxWidth: 150 }} type="date" value={to} onChange={e => setTo(e.target.value)} />
        {[["Today", 0], ["Last 7 days", 6], ["Last 30 days", 29]].map(([l, n]) => <button key={l} className="btn ghost" style={{ fontSize: 12, padding: "5px 12px" }} onClick={() => { setFrom(addDays(todayISO(), -n)); setTo(todayISO()); }}>{l}</button>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <Tile label="Leads generated" value={t.leads} sub={`${t.converted} converted (${t.conversion_pct}%)`} />
        <Tile label="Appointments" value={t.appointments} sub={`${t.cancelled} cancelled`} color="#2563eb" />
        <Tile label="Meetings completed" value={t.meetings} sub={`avg ${fmtMin(t.avg_duration_min)}`} color="#16a34a" />
        <Tile label="Field visits" value={t.field_visits} color="#7c3aed" />
        <Tile label="Pending reports" value={t.pending_reports} alert={t.pending_reports > 0} onClick={() => setPopup("reports")} />
        <Tile label="Pending follow-ups" value={t.followups_pending} sub={`${t.followups_overdue} overdue`} alert={t.followups_overdue > 0} />
        <Tile label="Geofence exceptions" value={t.geofence_pending} sub={`${t.geofence_total} flagged`} alert={t.geofence_pending > 0} onClick={() => setPopup("exceptions")} />
      </div>
      <div className="card" style={{ overflowX: "auto" }}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Employee-wise activity</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
          <thead><tr style={{ textAlign: "left", color: "#64748b", fontSize: 11.5, textTransform: "uppercase" }}><th style={{ padding: 8 }}>Employee</th><th>Leads</th><th>Appts</th><th>Meetings</th><th>Visits</th><th>Reports due</th><th>Follow-ups</th><th>Cancelled</th><th>Avg time</th><th>Conv.</th></tr></thead>
          <tbody>{d.people.map(p => (
            <tr key={p.user_id} style={{ borderTop: "1px solid #f1f5f9" }}>
              <td style={{ padding: 8 }}><b>{p.name}</b><div className="small">{p.department}</div></td>
              <td>{p.leads}</td><td>{p.appointments}</td><td>{p.meetings}</td><td>{p.field_visits}</td>
              <td style={{ color: p.pending_reports ? "#b91c1c" : undefined, fontWeight: p.pending_reports ? 700 : 400 }}>{p.pending_reports}</td>
              <td style={{ color: p.followups_overdue ? "#b91c1c" : undefined }}>{p.followups_pending}{p.followups_overdue ? ` (${p.followups_overdue} late)` : ""}</td>
              <td>{p.cancelled}</td><td>{fmtMin(p.avg_duration_min)}</td><td>{p.conversion_pct}%</td>
            </tr>))}
            {d.people.length === 0 && <tr><td colSpan={10}><Empty>No sales activity yet.</Empty></td></tr>}</tbody>
        </table>
      </div>
      <div style={grid2}>
        {list("Live now — checked in", d.live)}
        {list("Geofence exceptions to approve", d.pending_exceptions)}
        {list("Meeting reports to review", d.pending_reviews)}
        {list("Reports not submitted yet", d.pending_reports)}
      </div>
      {Object.keys(d.lead_status).length > 0 && (
        <div className="card"><div style={{ fontWeight: 800, marginBottom: 8 }}>Lead status (leads created in this period)</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{Object.entries(d.lead_status).map(([s, n]) => <span key={s}><StatusBadge s={s} /> <b>{n}</b></span>)}</div></div>
      )}
      {popup && <Modal title={popup === "reports" ? "Reports not submitted" : "Geofence exceptions"} onClose={() => setPopup(null)}>{(popup === "reports" ? d.pending_reports : d.pending_exceptions).length === 0 ? <Empty>Nothing here.</Empty> : (popup === "reports" ? d.pending_reports : d.pending_exceptions).map(v => <div key={v.id} onClick={() => { setPopup(null); setOpenVisit(v.id); }} style={{ padding: "7px 0", borderTop: "1px solid #f1f5f9", cursor: "pointer" }}><b>{v.owner_name}</b> · {v.client_name} <StatusBadge s={v.status} /></div>)}</Modal>}
    </div>
  );
}
