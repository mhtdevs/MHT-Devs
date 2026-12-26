import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { broadcastAdmin, broadcastPublic } from './sseHub.js';

export function startSupabaseRealtime() {
  if (!env.useSupabase) return null;

  const client = createClient(env.supabaseUrl, env.supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const channel = client
    .channel('mht-devs-cloud-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, (payload) => {
      broadcastAdmin('booking_updated', { eventType: payload.eventType, booking: payload.new || payload.old });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => {
      broadcastPublic('services_updated', { source: 'supabase' });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => {
      broadcastPublic('projects_updated', { source: 'supabase' });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, () => {
      broadcastPublic('testimonials_updated', { source: 'supabase' });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => {
      broadcastPublic('settings_updated', { source: 'supabase' });
    })
    .subscribe((status) => {
      console.log(`[Supabase Realtime] Subscription status: ${status}`);
    });

  return channel;
}
