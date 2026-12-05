import { REQUEST_ENDPOINT } from "./config.mjs";
import { attribution } from "./attribution.mjs";
// One attempt per page load. Never collect input values, names, contact details or notes.
export function createFunnel(sessionId) {
  let lastStep = -1,
    seq = 0;
  const allowed = () => {
    try {
      return (
        ["axisledwalls.com", "www.axisledwalls.com"].includes(location.hostname) &&
        !navigator.globalPrivacyControl &&
        [null, "allowed"].includes(localStorage.getItem("axis-ad-measurement")) &&
        localStorage.getItem("axis-traffic-consent-v1") !== "no"
      );
    } catch {
      return false;
    }
  };
  const clean = (v) =>
    String(v || "")
      .replace(/[^a-zA-Z0-9 _./-]/g, "")
      .slice(0, 100);
  const context = () => {
    const a = attribution();
    let ref = "";
    try {
      ref = new URL(document.referrer).hostname;
    } catch {}
    return {
      device: matchMedia("(max-width: 767px)").matches ? "Mobile" : "Desktop",
      source:
        clean(a.utm_source) ||
        (/facebook|fb\.com/.test(ref)
          ? "facebook"
          : /instagram/.test(ref)
            ? "instagram"
            : /google/.test(ref)
              ? "google"
              : "direct"),
      campaign: clean(a.utm_campaign),
      ad: clean(a.ad),
    };
  };
  const event = (kind, step = lastStep, detail = "") => {
    try {
      if (!allowed()) return;
      const body = JSON.stringify({
        id: crypto.randomUUID(),
        session_id: sessionId,
        event: kind,
        step,
        detail,
        seq: ++seq,
        ...context(),
      });
      void fetch(REQUEST_ENDPOINT + "/funnel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
        signal: AbortSignal.timeout(8000),
      }).catch(() => {});
    } catch {
      /* Measurement never blocks navigation or a booking. */
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && lastStep >= 0) event("page_hidden");
  });
  return {
    view(step) {
      if (step === lastStep || step > 8) return;
      lastStep = step;
      event("step_view", step);
    },
    event,
    measurement() {
      return allowed()
        ? { funnel_measurement: "allowed", funnel_context: JSON.stringify(context()) }
        : {};
    },
  };
}
