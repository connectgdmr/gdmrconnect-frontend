import React, { useCallback, useEffect, useMemo, useState } from "react";
import { TbBell, TbPlus, TbMapPin, TbSearch } from "react-icons/tb";
import {
  useSalesApi, Modal, Field, inp, grid2, Notice, Tile, StatusBadge, Badge, fmtDate, fmtDT, fmtMin, todayISO, addDays, Empty, getPosition,
} from "./salesShared";
import { VisitsTab, CheckInModal, CheckOutFlow, VisitDetail, TeamTab } from "./SalesVisits";
import { ReportsTab, SettingsTab } from "./SalesAdmin";

// Sales Activity & Field Visits — one module: dashboard, leads, appointments, field visits (GPS + selfie), follow-ups,
// team monitoring for managers, reports, and settings for admins.
export default function SalesActivity({ token, role = "employee" }) {
  const { call, queue, sync, discard } = useSalesApi(token);
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState("dashboard");
  const [notifs, setNotifs] = useState({ unread: 0, items: [] });
  const [showNotifs, setShowNotifs] = useState(false);
  const [toast, setToast] = useState("");
  const [tick, setTick] = useState(0);                       // bump to make child tabs reload
  const [openVisit, setOpenVisit] = useState(null);
  const [checkIn, setCheckIn] = useState(null);              // null | {appointment?}
  const [checkOut, setCheckOut] = useState(null);            // visit object
  const refresh = useCallback(() => setTick(t => t + 1), []);
  const say = useCallback((m) => { setToast(m); setTimeout(() => setToast(""), 5000); }, []);

  const loadMe = useCallback(async () => { const r = await call("GET", "/sales/me"); if (r.ok) setMe(r.data); }, [call]);
  useEffect(() => { loadMe(); }, [loadMe]);
  const loadNotifs = useCallback(async () => { const r = await call("GET", "/sales/notifications"); if (r.ok) setNotifs(r.data); }, [call]);
  useEffect(() => { loadNotifs(); const id = setInterval(loadNotifs, 60000); return () => clearInterval(id); }, [loadNotifs]);
  useEffect(() => { if (queue.length === 0) refresh(); }, [queue.length, refresh]);

  const tabs = useMemo(() => {
    const t = [["dashboard", "Dashboard"], ["leads", "Leads"], ["appointments", "Appointments"], ["visits", "Field visits"], ["followups", "Follow-ups"]];
    if (me?.can_review) t.push(["team", "Team"]);
    t.push(["reports", "Reports"]);
    if (me?.is_admin) t.push(["settings", "Settings"]);
    return t;
  }, [me]);

  if (!me) return <div className="card" style={{ marginTop: 16 }}><Empty>Loading Sales Activity…</Empty></div>;
  if (!me.consented) return <ConsentGate me={me} call={call} onDone={loadMe} />;

  const props = { call, me, say, refresh, tick, setOpenVisit, setCheckIn, setCheckOut, role };

  return (
    <div style={{ marginTop: 16 }}>
      <div className="card" style={{ marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h3 style={{ margin: 0, color: "var(--brand)" }}>Sales Activity</h3>
          <p className="small" style={{ margin: "4px 0 0" }}>Leads, client appointments and field visits with GPS &amp; selfie proof — all in one place.</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", position: "relative" }}>
          <button className="btn" onClick={() => setCheckIn({})} style={{ display: "flex", gap: 6, alignItems: "center" }}><TbMapPin /> Check in at client</button>
          <button className="btn ghost" aria-label="Notifications" onClick={() => { setShowNotifs(s => !s); if (!showNotifs && notifs.unread) call("POST", "/sales/notifications/read").then(loadNotifs); }} style={{ position: "relative", padding: "9px 12px" }}>
            <TbBell size={18} />
            {notifs.unread > 0 && <span style={{ position: "absolute", top: -6, right: -6, background: "#dc2626", color: "#fff", borderRadius: 10, fontSize: 10.5, fontWeight: 800, padding: "1px 6px" }}>{notifs.unread}</span>}
          </button>
          {showNotifs && (
            <>
              <div onClick={() => setShowNotifs(false)} style={{ position: "fixed", inset: 0, zIndex: 40 }} />
              <div style={{ position: "absolute", right: 0, top: 46, width: 340, maxWidth: "90vw", maxHeight: 380, overflowY: "auto", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, boxShadow: "0 12px 32px rgba(15,23,42,.2)", zIndex: 50 }}>
                {notifs.items.length === 0 ? <Empty>No notifications yet.</Empty> : notifs.items.map(n => (
                  <div key={n.id} style={{ padding: "10px 14px", borderBottom: "1px solid #f1f5f9", background: n.read ? "#fff" : "#f0f9ff" }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{n.title}</div>
                    <div style={{ fontSize: 12.5, color: "#475569" }}>{n.body}</div>
                    <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>{fmtDT(n.created_at)}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {queue.length > 0 && (
        <div className="card" style={{ marginBottom: 12, borderLeft: "4px solid #d97706" }}>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{queue.length} item{queue.length > 1 ? "s" : ""} saved on this device, waiting to be sent</div>
          {queue.map(q => (
            <div key={q.id} className="small" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
              <span>{q.path.replace("/sales/", "").replace("visits/checkin", "check-in")} · {fmtDT(q.at)}</span>
              {q.error && <span style={{ color: "#b91c1c" }}>— {q.error}</span>}
              {q.error && <button className="btn ghost" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => discard(q.id)}>Discard</button>}
            </div>
          ))}
          <button className="btn ghost" style={{ marginTop: 8, fontSize: 12, padding: "5px 12px" }} onClick={() => sync().then(n => say(n ? `Sent ${n} item(s).` : "Still offline — will retry automatically."))}>Send now</button>
        </div>
      )}
      {toast && <Notice kind="ok">{toast}</Notice>}

      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 14, borderBottom: "1px solid #e2e8f0" }}>
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} style={{ border: "none", background: "transparent", padding: "9px 14px", cursor: "pointer", fontWeight: 700, fontSize: 13.5, color: tab === k ? "var(--brand)" : "#64748b", borderBottom: tab === k ? "3px solid var(--brand)" : "3px solid transparent" }}>{l}</button>
        ))}
      </div>

      {tab === "dashboard" && <Dashboard {...props} goto={setTab} />}
      {tab === "leads" && <LeadsTab {...props} />}
      {tab === "appointments" && <AppointmentsTab {...props} />}
      {tab === "visits" && <VisitsTab {...props} />}
      {tab === "followups" && <FollowupsTab {...props} />}
      {tab === "team" && me.can_review && <TeamTab {...props} />}
      {tab === "reports" && <ReportsTab {...props} />}
      {tab === "settings" && me.is_admin && <SettingsTab {...props} />}

      {checkIn && <CheckInModal {...props} start={checkIn} onClose={() => setCheckIn(null)} />}
      {checkOut && <CheckOutFlow {...props} visit={checkOut} onClose={() => setCheckOut(null)} />}
      {openVisit && <VisitDetail {...props} id={openVisit} onClose={() => setOpenVisit(null)} />}
    </div>
  );
}

function ConsentGate({ me, call, onDone }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="card" style={{ marginTop: 16, maxWidth: 640 }}>
      <h3 style={{ marginTop: 0, color: "var(--brand)" }}>Location &amp; photo consent</h3>
      <p style={{ lineHeight: 1.6, color: "#334155" }}>{me.consent_text}</p>
      <ul className="small" style={{ lineHeight: 1.7 }}>
        <li>GPS location + time are captured only when you check in or out of a client visit.</li>
        <li>The selfie is taken live with your camera at the client site.</li>
        <li>Visits cannot be edited after submission — corrections go through your manager.</li>
      </ul>
      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await call("POST", "/sales/consent"); await onDone(); }}>I understand and agree</button>
    </div>
  );
}

// ───────────────────────── Dashboard ─────────────────────────
function Dashboard({ call, tick, goto, setOpenVisit, setCheckOut, setCheckIn }) {
  const [d, setD] = useState(null);
  useEffect(() => { call("GET", "/sales/dashboard").then(r => r.ok && setD(r.data)); }, [call, tick]);
  if (!d) return <Empty>Loading…</Empty>;
  const t = d.today, m = d.month, tg = d.targets;
  const bar = (done, goal, color) => {
    const p = goal ? Math.min(100, Math.round(100 * done / goal)) : 0;
    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 700 }}><span>{done} of {goal}</span><span>{p}%</span></div>
        <div style={{ height: 8, background: "#e2e8f0", borderRadius: 6, marginTop: 4 }}><div style={{ width: `${p}%`, height: 8, background: color, borderRadius: 6 }} /></div>
      </div>
    );
  };
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {d.active_visit && (
        <div className="card" style={{ borderLeft: "5px solid #d97706", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div><div style={{ fontWeight: 800 }}>You are checked in at {d.active_visit.client_name}</div><div className="small">since {fmtDT(d.active_visit.checkin?.at)}</div></div>
          <button className="btn" onClick={() => setCheckOut(d.active_visit)}>Check out</button>
        </div>
      )}
      {d.reminders.length > 0 && (
        <div className="card">
          <div style={{ fontWeight: 800, marginBottom: 6 }}>Reminders</div>
          {d.reminders.map(r => (
            <div key={r.kind + r.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", borderTop: "1px solid #f1f5f9", fontSize: 13.5, color: r.overdue || r.kind === "report" || r.kind === "checkout" ? "#b91c1c" : "#0f172a" }}>
              <span>{r.text}</span>
              {r.kind === "report" && <button className="btn ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => setOpenVisit(r.id)}>Open</button>}
              {r.kind === "followup" && <button className="btn ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => goto("followups")}>Open</button>}
              {r.kind === "appointment" && <button className="btn ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => setCheckIn({ appointment_id: r.id })}>Check in</button>}
            </div>
          ))}
        </div>
      )}
      <div>
        <div style={{ fontWeight: 800, margin: "0 0 8px" }}>Today</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          <Tile label="Leads generated" value={t.leads} onClick={() => goto("leads")} />
          <Tile label="Appointments" value={t.appointments} sub={`${t.upcoming} upcoming`} onClick={() => goto("appointments")} color="#2563eb" />
          <Tile label="Meetings completed" value={t.meetings} onClick={() => goto("visits")} color="#16a34a" />
          <Tile label="Field visits" value={t.field_visits} onClick={() => goto("visits")} color="#7c3aed" />
          <Tile label="Cancelled / postponed" value={`${t.cancelled} / ${t.postponed}`} color="#d97706" />
          <Tile label="Follow-ups pending" value={t.followups_pending} sub={`${t.followups_done} done today`} onClick={() => goto("followups")} alert={t.followups_overdue > 0} />
          <Tile label="Reports pending" value={t.pending_reports} alert={t.pending_reports > 0} onClick={() => goto("visits")} />
        </div>
      </div>
      <div className="card">
        <div style={{ fontWeight: 800, marginBottom: 10 }}>This month — target vs achievement</div>
        <div style={grid2}>
          <div><div className="small" style={{ marginBottom: 4 }}>Leads generated</div>{bar(tg.leads_done, tg.leads, "var(--brand)")}</div>
          <div><div className="small" style={{ marginBottom: 4 }}>Outdoor meetings completed</div>{bar(tg.meetings_done, tg.meetings, "#16a34a")}</div>
        </div>
        <div className="small" style={{ marginTop: 10, color: "#64748b" }}>
          {m.appointments} appointments · {m.field_visits} field visits · {m.followups_done} follow-ups completed · {m.cancelled} cancelled · {m.postponed} postponed · conversion {m.conversion_pct}% · avg meeting {fmtMin(m.avg_duration_min)}
        </div>
      </div>
      <div style={grid2}>
        <div className="card">
          <div style={{ fontWeight: 800, marginBottom: 6 }}>Upcoming appointments</div>
          {d.upcoming_appointments.length === 0 ? <Empty>Nothing scheduled.</Empty> : d.upcoming_appointments.map(a => (
            <div key={a.id} style={{ padding: "7px 0", borderTop: "1px solid #f1f5f9", fontSize: 13.5, display: "flex", justifyContent: "space-between", gap: 8 }}>
              <div><b>{a.company}</b><div className="small">{fmtDate(a.date)} · {a.time} · {a.location}</div></div>
              <StatusBadge s={a.state} />
            </div>
          ))}
        </div>
        <div className="card">
          <div style={{ fontWeight: 800, marginBottom: 6 }}>Today's field visits</div>
          {d.todays_visits.length === 0 ? <Empty>No visits yet today.</Empty> : d.todays_visits.map(v => (
            <div key={v.id} onClick={() => setOpenVisit(v.id)} style={{ padding: "7px 0", borderTop: "1px solid #f1f5f9", fontSize: 13.5, display: "flex", justifyContent: "space-between", gap: 8, cursor: "pointer" }}>
              <div><b>{v.client_name}</b><div className="small">{fmtDT(v.checkin?.at)}{v.duration_min != null ? ` · ${fmtMin(v.duration_min)}` : ""}</div></div>
              <StatusBadge s={v.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Leads ─────────────────────────
const EMPTY_LEAD = { company: "", contact_person: "", phone: "", email: "", location: "", industry: "", source: "", product_interest: "", lead_date: todayISO(), description: "", requirement: "", status: "New Lead" };

function LeadsTab({ call, me, tick, refresh, say }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [owner, setOwner] = useState("");
  const [people, setPeople] = useState([]);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null);
  useEffect(() => { if (me.can_review) call("GET", "/sales/people").then(r => r.ok && setPeople(r.data)); }, [call, me.can_review]);
  useEffect(() => {
    const p = new URLSearchParams(); if (q) p.set("q", q); if (status) p.set("status", status); if (owner) p.set("owner_id", owner);
    const id = setTimeout(() => call("GET", `/sales/leads?${p}`).then(r => r.ok && setRows(r.data)), q ? 250 : 0);
    return () => clearTimeout(id);
  }, [call, q, status, owner, tick]);
  return (
    <div className="card">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 200px" }}>
          <TbSearch style={{ position: "absolute", left: 10, top: 11, color: "#94a3b8" }} />
          <input className="modern-input" style={{ ...inp, paddingLeft: 32 }} placeholder="Search company, contact, phone…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <select className="modern-input" style={{ margin: 0, maxWidth: 190 }} value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All statuses</option>{me.lists.lead_statuses.map(s => <option key={s}>{s}</option>)}
        </select>
        {me.can_review && <select className="modern-input" style={{ margin: 0, maxWidth: 190 }} value={owner} onChange={e => setOwner(e.target.value)}>
          <option value="">Everyone</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>}
        <button className="btn" onClick={() => setAdding(true)} style={{ display: "flex", gap: 6, alignItems: "center" }}><TbPlus /> Add lead</button>
      </div>
      {!rows ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No leads yet. Add your first lead.</Empty> : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead><tr style={{ textAlign: "left", color: "#64748b", fontSize: 11.5, textTransform: "uppercase" }}>
              <th style={{ padding: 8 }}>Company</th><th>Contact</th><th>Source</th><th>Date</th>{me.can_review && <th>Owner</th>}<th>Status</th></tr></thead>
            <tbody>{rows.map(l => (
              <tr key={l.id} onClick={() => setOpen(l.id)} style={{ borderTop: "1px solid #f1f5f9", cursor: "pointer" }}>
                <td style={{ padding: 8 }}><b>{l.company}</b><div className="small">{l.location}</div></td>
                <td>{l.contact_person}<div className="small">{l.phone}</div></td>
                <td>{l.source}</td><td>{fmtDate(l.lead_date)}</td>{me.can_review && <td>{l.owner_name}</td>}
                <td><StatusBadge s={l.status} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {adding && <LeadForm call={call} me={me} onClose={() => setAdding(false)} onDone={(m) => { setAdding(false); say(m); refresh(); }} />}
      {open && <LeadDetail call={call} me={me} id={open} onClose={() => setOpen(null)} refresh={refresh} say={say} />}
    </div>
  );
}

function LeadForm({ call, me, onClose, onDone }) {
  const [f, setF] = useState(EMPTY_LEAD);
  const [err, setErr] = useState("");
  const [dup, setDup] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(""); setDup(null);
    const r = await call("POST", "/sales/leads", f, { queue: true });
    setBusy(false);
    if (r.ok) return onDone(r.data?.message || "Lead added.");
    if (r.status === 409) setDup(r.data?.duplicate);
    setErr(r.data?.message || "Could not save the lead.");
  };
  return (
    <Modal title="Add a lead" onClose={onClose} width={680}>
      <form onSubmit={submit}>
        <div style={grid2}>
          <Field label="Lead / company name *"><input className="modern-input" style={inp} value={f.company} onChange={set("company")} required /></Field>
          <Field label="Contact person *"><input className="modern-input" style={inp} value={f.contact_person} onChange={set("contact_person")} required /></Field>
          <Field label="Contact number *"><input className="modern-input" style={inp} value={f.phone} onChange={set("phone")} required inputMode="tel" /></Field>
          <Field label="Email address *"><input className="modern-input" style={inp} type="email" value={f.email} onChange={set("email")} required /></Field>
          <Field label="Company location *"><input className="modern-input" style={inp} value={f.location} onChange={set("location")} required /></Field>
          <Field label="Business / industry type *"><input className="modern-input" style={inp} value={f.industry} onChange={set("industry")} required /></Field>
          <Field label="Source of lead *"><select className="modern-input" style={inp} value={f.source} onChange={set("source")} required><option value="">Select…</option>{me.lists.sources.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Product / service interested in *"><input className="modern-input" style={inp} value={f.product_interest} onChange={set("product_interest")} required /></Field>
          <Field label="Date of lead generation *"><input className="modern-input" style={inp} type="date" value={f.lead_date} onChange={set("lead_date")} max={todayISO()} required /></Field>
          <Field label="Lead status *"><select className="modern-input" style={inp} value={f.status} onChange={set("status")}>{me.lists.lead_statuses.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Lead description *" wide><textarea className="modern-input" style={{ ...inp, minHeight: 56 }} value={f.description} onChange={set("description")} required /></Field>
          <Field label="Initial requirement / enquiry *" wide><textarea className="modern-input" style={{ ...inp, minHeight: 56 }} value={f.requirement} onChange={set("requirement")} required /></Field>
        </div>
        {err && <Notice kind={dup ? "warn" : "err"}>{err}</Notice>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save lead"}</button>
        </div>
      </form>
    </Modal>
  );
}

function LeadDetail({ call, me, id, onClose, refresh, say }) {
  const [l, setL] = useState(null);
  const [status, setStatus] = useState("");
  const [remarks, setRemarks] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [people, setPeople] = useState([]);
  const [sub, setSub] = useState(null);       // "followup" | "appointment"
  const load = useCallback(() => call("GET", `/sales/leads/${id}`).then(r => { if (r.ok) { setL(r.data); setStatus(r.data.status); } }), [call, id]);
  useEffect(() => { load(); if (me.can_review) call("GET", "/sales/people").then(r => r.ok && setPeople(r.data)); }, [load, call, me.can_review]);
  if (!l) return <Modal title="Lead" onClose={onClose}><Empty>Loading…</Empty></Modal>;
  const act = async (path, body, okMsg) => { setErr(""); const r = await call("POST", `/sales/leads/${id}/${path}`, body); if (r.ok) { setRemarks(""); setNote(""); await load(); refresh(); say(okMsg); } else setErr(r.data?.message || "Failed."); };
  return (
    <Modal title={l.company} onClose={onClose} width={700}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}><StatusBadge s={l.status} /><span className="small">Owner: {l.owner_name} · Lead date {fmtDate(l.lead_date)}</span></div>
      <div style={{ ...grid2, fontSize: 13.5 }}>
        <div><b>Contact:</b> {l.contact_person}<br />{l.phone}<br />{l.email}</div>
        <div><b>Location:</b> {l.location}<br /><b>Industry:</b> {l.industry}<br /><b>Source:</b> {l.source}</div>
        <div><b>Interested in:</b> {l.product_interest}</div>
      </div>
      <div style={{ fontSize: 13.5, marginTop: 8 }}><b>Description:</b> {l.description}<br /><b>Requirement:</b> {l.requirement}</div>

      <div style={{ marginTop: 14, padding: 12, background: "#f8fafc", borderRadius: 10 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Update status</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className="modern-input" style={{ margin: 0, maxWidth: 200 }} value={status} onChange={e => setStatus(e.target.value)}>{me.lists.lead_statuses.map(s => <option key={s}>{s}</option>)}</select>
          <input className="modern-input" style={{ margin: 0, flex: "1 1 200px" }} placeholder="Remarks (required)" value={remarks} onChange={e => setRemarks(e.target.value)} />
          <button className="btn" onClick={() => act("status", { status, remarks }, "Status updated.")} disabled={status === l.status}>Save</button>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input className="modern-input" style={{ margin: 0, flex: 1 }} placeholder="Add a note or remark" value={note} onChange={e => setNote(e.target.value)} />
          <button className="btn ghost" onClick={() => note.trim() && act("note", { text: note }, "Note added.")}>Add note</button>
        </div>
        {me.can_review && people.length > 0 && (
          <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center" }}>
            <span className="small">Assign to</span>
            <select className="modern-input" style={{ margin: 0, maxWidth: 220 }} defaultValue="" onChange={e => e.target.value && act("assign", { user_id: e.target.value }, "Lead assigned.")}>
              <option value="">Choose…</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button className="btn ghost" style={{ fontSize: 12.5 }} onClick={() => setSub("followup")}>+ Follow-up</button>
          <button className="btn ghost" style={{ fontSize: 12.5 }} onClick={() => setSub("appointment")}>+ Appointment</button>
        </div>
        {err && <Notice kind="err">{err}</Notice>}
      </div>

      {(l.followups?.length > 0 || l.appointments?.length > 0) && (
        <div style={{ marginTop: 12, fontSize: 13 }}>
          {l.appointments.map(a => <div key={a.id}>📅 {fmtDate(a.date)} {a.time} — {a.meeting_type} <StatusBadge s={a.status} /></div>)}
          {l.followups.map(f => <div key={f.id}>⏰ {fmtDate(f.due_date)} — {f.note} <Badge text={f.status === "Done" ? "Done" : f.overdue ? "Overdue" : "Open"} tone={f.status === "Done" ? "green" : f.overdue ? "red" : "blue"} /></div>)}
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Activity history</div>
        {[...l.history].reverse().map((h, i) => (
          <div key={i} style={{ borderLeft: "3px solid #cbd5e1", padding: "2px 0 8px 10px", fontSize: 13 }}>
            <b>{h.action}</b>{h.remarks ? <> — {h.remarks}</> : null}
            <div className="small" style={{ color: "#94a3b8" }}>{h.by_name} · {fmtDT(h.at)}</div>
          </div>
        ))}
      </div>
      {sub === "followup" && <FollowupForm call={call} lead={l} onClose={() => setSub(null)} onDone={() => { setSub(null); load(); refresh(); say("Follow-up added."); }} />}
      {sub === "appointment" && <AppointmentForm call={call} me={me} lead={l} onClose={() => setSub(null)} onDone={() => { setSub(null); load(); refresh(); say("Appointment scheduled."); }} />}
    </Modal>
  );
}

// ───────────────────────── Appointments ─────────────────────────
function AppointmentForm({ call, me, lead, onClose, onDone }) {
  const [f, setF] = useState({ company: lead?.company || "", contact_person: lead?.contact_person || "", phone: lead?.phone || "", location: lead?.location || "", purpose: "", meeting_type: "", date: todayISO(), time: "10:00", remarks: "", lead_id: lead?.id || "", client_lat: null, client_lng: null });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinMsg, setPinMsg] = useState("");
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  const pin = async () => { setPinMsg("Getting location…"); try { const p = await getPosition(); setF(x => ({ ...x, client_lat: p.lat, client_lng: p.lng })); setPinMsg(`Pinned (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})`); } catch (e) { setPinMsg(e.message); } };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await call("POST", "/sales/appointments", f, { queue: true });
    setBusy(false);
    if (r.ok) onDone(); else setErr(r.data?.message || "Could not schedule.");
  };
  return (
    <Modal title="Schedule a client appointment" onClose={onClose} width={640}>
      <form onSubmit={submit}>
        <div style={grid2}>
          <Field label="Client / company *"><input className="modern-input" style={inp} value={f.company} onChange={set("company")} required /></Field>
          <Field label="Contact person *"><input className="modern-input" style={inp} value={f.contact_person} onChange={set("contact_person")} required /></Field>
          <Field label="Contact number *"><input className="modern-input" style={inp} value={f.phone} onChange={set("phone")} required inputMode="tel" /></Field>
          <Field label="Meeting type *"><select className="modern-input" style={inp} value={f.meeting_type} onChange={set("meeting_type")} required><option value="">Select…</option>{me.lists.meeting_types.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Meeting date *"><input className="modern-input" style={inp} type="date" min={todayISO()} value={f.date} onChange={set("date")} required /></Field>
          <Field label="Time *"><input className="modern-input" style={inp} type="time" value={f.time} onChange={set("time")} required /></Field>
          <Field label="Meeting location *" wide><input className="modern-input" style={inp} value={f.location} onChange={set("location")} required /></Field>
          <Field label="Purpose of meeting *" wide><input className="modern-input" style={inp} value={f.purpose} onChange={set("purpose")} required /></Field>
          <Field label="Remarks" wide><input className="modern-input" style={inp} value={f.remarks} onChange={set("remarks")} /></Field>
        </div>
        <div style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn ghost" style={{ fontSize: 12.5 }} onClick={pin}><TbMapPin /> Pin client location (GPS)</button>
          <span className="small">{pinMsg || "Optional — stand at the client's office to pin it; used to verify your check-in distance later."}</span>
        </div>
        {err && <Notice kind="err">{err}</Notice>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? "Saving…" : "Schedule"}</button>
        </div>
      </form>
    </Modal>
  );
}

function ReasonModal({ title, cta, onClose, onSubmit, withDate }) {
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("10:00");
  const [err, setErr] = useState("");
  return (
    <Modal title={title} onClose={onClose} width={440}>
      {withDate && <div style={grid2}><Field label="New date"><input className="modern-input" style={inp} type="date" min={todayISO()} value={date} onChange={e => setDate(e.target.value)} /></Field><Field label="New time"><input className="modern-input" style={inp} type="time" value={time} onChange={e => setTime(e.target.value)} /></Field></div>}
      <Field label="Reason (required)"><textarea className="modern-input" style={{ ...inp, minHeight: 70 }} value={reason} onChange={e => setReason(e.target.value)} /></Field>
      {err && <Notice kind="err">{err}</Notice>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
        <button className="btn ghost" onClick={onClose}>Back</button>
        <button className="btn" onClick={async () => { if (!reason.trim()) return setErr("Please give a reason."); const m = await onSubmit({ reason, date, time }); if (m) setErr(m); }}>{cta}</button>
      </div>
    </Modal>
  );
}

function AppointmentsTab({ call, me, tick, refresh, say, setCheckIn }) {
  const [view, setView] = useState("week");              // day | week | all
  const [anchor, setAnchor] = useState(todayISO());
  const [rows, setRows] = useState(null);
  const [adding, setAdding] = useState(false);
  const [act, setAct] = useState(null);                  // {kind, appt}
  const span = view === "day" ? [anchor, anchor] : view === "week" ? [anchor, addDays(anchor, 6)] : [addDays(todayISO(), -30), addDays(todayISO(), 90)];
  useEffect(() => { call("GET", `/sales/appointments?from=${span[0]}&to=${span[1]}`).then(r => r.ok && setRows(r.data)); }, [call, span[0], span[1], tick]);   // eslint-disable-line react-hooks/exhaustive-deps
  const days = useMemo(() => { const g = {}; (rows || []).forEach(a => { (g[a.date] = g[a.date] || []).push(a); }); return Object.entries(g).sort(); }, [rows]);
  const submit = async (body) => {
    const path = `/sales/appointments/${act.appt.id}/${act.kind}`;
    const r = await call("POST", path, act.kind === "cancel" ? { reason: body.reason } : body);
    if (r.ok) { setAct(null); say(r.data.message); refresh(); return ""; }
    return r.data?.message || "Failed.";
  };
  return (
    <div className="card">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        {["day", "week", "all"].map(v => <button key={v} className={view === v ? "btn" : "btn ghost"} style={{ padding: "6px 14px", fontSize: 12.5 }} onClick={() => setView(v)}>{v === "day" ? "Daily" : v === "week" ? "Weekly" : "All"}</button>)}
        {view !== "all" && <>
          <button className="btn ghost" style={{ padding: "6px 10px" }} onClick={() => setAnchor(addDays(anchor, view === "day" ? -1 : -7))}>‹</button>
          <b style={{ fontSize: 13.5 }}>{fmtDate(span[0])}{view === "week" ? ` – ${fmtDate(span[1])}` : ""}</b>
          <button className="btn ghost" style={{ padding: "6px 10px" }} onClick={() => setAnchor(addDays(anchor, view === "day" ? 1 : 7))}>›</button>
          <button className="btn ghost" style={{ padding: "6px 10px", fontSize: 12 }} onClick={() => setAnchor(todayISO())}>Today</button>
        </>}
        <div style={{ flex: 1 }} />
        <button className="btn" onClick={() => setAdding(true)} style={{ display: "flex", gap: 6, alignItems: "center" }}><TbPlus /> New appointment</button>
      </div>
      {!rows ? <Empty>Loading…</Empty> : days.length === 0 ? <Empty>No appointments in this period.</Empty> : days.map(([date, list]) => (
        <div key={date} style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 800, fontSize: 13, color: date === todayISO() ? "var(--brand)" : "#475569", marginBottom: 4 }}>{new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}{date === todayISO() ? " · Today" : ""}</div>
          {list.map(a => (
            <div key={a.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: "9px 12px", marginBottom: 6, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700 }}>{a.time} · {a.company} <StatusBadge s={a.state} /></div>
                <div className="small">{a.meeting_type} · {a.location} · {a.contact_person} {a.phone}</div>
                <div className="small">{a.purpose}{me.can_review && a.owner_name ? ` · ${a.owner_name}` : ""}{a.cancel_reason ? ` · Cancelled: ${a.cancel_reason}` : ""}</div>
              </div>
              {["Scheduled", "Rescheduled"].includes(a.status) && (
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {a.date === todayISO() && <button className="btn" style={{ fontSize: 12, padding: "6px 12px" }} onClick={() => setCheckIn({ appointment_id: a.id })}>Check in</button>}
                  <button className="btn ghost" style={{ fontSize: 12, padding: "5px 10px" }} onClick={() => setAct({ kind: "reschedule", appt: a })}>Reschedule</button>
                  <button className="btn ghost" style={{ fontSize: 12, padding: "5px 10px", color: "#b91c1c", borderColor: "#b91c1c" }} onClick={() => setAct({ kind: "cancel", appt: a })}>Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
      {adding && <AppointmentForm call={call} me={me} onClose={() => setAdding(false)} onDone={() => { setAdding(false); say("Appointment scheduled."); refresh(); }} />}
      {act && <ReasonModal title={act.kind === "cancel" ? `Cancel ${act.appt.company}` : `Reschedule ${act.appt.company}`} cta={act.kind === "cancel" ? "Cancel appointment" : "Reschedule"} withDate={act.kind === "reschedule"} onClose={() => setAct(null)} onSubmit={submit} />}
    </div>
  );
}

// ───────────────────────── Follow-ups ─────────────────────────
function FollowupForm({ call, lead, onClose, onDone }) {
  const [f, setF] = useState({ lead_id: lead?.id || "", client: lead?.company || "", due_date: addDays(todayISO(), 1), note: "" });
  const [leads, setLeads] = useState([]);
  const [err, setErr] = useState("");
  useEffect(() => { if (!lead) call("GET", "/sales/leads").then(r => r.ok && setLeads(r.data)); }, [call, lead]);
  const submit = async (e) => { e.preventDefault(); const r = await call("POST", "/sales/followups", f, { queue: true }); if (r.ok) onDone(); else setErr(r.data?.message || "Could not save."); };
  return (
    <Modal title="Add a follow-up" onClose={onClose} width={480}>
      <form onSubmit={submit}>
        <div style={{ display: "grid", gap: 10 }}>
          {!lead && <Field label="Lead"><select className="modern-input" style={inp} value={f.lead_id} onChange={e => { const l = leads.find(x => x.id === e.target.value); setF({ ...f, lead_id: e.target.value, client: l?.company || f.client }); }}><option value="">Not linked to a lead</option>{leads.map(l => <option key={l.id} value={l.id}>{l.company}</option>)}</select></Field>}
          {!f.lead_id && <Field label="Client name"><input className="modern-input" style={inp} value={f.client} onChange={e => setF({ ...f, client: e.target.value })} /></Field>}
          <Field label="Follow-up date *"><input className="modern-input" style={inp} type="date" min={todayISO()} value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} required /></Field>
          <Field label="What needs to be done *"><textarea className="modern-input" style={{ ...inp, minHeight: 60 }} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} required /></Field>
        </div>
        {err && <Notice kind="err">{err}</Notice>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn">Save</button></div>
      </form>
    </Modal>
  );
}

function FollowupsTab({ call, me, tick, refresh, say }) {
  const [filter, setFilter] = useState("open");
  const [rows, setRows] = useState(null);
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState(null);
  const [outcome, setOutcome] = useState("");
  const [err, setErr] = useState("");
  const [owner, setOwner] = useState("");
  const [people, setPeople] = useState([]);
  useEffect(() => { if (me.can_review) call("GET", "/sales/people").then(r => r.ok && setPeople(r.data)); }, [call, me.can_review]);
  useEffect(() => { call("GET", `/sales/followups?filter=${filter}${owner ? `&owner_id=${owner}` : ""}`).then(r => r.ok && setRows(r.data)); }, [call, filter, owner, tick]);
  return (
    <div className="card">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        {[["open", "Pending"], ["overdue", "Overdue"], ["done", "Completed"]].map(([k, l]) => <button key={k} className={filter === k ? "btn" : "btn ghost"} style={{ padding: "6px 14px", fontSize: 12.5 }} onClick={() => setFilter(k)}>{l}</button>)}
        {me.can_review && <select className="modern-input" style={{ margin: 0, maxWidth: 190 }} value={owner} onChange={e => setOwner(e.target.value)}><option value="">Everyone</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
        <div style={{ flex: 1 }} />
        <button className="btn" onClick={() => setAdding(true)} style={{ display: "flex", gap: 6, alignItems: "center" }}><TbPlus /> Add follow-up</button>
      </div>
      {!rows ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>Nothing here.</Empty> : rows.map(f => (
        <div key={f.id} style={{ border: "1px solid #e2e8f0", borderLeft: `4px solid ${f.overdue ? "#dc2626" : f.status === "Done" ? "#16a34a" : "#2563eb"}`, borderRadius: 10, padding: "9px 12px", marginBottom: 6, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontWeight: 700 }}>{f.client || "Client"} <Badge text={f.status === "Done" ? "Done" : f.overdue ? "Overdue" : `Due ${fmtDate(f.due_date)}`} tone={f.status === "Done" ? "green" : f.overdue ? "red" : "blue"} /></div>
            <div className="small">{f.note}{me.can_review ? ` · ${f.owner_name}` : ""}</div>
            {f.outcome && <div className="small" style={{ color: "#166534" }}>Outcome: {f.outcome}</div>}
          </div>
          {f.status === "Open" && f.owner_id === me.user_id && <button className="btn ghost" style={{ fontSize: 12.5, padding: "5px 12px" }} onClick={() => { setDone(f); setOutcome(""); setErr(""); }}>Mark done</button>}
        </div>
      ))}
      {adding && <FollowupForm call={call} onClose={() => setAdding(false)} onDone={() => { setAdding(false); say("Follow-up added."); refresh(); }} />}
      {done && (
        <Modal title={`Follow-up: ${done.client}`} onClose={() => setDone(null)} width={440}>
          <Field label="Outcome of this follow-up *"><textarea className="modern-input" style={{ ...inp, minHeight: 70 }} value={outcome} onChange={e => setOutcome(e.target.value)} /></Field>
          {err && <Notice kind="err">{err}</Notice>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
            <button className="btn ghost" onClick={() => setDone(null)}>Back</button>
            <button className="btn" onClick={async () => { const r = await call("POST", `/sales/followups/${done.id}/complete`, { outcome }); if (r.ok) { setDone(null); say("Follow-up completed."); refresh(); } else setErr(r.data?.message || "Failed."); }}>Complete</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
