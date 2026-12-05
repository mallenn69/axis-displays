export const funnelCopy = {
  title: "Booking funnel.",
  subtitle: "Booking funnel only · /book/ · separate from website and general rental traffic.",
  nav: "Booking funnel",
  steps: [
    "Landing page",
    "Event date",
    "Occasion",
    "Guest count",
    "Location",
    "Contact details",
    "Package pricing",
    "Confirm request",
    "Confirmation",
  ],
  note: "Visits are page-load attempts, not unique people. A stopped visit has no activity for 30 minutes and no saved date request. Refreshing starts a new attempt. Outside-the-Valley requests skip package pricing.",
  coverage:
    "Counts start when this tracking goes live. Browser privacy choices, blocked requests and connection loss can reduce coverage. Contact and request totals here are server-confirmed conversions for measured visits; the lead inbox remains the complete submission record.",
};
export type FunnelStats = {
  generated_at: string;
  days: number;
  visits: number;
  started: number;
  contacts: number;
  requests: number;
  active: number;
  stopped: number;
  error_visits: number;
  steps: { step: number; visits: number; stopped: number }[];
  sources: { label: string; visits: number; completed: number }[];
  campaigns: { label: string; visits: number; completed: number }[];
  source_options: string[];
  errors: { step: number; event: string; detail: string; occurrences: number; visits: number }[];
  recent: {
    session_id: string;
    started_at: string;
    last_seen: string;
    last_step: number;
    device: string;
    source: string;
    campaign: string;
    ad: string;
    errors: number;
    status: string;
  }[];
};
