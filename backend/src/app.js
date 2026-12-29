import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { db, seedDatabase } from './db/index.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", ...env.frontendOrigin, 'https://*.supabase.co', 'wss://*.supabase.co'],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (env.frontendOrigin.includes(origin) || origin.endsWith('.vercel.app')) {
        return cb(null, true);
      }
      return cb(new Error('CORS policy: origin not allowed'));
    },
    credentials: true,
  })
);

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// Lazy one-time database seed per server/cold-start instance
let seedPromise = null;
app.use(async (_req, _res, next) => {
  try {
    if (!seedPromise) seedPromise = seedDatabase();
    await seedPromise;
    next();
  } catch (err) {
    seedPromise = null;
    next(err);
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, database: db.mode, vercel: Boolean(process.env.VERCEL), timestamp: new Date().toISOString() });
});

// Dynamic Google Search Console HTML file verification (set GOOGLE_SITE_VERIFICATION in Vercel env)
app.get(/^\/(google[a-zA-Z0-9]+\.html)$/, (req, res) => {
  const requested = req.params[0];
  const configured = (process.env.GOOGLE_SITE_VERIFICATION || '').trim();
  if (!configured) {
    return res.status(404).send('Not configured');
  }
  const expectedFile = configured.endsWith('.html') ? configured : `${configured}.html`;
  if (requested !== expectedFile) {
    return res.status(404).send('Not found');
  }
  res.type('text/plain');
  return res.send(`google-site-verification: ${expectedFile}`);
});

app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);

app.use((err, _req, res, _next) => {
  if (err?.message?.startsWith('CORS')) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  console.error('[Server Error]', err);
  return res.status(500).json({ error: 'Internal server error' });
});

export default app;
