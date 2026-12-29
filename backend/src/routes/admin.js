import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../db/index.js';
import { PERMISSION_KEYS, ROLE_PRESETS } from '../config/permissions.js';
import { addAdminClient, broadcastAdmin, broadcastPublic } from '../realtime/sseHub.js';
import { getClientIp, requireAuth, requireOwner, requirePermission, sanitizeText } from '../middleware/security.js';

const router = Router();
router.use(requireAuth);

// Admin SSE Stream for live dashboard updates
router.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, user: req.user.email })}\n\n`);
  addAdminClient(res);

  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { clearInterval(heartbeat); }
  }, 25000);
  res.on('close', () => clearInterval(heartbeat));
});

// ================= BOOKINGS =================
router.get('/bookings', requirePermission('bookings:read'), async (req, res) => {
  const bookings = await db.listBookings();
  res.json({ bookings });
});

const updateBookingSchema = z.object({
  status: z.enum(['new', 'reviewing', 'quoted', 'in_progress', 'completed', 'archived']).optional(),
  internal_notes: z.string().max(4000).optional(),
});

router.patch('/bookings/:id', requirePermission('bookings:write'), async (req, res) => {
  const parsed = updateBookingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid booking update payload' });

  const updated = await db.updateBooking(req.params.id, {
    status: parsed.data.status,
    internal_notes: parsed.data.internal_notes !== undefined ? sanitizeText(parsed.data.internal_notes) : undefined,
  });
  if (!updated) return res.status(404).json({ error: 'Booking not found' });

  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'BOOKING_UPDATED',
    target_type: 'bookings',
    target_id: updated.id,
    ip_address: getClientIp(req),
    details: { status: updated.status },
  });

  broadcastAdmin('booking_updated', { booking: updated });
  res.json({ booking: updated });
});

router.delete('/bookings/:id', requirePermission('bookings:write'), async (req, res) => {
  await db.deleteBooking(req.params.id);
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'BOOKING_DELETED',
    target_type: 'bookings',
    target_id: req.params.id,
    ip_address: getClientIp(req),
  });
  broadcastAdmin('booking_deleted', { id: req.params.id });
  res.json({ ok: true });
});

// ================= SERVICES =================
const serviceSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60).default('Core'),
  tagline: z.string().trim().min(4).max(240),
  description: z.string().trim().min(5).max(2000),
  deliverables: z.array(z.string().trim().min(1).max(120)).default([]),
  starting_price: z.string().trim().min(1).max(60).default('Custom Quote'),
  timeline: z.string().trim().min(1).max(60).default('2–6 Weeks'),
  is_featured: z.boolean().default(true),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(0).max(999).default(0),
});

router.get('/services', requirePermission('services:manage'), async (req, res) => {
  res.json({ services: await db.listServices({ includeInactive: true }) });
});

router.post('/services', requirePermission('services:manage'), async (req, res) => {
  const parsed = serviceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid service fields', issues: parsed.error.issues });

  const service = await db.createService(parsed.data);
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'SERVICE_CREATED',
    target_type: 'services',
    target_id: service.id,
    ip_address: getClientIp(req),
    details: { title: service.title },
  });
  broadcastPublic('services_updated', { action: 'created' });
  res.status(201).json({ service });
});

router.patch('/services/:id', requirePermission('services:manage'), async (req, res) => {
  const parsed = serviceSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid service update' });

  const service = await db.updateService(req.params.id, parsed.data);
  if (!service) return res.status(404).json({ error: 'Service not found' });

  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'SERVICE_UPDATED',
    target_type: 'services',
    target_id: service.id,
    ip_address: getClientIp(req),
  });
  broadcastPublic('services_updated', { action: 'updated' });
  res.json({ service });
});

router.delete('/services/:id', requirePermission('services:manage'), async (req, res) => {
  await db.deleteService(req.params.id);
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'SERVICE_DELETED',
    target_type: 'services',
    target_id: req.params.id,
    ip_address: getClientIp(req),
  });
  broadcastPublic('services_updated', { action: 'deleted' });
  res.json({ ok: true });
});

// ================= PROJECTS =================
const projectSchema = z.object({
  title: z.string().trim().min(2).max(140),
  client_name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(5).max(1500),
  tech_stack: z.array(z.string().trim().min(1).max(60)).default([]),
  metrics: z.string().trim().max(160).default(''),
  live_url: z.string().trim().max(260).default(''),
  is_featured: z.boolean().default(true),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(0).max(999).default(0),
});

router.get('/projects', requirePermission('projects:manage'), async (req, res) => {
  res.json({ projects: await db.listProjects({ includeInactive: true }) });
});

router.post('/projects', requirePermission('projects:manage'), async (req, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid project payload' });

  const project = await db.createProject(parsed.data);
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'PROJECT_CREATED',
    target_type: 'projects',
    target_id: project.id,
    ip_address: getClientIp(req),
    details: { title: project.title },
  });
  broadcastPublic('projects_updated', { action: 'created' });
  res.status(201).json({ project });
});

router.patch('/projects/:id', requirePermission('projects:manage'), async (req, res) => {
  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid project update' });

  const project = await db.updateProject(req.params.id, parsed.data);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  broadcastPublic('projects_updated', { action: 'updated' });
  res.json({ project });
});

router.delete('/projects/:id', requirePermission('projects:manage'), async (req, res) => {
  await db.deleteProject(req.params.id);
  broadcastPublic('projects_updated', { action: 'deleted' });
  res.json({ ok: true });
});

// ================= TESTIMONIALS =================
const testimonialSchema = z.object({
  client_name: z.string().trim().min(2).max(120),
  client_role: z.string().trim().min(2).max(120),
  company: z.string().trim().min(1).max(120),
  quote: z.string().trim().min(5).max(1000),
  rating: z.number().int().min(1).max(5).default(5),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(0).max(999).default(0),
});

router.get('/testimonials', requirePermission('testimonials:manage'), async (req, res) => {
  res.json({ testimonials: await db.listTestimonials({ includeInactive: true }) });
});

router.post('/testimonials', requirePermission('testimonials:manage'), async (req, res) => {
  const parsed = testimonialSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid testimonial payload' });
  const testimonial = await db.createTestimonial(parsed.data);
  broadcastPublic('testimonials_updated', { action: 'created' });
  res.status(201).json({ testimonial });
});

router.patch('/testimonials/:id', requirePermission('testimonials:manage'), async (req, res) => {
  const parsed = testimonialSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid testimonial update' });
  const testimonial = await db.updateTestimonial(req.params.id, parsed.data);
  if (!testimonial) return res.status(404).json({ error: 'Not found' });
  broadcastPublic('testimonials_updated', { action: 'updated' });
  res.json({ testimonial });
});

router.delete('/testimonials/:id', requirePermission('testimonials:manage'), async (req, res) => {
  await db.deleteTestimonial(req.params.id);
  broadcastPublic('testimonials_updated', { action: 'deleted' });
  res.json({ ok: true });
});

// ================= SITE SETTINGS =================
const settingsSchema = z.object({
  company_name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(2).max(160),
  hero_eyebrow: z.string().trim().min(2).max(120),
  hero_headline: z.string().trim().min(4).max(200),
  hero_subheadline: z.string().trim().min(10).max(600),
  whatsapp_number: z.string().trim().max(30).default(''),
  contact_email: z.string().trim().max(120).default(''),
  location: z.string().trim().max(160).default(''),
  availability_status: z.string().trim().max(100).default(''),
  timeline_options: z.array(z.string().trim().min(1).max(60)).optional().default(['1–2 Weeks', '2–4 Weeks', '1–2 Months', '2–4 Months', 'Flexible']),
  categories: z.array(z.string().trim().min(1).max(60)).optional().default(['Web Engineering', 'Mobile Studio', 'Commerce', 'Enterprise', 'Custom Software']),
});

router.get('/settings', requirePermission('settings:manage'), async (req, res) => {
  res.json({ settings: await db.getSettings() });
});

router.put('/settings', requirePermission('settings:manage'), async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid settings payload' });

  await db.setSetting('brand', parsed.data);
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'SETTINGS_UPDATED',
    target_type: 'site_settings',
    target_id: 'brand',
    ip_address: getClientIp(req),
  });
  broadcastPublic('settings_updated', { brand: parsed.data });
  res.json({ settings: await db.getSettings() });
});

// ================= OWNER-ONLY: STAFF & ROLE ACCESS MANAGEMENT =================
const createUserSchema = z.object({
  email: z.string().trim().min(3).max(160),
  full_name: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'manager', 'editor', 'support', 'custom']),
  permissions: z.array(z.string()).default([]),
});

router.get('/users', requireOwner, async (req, res) => {
  const users = await db.listUsers();
  res.json({ users });
});

router.post('/users', requireOwner, async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide a valid login ID, name, role, and password (min 8 chars).' });
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await db.findUserByEmail(email);
  if (existing) {
    return res.status(409).json({ error: 'A user with this login ID already exists.' });
  }

  const cleanPerms = (
    parsed.data.permissions.length > 0
      ? parsed.data.permissions
      : ROLE_PRESETS[parsed.data.role] || []
  ).filter((p) => PERMISSION_KEYS.includes(p) && p !== 'users:manage');

  const password_hash = await bcrypt.hash(parsed.data.password, 12);
  const created = await db.createUser({
    email,
    full_name: sanitizeText(parsed.data.full_name),
    password_hash,
    role: parsed.data.role,
    permissions: cleanPerms,
    created_by: req.user.id,
  });

  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'STAFF_USER_CREATED',
    target_type: 'admin_users',
    target_id: created.id,
    ip_address: getClientIp(req),
    details: { email: created.email, role: created.role, permissions: cleanPerms },
  });

  broadcastAdmin('users_updated', { action: 'created' });
  res.status(201).json({ user: created });
});

const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['admin', 'manager', 'editor', 'support', 'custom']).optional(),
  permissions: z.array(z.string()).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

router.patch('/users/:id', requireOwner, async (req, res) => {
  const target = await db.findUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.role === 'owner') {
    return res.status(403).json({ error: 'Owner account cannot be downgraded or disabled.' });
  }

  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid user update payload' });

  const fields = {};
  if (parsed.data.full_name !== undefined) fields.full_name = sanitizeText(parsed.data.full_name);
  if (parsed.data.role !== undefined) fields.role = parsed.data.role;
  if (parsed.data.permissions !== undefined) {
    fields.permissions = parsed.data.permissions.filter((p) => PERMISSION_KEYS.includes(p) && p !== 'users:manage');
  }
  if (parsed.data.is_active !== undefined) fields.is_active = parsed.data.is_active;
  if (parsed.data.password) fields.password_hash = await bcrypt.hash(parsed.data.password, 12);

  const updated = await db.updateUser(req.params.id, fields);
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'STAFF_USER_UPDATED',
    target_type: 'admin_users',
    target_id: req.params.id,
    ip_address: getClientIp(req),
    details: { role: updated.role, is_active: updated.is_active },
  });
  broadcastAdmin('users_updated', { action: 'updated' });
  res.json({ user: updated });
});

router.delete('/users/:id', requireOwner, async (req, res) => {
  const target = await db.findUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.role === 'owner') return res.status(403).json({ error: 'Cannot delete the owner account.' });

  await db.deleteUser(req.params.id);
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'STAFF_USER_DELETED',
    target_type: 'admin_users',
    target_id: req.params.id,
    ip_address: getClientIp(req),
    details: { email: target.email },
  });
  broadcastAdmin('users_updated', { action: 'deleted' });
  res.json({ ok: true });
});

// ================= AUDIT LOGS =================
router.get('/audit-logs', requirePermission('audit:read'), async (req, res) => {
  const logs = await db.listAuditLogs(120);
  res.json({ logs });
});

export default router;
