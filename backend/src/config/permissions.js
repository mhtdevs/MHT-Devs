export const ALL_PERMISSIONS = [
  { key: 'bookings:read', label: 'View Bookings & Leads', group: 'Client Pipeline' },
  { key: 'bookings:write', label: 'Manage & Update Bookings', group: 'Client Pipeline' },
  { key: 'services:manage', label: 'Manage Services & Pricing', group: 'Website Content' },
  { key: 'projects:manage', label: 'Manage Portfolio Projects', group: 'Website Content' },
  { key: 'testimonials:manage', label: 'Manage Testimonials', group: 'Website Content' },
  { key: 'settings:manage', label: 'Edit Studio Settings & Brand', group: 'Configuration' },
  { key: 'audit:read', label: 'View Security Audit Logs', group: 'Security' },
  { key: 'users:manage', label: 'Create & Manage Staff Logins', group: 'Security' },
];

export const PERMISSION_KEYS = ALL_PERMISSIONS.map((p) => p.key);

export const ROLE_PRESETS = {
  owner: PERMISSION_KEYS,
  admin: [
    'bookings:read',
    'bookings:write',
    'services:manage',
    'projects:manage',
    'testimonials:manage',
    'settings:manage',
    'audit:read',
  ],
  manager: ['bookings:read', 'bookings:write', 'services:manage', 'projects:manage', 'testimonials:manage'],
  editor: ['services:manage', 'projects:manage', 'testimonials:manage'],
  support: ['bookings:read', 'bookings:write'],
  custom: [],
};

export function hasPermission(user, perm) {
  if (!user || !user.is_active) return false;
  if (user.role === 'owner') return true;
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return perms.includes(perm);
}
