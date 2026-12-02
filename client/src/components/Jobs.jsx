import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import { formatRelativeTime, validateApply } from '../validation.js';
import {
  BriefcaseIcon,
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  SparkleIcon,
} from './Icons.jsx';
import { Chips, Field, Modal, Pagination } from './Shared.jsx';

function ApplyForm({ pos, user, token, onDone }) {
  const [f, setF] = useState({
    name: user.name || '',
    email: user.email || '',
    phone: user.phone || '',
    resume_link: user.resume_link || '',
    note: '',
  });
  const [touched, setTouched] = useState({});
  const [serverErr, setServerErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const errors = validateApply(f);
  const fieldErr = (k) => (touched[k] ? errors[k] : '');

  const set = (k) => (e) => {
    setF((prev) => ({ ...prev, [k]: e.target.value }));
    setServerErr('');
  };
  const blur = (k) => () => setTouched((prev) => ({ ...prev, [k]: true }));

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ name: true, email: true, phone: true, resume_link: true, note: true });
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    setServerErr('');
    try {
      await api(`/positions/${pos.id}/apply`, { method: 'POST', body: f, token });
      onDone();
    } catch (err) {
      setServerErr(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="apply-wrap">
      <div className="job-summary">
        <div className="job-meta-row">
          {pos.location && (
            <span className="meta-item"><MapPinIcon size={14} /> {pos.location}</span>
          )}
          {pos.experience && (
            <span className="meta-item"><ClockIcon size={14} /> {pos.experience}</span>
          )}
        </div>
        <Chips skills={pos.skills} />
        {pos.description && <p className="summary-desc">{pos.description}</p>}
      </div>

      <form className="stack" onSubmit={submit} noValidate>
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
              placeholder="you@domain.com"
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
            required
            error={fieldErr('phone')}
            hint="10–15 digits, e.g. +91 98765 43210"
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
          <Field
            label="Resume / Portfolio URL"
            error={fieldErr('resume_link')}
            hint="Optional https:// link (Drive, LinkedIn, GitHub)"
          >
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

        <Field
          label="Cover note"
          error={fieldErr('note')}
          hint={`${f.note.length}/1000 characters`}
        >
          <textarea
            rows="3"
            placeholder="Share relevant experience, availability, or key projects..."
            value={f.note}
            onChange={set('note')}
            onBlur={blur('note')}
            aria-invalid={Boolean(fieldErr('note'))}
          />
        </Field>

        {serverErr && <div className="alert-err" role="alert">{serverErr}</div>}

        <div className="form-actions">
          <button type="submit" className="primary btn-full" disabled={submitting}>
            {submitting ? 'Submitting application...' : 'Submit application'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function Jobs({ user, token, refreshSignal, newIds, onToast }) {
  const [q, setQ] = useState('');
  const [location, setLocation] = useState('all');
  const [experience, setExperience] = useState('all');
  const [skill, setSkill] = useState('all');
  const [applied, setApplied] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(9);

  const [data, setData] = useState({
    items: [],
    total: 0,
    page: 1,
    limit: 9,
    totalPages: 1,
    stats: { open: 0, applied: 0 },
    facets: { locations: [], experiences: [], skills: [] },
  });
  const [loading, setLoading] = useState(true);
  const [apply, setApply] = useState(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      sort,
      ...(q.trim() ? { q: q.trim() } : {}),
      ...(location !== 'all' ? { location } : {}),
      ...(experience !== 'all' ? { experience } : {}),
      ...(skill !== 'all' ? { skill } : {}),
      ...(applied !== 'all' ? { applied } : {}),
    });
    try {
      const res = await api('/positions?' + qs.toString(), { token });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [page, limit, sort, q, location, experience, skill, applied, token]);

  useEffect(() => {
    const t = setTimeout(load, 160);
    return () => clearTimeout(t);
  }, [load, refreshSignal]);

  const resetFilters = () => {
    setQ('');
    setLocation('all');
    setExperience('all');
    setSkill('all');
    setApplied('all');
    setSort('newest');
    setPage(1);
  };

  const activeFilterCount =
    (q.trim() ? 1 : 0) +
    (location !== 'all' ? 1 : 0) +
    (experience !== 'all' ? 1 : 0) +
    (skill !== 'all' ? 1 : 0) +
    (applied !== 'all' ? 1 : 0) +
    (sort !== 'newest' ? 1 : 0);

  const { items, total, totalPages, stats, facets } = data;

  return (
    <div className="page-stack">
      <section className="hero-banner">
        <div>
          <span className="eyebrow">
            <SparkleIcon size={14} /> Live Engineering Opportunities
          </span>
          <h1>Find your next client engagement</h1>
          <p className="muted">
            Browse verified open roles from our BD team. Filter by location, experience, or tech stack — updates appear in real time.
          </p>
        </div>
        <div className="banner-stats">
          <div className="mini-stat">
            <strong>{stats.open}</strong>
            <span>Open roles</span>
          </div>
          <div className="mini-stat">
            <strong>{stats.applied}</strong>
            <span>Applied</span>
          </div>
        </div>
      </section>

      <section className="filter-panel card">
        <div className="filter-top-row">
          <div className="search-box">
            <SearchIcon size={16} />
            <input
              placeholder="Search role title, skill, location, or description..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="seg-group" role="group" aria-label="Application status filter">
            {[
              ['all', 'All roles'],
              ['available', 'Not applied'],
              ['applied', 'Applied'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={applied === key ? 'seg active' : 'seg'}
                onClick={() => {
                  setApplied(key);
                  setPage(1);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {activeFilterCount > 0 && (
            <button type="button" className="ghost btn-clear" onClick={resetFilters}>
              Clear ({activeFilterCount})
            </button>
          )}
        </div>

        <div className="filter-select-grid four-col">
          <select
            aria-label="Filter by location"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Location: All</option>
            {facets.locations.map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>

          <select
            aria-label="Filter by experience"
            value={experience}
            onChange={(e) => {
              setExperience(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Experience: All</option>
            {facets.experiences.map((exp) => (
              <option key={exp} value={exp}>{exp}</option>
            ))}
          </select>

          <select
            aria-label="Filter by skill"
            value={skill}
            onChange={(e) => {
              setSkill(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Skill: All</option>
            {facets.skills.map((sk) => (
              <option key={sk} value={sk}>{sk}</option>
            ))}
          </select>

          <select
            aria-label="Sort positions"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="newest">Sort: Newest first</option>
            <option value="oldest">Sort: Oldest first</option>
            <option value="title_asc">Sort: Title (A–Z)</option>
          </select>
        </div>

        {facets.skills.length > 0 && (
          <div className="skill-strip" aria-label="Quick skill filter">
            <button
              type="button"
              className={skill === 'all' ? 'fchip active' : 'fchip'}
              onClick={() => {
                setSkill('all');
                setPage(1);
              }}
            >
              All skills
            </button>
            {facets.skills.slice(0, 10).map((sk) => (
              <button
                key={sk}
                type="button"
                className={skill === sk ? 'fchip active' : 'fchip'}
                onClick={() => {
                  setSkill(skill === sk ? 'all' : sk);
                  setPage(1);
                }}
              >
                {sk}
              </button>
            ))}
          </div>
        )}
      </section>

      {!loading && total > 0 && (
        <Pagination
          noun="open roles"
          page={data.page}
          totalPages={totalPages}
          total={total}
          limit={limit}
          pageSizes={[9, 12, 18, 24]}
          onPage={(next) => setPage(next)}
          onLimit={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />
      )}

      {loading ? (
        <div className="grid">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="card skeleton-card" />
          ))}
        </div>
      ) : (
        <div className="grid">
          {items.map((p) => {
            const isNew = newIds.has(p.id);
            return (
              <article className={`card job ${isNew ? 'card-highlight' : ''}`} key={p.id}>
                <div className="job-top">
                  <div className="job-icon">
                    <BriefcaseIcon size={18} />
                  </div>
                  <div className="job-badges">
                    {isNew && <span className="badge-new">New</span>}
                    <span className="time-tag">{formatRelativeTime(p.created_at)}</span>
                  </div>
                </div>

                <div>
                  <h3 className="job-title">{p.title}</h3>
                  <div className="job-meta-row">
                    {p.location && (
                      <span className="meta-item"><MapPinIcon size={14} /> {p.location}</span>
                    )}
                    {p.experience && (
                      <span className="meta-item"><ClockIcon size={14} /> {p.experience}</span>
                    )}
                  </div>
                </div>

                <Chips skills={p.skills} max={4} />
                <p className="desc">{p.description}</p>

                <div className="job-foot">
                  {p.applied ? (
                    <span className="done-pill">
                      <CheckCircleIcon size={15} /> Applied
                    </span>
                  ) : (
                    <button type="button" className="primary btn-full" onClick={() => setApply(p)}>
                      Apply now
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !items.length && (
        <div className="card empty-state">
          <BriefcaseIcon size={28} />
          <h3>No matching open positions</h3>
          <p className="muted">Try clearing one or more filters to browse all available roles.</p>
          {activeFilterCount > 0 && (
            <button type="button" className="ghost" onClick={resetFilters}>
              Reset all filters
            </button>
          )}
        </div>
      )}

      {!loading && (
        <Pagination
          noun="open roles"
          page={data.page}
          totalPages={totalPages}
          total={total}
          limit={limit}
          pageSizes={[9, 12, 18, 24]}
          onPage={(next) => {
            setPage(next);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLimit={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />
      )}

      {apply && (
        <Modal
          title={`Apply: ${apply.title}`}
          subtitle="Complete your details below — the BD team receives it immediately."
          wide
          onClose={() => setApply(null)}
        >
          <ApplyForm
            pos={apply}
            user={user}
            token={token}
            onDone={() => {
              const title = apply.title;
              setApply(null);
              onToast({
                tone: 'success',
                title: 'Application submitted',
                message: `Your application for ${title} has been sent to the BD team.`,
              });
              load();
            }}
          />
        </Modal>
      )}
    </div>
  );
}
