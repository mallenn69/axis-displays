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
export function readAnswers(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid answers.");
  const a = {};
  const choices = {
    event_type: [
      "Wedding",
      "Quinceañera",
      "Corporate",
      "Church / Conference",
      "School",
      "Party / Other",
    ],
    guests: ["small", "medium", "large"],
    city: [
      "Phoenix",
      "Scottsdale",
      "Tempe",
      "Chandler",
      "Gilbert",
      "Mesa",
      "Glendale",
      "Other Valley city",
      "Outside the Valley",
    ],
    setting: ["Indoor", "Outdoor"],
    power: ["Yes", "No", "Not sure"],
    package: ["Small", "Medium", "Large"],
  };
  for (const [key, options] of Object.entries(choices)) {
    if (value[key] === undefined || value[key] === "") continue;
    if (!options.includes(value[key])) throw Error("Invalid answer option.");
    a[key] = value[key];
  }
  if (value.date) {
    if (
      typeof value.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
      !Number.isFinite(Date.parse(value.date)) ||
      new Date(value.date).toISOString().slice(0, 10) !== value.date
    )
      throw Error("Invalid date.");
    a.date = value.date;
  }
  if (value.days !== undefined) {
    if (value.days !== "3+" && (!Number.isInteger(value.days) || value.days < 1 || value.days > 30))
      throw Error("Invalid days.");
    a.days = value.days;
  }
  if (value.tech !== undefined) {
    if (typeof value.tech !== "boolean") throw Error("Invalid tech.");
    a.tech = value.tech;
  }
  for (const [key, max] of [
    ["venue", 150],
    ["notes", 1000],
  ]) {
    if (value[key] === undefined) continue;
    if (typeof value[key] !== "string" || value[key].length > max)
      throw Error("Invalid draft text.");
    a[key] = value[key].trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  }
  return a;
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
    ![
      "step_view",
      "funnel_start",
      "validation_error",
      "submit_attempt",
      "submit_error",
      "page_hidden",
      "answers_saved",
    ].includes(b.event)
  )
    throw Error("Invalid funnel event.");
  if (["submit_attempt", "submit_error"].includes(b.event) && ![5, 7].includes(b.step))
    throw Error("Invalid funnel step.");
  if (b.event === "answers_saved" && ![1, 2, 3, 4, 5, 6, 7].includes(b.step))
    throw Error("Invalid draft step.");
  if (b.event === "funnel_start" && b.step !== 1) throw Error("Invalid start step.");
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
    ...(b.event === "answers_saved" ? { answers: readAnswers(b.answers) } : {}),
  };
}
export async function saveFunnelConversion(db, data, stage, sessionId) {
  if (data.get("funnel_measurement") !== "allowed" || !uuid.test(sessionId)) return;
  try {
    const context = funnelContext(JSON.parse(String(data.get("funnel_context") || "{}")));
    const event = stage === "Lead" ? "contact_saved" : "request_saved";
    // Deterministic IDs preserve idempotency across network retries and browser back navigation.
    const { error } = await db.from("axis_booking_funnel").upsert(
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
