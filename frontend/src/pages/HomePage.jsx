import { useEffect, useState, useCallback } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Menu,
  X,
  ExternalLink,
  Star,
  Clock,
  Layers,
  Send,
} from 'lucide-react';
import ThreeScene from '../components/ThreeScene';
import TiltCard from '../components/TiltCard';
import { apiRequest } from '../lib/api';
import { supabaseClient } from '../lib/supabase';

const DEFAULT_BRAND = {
  company_name: 'MHT Devs',
  tagline: 'Precision Software & Digital Craft',
  hero_eyebrow: 'Bespoke Software Engineering Studio',
  hero_headline: 'We architect digital products that command authority.',
  hero_subheadline:
    'MHT Devs designs and engineers flagship websites, mobile apps, luxury online stores, and custom business systems — from first wireframe to scalable launch.',
  whatsapp_number: '',
  contact_email: 'mhtdevs787@gmail.com',
  location: 'Hyderabad, Karachi • All Over Pakistan',
  availability_status: 'Accepting New Commissions',
  timeline_options: ['1–2 Weeks', '2–4 Weeks', '1–2 Months', '2–4 Months', 'Flexible'],
};

const BUDGET_OPTIONS = [
  'PKR 5,000 – 10,000',
  'PKR 10,000 – 20,000',
  'PKR 20,000 – 30,000',
  'PKR 30,000 – 50,000',
  'PKR 50,000 – 100,000',
  'PKR 100,000 – 250,000',
  'PKR 250,000+ (Enterprise)',
  'Custom Budget',
];

export default function HomePage() {
  const [services, setServices] = useState([]);
  const [projects, setProjects] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [brand, setBrand] = useState(DEFAULT_BRAND);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Booking form state
  const [form, setForm] = useState({
    client_name: '',
    email: '',
    phone: '',
    company: '',
    service_type: 'Flagship Websites & 3D Web',
    budget_range: 'PKR 10,000 – 20,000',
    custom_budget: '',
    timeline: '2–4 Weeks',
    project_details: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState({ type: '', message: '', whatsappUrl: '' });

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest('/api/public/bootstrap');
      setServices(data.services || []);
      setProjects(data.projects || []);
      setTestimonials(data.testimonials || []);
      if (data.settings?.brand) {
        setBrand((prev) => ({
          ...prev,
          ...data.settings.brand,
          timeline_options:
            Array.isArray(data.settings.brand.timeline_options) && data.settings.brand.timeline_options.length > 0
              ? data.settings.brand.timeline_options
              : prev.timeline_options,
        }));
      }
      if (data.services?.length > 0) {
        setForm((f) => ({
          ...f,
          service_type: f.service_type || data.services[0].title,
        }));
      }
    } catch {
      // Keep graceful defaults if API is momentarily unavailable
    }
  }, []);

  useEffect(() => {
    loadBootstrap();

    // Realtime SSE connection: updates page live without refreshing
    const es = new EventSource('/api/public/stream');
    es.addEventListener('connected', () => setRealtimeConnected(true));
    es.addEventListener('services_updated', () => loadBootstrap());
    es.addEventListener('projects_updated', () => loadBootstrap());
    es.addEventListener('testimonials_updated', () => loadBootstrap());
    es.addEventListener('settings_updated', () => loadBootstrap());
    es.onerror = () => setRealtimeConnected(false);

    let sbChannel = null;
    if (supabaseClient) {
      sbChannel = supabaseClient
        .channel('public-catalog-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => loadBootstrap())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => loadBootstrap())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, () => loadBootstrap())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => loadBootstrap())
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') setRealtimeConnected(true);
        });
    }

    return () => {
      es.close();
      if (sbChannel) supabaseClient.removeChannel(sbChannel);
    };
  }, [loadBootstrap]);

  // Navbar scroll state & IntersectionObserver for scroll reveals
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    const els = document.querySelectorAll('.reveal');
    els.forEach((el) => observer.observe(el));

    return () => {
      window.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [services.length, projects.length, testimonials.length]);

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitStatus({ type: '', message: '', whatsappUrl: '' });

    const finalBudget =
      form.budget_range === 'Custom Budget'
        ? form.custom_budget.trim() || 'Custom Budget'
        : form.budget_range;

    try {
      await apiRequest('/api/public/bookings', {
        method: 'POST',
        body: {
          client_name: form.client_name,
          email: form.email,
          phone: form.phone,
          company: form.company,
          service_type: form.service_type,
          budget_range: finalBudget,
          timeline: form.timeline,
          project_details: form.project_details,
        },
      });

      const waDigits = (brand.whatsapp_number || '').replace(/\D/g, '');
      const waText = `Booking Inquiry for ${brand.company_name}\nName: ${form.client_name}\nEmail: ${form.email}\nWhatsApp/Phone: ${form.phone}\nCompany: ${form.company || '-'}\nService: ${form.service_type}\nBudget: ${finalBudget}\nTimeline: ${form.timeline}\nDetails: ${form.project_details}`;
      const whatsappUrl = waDigits
        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}`
        : '';

      setSubmitStatus({
        type: 'success',
        message:
          'Your project brief has been securely received by MHT Devs. Our engineering lead will review and respond shortly.',
        whatsappUrl,
      });

      setForm((prev) => ({
        ...prev,
        client_name: '',
        email: '',
        phone: '',
        company: '',
        custom_budget: '',
        project_details: '',
      }));
    } catch (err) {
      setSubmitStatus({
        type: 'error',
        message: err.message || 'Unable to submit booking. Please check your details.',
        whatsappUrl: '',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <ThreeScene />

      <header className={`site-nav ${scrolled ? 'scrolled' : ''}`}>
        <div className="container nav-inner">
          <a href="#top" className="brand-mark">
            <img src="/logo.png" alt="MHT Devs" className="brand-logo-img" />
            <span>{brand.company_name}</span>
          </a>

          <nav className="nav-links" aria-label="Primary Navigation">
            <a href="#services">Services</a>
            <a href="#work">Selected Work</a>
            <a href="#process">Process</a>
            <a href="#faq">FAQ</a>
            <a href="#book">Start Project</a>
          </nav>

          <div className="nav-actions">
            <span className="live-indicator" title="Realtime live sync active">
              <span className="live-dot" />
              {realtimeConnected ? 'LIVE SYNC' : 'CONNECTING'}
            </span>
            <a href="#book" className="btn-gold">
              Book Consultation <ArrowRight size={16} />
            </a>
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="mobile-drawer">
            <a href="#services" onClick={() => setMobileMenuOpen(false)}>Services</a>
            <a href="#work" onClick={() => setMobileMenuOpen(false)}>Selected Work</a>
            <a href="#process" onClick={() => setMobileMenuOpen(false)}>Process</a>
            <a href="#support" onClick={() => setMobileMenuOpen(false)}>After-Launch</a>
            <a href="#book" className="btn-gold" onClick={() => setMobileMenuOpen(false)}>
              Book Consultation
            </a>
          </div>
        )}
      </header>

      <main id="top">
        {/* HERO */}
        <section className="hero-section">
          <div className="container">
            <div className="hero-content">
              <p className="hero-eyebrow">{brand.hero_eyebrow}</p>
              <h1 className="hero-title">
                {brand.hero_headline.split(' ').slice(0, -2).join(' ')}{' '}
                <em>{brand.hero_headline.split(' ').slice(-2).join(' ')}</em>
              </h1>
              <p className="hero-subtitle">{brand.hero_subheadline}</p>

              <div className="hero-cta-row">
                <a href="#book" className="btn-gold">
                  Commission a Project <ArrowRight size={17} />
                </a>
                <a href="#work" className="btn-outline">
                  Explore Case Studies
                </a>
              </div>

              <div className="hero-metrics">
                <div>
                  <div className="metric-value">99.9%</div>
                  <div className="metric-label">Production Uptime</div>
                </div>
                <div>
                  <div className="metric-value">100%</div>
                  <div className="metric-label">Custom Architecture</div>
                </div>
                <div>
                  <div className="metric-value">Zero</div>
                  <div className="metric-label">Template Shortcuts</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SERVICES */}
        <section id="services" className="section-pad">
          <div className="container">
            <div className="section-header reveal">
              <p className="section-kicker">01 / Capabilities</p>
              <h2 className="section-title">What MHT Devs Engineers</h2>
              <p className="section-desc">
                Every engagement is architected from first principles — combining luxury visual craft,
                strict security, and resilient SQL infrastructure.
              </p>
            </div>

            <div className="cards-grid-2">
              {services.map((svc) => (
                <TiltCard key={svc.id} className="reveal">
                  <div className="card-meta-row">
                    <span>{svc.category}</span>
                    <span>{svc.timeline}</span>
                  </div>
                  <h3 className="card-title">{svc.title}</h3>
                  <p className="card-text">{svc.description}</p>
                  {Array.isArray(svc.deliverables) && svc.deliverables.length > 0 && (
                    <ul className="deliverables-list">
                      {svc.deliverables.map((item, idx) => (
                        <li key={idx}>
                          <CheckCircle2 size={15} />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="card-footer-row">
                    <span className="price-tag">{svc.starting_price}</span>
                    <a
                      href="#book"
                      onClick={() => setForm((f) => ({ ...f, service_type: svc.title }))}
                      style={{ color: 'var(--gold-light)', fontWeight: 600 }}
                    >
                      Request Scope →
                    </a>
                  </div>
                </TiltCard>
              ))}
            </div>
          </div>
        </section>

        {/* SELECTED WORK */}
        <section id="work" className="section-pad">
          <div className="container">
            <div className="section-header reveal">
              <p className="section-kicker">02 / Selected Works</p>
              <h2 className="section-title">Engineered for Real-World Scale</h2>
              <p className="section-desc">
                A curated selection of web platforms, mobile ecosystems, and enterprise systems
                built by our studio.
              </p>
            </div>

            <div className="cards-grid-3">
              {projects.map((proj) => (
                <TiltCard key={proj.id} className="reveal">
                  <div className="card-meta-row">
                    <span>{proj.category}</span>
                    <span>{proj.client_name}</span>
                  </div>
                  <h3 className="card-title">{proj.title}</h3>
                  <p className="card-text">{proj.summary}</p>
                  {Array.isArray(proj.tech_stack) && proj.tech_stack.length > 0 && (
                    <div className="tech-tags">
                      {proj.tech_stack.map((tech, idx) => (
                        <span key={idx} className="tech-tag">
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="card-footer-row">
                    <span style={{ color: 'var(--emerald)', fontWeight: 600, fontSize: '0.82rem' }}>
                      {proj.metrics || 'Production Verified'}
                    </span>
                    {proj.live_url && (
                      <a
                        href={proj.live_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--gold-light)' }}
                      >
                        Visit <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                </TiltCard>
              ))}
            </div>
          </div>
        </section>

        {/* PROCESS */}
        <section id="process" className="section-pad">
          <div className="container">
            <div className="section-header reveal">
              <p className="section-kicker">03 / Methodology</p>
              <h2 className="section-title">How Your Project Moves</h2>
              <p className="section-desc">
                No guesswork, no hidden surprises. You review and approve every milestone before we move forward.
              </p>
            </div>

            <div className="process-grid">
              {[
                {
                  num: 'STEP 01',
                  title: 'Discovery & Scope',
                  desc: 'We align on your business goals, technical architecture, fixed quote, and delivery timeline.',
                },
                {
                  num: 'STEP 02',
                  title: 'Luxury UI & Prototype',
                  desc: 'You inspect interactive screens and 3D motion concepts and approve the design before coding starts.',
                },
                {
                  num: 'STEP 03',
                  title: 'Sprint Engineering',
                  desc: 'Clean frontend, hardened APIs, and SQL database built with weekly staging previews for your feedback.',
                },
                {
                  num: 'STEP 04',
                  title: 'Hardened Launch',
                  desc: 'Security audit, SSL deployment, performance tuning, and full team handover with documentation.',
                },
              ].map((step) => (
                <div key={step.num} className="process-step reveal">
                  <span className="step-num">{step.num}</span>
                  <h3 className="card-title" style={{ fontSize: '1.15rem' }}>
                    {step.title}
                  </h3>
                  <p className="card-text" style={{ marginBottom: 0 }}>
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AFTER-LAUNCH & TRUST */}
        <section id="support" className="section-pad">
          <div className="container">
            <div className="section-header reveal">
              <p className="section-kicker">04 / Partnership & Governance</p>
              <h2 className="section-title">Built to Endure After Launch</h2>
              <p className="section-desc">
                Our partnership continues long after day one with dedicated retainers, security
                monitoring, and strict engineering guarantees.
              </p>
            </div>

            <div className="cards-grid-3">
              <TiltCard className="reveal">
                <div className="card-meta-row">
                  <span>RETAINER</span>
                  <ShieldCheck size={18} />
                </div>
                <h3 className="card-title">Security & Backups</h3>
                <p className="card-text" style={{ marginBottom: 0 }}>
                  Automated SQL snapshots, dependency patching, uptime telemetry, and zero-downtime updates.
                </p>
              </TiltCard>

              <TiltCard className="reveal">
                <div className="card-meta-row">
                  <span>EVOLUTION</span>
                  <Layers size={18} />
                </div>
                <h3 className="card-title">Feature Expansion</h3>
                <p className="card-text" style={{ marginBottom: 0 }}>
                  Add payment gateways, AI workflows, role-based dashboards, or mobile companions as you scale.
                </p>
              </TiltCard>

              <TiltCard className="reveal">
                <div className="card-meta-row">
                  <span>GUARANTEE</span>
                  <Clock size={18} />
                </div>
                <h3 className="card-title">Priority Engineering SLA</h3>
                <p className="card-text" style={{ marginBottom: 0 }}>
                  Direct access to the engineers who built your system — rapid response when your team needs help.
                </p>
              </TiltCard>
            </div>
          </div>
        </section>

        {/* TESTIMONIALS */}
        {testimonials.length > 0 && (
          <section className="section-pad">
            <div className="container">
              <div className="section-header reveal">
                <p className="section-kicker">05 / Client Voices</p>
                <h2 className="section-title">Trusted by Founders & Leaders</h2>
              </div>

              <div className="cards-grid-3">
                {testimonials.map((t) => (
                  <TiltCard key={t.id} className="reveal">
                    <div className="card-meta-row">
                      <span style={{ display: 'inline-flex', gap: 3 }}>
                        {Array.from({ length: t.rating || 5 }).map((_, i) => (
                          <Star key={i} size={14} fill="currentColor" />
                        ))}
                      </span>
                      <span>{t.company}</span>
                    </div>
                    <p className="card-text" style={{ fontStyle: 'italic', color: 'var(--fg-ivory)' }}>
                      “{t.quote}”
                    </p>
                    <div className="card-footer-row" style={{ borderTop: 'none', paddingTop: 4 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{t.client_name}</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--fg-muted)' }}>{t.client_role}</div>
                      </div>
                    </div>
                  </TiltCard>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* AEO & GEO FAQ SECTION */}
        <section id="faq" className="section-pad">
          <div className="container">
            <div className="section-header reveal">
              <p className="section-kicker">06 / Answers</p>
              <h2 className="section-title">Frequently Asked Questions</h2>
              <p className="section-desc">
                Clear answers on pricing in PKR, project timelines, Hyderabad &amp; Karachi studio support,
                and engineering standards.
              </p>
            </div>

            <div className="cards-grid-2">
              {[
                {
                  q: 'What services does MHT Devs offer?',
                  a: 'MHT Devs designs and engineers flagship 3D websites, iOS & Android mobile applications, luxury e-commerce stores, and custom business systems (POS, CRM, ERP) with real-time SQL databases.',
                },
                {
                  q: 'How much does a website or app cost in Pakistan (PKR)?',
                  a: 'We offer transparent PKR packages starting from PKR 5,000–10,000 for starter scopes, PKR 25,000+ for flagship websites, PKR 30,000+ for online stores, and PKR 45,000+ for mobile apps — plus a Custom Budget option.',
                },
                {
                  q: 'Where is MHT Devs located and do you serve all of Pakistan?',
                  a: 'Our studios are based in Hyderabad & Karachi, and we serve businesses across All Over Pakistan (including Lahore & Islamabad) as well as international clients.',
                },
                {
                  q: 'How do you ensure security and real-time performance?',
                  a: 'Every system is built with strict role-based access control (RBAC), encrypted httpOnly sessions, parameterized SQL / Supabase Row-Level Security, and real-time live data sync without page refreshes.',
                },
              ].map((item, idx) => (
                <details key={idx} className="luxury-card reveal" open={idx === 0}>
                  <summary
                    style={{
                      cursor: 'pointer',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 700,
                      fontSize: '1.08rem',
                      color: 'var(--fg-ivory)',
                      listStyle: 'none',
                    }}
                  >
                    {item.q}
                  </summary>
                  <p className="card-text" style={{ marginTop: 12, marginBottom: 0 }}>
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* BOOKING CONCIERGE */}
        <section id="book" className="section-pad">
          <div className="container">
            <div className="booking-layout">
              <div className="reveal">
                <p className="section-kicker">06 / Commission</p>
                <h2 className="section-title">Start Your Project With {brand.company_name}</h2>
                <p className="section-desc" style={{ marginBottom: 24 }}>
                  Share your vision, timeline, and goals. Your inquiry is encrypted in transit and
                  delivered directly to our studio leadership in real time.
                </p>

                <div className="luxury-card" style={{ padding: 24 }}>
                  <div style={{ display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--gold-light)' }}>
                      <Sparkles size={18} />
                      <strong>{brand.availability_status}</strong>
                    </div>
                    <p style={{ fontSize: '0.9rem', color: 'var(--fg-muted)' }}>
                      Direct Email: <span style={{ color: 'var(--fg-ivory)' }}>{brand.contact_email}</span>
                    </p>
                    <p style={{ fontSize: '0.9rem', color: 'var(--fg-muted)' }}>
                      Studio: <span style={{ color: 'var(--fg-ivory)' }}>{brand.location}</span>
                    </p>
                  </div>
                </div>
              </div>

              <form className="luxury-card form-grid reveal" onSubmit={handleBookingSubmit}>
                <div className="form-row-2">
                  <label className="field-label">
                    Your Name *
                    <input
                      className="field-input"
                      required
                      value={form.client_name}
                      onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                      placeholder="e.g. Bilal Ahmed"
                    />
                  </label>
                  <label className="field-label">
                    Company / Brand
                    <input
                      className="field-input"
                      value={form.company}
                      onChange={(e) => setForm({ ...form, company: e.target.value })}
                      placeholder="Optional"
                    />
                  </label>
                </div>

                <div className="form-row-2">
                  <label className="field-label">
                    Email Address *
                    <input
                      className="field-input"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="you@example.com"
                    />
                  </label>
                  <label className="field-label">
                    WhatsApp / Phone Number *
                    <input
                      className="field-input"
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+92 300 0000000"
                    />
                  </label>
                </div>

                <div className="form-row-2">
                  <label className="field-label">
                    Service Required *
                    <select
                      className="field-input"
                      value={form.service_type}
                      onChange={(e) => setForm({ ...form, service_type: e.target.value })}
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.title}>
                          {s.title}
                        </option>
                      ))}
                      <option value="Custom Software">Custom Software</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Target Timeline
                    <select
                      className="field-input"
                      value={form.timeline}
                      onChange={(e) => setForm({ ...form, timeline: e.target.value })}
                    >
                      {(brand.timeline_options || DEFAULT_BRAND.timeline_options).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="form-row-2">
                  <label className="field-label">
                    Estimated Budget (PKR)
                    <select
                      className="field-input"
                      value={form.budget_range}
                      onChange={(e) => setForm({ ...form, budget_range: e.target.value })}
                    >
                      {BUDGET_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                  {form.budget_range === 'Custom Budget' && (
                    <label className="field-label">
                      Enter Custom Budget (PKR) *
                      <input
                        className="field-input"
                        required
                        value={form.custom_budget}
                        onChange={(e) => setForm({ ...form, custom_budget: e.target.value })}
                        placeholder="e.g. PKR 75,000"
                      />
                    </label>
                  )}
                </div>

                <label className="field-label">
                  Project Brief *
                  <textarea
                    className="field-input"
                    rows={4}
                    required
                    value={form.project_details}
                    onChange={(e) => setForm({ ...form, project_details: e.target.value })}
                    placeholder="Describe your product, key features, and target audience..."
                  />
                </label>

                <button type="submit" className="btn-gold" disabled={submitting}>
                  {submitting ? 'Submitting Securely...' : 'Submit Project Request'}
                  <Send size={16} />
                </button>

                {submitStatus.message && (
                  <div
                    role="status"
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: `1px solid ${
                        submitStatus.type === 'success' ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)'
                      }`,
                      background:
                        submitStatus.type === 'success'
                          ? 'rgba(34,197,94,0.08)'
                          : 'rgba(239,68,68,0.08)',
                      fontSize: '0.9rem',
                    }}
                  >
                    <p>{submitStatus.message}</p>
                    {submitStatus.whatsappUrl && (
                      <a
                        href={submitStatus.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-outline"
                        style={{ marginTop: 10 }}
                      >
                        Also Send on WhatsApp →
                      </a>
                    )}
                  </div>
                )}
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src="/logo.png" alt="MHT Devs" className="brand-logo-img" style={{ width: 32, height: 32 }} />
            <div>
              <strong style={{ color: 'var(--fg-ivory)' }}>{brand.company_name}</strong> — {brand.tagline}
            </div>
          </div>
          <div>{brand.location}</div>
        </div>
      </footer>
    </>
  );
}
