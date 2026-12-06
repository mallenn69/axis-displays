import { useEffect, useRef, useState } from "react";
import { RefreshCw, ArrowUpRight, AlertCircle } from "lucide-react";
import { leadApi } from "@/lib/lead-api";
import { funnelCopy as copy, type BookingPartial, type FunnelStats } from "@/config/booking-funnel";
import "./booking-funnel-dashboard.css";
const percent = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");
export function BookingFunnelDashboard({ demo = false }: { demo?: boolean }) {
  const [data, setData] = useState<FunnelStats | null>(null),
    [days, setDays] = useState("30"),
    [device, setDevice] = useState("all"),
    [source, setSource] = useState("all"),
    [includeInternal, setIncludeInternal] = useState(false),
    [networkBusy, setNetworkBusy] = useState(false),
    [networkIP, setNetworkIP] = useState(""),
    [networkLabel, setNetworkLabel] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const generation = useRef(0);
  async function load() {
    const version = ++generation.current;
    setBusy(true);
    setError("");
    setData(null);
    try {
      const result = await leadApi<FunnelStats>(
        `funnel?${new URLSearchParams({ days, device, source, include_internal: String(includeInternal) })}`,
      );
      if (version === generation.current) setData(result);
    } catch (e) {
      if (version === generation.current)
        setError(e instanceof Error ? e.message : "Unable to load booking analytics.");
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }
  async function updateNetwork(action: "add_current" | "add" | "remove", ip?: string) {
    setNetworkBusy(true);
    setError("");
    try {
      await leadApi("internal-networks", {
        method: "POST", body: { action, ip, label: networkLabel || "Testing bot" },
      });
      setNetworkIP(""); setNetworkLabel("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update network exclusions.");
    } finally { setNetworkBusy(false); }
  }
  useEffect(() => {
    if (!demo) void load();
    return () => {
      generation.current++;
    };
  }, [days, device, source, includeInternal, demo]);
  if (demo)
    return (
      <p className="cc-notice">
        Sign in to view real booking funnel activity. Demo visits are not recorded.
      </p>
    );
  return (
    <section className="bf-dashboard" aria-label="Booking funnel analytics">
      <div className="bf-toolbar">
        <div className="bf-filters">
          <label>
            Date range
            <select value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </label>
          <label>
            Device
            <select value={device} onChange={(e) => setDevice(e.target.value)}>
              <option value="all">All devices</option>
              <option>Mobile</option>
              <option>Desktop</option>
            </select>
          </label>
          <label>
            Traffic source
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="all">All sources</option>
              {Array.from(
                new Set([...(data?.source_options || []), ...(source === "all" ? [] : [source])]),
              ).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="bf-internal-toggle">
          <input type="checkbox" checked={includeInternal} onChange={(e) => setIncludeInternal(e.target.checked)} />
          Show internal traffic
        </label>
        <button className="cc-outline" disabled={busy} onClick={() => void load()}>
          <RefreshCw size={15} /> {busy ? "Loading…" : "Refresh"}
        </button>
        <a className="cc-outline" href="/book/" target="_blank" rel="noreferrer">
          Open booking page <ArrowUpRight size={15} />
        </a>
      </div>
      {error && (
        <p className="cc-error" role="alert">
          {error}
        </p>
      )}
      {busy && <p role="status">Loading booking funnel…</p>}
      {data && (
        <>
          <p className="bf-help">
            {includeInternal ? "Including" : "Excluding"} {data.internal_excluded || 0} internal visits in this view.
            IP matching applies to newly recorded visits; older visits without an IP remain included.
          </p>
          {data.can_manage_internal && <details className="bf-panel bf-network-settings">
            <summary>Internal traffic · IP exclusions</summary>
            <p className="bf-help">Exclude your public IP to filter your computer and bots on the same Wi-Fi from booking analytics and incomplete requests. This does not delete leads or change Meta/Clarity reports. Everyone sharing an excluded IP is filtered; update it if your IP changes.</p>
            <p>Your current public IP: <code>{data.current_ip || "Unavailable"}</code></p>
            <button className="cc-outline" disabled={networkBusy || !data.current_ip} onClick={() => void updateNetwork("add_current")}>Exclude my current IP</button>
            <div className="bf-network-add">
              <label>Another IP<input value={networkIP} onChange={(e) => setNetworkIP(e.target.value)} placeholder="Bot public IPv4 or IPv6" /></label>
              <label>Label<input value={networkLabel} onChange={(e) => setNetworkLabel(e.target.value)} placeholder="Testing bot" maxLength={100} /></label>
              <button className="cc-outline" disabled={networkBusy || !networkIP.trim()} onClick={() => void updateNetwork("add", networkIP)}>Exclude IP</button>
            </div>
            {(data.internal_networks || []).map((network) => <div className="bf-network-row" key={network.ip}>
              <span>{network.label} · <code>{network.ip}</code></span>
              <button className="cc-outline" disabled={networkBusy} onClick={() => void updateNetwork("remove", network.ip)}>Stop excluding</button>
            </div>)}
            {!data.internal_networks?.length && <p className="bf-help">No IP exclusions yet.</p>}
          </details>}
          <div className="bf-metrics">
            {[
              ["Visits", data.visits, "Landing-page attempts"],
              ["Started", data.started, `${percent(data.started, data.visits)} of visits`],
              ["Contact saved", data.contacts, "Confirmed by the server"],
              [
                "Date requested",
                data.requests,
                `${percent(data.requests, data.visits)} overall completion`,
              ],
            ].map(([title, value, sub]) => (
              <article key={title}>
                <span>{title}</span>
                <strong>{value}</strong>
                <small>{sub}</small>
              </article>
            ))}
          </div>
          {!data.visits && (
            <div className="bf-empty">
              <h2>Ready for your next visitor.</h2>
              <p>
                New booking-page activity will appear here. Previous visits cannot be reconstructed.
              </p>
            </div>
          )}
          <PartialRequests data={data.partials} />
          <div className="bf-grid">
            <article className="bf-panel">
              <div className="bf-panel-title">
                <div>
                  <p className="cc-kicker">THE FULL JOURNEY</p>
                  <h2>Where people get to</h2>
                </div>
                <span>{data.active} in progress</span>
              </div>
              <div className="bf-step-head">
                <span>Step</span>
                <span>Reached</span>
                <span>Stopped here</span>
              </div>
              {data.steps.map((r) => (
                <div className="bf-step" key={r.step}>
                  <div className="bf-step-name">
                    <b>{String(r.step + 1).padStart(2, "0")}</b>
                    <div>
                      <span>{copy.steps[r.step]}</span>
                      <div className="bf-meter">
                        <i
                          style={{ width: `${data.visits ? (r.visits / data.visits) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <strong>{r.visits}</strong>
                    <small>{percent(r.visits, data.visits)}</small>
                  </div>
                  <div className={r.stopped ? "bf-loss" : ""}>{r.stopped}</div>
                </div>
              ))}
              <p className="bf-help">
                Reached counts each visit once per step. “Stopped here” shows the last step of
                inactive, unfinished visits—not simply the difference between rows.
              </p>
            </article>
            <div className="bf-side">
              <article className="bf-panel">
                <p className="cc-kicker">NOT FINISHED</p>
                <h2>{data.stopped} stopped visits</h2>
                <p>
                  {data.contacts - data.requests > 0
                    ? `${Math.max(0, data.contacts - data.requests)} visits saved contact details without a final date request.`
                    : "Watch where visitors leave before finishing."}
                </p>
                <p className="bf-help">
                  In-progress visits are excluded until they have been inactive for 30 minutes. A
                  later return can change their status.
                </p>
              </article>
              <article className="bf-panel">
                <p className="cc-kicker">FORM HEALTH</p>
                <h2>
                  <AlertCircle size={20} /> {data.error_visits} visits with errors
                </h2>
                {data.errors.length ? (
                  data.errors.map((e, i) => (
                    <div className="bf-error-row" key={i}>
                      <span>
                        {copy.steps[e.step]}
                        <small>
                          {e.event === "submit_error"
                            ? "Save failed — retry needed"
                            : `Validation: ${e.detail}`}
                        </small>
                      </span>
                      <strong>{e.occurrences}</strong>
                    </div>
                  ))
                ) : (
                  <p>No validation or submission errors recorded for this view.</p>
                )}
              </article>
            </div>
          </div>
          <div className="bf-breakdowns">
            {[
              ["Traffic sources", data.sources],
              ["Campaigns", data.campaigns],
            ].map(([title, rows]) => (
              <article className="bf-panel" key={title as string}>
                <h2>{title as string}</h2>
                <div className="bf-breakdown-head">
                  <span>Name</span>
                  <span>Visits / Requests</span>
                </div>
                {(rows as FunnelStats["sources"]).length ? (
                  (rows as FunnelStats["sources"]).map((r) => (
                    <div className="bf-breakdown" key={r.label}>
                      <span>{r.label}</span>
                      <strong>
                        {r.visits} / {r.completed}
                      </strong>
                    </div>
                  ))
                ) : (
                  <p>No activity yet.</p>
                )}
              </article>
            ))}
          </div>
          <article className="bf-panel">
            <h2>Recent visits</h2>
            <p className="bf-help">
              Latest 30 visits shown by anonymous ID. Open Incomplete requests above for saved answers
              and any submitted contact details.
            </p>
            <div className="bf-table-wrap">
              <table>
                <thead>
                  <tr>
                    {[
                      "Visit",
                      "Started",
                      "Last step",
                      "Status",
                      "Device",
                      "Source / campaign",
                      "Errors",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((r) => (
                    <tr key={r.session_id}>
                      <td>{r.session_id.slice(0, 8)}{r.internal && <small>Internal</small>}</td>
                      <td>
                        {new Date(r.started_at).toLocaleString("en-US", {
                          timeZone: "America/Phoenix",
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </td>
                      <td>{copy.steps[r.last_step]}</td>
                      <td>
                        <span
                          className={`bf-status bf-${r.status.toLowerCase().replace(" ", "-")}`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td>{r.device}</td>
                      <td>
                        {r.source}
                        <small>
                          {r.campaign || "No campaign tag"}
                          {r.ad ? ` · ${r.ad}` : ""}
                        </small>
                      </td>
                      <td>{r.errors}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.recent.length && <p>No visits recorded.</p>}
            </div>
          </article>
          <p className="bf-help">{copy.note}</p>
          <p className="bf-help">{copy.coverage}</p>
          <p className="bf-help">
            Updated {new Date(data.generated_at).toLocaleTimeString()} · Times in the visit list are
            Arizona time.
          </p>
        </>
      )}
    </section>
  );
}

function PartialRequests({ data }: { data: FunnelStats["partials"] }) {
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(20);
  const rows = (data?.items || []).filter(
    (r) => filter === "all" || (filter === "contact" ? !!r.contact : r.status === "Incomplete"),
  );
  const answer = (key: string, value: string | number | boolean) =>
    key === "guests"
      ? { small: "Under 150", medium: "150–350", large: "350+" }[String(value)] || String(value)
      : typeof value === "boolean"
        ? value
          ? "Yes"
          : "No"
        : String(value);
  return (
    <article className="bf-panel bf-partials">
      <div className="bf-panel-title">
        <h2>
          {copy.partialTitle} <span className="bf-partial-count">{data?.total || 0}</span>
        </h2>
        <label className="bf-partial-filter">
          Show{" "}
          <select
            aria-label="Partial request status"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setLimit(20);
            }}
          >
            <option value="all">All partials</option>
            <option value="stopped">Stopped only</option>
            <option value="contact">With contact details</option>
          </select>
        </label>
      </div>
      <p className="bf-help">{copy.partialHelp}</p>
      {rows.slice(0, limit).map((r: BookingPartial) => (
        <details className="bf-draft" key={r.session_id}>
          <summary>
            <span className="bf-draft-person">
              <strong>{r.contact?.name || "Anonymous visitor"}</strong>
              <small>
                {[r.answers.event_type, r.answers.date, r.answers.city]
                  .filter(Boolean)
                  .join(" · ") || "Event details in progress"}
              </small>
            </span>
            <span className="bf-draft-progress">
              <span
                className={`bf-status ${r.status === "Incomplete" ? "bf-stopped" : "bf-in-progress"}`}
              >
                {r.status}
              </span>
              <small>{copy.steps[r.last_step]}</small>
            </span>
            <span className="bf-draft-open">View answers</span>
          </summary>
          <div className="bf-draft-body">
            {r.contact ? (
              <div className="bf-draft-contact">
                <b>Contact details submitted</b>
                <a href={`mailto:${r.contact.email}`}>{r.contact.email}</a>
                <a href={`tel:${r.contact.phone.replace(/[^+0-9]/g, "")}`}>{r.contact.phone}</a>
              </div>
            ) : (
              <p className="bf-help">Contact details have not been submitted for this visit.</p>
            )}
            <dl className="bf-answer-grid">
              {Object.entries(copy.answerLabels).map(([key, label]) => {
                const value = r.answers[key as keyof typeof r.answers];
                return value !== undefined && value !== "" ? (
                  <div className={key === "notes" ? "bf-answer-notes" : ""} key={key}>
                    <dt>{label}</dt>
                    <dd>{answer(key, value)}</dd>
                  </div>
                ) : null;
              })}
            </dl>
            <p className="bf-help">
              Last activity{" "}
              {new Date(r.last_seen).toLocaleString("en-US", {
                timeZone: "America/Phoenix",
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}{" "}
              · {r.device} · {r.source}
              {r.campaign ? ` / ${r.campaign}` : ""} · Visit {r.session_id.slice(0, 8)}
            </p>
          </div>
        </details>
      ))}
      {!rows.length && (
        <p className="bf-help">
          {data?.total ? "No partial requests match this status." : copy.partialEmpty}
        </p>
      )}
      {rows.length > limit && (
        <button className="cc-outline" onClick={() => setLimit((n) => n + 20)}>
          Show more partials
        </button>
      )}
      {(data?.total || 0) > 100 && (
        <p className="bf-help">
          Showing the latest 100 partial requests for these date, device and source filters.
        </p>
      )}
    </article>
  );
}
