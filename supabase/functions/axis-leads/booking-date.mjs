export const DATE_COPY = {
  prompt: 'Tap to choose your date',
  hint: 'Opens the calendar',
  selected: 'YOUR EVENT DATE',
  change: 'Tap to change your date',
};

// Phoenix calendar days: today and the next two dates are unavailable.
export function minimumBookingDate(now=new Date()) {
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Phoenix',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const date=new Date(today+'T12:00:00Z');
 date.setUTCDate(date.getUTCDate()+3);
 return date.toISOString().slice(0,10);
}
