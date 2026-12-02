import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { DUMMY_POSITIONS } from './seedPositions.js';

const SECRET = process.env.JWT_SECRET || 'dev-secret';
const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'rootpass',
  database: process.env.DB_NAME || 'talentbridge',
  waitForConnections: true,
  connectionLimit: 10,
  allowPublicKeyRetrieval: true,
  ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
});

async function init() {
  for (let i = 0; i < 30; i++) {
    try { await db.query('SELECT 1'); break; }
    catch (e) { console.log('Waiting for MySQL...', e.code, e.message); await new Promise(r => setTimeout(r, 2000)); }
  }
  await db.query(`CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE, password_hash VARCHAR(100) NOT NULL,
    role ENUM('bd','engineer') NOT NULL DEFAULT 'engineer')`);

  const [userCols] = await db.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'",
  );
  const hasCol = new Set(userCols.map((c) => c.COLUMN_NAME));
  const profileMigrations = [
    ['phone', "VARCHAR(30) NOT NULL DEFAULT ''"],
    ['headline', "VARCHAR(120) NOT NULL DEFAULT ''"],
    ['location', "VARCHAR(100) NOT NULL DEFAULT ''"],
    ['skills', "VARCHAR(300) NOT NULL DEFAULT ''"],
    ['resume_link', "VARCHAR(300) NOT NULL DEFAULT ''"],
    ['bio', 'TEXT'],
    ['avatar_icon', "VARCHAR(30) NOT NULL DEFAULT 'initials'"],
    ['avatar_color', "VARCHAR(20) NOT NULL DEFAULT 'amber'"],
  ];
  for (const [col, def] of profileMigrations) {
    if (!hasCol.has(col)) {
      await db.query(`ALTER TABLE users ADD COLUMN ${col} ${def}`);
    }
  }
  await db.query(`CREATE TABLE IF NOT EXISTS positions (
    id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(150) NOT NULL, customer_name VARCHAR(150) NOT NULL,
    skills VARCHAR(300) NOT NULL, experience VARCHAR(50), location VARCHAR(100),
    description TEXT, status ENUM('open','closed') NOT NULL DEFAULT 'open',
    created_by INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
  await db.query(`CREATE TABLE IF NOT EXISTS applications (
    id INT AUTO_INCREMENT PRIMARY KEY, position_id INT NOT NULL, user_id INT NOT NULL,
    name VARCHAR(100), email VARCHAR(150), phone VARCHAR(30), resume_link VARCHAR(300), note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY one_per_user (position_id, user_id),
    FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE CASCADE)`);

  const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM users');
  if (n === 0) {
    await db.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?),(?,?,?,?)', [
      'BD Admin', 'bd@demo.com', bcrypt.hashSync('bd123', 10), 'bd',
      'Demo Engineer', 'eng@demo.com', bcrypt.hashSync('eng123', 10), 'engineer']);
  }

  const [[{ pcount }]] = await db.query('SELECT COUNT(*) pcount FROM positions');
  if (pcount < 50) {
    const [[bdUser]] = await db.query("SELECT id FROM users WHERE role='bd' ORDER BY id LIMIT 1");
    const createdBy = bdUser?.id || 1;
    const [existing] = await db.query('SELECT title, customer_name FROM positions');
    const seen = new Set(existing.map((r) => `${r.title}::${r.customer_name}`));
    for (const [title, customer, skills, experience, location, description, status, hoursAgo] of DUMMY_POSITIONS) {
      if (seen.has(`${title}::${customer}`)) continue;
      await db.query(
        'INSERT INTO positions (title,customer_name,skills,experience,location,description,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,DATE_SUB(NOW(), INTERVAL ? HOUR))',
        [title, customer, skills, experience, location, description, status, createdBy, hoursAgo],
      );
    }
  }
}

// SSE client registry for real-time updates
const sseClients = new Set();

function broadcast(event, data, targetRoles = null) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    if (targetRoles && !targetRoles.includes(client.user.role)) continue;
    try {
      client.res.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

setInterval(() => {
  for (const client of sseClients) {
    try { client.res.write(': ping\n\n'); } catch { sseClients.delete(client); }
  }
}, 25000);

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const isValidPhone = (v) => {
  if (!/^\+?[\d\s\-().]{10,20}$/.test(v)) return false;
  const digits = v.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return false;
  return !/^(\d)\1+$/.test(digits);
};
const isValidHttpUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

function validatePosition(body) {
  const errors = {};
  const title = str(body.title);
  const customer_name = str(body.customer_name);
  const skillsRaw = str(body.skills);
  const skillsList = skillsRaw.split(',').map((s) => s.trim()).filter(Boolean);
  const experience = str(body.experience);
  const location = str(body.location);
  const description = str(body.description);

  if (title.length < 3 || title.length > 120) errors.title = 'Role title must be 3–120 characters.';
  if (customer_name.length < 2 || customer_name.length > 120) errors.customer_name = 'Customer name must be 2–120 characters.';
  if (!skillsList.length || skillsRaw.length > 300) errors.skills = 'Enter at least one skill (comma-separated, max 300 chars).';
  if (experience.length < 2 || experience.length > 50) errors.experience = 'Experience is required (2–50 characters, e.g. 3-6 yrs).';
  if (location.length < 2 || location.length > 100) errors.location = 'Location is required (2–100 characters).';
  if (description.length < 15 || description.length > 2000) errors.description = 'Description must be 15–2000 characters.';

  return {
    errors,
    clean: { title, customer_name, skills: skillsList.join(', '), experience, location, description },
  };
}

function validateApplication(body) {
  const errors = {};
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const phone = str(body.phone);
  const resume_link = str(body.resume_link);
  const note = str(body.note);

  if (name.length < 2 || name.length > 80) errors.name = 'Full name must be 2–80 characters.';
  if (!isEmail(email) || email.length > 150) errors.email = 'Enter a valid email address.';
  if (!phone) errors.phone = 'Mobile number is required.';
  else if (!isValidPhone(phone)) errors.phone = 'Enter a valid mobile number (10–15 digits).';
  if (resume_link && (!isValidHttpUrl(resume_link) || resume_link.length > 300)) {
    errors.resume_link = 'Resume link must be a valid http(s) URL.';
  }
  if (note.length > 1000) errors.note = 'Note cannot exceed 1000 characters.';

  return { errors, clean: { name, email, phone, resume_link, note } };
}

const sendValidationError = (res, errors) => {
  const first = Object.values(errors)[0] || 'Please fix the highlighted fields.';
  return res.status(400).json({ error: first, errors });
};

const extractToken = (req) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  return typeof req.query.token === 'string' ? req.query.token : '';
};

const auth = (roles) => (req, res, next) => {
  try { req.user = jwt.verify(extractToken(req), SECRET); } catch { req.user = null; }
  if (roles && (!req.user || !roles.includes(req.user.role)))
    return res.status(req.user ? 403 : 401).json({ error: 'You do not have access to this action.' });
  next();
};

const AVATAR_ICONS = ['initials', 'user', 'briefcase', 'code', 'rocket', 'shield'];
const AVATAR_COLORS = ['amber', 'indigo', 'emerald', 'rose', 'slate'];

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  phone: u.phone || '',
  headline: u.headline || '',
  location: u.location || '',
  skills: u.skills || '',
  resume_link: u.resume_link || '',
  bio: u.bio || '',
  avatar_icon: AVATAR_ICONS.includes(u.avatar_icon) ? u.avatar_icon : 'initials',
  avatar_color: AVATAR_COLORS.includes(u.avatar_color) ? u.avatar_color : 'amber',
});

function validateProfile(body) {
  const errors = {};
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const phone = str(body.phone);
  const headline = str(body.headline);
  const location = str(body.location);
  const skillsRaw = str(body.skills);
  const skills = skillsRaw ? skillsRaw.split(',').map((s) => s.trim()).filter(Boolean).join(', ') : '';
  const resume_link = str(body.resume_link);
  const bio = str(body.bio);
  const avatar_icon = AVATAR_ICONS.includes(body.avatar_icon) ? body.avatar_icon : 'initials';
  const avatar_color = AVATAR_COLORS.includes(body.avatar_color) ? body.avatar_color : 'amber';
  const current_password = typeof body.current_password === 'string' ? body.current_password : '';
  const new_password = typeof body.new_password === 'string' ? body.new_password : '';

  if (name.length < 2 || name.length > 80) errors.name = 'Full name must be 2–80 characters.';
  if (!isEmail(email) || email.length > 150) errors.email = 'Enter a valid email address.';
  if (phone && !isValidPhone(phone)) errors.phone = 'Enter a valid mobile number (10–15 digits).';
  if (headline.length > 120) errors.headline = 'Headline cannot exceed 120 characters.';
  if (location.length > 100) errors.location = 'Location cannot exceed 100 characters.';
  if (skills.length > 300) errors.skills = 'Skills cannot exceed 300 characters.';
  if (resume_link && (!isValidHttpUrl(resume_link) || resume_link.length > 300)) {
    errors.resume_link = 'Resume link must be a valid http(s) URL.';
  }
  if (bio.length > 500) errors.bio = 'Bio cannot exceed 500 characters.';
  if (new_password) {
    if (!current_password) errors.current_password = 'Enter your current password to set a new one.';
    if (new_password.length < 6 || new_password.length > 100) errors.new_password = 'New password must be 6–100 characters.';
  }

  return {
    errors,
    clean: {
      name, email, phone, headline, location, skills, resume_link, bio,
      avatar_icon, avatar_color, current_password, new_password,
    },
  };
}

const wrap = (fn) => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Server error' }); });
const sign = (u) => ({
  token: jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '7d' }),
  user: publicUser(u),
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/events', auth(['bd', 'engineer']), (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const client = { res, user: req.user };
  sseClients.add(client);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, role: req.user.role })}\n\n`);

  req.on('close', () => {
    sseClients.delete(client);
  });
});

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!isEmail(email) || !password) {
    return res.status(400).json({ error: 'Enter a valid email and password.' });
  }
  const [[u]] = await db.query('SELECT * FROM users WHERE email=?', [email]);
  if (!u || !bcrypt.compareSync(password, u.password_hash)) return res.status(401).json({ error: 'Email or password is incorrect.' });
  res.json(sign(u));
}));

app.post('/api/auth/register', wrap(async (req, res) => {
  const name = str(req.body.name);
  const email = str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const errors = {};
  if (name.length < 2 || name.length > 80) errors.name = 'Full name must be 2–80 characters.';
  if (!isEmail(email) || email.length > 150) errors.email = 'Enter a valid email address.';
  if (password.length < 6 || password.length > 100) errors.password = 'Password must be at least 6 characters.';
  if (Object.keys(errors).length) return sendValidationError(res, errors);

  try {
    const [r] = await db.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', [name, email, bcrypt.hashSync(password, 10), 'engineer']);
    const [[u]] = await db.query('SELECT * FROM users WHERE id=?', [r.insertId]);
    res.json(sign(u));
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'This email is already registered.' });
    throw e;
  }
}));

app.get('/api/profile', auth(['bd', 'engineer']), wrap(async (req, res) => {
  const [[u]] = await db.query('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  res.json({ user: publicUser(u) });
}));

app.put('/api/profile', auth(['bd', 'engineer']), wrap(async (req, res) => {
  const { errors, clean } = validateProfile(req.body);
  if (Object.keys(errors).length) return sendValidationError(res, errors);

  const [[existing]] = await db.query('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (!existing) return res.status(404).json({ error: 'User not found.' });

  let passwordHash = existing.password_hash;
  if (clean.new_password) {
    if (!bcrypt.compareSync(clean.current_password, existing.password_hash)) {
      return sendValidationError(res, { current_password: 'Current password is incorrect.' });
    }
    passwordHash = bcrypt.hashSync(clean.new_password, 10);
  }

  try {
    await db.query(
      `UPDATE users SET name=?, email=?, phone=?, headline=?, location=?, skills=?, resume_link=?, bio=?, avatar_icon=?, avatar_color=?, password_hash=? WHERE id=?`,
      [
        clean.name, clean.email, clean.phone, clean.headline, clean.location,
        clean.skills, clean.resume_link, clean.bio, clean.avatar_icon, clean.avatar_color,
        passwordHash, req.user.id,
      ],
    );
    const [[updated]] = await db.query('SELECT * FROM users WHERE id=?', [req.user.id]);
    res.json(sign(updated));
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'This email is already used by another account.' });
    throw e;
  }
}));

function buildPositionFilters(query, user) {
  const bd = user?.role === 'bd';
  const userId = user?.id || 0;
  const where = [];
  const params = [];

  if (!bd) where.push("p.status='open'");
  else if (query.status === 'open' || query.status === 'closed') {
    where.push('p.status=?');
    params.push(query.status);
  }

  const q = str(query.q);
  if (q) {
    const like = `%${q}%`;
    if (bd) {
      where.push('(p.title LIKE ? OR p.customer_name LIKE ? OR p.skills LIKE ? OR p.location LIKE ? OR p.description LIKE ?)');
      params.push(like, like, like, like, like);
    } else {
      where.push('(p.title LIKE ? OR p.skills LIKE ? OR p.location LIKE ? OR p.description LIKE ?)');
      params.push(like, like, like, like);
    }
  }

  const loc = str(query.location);
  if (loc && loc !== 'all') {
    where.push('p.location=?');
    params.push(loc);
  }

  const exp = str(query.experience);
  if (exp && exp !== 'all') {
    where.push('p.experience=?');
    params.push(exp);
  }

  const skill = str(query.skill);
  if (skill && skill !== 'all') {
    where.push("FIND_IN_SET(?, REPLACE(REPLACE(LOWER(p.skills), ', ', ','), ' ,', ',')) > 0");
    params.push(skill.toLowerCase());
  }

  const customer = str(query.customer);
  if (bd && customer && customer !== 'all') {
    where.push('p.customer_name=?');
    params.push(customer);
  }

  if (query.applied === 'applied') {
    where.push('EXISTS (SELECT 1 FROM applications a WHERE a.position_id=p.id AND a.user_id=?)');
    params.push(userId);
  } else if (query.applied === 'available') {
    where.push('NOT EXISTS (SELECT 1 FROM applications a WHERE a.position_id=p.id AND a.user_id=?)');
    params.push(userId);
  }

  let orderBy = 'p.created_at DESC, p.id DESC';
  switch (query.sort) {
    case 'oldest':
      orderBy = 'p.created_at ASC, p.id ASC';
      break;
    case 'title_asc':
      orderBy = 'p.title ASC, p.id DESC';
      break;
    case 'applicants_desc':
      if (bd) orderBy = 'applicants DESC, p.created_at DESC, p.id DESC';
      break;
    default:
      break;
  }

  return {
    bd,
    userId,
    whereSql: where.length ? 'WHERE ' + where.join(' AND ') : '',
    params,
    orderBy,
  };
}

async function getFacetsAndStats(bd, userId) {
  const [facetRows] = await db.query(
    `SELECT location, experience, skills, customer_name, status FROM positions ${bd ? '' : "WHERE status='open'"}`,
  );
  const locations = new Set();
  const experiences = new Set();
  const customers = new Set();
  const skillCounts = new Map();

  for (const r of facetRows) {
    if (r.location) locations.add(r.location);
    if (r.experience) experiences.add(r.experience);
    if (bd && r.customer_name) customers.add(r.customer_name);
    for (const raw of (r.skills || '').split(',')) {
      const s = raw.trim();
      if (s) skillCounts.set(s, (skillCounts.get(s) || 0) + 1);
    }
  }

  const expOrder = (v) => {
    const m = String(v).match(/\d+/);
    return m ? Number(m[0]) : 999;
  };

  const facets = {
    locations: [...locations].sort((a, b) => a.localeCompare(b)),
    experiences: [...experiences].sort((a, b) => expOrder(a) - expOrder(b) || a.localeCompare(b)),
    skills: [...skillCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 16).map(([s]) => s),
    ...(bd ? { customers: [...customers].sort((a, b) => a.localeCompare(b)) } : {}),
  };

  if (bd) {
    const [[posStats]] = await db.query(
      "SELECT COUNT(*) AS total, SUM(status='open') AS open_count, SUM(status='closed') AS closed_count FROM positions",
    );
    const [[appStats]] = await db.query('SELECT COUNT(*) AS applications FROM applications');
    return {
      facets,
      stats: {
        total: Number(posStats.total || 0),
        open: Number(posStats.open_count || 0),
        closed: Number(posStats.closed_count || 0),
        applications: Number(appStats.applications || 0),
      },
    };
  }

  const [[engStats]] = await db.query(
    `SELECT COUNT(*) AS open_count,
     SUM(EXISTS (SELECT 1 FROM applications a WHERE a.position_id=p.id AND a.user_id=?)) AS applied_count
     FROM positions p WHERE p.status='open'`,
    [userId],
  );
  return {
    facets,
    stats: {
      open: Number(engStats.open_count || 0),
      applied: Number(engStats.applied_count || 0),
    },
  };
}

app.get('/api/positions', auth(), wrap(async (req, res) => {
  const { bd, userId, whereSql, params, orderBy } = buildPositionFilters(req.query, req.user);
  const paginated = req.query.page !== undefined || req.query.limit !== undefined;
  const sanitize = (rows) => (bd ? rows : rows.map(({ customer_name, applicants, ...r }) => r));

  if (!paginated) {
    const [rows] = await db.query(
      `SELECT p.*, (SELECT COUNT(*) FROM applications a WHERE a.position_id=p.id) AS applicants,
       (SELECT COUNT(*) FROM applications a WHERE a.position_id=p.id AND a.user_id=?) AS applied
       FROM positions p ${whereSql} ORDER BY ${orderBy}`,
      [userId, ...params],
    );
    return res.json(sanitize(rows));
  }

  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 9));
  const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM positions p ${whereSql}`, params);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, Number(req.query.page) || 1));
  const offset = (page - 1) * limit;

  const [rows] = await db.query(
    `SELECT p.*, (SELECT COUNT(*) FROM applications a WHERE a.position_id=p.id) AS applicants,
     (SELECT COUNT(*) FROM applications a WHERE a.position_id=p.id AND a.user_id=?) AS applied
     FROM positions p ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [userId, ...params, limit, offset],
  );

  const { facets, stats } = await getFacetsAndStats(bd, userId);
  res.json({
    items: sanitize(rows),
    total,
    page,
    limit,
    totalPages,
    stats,
    facets,
  });
}));

app.post('/api/positions', auth(['bd']), wrap(async (req, res) => {
  const { errors, clean } = validatePosition(req.body);
  if (Object.keys(errors).length) return sendValidationError(res, errors);
  const [r] = await db.query(
    'INSERT INTO positions (title,customer_name,skills,experience,location,description,created_by) VALUES (?,?,?,?,?,?,?)',
    [clean.title, clean.customer_name, clean.skills, clean.experience, clean.location, clean.description, req.user.id],
  );
  broadcast('position:created', { id: r.insertId, title: clean.title, location: clean.location, experience: clean.experience });
  res.json({ id: r.insertId });
}));

app.put('/api/positions/:id', auth(['bd']), wrap(async (req, res) => {
  const { errors, clean } = validatePosition(req.body);
  if (Object.keys(errors).length) return sendValidationError(res, errors);
  const [r] = await db.query(
    'UPDATE positions SET title=?,customer_name=?,skills=?,experience=?,location=?,description=? WHERE id=?',
    [clean.title, clean.customer_name, clean.skills, clean.experience, clean.location, clean.description, req.params.id],
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'Position not found.' });
  broadcast('position:updated', { id: Number(req.params.id), title: clean.title });
  res.json({ ok: true });
}));

app.patch('/api/positions/:id/status', auth(['bd']), wrap(async (req, res) => {
  if (!['open', 'closed'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status.' });
  const [[pos]] = await db.query('SELECT id, title FROM positions WHERE id=?', [req.params.id]);
  if (!pos) return res.status(404).json({ error: 'Position not found.' });
  await db.query('UPDATE positions SET status=? WHERE id=?', [req.body.status, req.params.id]);
  broadcast('position:status', { id: pos.id, title: pos.title, status: req.body.status });
  res.json({ ok: true });
}));

app.post('/api/positions/:id/apply', auth(['engineer']), wrap(async (req, res) => {
  const { errors, clean } = validateApplication(req.body);
  if (Object.keys(errors).length) return sendValidationError(res, errors);
  const [[p]] = await db.query("SELECT id, title FROM positions WHERE id=? AND status='open'", [req.params.id]);
  if (!p) return res.status(404).json({ error: 'This position is closed.' });
  try {
    await db.query(
      'INSERT INTO applications (position_id,user_id,name,email,phone,resume_link,note) VALUES (?,?,?,?,?,?,?)',
      [p.id, req.user.id, clean.name, clean.email, clean.phone, clean.resume_link, clean.note],
    );
    broadcast('application:created', { positionId: p.id, positionTitle: p.title, applicantName: clean.name }, ['bd']);
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'You have already applied to this position.' });
    throw e;
  }
}));

app.get('/api/positions/:id/applications', auth(['bd']), wrap(async (req, res) => {
  const [rows] = await db.query('SELECT * FROM applications WHERE position_id=? ORDER BY created_at DESC', [req.params.id]);
  res.json(rows);
}));

// Serve built React app from the same Node server when client/dist exists (single-server deploy)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 5000);
init().then(() => app.listen(PORT, () => console.log(`API running on :${PORT}`)));
