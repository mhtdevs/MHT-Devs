import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const dataDir = process.env.VERCEL ? path.join(os.tmpdir(), 'mht-devs-data') : path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'mht_devs.db');

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  permissions TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT NULL,
  last_login_at TEXT NULL,
  created_by TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Core',
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  deliverables TEXT NOT NULL DEFAULT '[]',
  starting_price TEXT NOT NULL DEFAULT 'Custom Quote',
  timeline TEXT NOT NULL DEFAULT '2-6 Weeks',
  is_featured INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  client_name TEXT NOT NULL,
  category TEXT NOT NULL,
  summary TEXT NOT NULL,
  tech_stack TEXT NOT NULL DEFAULT '[]',
  metrics TEXT NOT NULL DEFAULT '',
  live_url TEXT DEFAULT '',
  is_featured INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS testimonials (
  id TEXT PRIMARY KEY,
  client_name TEXT NOT NULL,
  client_role TEXT NOT NULL,
  company TEXT NOT NULL,
  quote TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  client_name TEXT NOT NULL,
  contact TEXT NOT NULL,
  company TEXT DEFAULT '',
  service_type TEXT NOT NULL,
  budget_range TEXT DEFAULT 'Not specified',
  timeline TEXT DEFAULT 'Flexible',
  project_details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  internal_notes TEXT DEFAULT '',
  assigned_to TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NULL,
  actor_email TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
`);

const nowIso = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const parseJson = (val, fallback) => {
  if (typeof val !== 'string') return val ?? fallback;
  try { return JSON.parse(val); } catch { return fallback; }
};

const mapUser = (r) => r ? ({
  ...r,
  permissions: parseJson(r.permissions, []),
  is_active: Boolean(r.is_active),
}) : null;

const mapService = (r) => ({
  ...r,
  deliverables: parseJson(r.deliverables, []),
  is_featured: Boolean(r.is_featured),
  is_active: Boolean(r.is_active),
});

const mapProject = (r) => ({
  ...r,
  tech_stack: parseJson(r.tech_stack, []),
  is_featured: Boolean(r.is_featured),
  is_active: Boolean(r.is_active),
});

const mapTestimonial = (r) => ({
  ...r,
  is_active: Boolean(r.is_active),
});

const mapAudit = (r) => ({
  ...r,
  details: parseJson(r.details, {}),
});

export const sqliteAdapter = {
  mode: 'sqlite',

  // Admin Users
  async findUserByEmail(email) {
    const row = db.prepare('SELECT * FROM admin_users WHERE lower(email) = lower(?)').get(email);
    return mapUser(row);
  },
  async findUserById(id) {
    const row = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    return mapUser(row);
  },
  async listUsers() {
    const rows = db.prepare('SELECT id, email, full_name, role, permissions, is_active, last_login_at, created_at, updated_at FROM admin_users ORDER BY created_at ASC').all();
    return rows.map(mapUser);
  },
  async createUser({ email, full_name, password_hash, role, permissions, created_by = null }) {
    const id = uuid();
    const ts = nowIso();
    db.prepare(`
      INSERT INTO admin_users (id, email, full_name, password_hash, role, permissions, is_active, failed_attempts, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)
    `).run(id, email.toLowerCase(), full_name, password_hash, role, JSON.stringify(permissions || []), created_by, ts, ts);
    return this.findUserById(id);
  },
  async updateUser(id, fields) {
    const existing = await this.findUserById(id);
    if (!existing) return null;
    const next = {
      full_name: fields.full_name ?? existing.full_name,
      role: fields.role ?? existing.role,
      permissions: JSON.stringify(fields.permissions ?? existing.permissions),
      is_active: fields.is_active !== undefined ? (fields.is_active ? 1 : 0) : (existing.is_active ? 1 : 0),
      password_hash: fields.password_hash ?? existing.password_hash,
      failed_attempts: fields.failed_attempts ?? existing.failed_attempts,
      locked_until: fields.locked_until !== undefined ? fields.locked_until : existing.locked_until,
      last_login_at: fields.last_login_at !== undefined ? fields.last_login_at : existing.last_login_at,
      updated_at: nowIso(),
    };
    db.prepare(`
      UPDATE admin_users
      SET full_name=?, role=?, permissions=?, is_active=?, password_hash=?, failed_attempts=?, locked_until=?, last_login_at=?, updated_at=?
      WHERE id=?
    `).run(next.full_name, next.role, next.permissions, next.is_active, next.password_hash, next.failed_attempts, next.locked_until, next.last_login_at, next.updated_at, id);
    return this.findUserById(id);
  },
  async deleteUser(id) {
    db.prepare('DELETE FROM admin_users WHERE id = ?').run(id);
    return true;
  },

  // Services
  async listServices({ includeInactive = false } = {}) {
    const sql = includeInactive
      ? 'SELECT * FROM services ORDER BY sort_order ASC, created_at ASC'
      : 'SELECT * FROM services WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC';
    return db.prepare(sql).all().map(mapService);
  },
  async createService(data) {
    const id = uuid();
    const ts = nowIso();
    db.prepare(`
      INSERT INTO services (id, slug, title, category, tagline, description, deliverables, starting_price, timeline, is_featured, sort_order, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.slug, data.title, data.category || 'Core', data.tagline, data.description,
      JSON.stringify(data.deliverables || []), data.starting_price || 'Custom Quote',
      data.timeline || '2-6 Weeks', data.is_featured !== false ? 1 : 0,
      Number(data.sort_order || 0), data.is_active !== false ? 1 : 0, ts, ts
    );
    return mapService(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
  },
  async updateService(id, data) {
    const cur = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
    if (!cur) return null;
    const mapped = mapService(cur);
    const ts = nowIso();
    db.prepare(`
      UPDATE services SET slug=?, title=?, category=?, tagline=?, description=?, deliverables=?, starting_price=?, timeline=?, is_featured=?, sort_order=?, is_active=?, updated_at=?
      WHERE id=?
    `).run(
      data.slug ?? mapped.slug,
      data.title ?? mapped.title,
      data.category ?? mapped.category,
      data.tagline ?? mapped.tagline,
      data.description ?? mapped.description,
      JSON.stringify(data.deliverables ?? mapped.deliverables),
      data.starting_price ?? mapped.starting_price,
      data.timeline ?? mapped.timeline,
      (data.is_featured ?? mapped.is_featured) ? 1 : 0,
      Number(data.sort_order ?? mapped.sort_order),
      (data.is_active ?? mapped.is_active) ? 1 : 0,
      ts, id
    );
    return mapService(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
  },
  async deleteService(id) {
    db.prepare('DELETE FROM services WHERE id = ?').run(id);
    return true;
  },

  // Projects
  async listProjects({ includeInactive = false } = {}) {
    const sql = includeInactive
      ? 'SELECT * FROM projects ORDER BY sort_order ASC, created_at ASC'
      : 'SELECT * FROM projects WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC';
    return db.prepare(sql).all().map(mapProject);
  },
  async createProject(data) {
    const id = uuid();
    const ts = nowIso();
    db.prepare(`
      INSERT INTO projects (id, title, client_name, category, summary, tech_stack, metrics, live_url, is_featured, sort_order, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.title, data.client_name, data.category, data.summary,
      JSON.stringify(data.tech_stack || []), data.metrics || '', data.live_url || '',
      data.is_featured !== false ? 1 : 0, Number(data.sort_order || 0), data.is_active !== false ? 1 : 0, ts, ts
    );
    return mapProject(db.prepare('SELECT * FROM projects WHERE id = ?').get(id));
  },
  async updateProject(id, data) {
    const cur = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    if (!cur) return null;
    const m = mapProject(cur);
    const ts = nowIso();
    db.prepare(`
      UPDATE projects SET title=?, client_name=?, category=?, summary=?, tech_stack=?, metrics=?, live_url=?, is_featured=?, sort_order=?, is_active=?, updated_at=?
      WHERE id=?
    `).run(
      data.title ?? m.title, data.client_name ?? m.client_name, data.category ?? m.category,
      data.summary ?? m.summary, JSON.stringify(data.tech_stack ?? m.tech_stack),
      data.metrics ?? m.metrics, data.live_url ?? m.live_url,
      (data.is_featured ?? m.is_featured) ? 1 : 0, Number(data.sort_order ?? m.sort_order),
      (data.is_active ?? m.is_active) ? 1 : 0, ts, id
    );
    return mapProject(db.prepare('SELECT * FROM projects WHERE id = ?').get(id));
  },
  async deleteProject(id) {
    db.prepare('DELETE FROM projects WHERE id = ?').run(id);
    return true;
  },

  // Testimonials
  async listTestimonials({ includeInactive = false } = {}) {
    const sql = includeInactive
      ? 'SELECT * FROM testimonials ORDER BY sort_order ASC, created_at ASC'
      : 'SELECT * FROM testimonials WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC';
    return db.prepare(sql).all().map(mapTestimonial);
  },
  async createTestimonial(data) {
    const id = uuid();
    const ts = nowIso();
    db.prepare(`
      INSERT INTO testimonials (id, client_name, client_role, company, quote, rating, is_active, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.client_name, data.client_role, data.company, data.quote,
      Number(data.rating || 5), data.is_active !== false ? 1 : 0, Number(data.sort_order || 0), ts, ts
    );
    return mapTestimonial(db.prepare('SELECT * FROM testimonials WHERE id = ?').get(id));
  },
  async updateTestimonial(id, data) {
    const cur = db.prepare('SELECT * FROM testimonials WHERE id = ?').get(id);
    if (!cur) return null;
    const m = mapTestimonial(cur);
    const ts = nowIso();
    db.prepare(`
      UPDATE testimonials SET client_name=?, client_role=?, company=?, quote=?, rating=?, is_active=?, sort_order=?, updated_at=?
      WHERE id=?
    `).run(
      data.client_name ?? m.client_name, data.client_role ?? m.client_role, data.company ?? m.company,
      data.quote ?? m.quote, Number(data.rating ?? m.rating), (data.is_active ?? m.is_active) ? 1 : 0,
      Number(data.sort_order ?? m.sort_order), ts, id
    );
    return mapTestimonial(db.prepare('SELECT * FROM testimonials WHERE id = ?').get(id));
  },
  async deleteTestimonial(id) {
    db.prepare('DELETE FROM testimonials WHERE id = ?').run(id);
    return true;
  },

  // Bookings
  async listBookings() {
    return db.prepare('SELECT * FROM bookings ORDER BY created_at DESC').all();
  },
  async createBooking(data) {
    const id = uuid();
    const ts = nowIso();
    db.prepare(`
      INSERT INTO bookings (id, client_name, contact, company, service_type, budget_range, timeline, project_details, status, internal_notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?)
    `).run(
      id, data.client_name, data.contact, data.company || '', data.service_type,
      data.budget_range || 'Not specified', data.timeline || 'Flexible', data.project_details, ts, ts
    );
    return db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  },
  async updateBooking(id, data) {
    const cur = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
    if (!cur) return null;
    const ts = nowIso();
    db.prepare(`
      UPDATE bookings SET status=?, internal_notes=?, assigned_to=?, updated_at=? WHERE id=?
    `).run(
      data.status ?? cur.status,
      data.internal_notes ?? cur.internal_notes,
      data.assigned_to !== undefined ? data.assigned_to : cur.assigned_to,
      ts, id
    );
    return db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  },
  async deleteBooking(id) {
    db.prepare('DELETE FROM bookings WHERE id = ?').run(id);
    return true;
  },

  // Site Settings
  async getSettings() {
    const rows = db.prepare('SELECT key, value FROM site_settings').all();
    const out = {};
    for (const r of rows) out[r.key] = parseJson(r.value, r.value);
    return out;
  },
  async setSetting(key, value) {
    const ts = nowIso();
    db.prepare(`
      INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
    `).run(key, JSON.stringify(value), ts);
    return { key, value };
  },

  // Audit Logs
  async addAuditLog({ actor_id = null, actor_email = 'system', action, target_type = '', target_id = '', ip_address = '', details = {} }) {
    const id = uuid();
    const ts = nowIso();
    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, actor_email, action, target_type, target_id, ip_address, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, actor_id, actor_email, action, target_type, String(target_id), ip_address, JSON.stringify(details), ts);
  },
  async listAuditLogs(limit = 100) {
    return db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit).map(mapAudit);
  },
};
