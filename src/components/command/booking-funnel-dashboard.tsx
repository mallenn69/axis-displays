import { useEffect, useRef, useState } from "react";
import { RefreshCw, ArrowUpRight, AlertCircle } from "lucide-react";
import { leadApi } from "@/lib/lead-api";
import { funnelCopy as copy, type FunnelStats } from "@/config/booking-funnel";
import "./booking-funnel-dashboard.css";
const percent = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");
export function BookingFunnelDashboard({ demo = false }: { demo?: boolean }) {
  const [data, setData] = useState<FunnelStats | null>(null),
    [days, setDays] = useState("30"),
    [device, setDevice] = useState("all"),
    [source, setSource] = useState("all"),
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
        `funnel?${new URLSearchParams({ days, device, source })}`,
      );
      if (version === generation.current) setData(result);
    } catch (e) {
      if (version === generation.current)
        setError(e instanceof Error ? e.message : "Unable to load booking analytics.");
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (!demo) void load();
    return () => {
      generation.current++;
    };
  }, [days, device, source, demo]);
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
              Latest 30 anonymous attempts. No typed names, phone numbers, emails, or notes are
              recorded in this analytics view.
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
                      <td>{r.session_id.slice(0, 8)}</td>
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
