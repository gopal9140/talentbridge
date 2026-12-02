import { useState, useEffect, useCallback, useRef } from 'react';
import { api, subscribeEvents } from './api.js';
import Auth from './components/Auth.jsx';
import Dashboard from './components/Dashboard.jsx';
import Jobs from './components/Jobs.jsx';
import { ProfileMenu, ProfileModal } from './components/ProfileMenu.jsx';
import { ToastStack } from './components/Shared.jsx';

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tb') || 'null');
    } catch {
      return null;
    }
  });
  const [liveStatus, setLiveStatus] = useState('connecting');
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [highlightedIds, setHighlightedIds] = useState(() => new Set());
  const [toasts, setToasts] = useState([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const toastSeq = useRef(0);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const markHighlight = useCallback((posId) => {
    if (!posId) return;
    setHighlightedIds((prev) => {
      const next = new Set(prev);
      next.add(posId);
      return next;
    });
    setTimeout(() => {
      setHighlightedIds((prev) => {
        const next = new Set(prev);
        next.delete(posId);
        return next;
      });
    }, 8000);
  }, []);

  const save = useCallback((s) => {
    localStorage.setItem('tb', JSON.stringify(s));
    setSession(s);
  }, []);

  const out = useCallback(() => {
    localStorage.removeItem('tb');
    setSession(null);
    setProfileOpen(false);
    setToasts([]);
    setHighlightedIds(new Set());
  }, []);

  const token = session?.token;
  const role = session?.user?.role;

  // Keep user profile synced with server on reload
  useEffect(() => {
    if (!token) return;
    api('/profile', { token })
      .then(({ user }) => {
        setSession((prev) => {
          if (!prev) return prev;
          const next = { ...prev, user };
          localStorage.setItem('tb', JSON.stringify(next));
          return next;
        });
      })
      .catch((err) => {
        if (err.status === 401) out();
      });
  }, [token, out]);

  useEffect(() => {
    if (!token) return undefined;
    return subscribeEvents(token, {
      onStatus: setLiveStatus,
      onEvent: (event, data) => {
        setRefreshSignal((n) => n + 1);

        if (event === 'position:created') {
          markHighlight(data.id);
          if (role === 'engineer') {
            pushToast({
              tone: 'live',
              title: 'New position posted',
              message: `${data.title}${data.location ? ` · ${data.location}` : ''}`,
            });
          }
        } else if (event === 'position:status') {
          markHighlight(data.id);
          if (role === 'engineer' && data.status === 'open') {
            pushToast({
              tone: 'live',
              title: 'Role reopened',
              message: `${data.title} is now accepting applications.`,
            });
          }
        } else if (event === 'position:updated') {
          markHighlight(data.id);
        } else if (event === 'application:created' && role === 'bd') {
          markHighlight(data.positionId);
          pushToast({
            tone: 'live',
            title: 'New application received',
            message: `${data.applicantName} applied for ${data.positionTitle}`,
          });
        }
      },
    });
  }, [token, role, markHighlight, pushToast]);

  if (!session) return <Auth onAuth={save} />;
  const { user } = session;

  return (
    <div className="app-shell">
      <header className="top">
        <div className="top-inner">
          <div className="brand-wrap">
            <span className="brand-mark sm">TB</span>
            <span className="brand-text">TalentBridge</span>
            <span className={`live-pill live-${liveStatus}`} title="Real-time updates via Server-Sent Events">
              <span className="live-dot" />
              <span className="live-label">
                {liveStatus === 'live' ? 'Live' : liveStatus === 'reconnecting' ? 'Syncing' : 'Connecting'}
              </span>
            </span>
          </div>

          <ProfileMenu
            user={user}
            onOpenProfile={() => setProfileOpen(true)}
            onSignOut={out}
          />
        </div>
      </header>

      <main>
        {user.role === 'bd' ? (
          <Dashboard
            token={token}
            refreshSignal={refreshSignal}
            highlightedIds={highlightedIds}
            onToast={pushToast}
          />
        ) : (
          <Jobs
            user={user}
            token={token}
            refreshSignal={refreshSignal}
            newIds={highlightedIds}
            onToast={pushToast}
          />
        )}
      </main>

      {profileOpen && (
        <ProfileModal
          user={user}
          token={token}
          onClose={() => setProfileOpen(false)}
          onUpdated={(nextSession) => {
            save(nextSession);
            setProfileOpen(false);
            pushToast({
              tone: 'success',
              title: 'Profile updated',
              message: 'Your profile details and icon have been saved.',
            });
          }}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
