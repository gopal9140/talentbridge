import { useState, useEffect, useRef } from 'react';
import { api } from '../api.js';
import { getInitials, validateProfile } from '../validation.js';
import {
  BriefcaseIcon,
  ChevronDownIcon,
  CodeIcon,
  LogOutIcon,
  RocketIcon,
  ShieldIcon,
  UserIcon,
} from './Icons.jsx';
import { Chips, Field, Modal } from './Shared.jsx';

export const AVATAR_ICON_OPTIONS = [
  { id: 'initials', label: 'Initials' },
  { id: 'user', label: 'Person', Icon: UserIcon },
  { id: 'briefcase', label: 'Business', Icon: BriefcaseIcon },
  { id: 'code', label: 'Developer', Icon: CodeIcon },
  { id: 'rocket', label: 'Builder', Icon: RocketIcon },
  { id: 'shield', label: 'Lead', Icon: ShieldIcon },
];

export const AVATAR_COLOR_OPTIONS = [
  { id: 'amber', label: 'Amber' },
  { id: 'indigo', label: 'Indigo' },
  { id: 'emerald', label: 'Emerald' },
  { id: 'rose', label: 'Rose' },
  { id: 'slate', label: 'Slate' },
];

export function ProfileAvatar({ user, size = 'md' }) {
  const icon = user?.avatar_icon || 'initials';
  const color = user?.avatar_color || 'amber';
  const opt = AVATAR_ICON_OPTIONS.find((o) => o.id === icon);
  const IconComp = opt?.Icon;
  const iconPx = size === 'lg' ? 22 : size === 'sm' ? 14 : 17;

  return (
    <span className={`avatar avatar-${size} avatar-color-${color}`} aria-hidden="true">
      {IconComp ? <IconComp size={iconPx} /> : getInitials(user?.name)}
    </span>
  );
}

export function ProfileMenu({ user, onOpenProfile, onSignOut }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="profile-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="profile-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ProfileAvatar user={user} size="sm" />
        <span className="who-name">{user.name}</span>
        <span className="role">{user.role === 'bd' ? 'BD Team' : 'Engineer'}</span>
        <ChevronDownIcon size={14} />
      </button>

      {open && (
        <div className="profile-dropdown" role="menu">
          <div className="pd-head">
            <ProfileAvatar user={user} size="md" />
            <div className="pd-info">
              <strong>{user.name}</strong>
              <span className="pd-sub">{user.headline || user.email}</span>
              <span className="pd-email">{user.email}</span>
            </div>
          </div>

          <div className="pd-divider" />

          <button
            type="button"
            role="menuitem"
            className="pd-item"
            onClick={() => {
              setOpen(false);
              onOpenProfile();
            }}
          >
            <UserIcon size={16} />
            <span>My Profile</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="pd-item pd-danger"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            <LogOutIcon size={16} />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function ProfileModal({ user, token, onUpdated, onClose }) {
  const [f, setF] = useState({
    name: user.name || '',
    email: user.email || '',
    phone: user.phone || '',
    headline: user.headline || '',
    location: user.location || '',
    skills: user.skills || '',
    resume_link: user.resume_link || '',
    bio: user.bio || '',
    avatar_icon: user.avatar_icon || 'initials',
    avatar_color: user.avatar_color || 'amber',
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [showPwSection, setShowPwSection] = useState(false);
  const [touched, setTouched] = useState({});
  const [serverErr, setServerErr] = useState('');
  const [saving, setSaving] = useState(false);

  const errors = validateProfile(f);
  const fieldErr = (k) => (touched[k] ? errors[k] : '');

  const set = (k) => (e) => {
    setF((prev) => ({ ...prev, [k]: e.target.value }));
    setServerErr('');
  };
  const blur = (k) => () => setTouched((prev) => ({ ...prev, [k]: true }));

  const submit = async (e) => {
    e.preventDefault();
    setTouched({
      name: true,
      email: true,
      phone: true,
      headline: true,
      location: true,
      skills: true,
      resume_link: true,
      bio: true,
      current_password: true,
      new_password: true,
      confirm_password: true,
    });
    if (Object.keys(errors).length) return;

    setSaving(true);
    setServerErr('');
    try {
      const payload = {
        name: f.name,
        email: f.email,
        phone: f.phone,
        headline: f.headline,
        location: f.location,
        skills: f.skills,
        resume_link: f.resume_link,
        bio: f.bio,
        avatar_icon: f.avatar_icon,
        avatar_color: f.avatar_color,
        ...(f.new_password
          ? { current_password: f.current_password, new_password: f.new_password }
          : {}),
      };
      const res = await api('/profile', { method: 'PUT', body: payload, token });
      onUpdated(res);
    } catch (err) {
      setServerErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="My Profile"
      subtitle="Update your profile icon, contact details, and preferences."
      wide
      onClose={onClose}
    >
      <div className="profile-preview-card">
        <ProfileAvatar user={{ ...user, ...f }} size="lg" />
        <div className="pp-meta">
          <strong>{f.name.trim() || user.name}</strong>
          <span className="muted">
            {f.headline.trim() || (user.role === 'bd' ? 'BD Team Member' : 'Engineering Candidate')}
          </span>
        </div>
        <span className="pill open">{user.role === 'bd' ? 'BD Team' : 'Engineer'}</span>
      </div>

      <form className="stack" onSubmit={submit} noValidate>
        <div className="icon-picker-block">
          <div className="picker-group">
            <span className="field-label">Profile icon</span>
            <div className="icon-grid">
              {AVATAR_ICON_OPTIONS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  className={f.avatar_icon === id ? 'icon-opt active' : 'icon-opt'}
                  onClick={() => setF((prev) => ({ ...prev, avatar_icon: id }))}
                >
                  {Icon ? <Icon size={16} /> : <span className="init-lbl">{getInitials(f.name || user.name)}</span>}
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="picker-group">
            <span className="field-label">Accent color</span>
            <div className="color-swatches">
              {AVATAR_COLOR_OPTIONS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={`Color ${label}`}
                  className={`swatch swatch-${id} ${f.avatar_color === id ? 'active' : ''}`}
                  onClick={() => setF((prev) => ({ ...prev, avatar_color: id }))}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="two">
          <Field label="Full name" required error={fieldErr('name')}>
            <input
              placeholder="Your full name"
              value={f.name}
              onChange={set('name')}
              onBlur={blur('name')}
              aria-invalid={Boolean(fieldErr('name'))}
            />
          </Field>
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
        </div>

        <div className="two">
          <Field
            label="Mobile number"
            error={fieldErr('phone')}
            hint="10–15 digits (used to pre-fill applications)"
          >
            <input
              type="tel"
              placeholder="+91 98765 43210"
              value={f.phone}
              onChange={set('phone')}
              onBlur={blur('phone')}
              aria-invalid={Boolean(fieldErr('phone'))}
            />
          </Field>
          <Field label="Headline / Title" error={fieldErr('headline')}>
            <input
              placeholder={user.role === 'bd' ? 'e.g. Client Account Manager' : 'e.g. Senior DevOps Engineer'}
              value={f.headline}
              onChange={set('headline')}
              onBlur={blur('headline')}
              aria-invalid={Boolean(fieldErr('headline'))}
            />
          </Field>
        </div>

        <div className="two">
          <Field label="Location" error={fieldErr('location')}>
            <input
              placeholder="e.g. Bengaluru / Remote"
              value={f.location}
              onChange={set('location')}
              onBlur={blur('location')}
              aria-invalid={Boolean(fieldErr('location'))}
            />
          </Field>
          <Field label="Resume / LinkedIn URL" error={fieldErr('resume_link')}>
            <input
              type="url"
              placeholder="https://linkedin.com/in/..."
              value={f.resume_link}
              onChange={set('resume_link')}
              onBlur={blur('resume_link')}
              aria-invalid={Boolean(fieldErr('resume_link'))}
            />
          </Field>
        </div>

        <Field label="Skills" error={fieldErr('skills')} hint="Comma-separated">
          <input
            placeholder="e.g. React, Node.js, AWS, Docker"
            value={f.skills}
            onChange={set('skills')}
            onBlur={blur('skills')}
            aria-invalid={Boolean(fieldErr('skills'))}
          />
        </Field>

        {f.skills.trim() && (
          <div className="skill-preview">
            <Chips skills={f.skills} />
          </div>
        )}

        <Field label="Bio / Summary" error={fieldErr('bio')} hint={`${f.bio.length}/500 characters`}>
          <textarea
            rows="2"
            placeholder="A short introduction about your role or focus areas..."
            value={f.bio}
            onChange={set('bio')}
            onBlur={blur('bio')}
            aria-invalid={Boolean(fieldErr('bio'))}
          />
        </Field>

        <div className="pw-section">
          <button
            type="button"
            className="link-reset"
            onClick={() => setShowPwSection((v) => !v)}
          >
            {showPwSection ? 'Hide password change' : 'Change password'}
          </button>

          {showPwSection && (
            <div className="pw-fields stack">
              <Field label="Current password" error={fieldErr('current_password')}>
                <input
                  type="password"
                  placeholder="Enter current password"
                  value={f.current_password}
                  onChange={set('current_password')}
                  onBlur={blur('current_password')}
                  aria-invalid={Boolean(fieldErr('current_password'))}
                />
              </Field>
              <div className="two">
                <Field label="New password" error={fieldErr('new_password')} hint="Min 6 characters">
                  <input
                    type="password"
                    placeholder="New password"
                    value={f.new_password}
                    onChange={set('new_password')}
                    onBlur={blur('new_password')}
                    aria-invalid={Boolean(fieldErr('new_password'))}
                  />
                </Field>
                <Field label="Confirm new password" error={fieldErr('confirm_password')}>
                  <input
                    type="password"
                    placeholder="Confirm password"
                    value={f.confirm_password}
                    onChange={set('confirm_password')}
                    onBlur={blur('confirm_password')}
                    aria-invalid={Boolean(fieldErr('confirm_password'))}
                  />
                </Field>
              </div>
            </div>
          )}
        </div>

        {serverErr && <div className="alert-err" role="alert">{serverErr}</div>}

        <div className="modal-foot-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
