import { copyFileSync } from 'node:fs';
copyFileSync(new URL('../src/config/booking-date.mjs', import.meta.url), new URL('../public/book/date-copy.mjs', import.meta.url));
