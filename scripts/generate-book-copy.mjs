import { copyFileSync, mkdirSync } from 'node:fs';
copyFileSync(new URL('../src/config/booking-date.mjs', import.meta.url), new URL('../public/book/date-copy.mjs', import.meta.url));

mkdirSync(new URL("../public/book/src/config/", import.meta.url), {recursive:true});
copyFileSync(new URL("../src/config/booking-landing.mjs", import.meta.url), new URL("../public/book/src/config/landing.mjs", import.meta.url));

copyFileSync(new URL('../src/config/booking-date.mjs',import.meta.url),new URL('../supabase/functions/axis-leads/booking-date.mjs',import.meta.url));
