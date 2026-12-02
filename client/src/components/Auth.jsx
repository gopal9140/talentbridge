import { useState } from 'react';
import { api } from '../api.js';
import { validateAuth } from '../validation.js';
import { BriefcaseIcon, CheckCircleIcon, EyeIcon, EyeOffIcon, SparkleIcon, UsersIcon } from './Icons.jsx';
import { Field } from './Shared.jsx';

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [touched, setTouched] = useState({});
  const [serverErr, setServerErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const errors = validateAuth(mode, f);
  const fieldErr = (k) => (touched[k] ? errors[k] : '');

  const set = (k) => (e) => {
    setF((prev) => ({ ...prev, [k]: e.target.value }));
    setServerErr('');
  };

  const blur = (k) => () => setTouched((prev) => ({ ...prev, [k]: true }));

  const switchMode = (next) => {
    setMode(next);
    setTouched({});
    setServerErr('');
  };

  const runAuth = async (targetMode, payload) => {
    setLoading(true);
    setServerErr('');
    try {
      const res = await api(`/auth/${targetMode}`, { method: 'POST', body: payload });
      onAuth(res);
    } catch (err) {
      setServerErr(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ name: true, email: true, password: true });
    if (Object.keys(errors).length) return;
    await runAuth(mode, f);
  };

  const quickDemo = (email, password) => {
    setMode('login');
    setF({ name: '', email, password });
    setTouched({});
    runAuth('login', { email, password });
  };

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="auth-brand">
          <span className="brand-mark">TB</span>
          <span>TalentBridge</span>
        </div>

        <h1>Every open client role, synced in real time.</h1>
        <p className="hero-lead">
          Business development teams publish verified customer requirements while engineers discover matching roles and apply in under a minute.
        </p>

        <div className="hero-pillars">
          <div className="pillar">
            <SparkleIcon size={18} />
            <div>
              <strong>Live Realtime Updates</strong>
              <span>New roles &amp; incoming applications appear instantly without refreshing.</span>
            </div>
          </div>
          <div className="pillar">
            <BriefcaseIcon size={18} />
            <div>
              <strong>Curated Client Positions</strong>
              <span>Clear skill tags, experience bands, and location details for every opening.</span>
            </div>
          </div>
          <div className="pillar">
            <UsersIcon size={18} />
            <div>
              <strong>Dedicated BD &amp; Engineer Views</strong>
              <span>Streamlined hiring pipeline for BD alongside a fast job board for talent.</span>
            </div>
          </div>
        </div>

        <div className="demo-box">
          <div className="demo-head">
            <CheckCircleIcon size={15} />
            <span>One-click client demo accounts</span>
          </div>
          <div className="demo-cards">
            <button
              type="button"
              className="demo-card"
              disabled={loading}
              onClick={() => quickDemo('bd@demo.com', 'bd123')}
            >
              <strong>BD Team Portal</strong>
              <span>bd@demo.com · Manage roles &amp; applicants</span>
            </button>
            <button
              type="button"
              className="demo-card"
              disabled={loading}
              onClick={() => quickDemo('eng@demo.com', 'eng123')}
            >
              <strong>Engineer Portal</strong>
              <span>eng@demo.com · Browse &amp; apply live</span>
            </button>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <form className="card auth-card" onSubmit={submit} noValidate>
          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'tab active' : 'tab'}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'tab active' : 'tab'}
              onClick={() => switchMode('register')}
            >
              Create account
            </button>
          </div>

          <div className="auth-title">
            <h2>{mode === 'login' ? 'Welcome back' : 'Join as an Engineer'}</h2>
            <p className="muted">
              {mode === 'login'
                ? 'Sign in to access your portal or use a demo account.'
                : 'Create an engineer account to apply to open client roles.'}
            </p>
          </div>

          {mode === 'register' && (
            <Field label="Full name" required error={fieldErr('name')}>
              <input
                placeholder="e.g. Priya Sharma"
                value={f.name}
                onChange={set('name')}
                onBlur={blur('name')}
                aria-invalid={Boolean(fieldErr('name'))}
              />
            </Field>
          )}

          <Field label="Email address" required error={fieldErr('email')}>
            <input
              type="email"
              placeholder="name@company.com"
              value={f.email}
              onChange={set('email')}
              onBlur={blur('email')}
              aria-invalid={Boolean(fieldErr('email'))}
            />
          </Field>

          <Field
            label="Password"
            required
            error={fieldErr('password')}
            hint={mode === 'register' ? 'Minimum 6 characters' : undefined}
          >
            <div className="pw-wrap">
              <input
                type={showPw ? 'text' : 'password'}
                placeholder="Enter your password"
                value={f.password}
                onChange={set('password')}
                onBlur={blur('password')}
                aria-invalid={Boolean(fieldErr('password'))}
              />
              <button
                type="button"
                className="pw-toggle"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
              </button>
            </div>
          </Field>

          {serverErr && <div className="alert-err" role="alert">{serverErr}</div>}

          <button type="submit" className="primary btn-full" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign in to TalentBridge' : 'Create engineer account'}
          </button>
        </form>
      </section>
    </div>
  );
}
