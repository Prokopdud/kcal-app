import { envKeys, makeDb } from '../_shared/db.mjs';
import { handleCalendar } from '../_shared/calendar.mjs';

const db = makeDb(envKeys((k: string) => Deno.env.get(k)));
Deno.serve((req: Request) => handleCalendar(req, db, { cronSecret: Deno.env.get('LINK_CRON_SECRET') || '' }));
