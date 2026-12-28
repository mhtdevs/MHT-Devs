import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../db/index.js';
import { addPublicClient, broadcastAdmin } from '../realtime/sseHub.js';
import { getClientIp, sanitizeText } from '../middleware/security.js';

const router = Router();

const bookingLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many booking requests. Please wait a few minutes.' },
});

const bookingSchema = z.object({
  client_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160).optional(),
  phone: z.string().trim().min(6).max(40).optional(),
  contact: z.string().trim().min(4).max(200).optional(),
  company: z.string().trim().max(120).optional().default(''),
  service_type: z.string().trim().min(2).max(100),
  budget_range: z.string().trim().max(100).optional().default('Not specified'),
  timeline: z.string().trim().max(80).optional().default('Flexible'),
  project_details: z.string().trim().min(5).max(3000),
});

router.get('/bootstrap', async (req, res) => {
  const [services, projects, testimonials, settings] = await Promise.all([
    db.listServices({ includeInactive: false }),
    db.listProjects({ includeInactive: false }),
    db.listTestimonials({ includeInactive: false }),
    db.getSettings(),
  ]);
  res.json({ services, projects, testimonials, settings });
});

router.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, mode: db.mode })}\n\n`);
  addPublicClient(res);

  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { clearInterval(heartbeat); }
  }, 25000);
  res.on('close', () => clearInterval(heartbeat));
});

router.post('/bookings', bookingLimiter, async (req, res) => {
  const parsed = bookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please fill in your name, valid email, WhatsApp/phone number, service, and project details.' });
  }

  const d = parsed.data;
  const combinedContact =
    d.email && d.phone
      ? `${sanitizeText(d.email)} | ${sanitizeText(d.phone)}`
      : sanitizeText(d.contact || d.email || d.phone || '');

  if (!combinedContact) {
    return res.status(400).json({ error: 'Please provide both email and WhatsApp/phone number.' });
  }

  const booking = await db.createBooking({
    client_name: sanitizeText(d.client_name),
    contact: combinedContact,
    company: sanitizeText(d.company),
    service_type: sanitizeText(d.service_type),
    budget_range: sanitizeText(d.budget_range),
    timeline: sanitizeText(d.timeline),
    project_details: sanitizeText(d.project_details),
  });

  await db.addAuditLog({
    actor_email: sanitizeText(d.contact),
    action: 'BOOKING_SUBMITTED',
    target_type: 'bookings',
    target_id: booking.id,
    ip_address: getClientIp(req),
    details: { service_type: booking.service_type },
  });

  broadcastAdmin('booking_created', { booking });

  return res.status(201).json({ booking });
});

export default router;
