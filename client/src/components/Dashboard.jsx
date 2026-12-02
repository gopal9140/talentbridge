import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import { formatRelativeTime, getInitials, validatePosition } from '../validation.js';
import {
  BriefcaseIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from './Icons.jsx';
import { Chips, Field, Modal, Pagination } from './Shared.jsx';

const blank = {
  title: '',
  customer_name: '',
  skills: '',
  experience: '',
  location: '',
  description: '',
};

function PositionForm({ initial, token, onDone }) {
  const [f, setF] = useState({ ...blank, ...initial });
  const [touched, setTouched] = useState({});
  const [serverErr, setServerErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const errors = validatePosition(f);
  const fieldErr = (k) => (touched[k] ? errors[k] : '');

  const set = (k) => (e) => {
    setF((prev) => ({ ...prev, [k]: e.target.value }));
    setServerErr('');
  };
  const blur = (k) => () => setTouched((prev) => ({ ...prev, [k]: true }));

  const submit = async (e) => {
    e.preventDefault();
    setTouched({
      title: true,
      customer_name: true,
      skills: true,
      experience: true,
      location: true,
      description: true,
    });
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    setServerErr('');
    try {
      await api(initial.id ? `/positions/${initial.id}` : '/positions', {
        method: initial.id ? 'PUT' : 'POST',
        body: f,
        token,
      });
      onDone();
    } catch (err) {
      setServerErr(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="two">
        <Field label="Role title" required error={fieldErr('title')}>
          <input
            placeholder="e.g. Senior DevOps Engineer"
            value={f.title}
            onChange={set('title')}
            onBlur={blur('title')}
            aria-invalid={Boolean(fieldErr('title'))}
          />
        </Field>
        <Field label="Customer name" required error={fieldErr('customer_name')}>
          <input
            placeholder="e.g. Acme Bank"
            value={f.customer_name}
            onChange={set('customer_name')}
            onBlur={blur('customer_name')}
            aria-invalid={Boolean(fieldErr('customer_name'))}
          />
        </Field>
      </div>

      <Field
        label="Required skills"
        required
        error={fieldErr('skills')}
        hint="Comma-separated (live chip preview below)"
      >
        <input
          placeholder="e.g. AWS, Docker, Kubernetes, Terraform"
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

      <div className="two">
        <Field label="Experience" required error={fieldErr('experience')}>
          <input
            placeholder="e.g. 4-7 yrs"
            value={f.experience}
            onChange={set('experience')}
            onBlur={blur('experience')}
            aria-invalid={Boolean(fieldErr('experience'))}
          />
        </Field>
        <Field label="Location" required error={fieldErr('location')}>
          <input
            placeholder="e.g. Bengaluru / Hybrid"
            value={f.location}
            onChange={set('location')}
            onBlur={blur('location')}
            aria-invalid={Boolean(fieldErr('location'))}
          />
        </Field>
      </div>

      <Field
        label="Role description"
        required
        error={fieldErr('description')}
        hint={`${f.description.trim().length}/2000 characters (min 15)`}
      >
        <textarea
          rows="4"
          placeholder="Describe responsibilities, tech stack, and client project goals..."
          value={f.description}
          onChange={set('description')}
          onBlur={blur('description')}
          aria-invalid={Boolean(fieldErr('description'))}
        />
      </Field>

      {serverErr && <div className="alert-err" role="alert">{serverErr}</div>}

      <button type="submit" className="primary btn-full" disabled={submitting}>
        {submitting ? 'Saving...' : initial.id ? 'Save position changes' : 'Publish open position'}
      </button>
    </form>
  );
}

export default function Dashboard({ token, refreshSignal, highlightedIds, onToast }) {
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [customer, setCustomer] = useState('all');
  const [location, setLocation] = useState('all');
  const [experience, setExperience] = useState('all');
  const [skill, setSkill] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [data, setData] = useState({
    items: [],
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    stats: { total: 0, open: 0, closed: 0, applications: 0 },
    facets: { locations: [], experiences: [], skills: [], customers: [] },
  });
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null);
  const [apps, setApps] = useState(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      sort,
      ...(q.trim() ? { q: q.trim() } : {}),
      ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      ...(customer !== 'all' ? { customer } : {}),
      ...(location !== 'all' ? { location } : {}),
      ...(experience !== 'all' ? { experience } : {}),
      ...(skill !== 'all' ? { skill } : {}),
    });
    try {
      const res = await api('/positions?' + qs.toString(), { token });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [page, limit, sort, q, statusFilter, customer, location, experience, skill, token]);

  useEffect(() => {
    const t = setTimeout(load, 140);
    return () => clearTimeout(t);
  }, [load, refreshSignal]);

  useEffect(() => {
    if (!apps?.p?.id) return;
    api(`/positions/${apps.p.id}/applications`, { token })
      .then((list) => setApps((prev) => (prev && prev.p.id === apps.p.id ? { ...prev, list } : prev)))
      .catch(() => {});
  }, [refreshSignal, apps?.p?.id, token]);

  const toggle = async (p) => {
    const nextStatus = p.status === 'open' ? 'closed' : 'open';
    await api(`/positions/${p.id}/status`, {
      method: 'PATCH',
      body: { status: nextStatus },
      token,
    });
    onToast({
      tone: 'success',
      title: `Position ${nextStatus}`,
      message: `${p.title} is now ${nextStatus}.`,
    });
    load();
  };

  const view = async (p) => {
    const list = await api(`/positions/${p.id}/applications`, { token });
    setApps({ p, list });
  };

  const resetFilters = () => {
    setQ('');
    setStatusFilter('all');
    setCustomer('all');
    setLocation('all');
    setExperience('all');
    setSkill('all');
    setSort('newest');
    setPage(1);
  };

  const activeFilterCount =
    (q.trim() ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (customer !== 'all' ? 1 : 0) +
    (location !== 'all' ? 1 : 0) +
    (experience !== 'all' ? 1 : 0) +
    (skill !== 'all' ? 1 : 0) +
    (sort !== 'newest' ? 1 : 0);

  const { items, total, totalPages, stats, facets } = data;

  const setStatus = (st) => {
    setStatusFilter(st);
    setPage(1);
  };

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <span className="eyebrow">BD Recruitment Pipeline</span>
          <h1>Customer positions</h1>
          <p className="muted">
            Manage client openings, filter across your pipeline, and review applications live.
          </p>
        </div>
        <button type="button" className="primary btn-icon" onClick={() => setEdit(blank)}>
          <PlusIcon size={16} /> Post new position
        </button>
      </div>

      <section className="kpi-grid">
        <button
          type="button"
          className={`card kpi kpi-btn ${statusFilter === 'all' ? 'kpi-active' : ''}`}
          onClick={() => setStatus('all')}
        >
          <div className="kpi-ico kpi-navy"><BriefcaseIcon size={18} /></div>
          <div>
            <div className="kpi-val">{stats.total}</div>
            <div className="kpi-lbl">Total positions</div>
          </div>
        </button>

        <button
          type="button"
          className={`card kpi kpi-btn ${statusFilter === 'open' ? 'kpi-active' : ''}`}
          onClick={() => setStatus('open')}
        >
          <div className="kpi-ico kpi-green"><CheckCircleIcon size={18} /></div>
          <div>
            <div className="kpi-val">{stats.open}</div>
            <div className="kpi-lbl">Open roles</div>
          </div>
        </button>

        <button
          type="button"
          className={`card kpi kpi-btn ${statusFilter === 'closed' ? 'kpi-active' : ''}`}
          onClick={() => setStatus('closed')}
        >
          <div className="kpi-ico kpi-slate"><ClockIcon size={18} /></div>
          <div>
            <div className="kpi-val">{stats.closed}</div>
            <div className="kpi-lbl">Closed roles</div>
          </div>
        </button>

        <button
          type="button"
          className={`card kpi kpi-btn ${sort === 'applicants_desc' ? 'kpi-active' : ''}`}
          onClick={() => {
            setSort(sort === 'applicants_desc' ? 'newest' : 'applicants_desc');
            setPage(1);
          }}
        >
          <div className="kpi-ico kpi-amber"><UsersIcon size={18} /></div>
          <div>
            <div className="kpi-val">{stats.applications}</div>
            <div className="kpi-lbl">Applications received</div>
          </div>
        </button>
      </section>

      <section className="filter-panel card">
        <div className="filter-top-row">
          <div className="search-box">
            <SearchIcon size={16} />
            <input
              placeholder="Search by role title, customer, skill, or location..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="seg-group" role="group" aria-label="Status filter">
            {[
              ['all', `All (${stats.total})`],
              ['open', `Open (${stats.open})`],
              ['closed', `Closed (${stats.closed})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={statusFilter === key ? 'seg active' : 'seg'}
                onClick={() => setStatus(key)}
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

        <div className="filter-select-grid">
          <select
            aria-label="Filter by customer"
            value={customer}
            onChange={(e) => {
              setCustomer(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Customer: All</option>
            {(facets.customers || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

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
            <option value="applicants_desc">Sort: Most applicants</option>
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

      {/* Desktop Table Container with Integrated Top Pagination */}
      <div className="card table-shell desktop-only">
        {!loading && total > 0 && (
          <Pagination
            compact
            noun="positions"
            page={data.page}
            totalPages={totalPages}
            total={total}
            limit={limit}
            pageSizes={[10, 20, 50]}
            onPage={(next) => setPage(next)}
            onLimit={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
          />
        )}

        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Role &amp; Details</th>
                <th>Customer</th>
                <th>Skills</th>
                <th>Status</th>
                <th>Applicants</th>
                <th className="ar">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => {
                const hot = highlightedIds.has(p.id);
                return (
                  <tr key={p.id} className={hot ? 'row-highlight' : ''}>
                    <td>
                      <div className="role-cell">
                        <strong>{p.title}</strong>
                        {hot && <span className="badge-new">Updated</span>}
                      </div>
                      <div className="muted meta-inline">
                        <span>{p.location}</span>
                        <span>·</span>
                        <span>{p.experience}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(p.created_at)}</span>
                      </div>
                    </td>
                    <td>
                      <span className="cust-tag" title={p.customer_name}>
                        <BuildingIcon size={13} />
                        <span className="cust-name">{p.customer_name}</span>
                      </span>
                    </td>
                    <td><Chips skills={p.skills} max={3} /></td>
                    <td><span className={'pill ' + p.status}>{p.status}</span></td>
                    <td>
                      <button type="button" className="app-count-btn" onClick={() => view(p)}>
                        <UsersIcon size={14} />
                        <span>{p.applicants} {Number(p.applicants) === 1 ? 'applicant' : 'applicants'}</span>
                      </button>
                    </td>
                    <td className="actions ar">
                      <button type="button" className="ghost" onClick={() => setEdit(p)}>Edit</button>
                      <button type="button" className="ghost" onClick={() => toggle(p)}>
                        {p.status === 'open' ? 'Close' : 'Reopen'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loading && !items.length && (
          <div className="pad muted">
            No positions match your filters.{' '}
            {activeFilterCount > 0 && (
              <button type="button" className="link-reset" onClick={resetFilters}>
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile responsive cards */}
      <div className="mobile-cards">
        {!loading && total > 0 && (
          <Pagination
            compact
            noun="positions"
            page={data.page}
            totalPages={totalPages}
            total={total}
            limit={limit}
            pageSizes={[10, 20, 50]}
            onPage={(next) => setPage(next)}
            onLimit={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
          />
        )}

        {items.map((p) => {
          const hot = highlightedIds.has(p.id);
          return (
            <article key={p.id} className={`card m-pos ${hot ? 'card-highlight' : ''}`}>
              <div className="m-pos-head">
                <div>
                  <strong>{p.title}</strong>
                  <div className="muted">{p.customer_name}</div>
                </div>
                <span className={'pill ' + p.status}>{p.status}</span>
              </div>
              <div className="job-meta-row">
                <span className="meta-item"><MapPinIcon size={14} /> {p.location}</span>
                <span className="meta-item"><ClockIcon size={14} /> {p.experience}</span>
              </div>
              <Chips skills={p.skills} max={4} />
              <div className="m-pos-foot">
                <button type="button" className="app-count-btn" onClick={() => view(p)}>
                  <UsersIcon size={14} /> {p.applicants} applicants
                </button>
                <div className="actions">
                  <button type="button" className="ghost" onClick={() => setEdit(p)}>Edit</button>
                  <button type="button" className="ghost" onClick={() => toggle(p)}>
                    {p.status === 'open' ? 'Close' : 'Reopen'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
        {!loading && !items.length && (
          <div className="card pad muted">No positions match your filter.</div>
        )}
      </div>

      {!loading && (
        <Pagination
          noun="positions"
          page={data.page}
          totalPages={totalPages}
          total={total}
          limit={limit}
          pageSizes={[10, 20, 50]}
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

      {edit && (
        <Modal
          title={edit.id ? 'Edit position' : 'Post new position'}
          subtitle={edit.id ? 'Changes sync live to all engineers.' : 'Published roles appear immediately on the engineer portal.'}
          wide
          onClose={() => setEdit(null)}
        >
          <PositionForm
            initial={edit}
            token={token}
            onDone={() => {
              const isEdit = Boolean(edit.id);
              setEdit(null);
              onToast({
                tone: 'success',
                title: isEdit ? 'Position updated' : 'Position published',
                message: isEdit ? 'Changes are live.' : 'Engineers can see and apply to this role now.',
              });
              load();
            }}
          />
        </Modal>
      )}

      {apps && (
        <Modal
          title={`Applicants · ${apps.p.title}`}
          subtitle={`${apps.p.customer_name} · ${apps.list.length} total`}
          wide
          onClose={() => setApps(null)}
        >
          {apps.list.length ? (
            <div className="applicant-list">
              {apps.list.map((a) => (
                <div className="applicant-card" key={a.id}>
                  <div className="app-head">
                    <div className="app-who">
                      <span className="avatar">{getInitials(a.name)}</span>
                      <div>
                        <strong>{a.name}</strong>
                        <div className="muted">{formatRelativeTime(a.created_at)}</div>
                      </div>
                    </div>
                    {a.resume_link && (
                      <a className="ghost btn-sm" href={a.resume_link} target="_blank" rel="noreferrer">
                        Resume <ExternalLinkIcon size={13} />
                      </a>
                    )}
                  </div>

                  <div className="app-contacts">
                    <a href={`mailto:${a.email}`} className="contact-link">
                      <MailIcon size={14} /> {a.email}
                    </a>
                    {a.phone && (
                      <a href={`tel:${a.phone}`} className="contact-link">
                        <PhoneIcon size={14} /> {a.phone}
                      </a>
                    )}
                  </div>

                  {a.note && <p className="app-note">{a.note}</p>}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <UsersIcon size={26} />
              <p className="muted">No applications yet for this role. New applications will appear here live.</p>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
