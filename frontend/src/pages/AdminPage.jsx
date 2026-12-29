import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Inbox,
  Briefcase,
  FolderKanban,
  MessageSquareQuote,
  Settings,
  Users,
  Activity,
  LogOut,
  Plus,
  Trash2,
  Pencil,
  ExternalLink,
  Check,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import '../styles/admin.css';

const DEFAULT_CATEGORIES = ['Web Engineering', 'Mobile Studio', 'Commerce', 'Enterprise', 'Custom Software'];

export default function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState({ allPermissions: [], rolePresets: {} });

  // Login form
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState('bookings');
  const [liveStatus, setLiveStatus] = useState(false);
  const [toast, setToast] = useState('');

  // Data collections
  const [bookings, setBookings] = useState([]);
  const [services, setServices] = useState([]);
  const [projects, setProjects] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [settings, setSettings] = useState(null);
  const settingsDirtyRef = useRef(false);
  const [staffUsers, setStaffUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // New Service form
  const [newService, setNewService] = useState({
    slug: '',
    title: '',
    category: 'Web Engineering',
    tagline: '',
    description: '',
    deliverablesText: '',
    starting_price: 'PKR 25,000+',
    timeline: '2–5 Weeks',
  });
  const [newTimelineOption, setNewTimelineOption] = useState('');
  const [newCategoryOption, setNewCategoryOption] = useState('');

  // New & Edit Project state
  const [newProject, setNewProject] = useState({
    title: '',
    client_name: '',
    category: 'Web Engineering',
    summary: '',
    techText: 'React, Node.js, PostgreSQL',
    metrics: '',
    live_url: '',
  });
  const [editingProject, setEditingProject] = useState(null);

  // New Testimonial form
  const [newTestimonial, setNewTestimonial] = useState({
    client_name: '',
    client_role: '',
    company: '',
    quote: '',
    rating: 5,
  });

  // Owner-only: Create Staff User form
  const [newStaff, setNewStaff] = useState({
    email: '',
    full_name: '',
    password: '',
    role: 'editor',
    permissions: [],
  });

  const categoryOptions = useMemo(() => {
    const list = settings?.categories;
    return Array.isArray(list) && list.length > 0 ? list : DEFAULT_CATEGORIES;
  }, [settings?.categories]);

  const updateSettingField = (patch) => {
    settingsDirtyRef.current = true;
    setSettings((prev) => ({ ...(prev || {}), ...patch }));
  };

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const hasPerm = useCallback(
    (perm) => {
      if (!user) return false;
      if (user.role === 'owner') return true;
      return Array.isArray(user.permissions) && user.permissions.includes(perm);
    },
    [user]
  );

  const tabs = useMemo(() => {
    const all = [
      { id: 'bookings', label: 'Bookings', icon: Inbox, perm: 'bookings:read' },
      { id: 'services', label: 'Services', icon: Briefcase, perm: 'services:manage' },
      { id: 'projects', label: 'Portfolio', icon: FolderKanban, perm: 'projects:manage' },
      { id: 'testimonials', label: 'Testimonials', icon: MessageSquareQuote, perm: 'testimonials:manage' },
      { id: 'settings', label: 'Brand Settings', icon: Settings, perm: 'settings:manage' },
      { id: 'users', label: 'Team & Access', icon: Users, ownerOnly: true },
      { id: 'audit', label: 'Security Logs', icon: Activity, perm: 'audit:read' },
    ];
    return all.filter((t) => (t.ownerOnly ? user?.role === 'owner' : hasPerm(t.perm)));
  }, [user, hasPerm]);

  const loadAuthorizedData = useCallback(async (u) => {
    if (!u) return;
    const can = (p) => u.role === 'owner' || u.permissions?.includes(p);

    const tasks = [];
    if (can('bookings:read')) tasks.push(apiRequest('/api/admin/bookings').then((d) => setBookings(d.bookings || [])));
    if (can('services:manage')) tasks.push(apiRequest('/api/admin/services').then((d) => setServices(d.services || [])));
    if (can('projects:manage')) tasks.push(apiRequest('/api/admin/projects').then((d) => setProjects(d.projects || [])));
    if (can('testimonials:manage'))
      tasks.push(apiRequest('/api/admin/testimonials').then((d) => setTestimonials(d.testimonials || [])));
    if (can('settings:manage') && !settingsDirtyRef.current)
      tasks.push(
        apiRequest('/api/admin/settings').then((d) => {
          if (!settingsDirtyRef.current) setSettings(d.settings?.brand || null);
        })
      );
    if (u.role === 'owner') tasks.push(apiRequest('/api/admin/users').then((d) => setStaffUsers(d.users || [])));
    if (can('audit:read')) tasks.push(apiRequest('/api/admin/audit-logs').then((d) => setAuditLogs(d.logs || [])));

    await Promise.allSettled(tasks);
  }, []);

  // Prevent search engines from indexing /admin
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'MHT Devs Console — Restricted Admin';
    let metaRobots = document.querySelector('meta[name="robots"]');
    const prevContent = metaRobots?.getAttribute('content') || '';
    if (metaRobots) metaRobots.setAttribute('content', 'noindex, nofollow');
    return () => {
      document.title = prevTitle;
      if (metaRobots && prevContent) metaRobots.setAttribute('content', prevContent);
    };
  }, []);

  // Check existing cookie session on mount
  useEffect(() => {
    apiRequest('/api/auth/me')
      .then((data) => {
        setUser(data.user);
        setMeta(data.meta || { allPermissions: [], rolePresets: {} });
        loadAuthorizedData(data.user);
      })
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, [loadAuthorizedData]);

  // Ensure active tab is permitted
  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs, activeTab]);

  // Realtime Admin SSE Stream
  useEffect(() => {
    if (!user) return;
    const es = new EventSource('/api/admin/stream');
    es.addEventListener('connected', () => setLiveStatus(true));
    es.addEventListener('booking_created', () => {
      notify('New client booking received!');
      loadAuthorizedData(user);
    });
    es.addEventListener('booking_updated', () => loadAuthorizedData(user));
    es.addEventListener('booking_deleted', () => loadAuthorizedData(user));
    es.addEventListener('services_updated', () => loadAuthorizedData(user));
    es.addEventListener('projects_updated', () => loadAuthorizedData(user));
    es.addEventListener('testimonials_updated', () => loadAuthorizedData(user));
    es.addEventListener('settings_updated', () => loadAuthorizedData(user));
    es.addEventListener('users_updated', () => loadAuthorizedData(user));
    es.onerror = () => setLiveStatus(false);

    // Lightweight fallback sync for serverless deployments (e.g. Vercel)
    const syncTimer = setInterval(() => {
      loadAuthorizedData(user);
    }, 5000);

    return () => {
      es.close();
      clearInterval(syncTimer);
    };
  }, [user, loadAuthorizedData]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: loginId, password },
      });
      setUser(data.user);
      setMeta(data.meta || { allPermissions: [], rolePresets: {} });
      setPassword('');
      await loadAuthorizedData(data.user);
    } catch (err) {
      setLoginError(err.message || 'Authentication failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setBookings([]);
    setStaffUsers([]);
  };

  // Handlers
  const updateBooking = async (id, patch) => {
    await apiRequest(`/api/admin/bookings/${id}`, { method: 'PATCH', body: patch });
    notify('Booking updated');
    loadAuthorizedData(user);
  };

  const deleteBooking = async (id) => {
    await apiRequest(`/api/admin/bookings/${id}`, { method: 'DELETE' });
    notify('Booking removed');
    loadAuthorizedData(user);
  };

  const createService = async (e) => {
    e.preventDefault();
    const deliverables = newService.deliverablesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await apiRequest('/api/admin/services', {
      method: 'POST',
      body: {
        slug: newService.slug || newService.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        title: newService.title,
        category: newService.category,
        tagline: newService.tagline,
        description: newService.description,
        deliverables,
        starting_price: newService.starting_price,
        timeline: newService.timeline,
      },
    });
    setNewService({
      slug: '',
      title: '',
      category: 'Web Engineering',
      tagline: '',
      description: '',
      deliverablesText: '',
      starting_price: 'PKR 25,000+',
      timeline: '2–5 Weeks',
    });
    notify('Service published live!');
    loadAuthorizedData(user);
  };

  const toggleServiceActive = async (svc) => {
    await apiRequest(`/api/admin/services/${svc.id}`, {
      method: 'PATCH',
      body: { is_active: !svc.is_active },
    });
    notify('Service visibility updated live');
    loadAuthorizedData(user);
  };

  const deleteService = async (id) => {
    await apiRequest(`/api/admin/services/${id}`, { method: 'DELETE' });
    notify('Service deleted live');
    loadAuthorizedData(user);
  };

  const createProject = async (e) => {
    e.preventDefault();
    const tech_stack = newProject.techText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await apiRequest('/api/admin/projects', {
      method: 'POST',
      body: {
        title: newProject.title,
        client_name: newProject.client_name,
        category: newProject.category,
        summary: newProject.summary,
        tech_stack,
        metrics: newProject.metrics,
        live_url: newProject.live_url,
      },
    });
    setNewProject({
      title: '',
      client_name: '',
      category: 'Web Platform',
      summary: '',
      techText: 'React, Node.js, PostgreSQL',
      metrics: '',
      live_url: '',
    });
    notify('Portfolio project published live!');
    loadAuthorizedData(user);
  };

  const openEditProject = (p) => {
    setEditingProject({
      ...p,
      techText: Array.isArray(p.tech_stack) ? p.tech_stack.join(', ') : '',
    });
  };

  const saveEditedProject = async (e) => {
    e.preventDefault();
    if (!editingProject) return;
    const tech_stack = editingProject.techText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await apiRequest(`/api/admin/projects/${editingProject.id}`, {
      method: 'PATCH',
      body: {
        title: editingProject.title,
        client_name: editingProject.client_name,
        category: editingProject.category,
        summary: editingProject.summary,
        tech_stack,
        metrics: editingProject.metrics || '',
        live_url: editingProject.live_url || '',
        is_active: Boolean(editingProject.is_active),
      },
    });
    setEditingProject(null);
    notify('Portfolio project updated live!');
    loadAuthorizedData(user);
  };

  const deleteProject = async (id) => {
    await apiRequest(`/api/admin/projects/${id}`, { method: 'DELETE' });
    notify('Project deleted live');
    loadAuthorizedData(user);
  };

  const createTestimonial = async (e) => {
    e.preventDefault();
    await apiRequest('/api/admin/testimonials', { method: 'POST', body: newTestimonial });
    setNewTestimonial({ client_name: '', client_role: '', company: '', quote: '', rating: 5 });
    notify('Testimonial published live!');
    loadAuthorizedData(user);
  };

  const deleteTestimonial = async (id) => {
    await apiRequest(`/api/admin/testimonials/${id}`, { method: 'DELETE' });
    notify('Testimonial deleted live');
    loadAuthorizedData(user);
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    const res = await apiRequest('/api/admin/settings', { method: 'PUT', body: settings });
    settingsDirtyRef.current = false;
    if (res.settings?.brand) setSettings(res.settings.brand);
    notify('Brand settings synced live to website!');
  };

  const handleRolePresetChange = (role) => {
    const preset = (meta.rolePresets?.[role] || []).filter((p) => p !== 'users:manage');
    setNewStaff((prev) => ({ ...prev, role, permissions: preset }));
  };

  const toggleStaffPerm = (permKey) => {
    setNewStaff((prev) => {
      const exists = prev.permissions.includes(permKey);
      return {
        ...prev,
        permissions: exists ? prev.permissions.filter((p) => p !== permKey) : [...prev.permissions, permKey],
      };
    });
  };

  const createStaffUser = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/users', { method: 'POST', body: newStaff });
      setNewStaff({ email: '', full_name: '', password: '', role: 'editor', permissions: [] });
      notify('New staff login created!');
      loadAuthorizedData(user);
    } catch (err) {
      notify(err.message);
    }
  };

  const toggleUserActive = async (u) => {
    await apiRequest(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      body: { is_active: !u.is_active },
    });
    notify(`Account ${u.is_active ? 'disabled' : 'activated'}`);
    loadAuthorizedData(user);
  };

  const deleteStaffUser = async (id) => {
    await apiRequest(`/api/admin/users/${id}`, { method: 'DELETE' });
    notify('Staff login deleted');
    loadAuthorizedData(user);
  };

  if (!authChecked) {
    return (
      <div className="login-wrapper">
        <p style={{ color: 'var(--fg-muted)' }}>Verifying secure session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="login-wrapper">
        <form className="login-card" onSubmit={handleLogin}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <img src="/logo.png" alt="MHT Devs" className="brand-logo-img" />
            <div>
              <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>MHT Devs Console</h1>
              <p style={{ fontSize: '0.82rem', color: 'var(--fg-muted)' }}>Restricted Executive & Staff Portal</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="field-label">
              Login ID / Email
              <input
                className="field-input"
                type="text"
                required
                autoComplete="username"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="Enter your authorized ID"
              />
            </label>

            <label className="field-label">
              Password
              <input
                className="field-input"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
              />
            </label>

            {loginError && (
              <p style={{ color: '#f87171', fontSize: '0.86rem' }} role="alert">
                {loginError}
              </p>
            )}

            <button type="submit" className="btn-gold" disabled={loggingIn} style={{ width: '100%' }}>
              {loggingIn ? 'Authenticating...' : 'Sign In Securely'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div>
          <div className="brand-mark">
            <img src="/logo.png" alt="MHT Devs" className="brand-logo-img" />
            <span>MHT Admin</span>
          </div>

          <nav className="admin-nav">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`admin-nav-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={17} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', fontSize: '0.8rem' }}>
            <div style={{ fontWeight: 700, color: 'var(--fg-ivory)' }}>{user.full_name}</div>
            <div style={{ color: 'var(--gold-light)', fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
              ROLE: {user.role.toUpperCase()}
            </div>
          </div>

          <a href="/" target="_blank" rel="noopener noreferrer" className="admin-nav-btn">
            <ExternalLink size={16} /> View Live Site
          </a>

          <button type="button" className="admin-nav-btn" onClick={handleLogout} style={{ color: '#f87171' }}>
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-topbar">
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem' }}>
              {tabs.find((t) => t.id === activeTab)?.label || 'Dashboard'}
            </h1>
            <p style={{ fontSize: '0.85rem', color: 'var(--fg-muted)' }}>
              Changes made here sync instantaneously to all live visitors without page refresh.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {toast && (
              <span
                style={{
                  padding: '6px 14px',
                  borderRadius: 999,
                  background: 'rgba(34,197,94,0.16)',
                  color: '#4ade80',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                }}
              >
                {toast}
              </span>
            )}
            <span className="live-indicator">
              <span className="live-dot" />
              {liveStatus ? 'REALTIME STREAM ACTIVE' : 'RECONNECTING'}
            </span>
          </div>
        </div>

        {/* BOOKINGS TAB */}
        {activeTab === 'bookings' && (
          <div className="admin-panel-card">
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Service & Budget</th>
                    <th>Project Brief</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ color: 'var(--fg-muted)' }}>
                        No bookings yet. New submissions from the website appear here instantly.
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <strong>{b.client_name}</strong>
                          <div style={{ fontSize: '0.8rem', color: 'var(--gold-light)' }}>{b.contact}</div>
                          {b.company && <div style={{ fontSize: '0.78rem', color: 'var(--fg-muted)' }}>{b.company}</div>}
                        </td>
                        <td>
                          <div>{b.service_type}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--fg-muted)' }}>
                            {b.budget_range} • {b.timeline}
                          </div>
                        </td>
                        <td style={{ maxWidth: 320 }}>{b.project_details}</td>
                        <td>
                          <span className={`status-pill ${b.status}`}>{b.status}</span>
                        </td>
                        <td>
                          {hasPerm('bookings:write') && (
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <select
                                className="field-input"
                                style={{ padding: '6px 10px', width: 130 }}
                                value={b.status}
                                onChange={(e) => updateBooking(b.id, { status: e.target.value })}
                              >
                                <option value="new">new</option>
                                <option value="reviewing">reviewing</option>
                                <option value="quoted">quoted</option>
                                <option value="in_progress">in_progress</option>
                                <option value="completed">completed</option>
                                <option value="archived">archived</option>
                              </select>
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ padding: '6px 10px' }}
                                onClick={() => deleteBooking(b.id)}
                                title="Delete booking"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SERVICES TAB */}
        {activeTab === 'services' && (
          <>
            <form className="admin-panel-card form-grid" onSubmit={createService}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem' }}>Add New Service (Live)</h2>
              <div className="form-row-2">
                <input
                  className="field-input"
                  required
                  placeholder="Service Title (e.g. AI Automation)"
                  value={newService.title}
                  onChange={(e) => setNewService({ ...newService, title: e.target.value })}
                />
                <select
                  className="field-input"
                  value={newService.category}
                  onChange={(e) => setNewService({ ...newService, category: e.target.value })}
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row-2">
                <input
                  className="field-input"
                  required
                  placeholder="Tagline"
                  value={newService.tagline}
                  onChange={(e) => setNewService({ ...newService, tagline: e.target.value })}
                />
                <input
                  className="field-input"
                  placeholder="Starting Price (e.g. PKR 25,000+)"
                  value={newService.starting_price}
                  onChange={(e) => setNewService({ ...newService, starting_price: e.target.value })}
                />
              </div>
              <textarea
                className="field-input"
                rows={2}
                required
                placeholder="Full description..."
                value={newService.description}
                onChange={(e) => setNewService({ ...newService, description: e.target.value })}
              />
              <input
                className="field-input"
                placeholder="Deliverables (comma-separated, e.g. Custom UI, API, SQL DB)"
                value={newService.deliverablesText}
                onChange={(e) => setNewService({ ...newService, deliverablesText: e.target.value })}
              />
              <button type="submit" className="btn-gold" style={{ width: 'fit-content' }}>
                <Plus size={16} /> Publish Service Live
              </button>
            </form>

            <div className="admin-panel-card admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Visibility</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.title}</strong>
                      </td>
                      <td>{s.category}</td>
                      <td>{s.starting_price}</td>
                      <td>{s.is_active ? 'Visible' : 'Hidden'}</td>
                      <td style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="btn-outline" style={{ padding: '6px 12px' }} onClick={() => toggleServiceActive(s)}>
                          {s.is_active ? 'Hide' : 'Show'}
                        </button>
                        <button type="button" className="btn-outline" style={{ padding: '6px 10px' }} onClick={() => deleteService(s.id)}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* PORTFOLIO PROJECTS TAB */}
        {activeTab === 'projects' && (
          <>
            <form className="admin-panel-card form-grid" onSubmit={createProject}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem' }}>Add Portfolio Case Study (Live)</h2>
              <div className="form-row-2">
                <input
                  className="field-input"
                  required
                  placeholder="Project Title"
                  value={newProject.title}
                  onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                />
                <input
                  className="field-input"
                  required
                  placeholder="Client Name"
                  value={newProject.client_name}
                  onChange={(e) => setNewProject({ ...newProject, client_name: e.target.value })}
                />
              </div>
              <div className="form-row-2">
                <select
                  className="field-input"
                  value={newProject.category}
                  onChange={(e) => setNewProject({ ...newProject, category: e.target.value })}
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  className="field-input"
                  placeholder="Impact Metrics (e.g. +140% Conversions)"
                  value={newProject.metrics}
                  onChange={(e) => setNewProject({ ...newProject, metrics: e.target.value })}
                />
              </div>
              <textarea
                className="field-input"
                rows={2}
                required
                placeholder="Project summary..."
                value={newProject.summary}
                onChange={(e) => setNewProject({ ...newProject, summary: e.target.value })}
              />
              <input
                className="field-input"
                placeholder="Tech stack (comma-separated)"
                value={newProject.techText}
                onChange={(e) => setNewProject({ ...newProject, techText: e.target.value })}
              />
              <button type="submit" className="btn-gold" style={{ width: 'fit-content' }}>
                <Plus size={16} /> Publish Project Live
              </button>
            </form>

            <div className="admin-panel-card admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Client</th>
                    <th>Category</th>
                    <th>Metrics</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.title}</strong></td>
                      <td>{p.client_name}</td>
                      <td>{p.category}</td>
                      <td>{p.metrics}</td>
                      <td style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '6px 10px' }}
                          onClick={() => openEditProject(p)}
                          title="Edit project"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '6px 10px' }}
                          onClick={() => deleteProject(p.id)}
                          title="Delete project"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {editingProject && (
              <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit Portfolio Project">
                <form className="admin-modal-card form-grid" onSubmit={saveEditedProject}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem' }}>
                      Edit Portfolio Project
                    </h2>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '6px 10px' }}
                      onClick={() => setEditingProject(null)}
                      aria-label="Close modal"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="form-row-2">
                    <label className="field-label">
                      Project Title *
                      <input
                        className="field-input"
                        required
                        value={editingProject.title}
                        onChange={(e) => setEditingProject({ ...editingProject, title: e.target.value })}
                      />
                    </label>
                    <label className="field-label">
                      Client Name *
                      <input
                        className="field-input"
                        required
                        value={editingProject.client_name}
                        onChange={(e) => setEditingProject({ ...editingProject, client_name: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="form-row-2">
                    <label className="field-label">
                      Category
                      <select
                        className="field-input"
                        value={editingProject.category}
                        onChange={(e) => setEditingProject({ ...editingProject, category: e.target.value })}
                      >
                        {!categoryOptions.includes(editingProject.category) && editingProject.category && (
                          <option value={editingProject.category}>{editingProject.category}</option>
                        )}
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field-label">
                      Impact Metrics
                      <input
                        className="field-input"
                        value={editingProject.metrics || ''}
                        onChange={(e) => setEditingProject({ ...editingProject, metrics: e.target.value })}
                      />
                    </label>
                  </div>

                  <label className="field-label">
                    Project Summary *
                    <textarea
                      className="field-input"
                      rows={3}
                      required
                      value={editingProject.summary}
                      onChange={(e) => setEditingProject({ ...editingProject, summary: e.target.value })}
                    />
                  </label>

                  <div className="form-row-2">
                    <label className="field-label">
                      Tech Stack (comma-separated)
                      <input
                        className="field-input"
                        value={editingProject.techText}
                        onChange={(e) => setEditingProject({ ...editingProject, techText: e.target.value })}
                      />
                    </label>
                    <label className="field-label">
                      Live URL (optional)
                      <input
                        className="field-input"
                        value={editingProject.live_url || ''}
                        onChange={(e) => setEditingProject({ ...editingProject, live_url: e.target.value })}
                        placeholder="https://..."
                      />
                    </label>
                  </div>

                  <label className="perm-check" style={{ width: 'fit-content' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(editingProject.is_active)}
                      onChange={(e) => setEditingProject({ ...editingProject, is_active: e.target.checked })}
                    />
                    <span>Visible on public website</span>
                  </label>

                  <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 6 }}>
                    <button type="button" className="btn-outline" onClick={() => setEditingProject(null)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn-gold">
                      Save & Sync Live
                    </button>
                  </div>
                </form>
              </div>
            )}
          </>
        )}

        {/* TESTIMONIALS TAB */}
        {activeTab === 'testimonials' && (
          <>
            <form className="admin-panel-card form-grid" onSubmit={createTestimonial}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem' }}>Add Client Testimonial (Live)</h2>
              <div className="form-row-2">
                <input
                  className="field-input"
                  required
                  placeholder="Client Name"
                  value={newTestimonial.client_name}
                  onChange={(e) => setNewTestimonial({ ...newTestimonial, client_name: e.target.value })}
                />
                <input
                  className="field-input"
                  required
                  placeholder="Role (e.g. CEO)"
                  value={newTestimonial.client_role}
                  onChange={(e) => setNewTestimonial({ ...newTestimonial, client_role: e.target.value })}
                />
              </div>
              <input
                className="field-input"
                required
                placeholder="Company"
                value={newTestimonial.company}
                onChange={(e) => setNewTestimonial({ ...newTestimonial, company: e.target.value })}
              />
              <textarea
                className="field-input"
                rows={2}
                required
                placeholder="Client quote..."
                value={newTestimonial.quote}
                onChange={(e) => setNewTestimonial({ ...newTestimonial, quote: e.target.value })}
              />
              <button type="submit" className="btn-gold" style={{ width: 'fit-content' }}>
                <Plus size={16} /> Publish Testimonial Live
              </button>
            </form>

            <div className="admin-panel-card admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Company</th>
                    <th>Quote</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {testimonials.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.client_name}</strong> ({t.client_role})</td>
                      <td>{t.company}</td>
                      <td>{t.quote}</td>
                      <td>
                        <button type="button" className="btn-outline" style={{ padding: '6px 10px' }} onClick={() => deleteTestimonial(t.id)}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* BRAND SETTINGS TAB */}
        {activeTab === 'settings' && settings && (
          <form className="admin-panel-card form-grid" onSubmit={saveSettings}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem' }}>
              Live Brand & Hero Configuration
            </h2>
            <div className="form-row-2">
              <label className="field-label">
                Company Name
                <input
                  className="field-input"
                  value={settings.company_name || ''}
                  onChange={(e) => updateSettingField({ company_name: e.target.value })}
                />
              </label>
              <label className="field-label">
                Availability Status
                <input
                  className="field-input"
                  value={settings.availability_status || ''}
                  onChange={(e) => updateSettingField({ availability_status: e.target.value })}
                />
              </label>
            </div>
            <label className="field-label">
              Hero Eyebrow
              <input
                className="field-input"
                value={settings.hero_eyebrow || ''}
                onChange={(e) => updateSettingField({ hero_eyebrow: e.target.value })}
              />
            </label>
            <label className="field-label">
              Hero Headline
              <input
                className="field-input"
                value={settings.hero_headline || ''}
                onChange={(e) => updateSettingField({ hero_headline: e.target.value })}
              />
            </label>
            <label className="field-label">
              Hero Subheadline
              <textarea
                className="field-input"
                rows={3}
                value={settings.hero_subheadline || ''}
                onChange={(e) => updateSettingField({ hero_subheadline: e.target.value })}
              />
            </label>
            <div className="form-row-2">
              <label className="field-label">
                WhatsApp Number (with country code, e.g. 923001234567)
                <input
                  className="field-input"
                  value={settings.whatsapp_number || ''}
                  onChange={(e) => updateSettingField({ whatsapp_number: e.target.value })}
                />
              </label>
              <label className="field-label">
                Contact Email
                <input
                  className="field-input"
                  value={settings.contact_email || ''}
                  onChange={(e) => updateSettingField({ contact_email: e.target.value })}
                />
              </label>
            </div>
            <label className="field-label">
              Studio Location & Service Area
              <input
                className="field-input"
                value={settings.location || ''}
                onChange={(e) => updateSettingField({ location: e.target.value })}
                placeholder="Hyderabad, Karachi • All Over Pakistan"
              />
            </label>

            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, marginBottom: 8 }}>
                Categories (Used in Services & Portfolio Dropdowns)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                {categoryOptions.map((cat, idx) => (
                  <span
                    key={idx}
                    className="tech-tag"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px' }}
                  >
                    {cat}
                    <button
                      type="button"
                      aria-label={`Remove ${cat}`}
                      onClick={() =>
                        updateSettingField({
                          categories: categoryOptions.filter((_, i) => i !== idx),
                        })
                      }
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#f87171',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        padding: 0,
                      }}
                    >
                      <X size={14} />
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, maxWidth: 420 }}>
                <input
                  className="field-input"
                  placeholder="Add category (e.g. AI & Automation)"
                  value={newCategoryOption}
                  onChange={(e) => setNewCategoryOption(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    const val = newCategoryOption.trim();
                    if (!val) return;
                    if (!categoryOptions.includes(val)) {
                      updateSettingField({ categories: [...categoryOptions, val] });
                    }
                    setNewCategoryOption('');
                  }}
                >
                  <Plus size={16} /> Add
                </button>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, marginBottom: 8 }}>
                Target Timeline Options (Shown in Public Booking Form)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                {(settings.timeline_options || ['1–2 Weeks', '2–4 Weeks', '1–2 Months', '2–4 Months', 'Flexible']).map(
                  (opt, idx) => (
                    <span
                      key={idx}
                      className="tech-tag"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px' }}
                    >
                      {opt}
                      <button
                        type="button"
                        aria-label={`Remove ${opt}`}
                        onClick={() =>
                          updateSettingField({
                            timeline_options: (settings.timeline_options || []).filter((_, i) => i !== idx),
                          })
                        }
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#f87171',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          padding: 0,
                        }}
                      >
                        <X size={14} />
                      </button>
                    </span>
                  )
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, maxWidth: 420 }}>
                <input
                  className="field-input"
                  placeholder="Add timeline (e.g. 3–5 Days or 6 Months)"
                  value={newTimelineOption}
                  onChange={(e) => setNewTimelineOption(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    const val = newTimelineOption.trim();
                    if (!val) return;
                    const current = settings.timeline_options || [];
                    if (!current.includes(val)) {
                      updateSettingField({ timeline_options: [...current, val] });
                    }
                    setNewTimelineOption('');
                  }}
                >
                  <Plus size={16} /> Add
                </button>
              </div>
            </div>

            <button type="submit" className="btn-gold" style={{ width: 'fit-content' }}>
              Save & Sync Live
            </button>
          </form>
        )}

        {/* OWNER-ONLY TEAM & ACCESS MANAGEMENT */}
        {activeTab === 'users' && user.role === 'owner' && (
          <>
            <form className="admin-panel-card form-grid" onSubmit={createStaffUser}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem' }}>
                Create New Login ID & Assign Role Permissions
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--fg-muted)' }}>
                Enter a custom Login ID and Password for your team member, choose their role, and select
                exactly which sections of the admin panel they are permitted to access.
              </p>

              <div className="form-row-2">
                <label className="field-label">
                  Login ID / Email *
                  <input
                    className="field-input"
                    required
                    value={newStaff.email}
                    onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                    placeholder="e.g. manager@mhtdevs.com"
                  />
                </label>
                <label className="field-label">
                  Full Name *
                  <input
                    className="field-input"
                    required
                    value={newStaff.full_name}
                    onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })}
                    placeholder="e.g. Ali Raza"
                  />
                </label>
              </div>

              <div className="form-row-2">
                <label className="field-label">
                  Password (min 8 chars) *
                  <input
                    className="field-input"
                    type="password"
                    required
                    minLength={8}
                    value={newStaff.password}
                    onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                    placeholder="Assign a strong password"
                  />
                </label>
                <label className="field-label">
                  Role Preset
                  <select
                    className="field-input"
                    value={newStaff.role}
                    onChange={(e) => handleRolePresetChange(e.target.value)}
                  >
                    <option value="admin">Admin (Full Ops)</option>
                    <option value="manager">Manager (Bookings + Content)</option>
                    <option value="editor">Editor (Website Content Only)</option>
                    <option value="support">Support (Bookings Only)</option>
                    <option value="custom">Custom Permissions</option>
                  </select>
                </label>
              </div>

              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: 10 }}>
                  Granular Admin Panel Access
                </div>
                <div className="perm-grid">
                  {(meta.allPermissions || [])
                    .filter((p) => p.key !== 'users:manage')
                    .map((p) => (
                      <label key={p.key} className="perm-check">
                        <input
                          type="checkbox"
                          checked={newStaff.permissions.includes(p.key)}
                          onChange={() => toggleStaffPerm(p.key)}
                        />
                        <span>{p.label}</span>
                      </label>
                    ))}
                </div>
              </div>

              <button type="submit" className="btn-gold" style={{ width: 'fit-content' }}>
                <Plus size={16} /> Create Staff Login
              </button>
            </form>

            <div className="admin-panel-card admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name & Login ID</th>
                    <th>Role</th>
                    <th>Permissions</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staffUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.full_name}</strong>
                        <div style={{ fontSize: '0.8rem', color: 'var(--gold-light)' }}>{u.email}</div>
                      </td>
                      <td>
                        <span className="status-pill new">{u.role}</span>
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--fg-muted)', maxWidth: 280 }}>
                        {u.role === 'owner' ? 'ALL SYSTEM PERMISSIONS' : (u.permissions || []).join(', ') || 'None'}
                      </td>
                      <td>
                        {u.is_active ? (
                          <span style={{ color: '#4ade80', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Check size={14} /> Active
                          </span>
                        ) : (
                          <span style={{ color: '#f87171', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <X size={14} /> Disabled
                          </span>
                        )}
                      </td>
                      <td>
                        {u.role !== 'owner' && (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" className="btn-outline" style={{ padding: '6px 10px' }} onClick={() => toggleUserActive(u)}>
                              {u.is_active ? 'Disable' : 'Enable'}
                            </button>
                            <button type="button" className="btn-outline" style={{ padding: '6px 10px' }} onClick={() => deleteStaffUser(u.id)}>
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* AUDIT LOGS TAB */}
        {activeTab === 'audit' && (
          <div className="admin-panel-card admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>IP Address</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td>{log.actor_email}</td>
                    <td>
                      <span className="status-pill">{log.action}</span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>{log.ip_address}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
