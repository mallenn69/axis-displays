const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const clean = (v) =>
  typeof v === "string" ? v.replace(/[^a-zA-Z0-9 _./-]/g, "").slice(0, 100) : "";
export function funnelContext(b) {
  return {
    device: ["Mobile", "Desktop"].includes(b?.device) ? b.device : "Unknown",
    source: clean(b?.source).toLowerCase() || "direct",
    campaign: clean(b?.campaign),
    ad: clean(b?.ad),
  };
}
export function readFunnel(b) {
  if (
    !b ||
    !Number.isInteger(b.seq) ||
    b.seq < 1 ||
    b.seq > 10000 ||
    !uuid.test(b.id) ||
    !uuid.test(b.session_id) ||
    !Number.isInteger(b.step) ||
    b.step < 0 ||
    b.step > 8 ||
    !["step_view", "validation_error", "submit_attempt", "submit_error", "page_hidden"].includes(
      b.event,
    )
  )
    throw Error("Invalid funnel event.");
  if (["submit_attempt", "submit_error"].includes(b.event) && ![5, 7].includes(b.step))
    throw Error("Invalid funnel step.");
  const details = [
    "",
    "date",
    "name",
    "phone",
    "email",
    "selection",
    "venue",
    "notes",
    "unknown",
    "contact_save",
    "request_save",
  ];
  if (!details.includes(b.detail || "")) throw Error("Invalid funnel detail.");
  return {
    id: b.id,
    session_id: b.session_id,
    event: b.event,
    step: b.step,
    seq: b.seq,
    detail: b.detail || "",
    ...funnelContext(b),
  };
}
export async function saveFunnelConversion(db, data, stage, sessionId) {
  if (data.get("funnel_measurement") !== "allowed" || !uuid.test(sessionId)) return;
  try {
    const context = funnelContext(JSON.parse(String(data.get("funnel_context") || "{}")));
    const event = stage === "Lead" ? "contact_saved" : "request_saved";
    // Deterministic IDs preserve idempotency across network retries and browser back navigation.
    const { error } = await db
      .from("axis_booking_funnel")
      .upsert(
        {
          id: sessionId + ":" + event,
          session_id: sessionId,
          event,
          step: stage === "Lead" ? 5 : 7,
          detail: "",
          ...context,
        },
        { onConflict: "id", ignoreDuplicates: true },
      );
    if (error) console.warn("axis_funnel_conversion_failed");
  } catch {
    console.warn("axis_funnel_conversion_failed");
  }
}
