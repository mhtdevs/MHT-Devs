import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { PERMISSION_KEYS } from '../config/permissions.js';
import { sqliteAdapter } from './sqliteAdapter.js';
import { supabaseAdapter } from './supabaseAdapter.js';

export const db = env.useSupabase ? supabaseAdapter : sqliteAdapter;

export async function seedDatabase() {
  // 1. Seed initial owner from private .env (never hardcoded in source files)
  if (env.ownerEmail && env.ownerPassword) {
    const existing = await db.findUserByEmail(env.ownerEmail);
    if (!existing) {
      const password_hash = await bcrypt.hash(env.ownerPassword, 12);
      await db.createUser({
        email: env.ownerEmail,
        full_name: env.ownerName,
        password_hash,
        role: 'owner',
        permissions: PERMISSION_KEYS,
      });
      await db.addAuditLog({
        actor_email: 'system',
        action: 'OWNER_SEEDED',
        target_type: 'admin_users',
        details: { email: env.ownerEmail },
      });
      console.log(`[DB] Seeded initial owner account (${env.ownerEmail})`);
    }
  }

  // 2. Seed initial services if empty
  const services = await db.listServices({ includeInactive: true });
  if (services.length === 0) {
    const defaults = [
      {
        slug: 'flagship-websites',
        title: 'Flagship Websites & 3D Web',
        category: 'Web Engineering',
        tagline: 'High-converting luxury brand sites, SaaS portals & interactive 3D experiences.',
        description:
          'Custom-engineered web platforms built for speed, visual authority, and conversion. From WebGL 3D product showcases to enterprise portals with real-time dashboards.',
        deliverables: ['Custom UI/UX Architecture', 'Interactive 3D & Motion', 'SEO & Core Web Vitals 95+', 'CMS & Realtime Backend'],
        starting_price: 'PKR 25,000+',
        timeline: '2–5 Weeks',
        sort_order: 1,
      },
      {
        slug: 'mobile-applications',
        title: 'iOS & Android Mobile Apps',
        category: 'Mobile Studio',
        tagline: 'Native-grade cross-platform apps engineered for retention and scale.',
        description:
          'End-to-end mobile applications with offline sync, biometric security, push notifications, and seamless payment integrations for consumer and enterprise teams.',
        deliverables: ['iOS & Android Builds', 'Realtime Sync & Push', 'App Store & Play Store Launch', 'Analytics & Crash Telemetry'],
        starting_price: 'PKR 45,000+',
        timeline: '4–8 Weeks',
        sort_order: 2,
      },
      {
        slug: 'ecommerce-platforms',
        title: 'Luxury Online Stores',
        category: 'Commerce',
        tagline: 'Bespoke e-commerce storefronts with automated inventory & payment pipelines.',
        description:
          'High-trust digital storefronts featuring instant checkout, multi-currency pricing, order tracking, and a dedicated merchant command center.',
        deliverables: ['Custom Storefront UI', 'Payment Gateway Integration', 'Inventory & Order Console', 'Automated Invoices'],
        starting_price: 'PKR 30,000+',
        timeline: '3–6 Weeks',
        sort_order: 3,
      },
      {
        slug: 'business-systems',
        title: 'Custom Business Systems & ERP',
        category: 'Enterprise',
        tagline: 'POS, CRM, booking engines & internal tools that eliminate manual spreadsheets.',
        description:
          'Tailored operational software with strict role-based access control, audit logs, automated reporting, and cloud database reliability.',
        deliverables: ['Role-Based Access Control', 'Supabase / SQL Architecture', 'Automated Reporting', 'Staff Training & Handover'],
        starting_price: 'PKR 50,000+',
        timeline: '4–10 Weeks',
        sort_order: 4,
      },
    ];
    for (const s of defaults) await db.createService(s);
  }

  // 3. Seed portfolio projects if empty
  const projects = await db.listProjects({ includeInactive: true });
  if (projects.length === 0) {
    const defaultProjects = [
      {
        title: 'Aurelia Private Wealth Portal',
        client_name: 'Aurelia Capital',
        category: 'Web & Enterprise',
        summary: 'Encrypted client portfolio dashboard with live asset telemetry, document vault, and strict RBAC.',
        tech_stack: ['React', 'Node.js', 'PostgreSQL', 'Three.js'],
        metrics: '99.98% Uptime • 3.2x Client Engagement',
        sort_order: 1,
      },
      {
        title: 'Veloce Commerce & Mobile App',
        client_name: 'Veloce Atelier',
        category: 'E-Commerce & Mobile',
        summary: 'Omnichannel luxury retail platform with 3D product inspection, instant checkout, and iOS/Android companion.',
        tech_stack: ['React Native', 'TypeScript', 'Supabase', 'Stripe'],
        metrics: '+184% Conversion • 1.1s Page Load',
        sort_order: 2,
      },
      {
        title: 'Nexus MedFlow Operations Suite',
        client_name: 'Nexus Clinics',
        category: 'Business System',
        summary: 'Multi-branch appointment, billing, and inventory ERP replacing legacy paper workflows across 14 clinics.',
        tech_stack: ['React', 'Express', 'PostgreSQL', 'WebSockets'],
        metrics: '18 hrs/wk Saved per Branch',
        sort_order: 3,
      },
    ];
    for (const p of defaultProjects) await db.createProject(p);
  }

  // 4. Seed testimonials if empty
  const testimonials = await db.listTestimonials({ includeInactive: true });
  if (testimonials.length === 0) {
    const defaultTestimonials = [
      {
        client_name: 'Zainab Tariq',
        client_role: 'Managing Director',
        company: 'Aurelia Capital',
        quote: 'MHT Devs delivered a platform that feels effortless to use and rock-solid under the hood. Their design discipline and security standards are unmatched.',
        rating: 5,
        sort_order: 1,
      },
      {
        client_name: 'Hamza Qureshi',
        client_role: 'Founder',
        company: 'Veloce Atelier',
        quote: 'From interactive 3D previews to our custom admin console, every detail was engineered with precision. Our online revenue doubled within two months.',
        rating: 5,
        sort_order: 2,
      },
      {
        client_name: 'Dr. Saad Mansoor',
        client_role: 'Operations Lead',
        company: 'Nexus Clinics',
        quote: 'They replaced six disconnected spreadsheets with one clean, role-protected system. Our staff adopted it on day one.',
        rating: 5,
        sort_order: 3,
      },
    ];
    for (const t of defaultTestimonials) await db.createTestimonial(t);
  }

  // 5. Seed site settings if empty
  const settings = await db.getSettings();
  if (!settings.brand) {
    await db.setSetting('brand', {
      company_name: 'MHT Devs',
      tagline: 'Precision Software & Digital Craft',
      hero_eyebrow: 'Bespoke Software Engineering Studio',
      hero_headline: 'We architect digital products that command authority.',
      hero_subheadline:
        'MHT Devs designs and engineers flagship websites, mobile apps, luxury online stores, and custom business systems — from first wireframe to scalable launch.',
      whatsapp_number: '',
      contact_email: 'mhtdevs786@gmail.com',
      location: 'Hyderabad, Karachi • All Over Pakistan',
      availability_status: 'Accepting New Commissions',
      timeline_options: ['1–2 Weeks', '2–4 Weeks', '1–2 Months', '2–4 Months', 'Flexible'],
      categories: ['Web Engineering', 'Mobile Studio', 'Commerce', 'Enterprise', 'Custom Software'],
    });
  }
}
