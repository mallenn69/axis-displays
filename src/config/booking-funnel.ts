export const funnelCopy = {
  title: "Booking funnel.",
  subtitle: "Booking funnel only · /book/ · separate from website and general rental traffic.",
  nav: "Booking funnel",
  partialTitle: "Incomplete requests",
  partialHelp:
    "Answers saved along the way, including active visits. Contact details appear only after the contact step is submitted. Completed requests leave this list.",
  partialEmpty:
    "No partial answers yet. New selections will appear here as visitors fill out the form.",
  answerLabels: {
    date: "Event date",
    days: "Days",
    event_type: "Occasion",
    guests: "Guests",
    city: "City",
    setting: "Indoor / outdoor",
    power: "Power",
    package: "Package",
    tech: "On-site tech",
    venue: "Venue",
    notes: "Notes",
  },
  steps: [
    "Landing page",
    "Calendar opened",
    "Occasion",
    "Guest count (previous flow)",
    "Location (previous flow)",
    "Contact details",
    "Package pricing",
    "Confirm request",
    "Confirmation",
  ],
  note: "Visits are page-load attempts, not unique people. A stopped visit has no activity for 30 minutes and no saved date request. Refreshing starts a new attempt. Contact now follows occasion. Days, guests and location are optional pricing refinements. Previous-flow steps remain visible for historical visits.",
  coverage:
    "Counts start when this tracking goes live. Browser privacy choices, blocked requests and connection loss can reduce coverage. Contact and request totals here are server-confirmed conversions for measured visits; the lead inbox remains the complete submission record.",
};
export type FunnelStats = {
  internal_excluded: number;
  can_manage_internal: boolean;
  current_ip: string | null;
  internal_networks: { ip: string; label: string }[];
  partials?: { total: number; items: BookingPartial[] };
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
    internal?: boolean;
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

export type BookingPartial = {
  session_id: string;
  started_at: string;
  saved_at: string;
  last_seen: string;
  last_step: number;
  device: string;
  source: string;
  campaign: string;
  ad: string;
  status: string;
  answers: Partial<Record<keyof typeof funnelCopy.answerLabels, string | number | boolean>>;
  contact: null | { name: string; email: string; phone: string };
};
