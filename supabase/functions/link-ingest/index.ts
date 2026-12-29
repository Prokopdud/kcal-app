import { envKeys, makeDb } from '../_shared/db.mjs';
import { handleIngest } from '../_shared/ingest.mjs';

const db = makeDb(envKeys((k: string) => Deno.env.get(k)));
Deno.serve((req: Request) => handleIngest(req, db).catch(() => new Response('{"error":"server"}', { status: 500 })));
