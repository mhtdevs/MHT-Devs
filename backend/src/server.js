import app from './app.js';
import { env } from './config/env.js';
import { db } from './db/index.js';
import { startSupabaseRealtime } from './realtime/supabaseListener.js';

startSupabaseRealtime();

app.listen(env.port, () => {
  console.log(`MHT Devs Secure API running on http://localhost:${env.port} [DB: ${db.mode}]`);
});
