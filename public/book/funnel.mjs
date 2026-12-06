import {isTestMode} from './test-mode.mjs?v=20261206-testing';
import { REQUEST_ENDPOINT } from "./config.mjs?v=20261206-testing";
import { attribution } from "./attribution.mjs?v=20261206-testing";
// One attempt per page load. Contact fields are never captured before submission.
export function createFunnel(sessionId, getAnswers = () => ({})) {
  let lastStep = -1,
    seq = 0;
  let lastAnswers = "";
  const allowed = () => {
    if (isTestMode()) return false;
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
      ad: clean(new URLSearchParams(location.search).get("ad") || "quote"),
    };
  };
  const event = (kind, step = lastStep, detail = "", answers) => {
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
        ...(answers ? { answers } : {}),
      });
      const send = async (retry = true) => {
        try {
          if (!allowed()) return;
          const response = await fetch(REQUEST_ENDPOINT + "/funnel", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
            keepalive: true,
            signal: AbortSignal.timeout(8000),
          });
          if (response.status >= 500) throw Error("Measurement unavailable");
        } catch {
          if (retry && kind === "answers_saved") setTimeout(() => void send(false), 1200);
        }
      };
      void send();
    } catch {
      /* Measurement never blocks navigation or a booking. */
    }
  };
  const saveAnswers = () => {
    if (!allowed() || lastStep < 1 || lastStep > 7) return;
    const a = getAnswers();
    const answers = {};
    for (const key of [
      "date",
      "days",
      "event_type",
      "guests",
      "city",
      "setting",
      "power",
      "package",
      "tech",
      "venue",
      "notes",
    ]) {
      if (a[key] !== undefined) answers[key] = a[key];
    }
    if (!Object.keys(answers).length) return;
    const value = JSON.stringify(answers);
    if (value === lastAnswers) return;
    lastAnswers = value;
    event("answers_saved", lastStep, "", answers);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveAnswers();
    if (document.visibilityState === "hidden" && lastStep >= 0) event("page_hidden");
  });
  return {
    view(step) {
      if (step > 8) return;
      const changed = step !== lastStep;
      lastStep = step;
      if (changed) event("step_view", step);
      saveAnswers();
    },
    event,
    answers: saveAnswers,
    measurement() {
      return allowed()
        ? { funnel_measurement: "allowed", funnel_context: JSON.stringify(context()) }
        : {};
    },
  };
}
