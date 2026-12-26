import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

let supabase = null;
function client() {
  if (!supabase) {
    supabase = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return supabase;
}

const check = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

export const supabaseAdapter = {
  mode: 'supabase',

  async findUserByEmail(email) {
    const { data, error } = await client().from('admin_users').select('*').ilike('email', email).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  },
  async findUserById(id) {
    const { data, error } = await client().from('admin_users').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  },
  async listUsers() {
    return check(
      await client()
        .from('admin_users')
        .select('id, email, full_name, role, permissions, is_active, last_login_at, created_at, updated_at')
        .order('created_at', { ascending: true })
    );
  },
  async createUser({ email, full_name, password_hash, role, permissions, created_by = null }) {
    return check(
      await client()
        .from('admin_users')
        .insert({ email: email.toLowerCase(), full_name, password_hash, role, permissions: permissions || [], created_by })
        .select('id, email, full_name, role, permissions, is_active, last_login_at, created_at, updated_at')
        .single()
    );
  },
  async updateUser(id, fields) {
    return check(
      await client()
        .from('admin_users')
        .update(fields)
        .eq('id', id)
        .select('id, email, full_name, role, permissions, is_active, last_login_at, created_at, updated_at')
        .single()
    );
  },
  async deleteUser(id) {
    check(await client().from('admin_users').delete().eq('id', id));
    return true;
  },

  async listServices({ includeInactive = false } = {}) {
    let q = client().from('services').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (!includeInactive) q = q.eq('is_active', true);
    return check(await q);
  },
  async createService(data) {
    return check(await client().from('services').insert(data).select('*').single());
  },
  async updateService(id, data) {
    return check(await client().from('services').update(data).eq('id', id).select('*').single());
  },
  async deleteService(id) {
    check(await client().from('services').delete().eq('id', id));
    return true;
  },

  async listProjects({ includeInactive = false } = {}) {
    let q = client().from('projects').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (!includeInactive) q = q.eq('is_active', true);
    return check(await q);
  },
  async createProject(data) {
    return check(await client().from('projects').insert(data).select('*').single());
  },
  async updateProject(id, data) {
    return check(await client().from('projects').update(data).eq('id', id).select('*').single());
  },
  async deleteProject(id) {
    check(await client().from('projects').delete().eq('id', id));
    return true;
  },

  async listTestimonials({ includeInactive = false } = {}) {
    let q = client().from('testimonials').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (!includeInactive) q = q.eq('is_active', true);
    return check(await q);
  },
  async createTestimonial(data) {
    return check(await client().from('testimonials').insert(data).select('*').single());
  },
  async updateTestimonial(id, data) {
    return check(await client().from('testimonials').update(data).eq('id', id).select('*').single());
  },
  async deleteTestimonial(id) {
    check(await client().from('testimonials').delete().eq('id', id));
    return true;
  },

  async listBookings() {
    return check(await client().from('bookings').select('*').order('created_at', { ascending: false }));
  },
  async createBooking(data) {
    return check(await client().from('bookings').insert(data).select('*').single());
  },
  async updateBooking(id, data) {
    return check(await client().from('bookings').update(data).eq('id', id).select('*').single());
  },
  async deleteBooking(id) {
    check(await client().from('bookings').delete().eq('id', id));
    return true;
  },

  async getSettings() {
    const rows = check(await client().from('site_settings').select('key, value'));
    const out = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  },
  async setSetting(key, value) {
    check(await client().from('site_settings').upsert({ key, value }, { onConflict: 'key' }));
    return { key, value };
  },

  async addAuditLog(entry) {
    await client().from('audit_logs').insert(entry);
  },
  async listAuditLogs(limit = 100) {
    return check(await client().from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit));
  },
};
