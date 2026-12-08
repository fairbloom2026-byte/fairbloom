import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Ban,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  CircleDollarSign,
  Flower2,
  LayoutDashboard,
  Leaf,
  LogOut,
  Mail,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldX,
  TrendingUp,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  adminApi,
  ApiError,
  authToken,
  capitalize,
  formatArea,
  formatCurrency,
  formatDate,
  formatNumber,
  dealParties,
  MAX_FARM_AREA_SQM,
  submitterName,
  type AdminNotification,
  type AdminUser,
  type LandCapacity,
  type Transaction,
  type VerificationStatus,
  type VerificationUser,
} from "./api";
import { FarmAreaPanel } from "./farm";
import { flagSummary, PROOF_STATUS_LABEL, reviewReasons } from "./flags";
import Toast from "react-bootstrap/Toast";
import ToastContainer from "react-bootstrap/ToastContainer";
import { useConfirm } from "./confirm-context";
import { ReviewPage } from "./review";
import {
  EmptyState,
  ErrorPanel,
  Fact,
  FarmAreaField,
  InlineAlert,
  LoadingCard,
  LoadingRows,
  MiniTransaction,
  Modal,
  Pagination,
  StatusBadge,
} from "./ui";

type Page = "overview" | "review" | "history" | "verifications" | "members";
type Notice = { message: string; tone: "success" | "error" };

const pageMeta: Record<Page, { label: string; description: string }> = {
  overview: { label: "Overview", description: "A clear view of what needs your attention." },
  review: {
    label: "Sale review",
    description:
      "Check proof of sale and prices the price check flagged, before a sale counts in the index.",
  },
  history: {
    label: "Sale records",
    description: "Search every sale recorded from accepted deals.",
  },
  verifications: {
    label: "Member verification",
    description: "Review farmer IDs and buyer business permits.",
  },
  members: { label: "Members", description: "Find accounts and manage member access." },
};

const navItems: { page: Page; icon: typeof LayoutDashboard }[] = [
  { page: "overview", icon: LayoutDashboard },
  { page: "review", icon: CircleDollarSign },
  { page: "history", icon: TrendingUp },
  { page: "verifications", icon: BadgeCheck },
  { page: "members", icon: Users },
];

export default function App() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [page, setPage] = useState<Page>("overview");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const noticeTimer = useRef<number | undefined>(undefined);
  const notify = useCallback((message: string, tone: Notice["tone"] = "success") => {
    // Restart the timer so an older notice's timeout can't hide a newer one early.
    window.clearTimeout(noticeTimer.current);
    setNotice({ message, tone });
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4200);
  }, []);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const signOut = useCallback(() => {
    authToken.clear();
    setUser(null);
    setPage("overview");
  }, []);

  useEffect(() => {
    let active = true;
    const token = authToken.get();
    if (!token) {
      setCheckingSession(false);
      return;
    }

    adminApi
      .me()
      .then(({ user: current }) => {
        if (!active) return;
        if (current.role !== "admin") {
          authToken.clear();
          notify("This workspace is only available to administrator accounts.", "error");
          return;
        }
        setUser(current);
      })
      .catch(() => {
        if (active) authToken.clear();
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [notify]);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setPage("overview");
      notify("Your session expired. Please sign in again.", "error");
    };
    window.addEventListener("fairbloom:unauthorized", onUnauthorized);
    return () => window.removeEventListener("fairbloom:unauthorized", onUnauthorized);
  }, [notify]);

  const login = async (email: string, password: string) => {
    const result = await adminApi.login(email, password);
    if (result.user.role !== "admin") {
      throw new ApiError("This workspace is only available to administrator accounts.", 403);
    }
    authToken.set(result.token);
    try {
      const { user: current } = await adminApi.me();
      if (current.role !== "admin")
        throw new ApiError("This workspace is only available to administrator accounts.", 403);
      setUser(current);
    } catch (error) {
      authToken.clear();
      throw error;
    }
  };

  if (checkingSession) return <FullScreenLoading />;
  if (!user) return <LoginScreen onLogin={login} />;

  return (
    <div className="app-shell">
      <Sidebar
        active={page}
        open={mobileNavOpen}
        user={user}
        onNavigate={(next) => {
          setPage(next);
          setMobileNavOpen(false);
        }}
        onSignOut={signOut}
      />
      {mobileNavOpen ? (
        <button
          className="nav-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}
      <main className="workspace">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="topbar-title">
            <span className="eyebrow">FAIRBLOOM ADMIN</span>
            <h1>{pageMeta[page].label}</h1>
          </div>
          <div className="topbar-user">
            <NotificationBell
              onNavigate={(next) => {
                setPage(next);
                setMobileNavOpen(false);
              }}
            />
            <div className="user-avatar">
              <UserRound size={18} />
            </div>
            <div className="topbar-user-info">
              <strong>{user.name}</strong>
              <span>Administrator</span>
            </div>
            <button className="signout-button" onClick={signOut}>
              <LogOut size={16} />
              <span>Sign out</span>
            </button>
          </div>
        </header>
        <div className="page-content">
          <div className="page-intro">
            <div>
              <p>{pageMeta[page].description}</p>
            </div>
            <span className="today-label">
              {new Intl.DateTimeFormat("en-PH", { dateStyle: "long" }).format(new Date())}
            </span>
          </div>
          {page === "overview" ? <Overview onNavigate={setPage} notify={notify} /> : null}
          {page === "review" ? <ReviewPage notify={notify} /> : null}
          {page === "history" ? <HistoryPage /> : null}
          {page === "verifications" ? <VerificationsPage notify={notify} /> : null}
          {page === "members" ? <MembersPage notify={notify} /> : null}
        </div>
      </main>
      <ToastContainer
        position="bottom-end"
        containerPosition="fixed"
        className="fb-toast-container"
      >
        <Toast
          show={!!notice}
          onClose={() => setNotice(null)}
          className={`fb-toast fb-toast-${notice?.tone ?? "success"}`}
          role={notice?.tone === "error" ? "alert" : "status"}
          aria-live={notice?.tone === "error" ? "assertive" : "polite"}
          aria-atomic="true"
        >
          <Toast.Body>
            <span className="fb-toast-badge" aria-hidden="true">
              {notice?.tone === "error" ? <ShieldX size={17} /> : <Check size={17} />}
            </span>
            <span className="fb-toast-copy">
              <strong>{notice?.tone === "error" ? "Something went wrong" : "Done"}</strong>
              <span>{notice?.message}</span>
            </span>
            <button
              type="button"
              className="btn-close btn-close-white"
              aria-label="Dismiss"
              onClick={() => setNotice(null)}
            />
          </Toast.Body>
        </Toast>
      </ToastContainer>
    </div>
  );
}

function FullScreenLoading() {
  return (
    <div className="full-loading">
      <span className="spinner" />
      <span>Checking your administrator session…</span>
    </div>
  );
}

function LoginScreen({ onLogin }: { onLogin: (email: string, password: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onLogin(email.trim(), password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-art" aria-hidden="true">
        <div className="login-brand">
          <span className="brand-mark">
            <Flower2 size={26} />
          </span>
          <span>FairBloom</span>
        </div>
        <div className="login-art-copy">
          <span className="eyebrow">ROOTED IN TRUST</span>
          <h1>A fairer flower trade starts with care.</h1>
          <p>One calm place to support the people and decisions behind Benguet’s flower market.</p>
        </div>
        <div className="login-flower">
          <Flower2 size={280} strokeWidth={0.65} />
        </div>
        <span className="login-art-foot">Benguet, Philippines · FairBloom 2026</span>
      </div>
      <div className="login-panel">
        <form className="login-form" onSubmit={submit}>
          <div className="login-mobile-brand">
            <span className="brand-mark">
              <Flower2 size={23} />
            </span>
            <span>FairBloom</span>
          </div>
          <span className="eyebrow">ADMINISTRATOR ACCESS</span>
          <h2>Welcome back</h2>
          <p className="muted">Sign in with your administrator account to continue.</p>
          <label className="field">
            <span>Email address</span>
            <span className="input-wrap">
              <Mail size={17} />
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@fairbloom.ph"
                required
              />
            </span>
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
            />
          </label>
          {error ? (
            <InlineAlert tone="danger" title="Couldn't sign you in">
              {error}
            </InlineAlert>
          ) : null}
          <button className="button button-primary login-submit" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner spinner-light" /> Signing in…
              </>
            ) : (
              <>
                Sign in <ArrowRight size={17} />
              </>
            )}
          </button>
          <div className="login-foot">
            <ShieldCheck size={15} />
            <span>Administrator accounts only</span>
          </div>
        </form>
      </div>
    </div>
  );
}

function Sidebar({
  active,
  open,
  user,
  onNavigate,
  onSignOut,
}: {
  active: Page;
  open: boolean;
  user: AdminUser;
  onNavigate: (page: Page) => void;
  onSignOut: () => void;
}) {
  return (
    <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
      <a
        className="brand"
        href="#"
        onClick={(event) => {
          event.preventDefault();
          onNavigate("overview");
        }}
      >
        <span className="brand-mark">
          <Flower2 size={24} />
        </span>
        <span className="brand-name">
          FairBloom<small>ADMIN WORKSPACE</small>
        </span>
      </a>
      <div className="sidebar-section-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Admin navigation">
        {navItems.map(({ page, icon: Icon }) => (
          <button
            key={page}
            className={`nav-link ${active === page ? "nav-link-active" : ""}`}
            aria-label={pageMeta[page].label}
            aria-current={active === page ? "page" : undefined}
            onClick={() => onNavigate(page)}
          >
            <Icon size={19} strokeWidth={1.8} />
            <span>{pageMeta[page].label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-note">
          <ShieldCheck size={17} />
          <span>Protected admin access</span>
        </div>
        <div className="sidebar-profile">
          <span className="profile-monogram">{user.name.slice(0, 1).toUpperCase()}</span>
          <span className="profile-copy">
            <strong>{user.name}</strong>
            <small>Administrator</small>
          </span>
          <button className="sidebar-logout" aria-label="Sign out" onClick={onSignOut}>
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}

/** Where an admin notification leads (types sent to admins by the backend's notifyAdmins callers). */
function notificationPage(item: AdminNotification): Page | null {
  if (item.type === "verification_pending") return "verifications";
  if (item.type === "transaction_flagged" || item.type === "proof_submitted") return "review";
  return null;
}

const UNREAD_POLL_MS = 60_000;

function NotificationBell({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Keep the badge current while the workspace is open.
  useEffect(() => {
    let active = true;
    const refresh = () => {
      adminApi
        .unreadNotifications()
        .then(({ unreadCount }) => {
          if (active) setUnread(unreadCount);
        })
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, UNREAD_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .notifications()
      .then((result) => {
        if (!active) return;
        setItems(result.notifications);
        setUnread(result.unreadCount);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load notifications.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const onPointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      active = false;
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openItem = async (item: AdminNotification) => {
    if (!item.isRead) {
      try {
        await adminApi.markNotificationRead(item._id);
        setItems((current) =>
          current.map((entry) => (entry._id === item._id ? { ...entry, isRead: true } : entry))
        );
        setUnread((count) => Math.max(0, count - 1));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not update this notification.");
        return;
      }
    }
    const target = notificationPage(item);
    if (target) {
      setOpen(false);
      onNavigate(target);
    }
  };

  const markAll = async () => {
    setBusy(true);
    setError("");
    try {
      await adminApi.markAllNotificationsRead();
      setItems((current) => current.map((entry) => ({ ...entry, isRead: true })));
      setUnread(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update notifications.");
    } finally {
      setBusy(false);
    }
  };

  const label = unread ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        className="icon-button notif-button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={17} />
        {unread ? (
          <span className="notif-count" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <section className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-heading">
            <div>
              <span className="eyebrow">ACTIVITY</span>
              <h3>Notifications</h3>
            </div>
            <button
              className="text-button"
              disabled={!unread || busy}
              onClick={() => void markAll()}
            >
              <CheckCheck size={15} /> Mark all read
            </button>
          </div>
          {error ? (
            <InlineAlert tone="danger" className="notif-error">
              {error}
            </InlineAlert>
          ) : null}
          {loading && !items.length ? (
            <div className="notif-loading">
              <LoadingRows count={3} />
            </div>
          ) : items.length ? (
            <div className="notif-list">
              {items.map((item) => (
                <button
                  key={item._id}
                  className={`notif-item ${item.isRead ? "" : "notif-unread"}`}
                  onClick={() => void openItem(item)}
                >
                  <span className="notif-dot" aria-hidden="true" />
                  <span className="notif-copy">
                    <strong>
                      {item.title}
                      {item.count && item.count > 1 ? ` (${item.count})` : ""}
                    </strong>
                    {item.body ? <span>{item.body}</span> : null}
                    <small>
                      {formatDate(item.updatedAt)}
                      {item.isRead ? "" : " · Unread"}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          ) : !error ? (
            <EmptyState
              icon={Bell}
              title="No notifications"
              body="New verifications and flagged sales will appear here."
            />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function Overview({
  onNavigate,
  notify,
}: {
  onNavigate: (page: Page) => void;
  notify: (message: string, tone?: Notice["tone"]) => void;
}) {
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<Awaited<ReturnType<typeof adminApi.dashboard>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .dashboard()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load overview.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  const downloadBackup = async () => {
    setBackupBusy(true);
    try {
      const result = await adminApi.backup();
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify("Backup downloaded. It may contain sensitive personal data; store it securely.");
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : "Backup download failed.", "error");
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <section className="stack-lg">
      {error ? (
        <ErrorPanel message={error} onRetry={() => setReload((value) => value + 1)} />
      ) : null}
      <div className="welcome-banner">
        <div className="welcome-copy">
          <span className="eyebrow eyebrow-light">THE ADMIN DESK</span>
          <h2>
            Good work grows
            <br />
            <em>from good care.</em>
          </h2>
          <p>Keep member accounts and sale records moving with thoughtful, timely reviews.</p>
        </div>
        <div className="welcome-flower">
          <Flower2 size={190} strokeWidth={0.65} />
        </div>
        <div className="welcome-chip">
          <span className={`status-pulse ${error ? "status-pulse-error" : ""}`} />
          {error ? "Connection issue" : loading ? "Refreshing records" : "Records synced"}
        </div>
      </div>

      <div className="section-heading">
        <div>
          <span className="eyebrow">YOUR WORKSPACE</span>
          <h2>Today at a glance</h2>
        </div>
        <button
          className="text-button"
          onClick={() => setReload((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "spin-icon" : ""} /> Refresh
        </button>
      </div>
      <div className="metric-grid">
        <MetricCard
          label="Sales to review"
          value={loading ? "—" : (data?.pendingTransactions.length ?? 0)}
          icon={CircleDollarSign}
          accent="gold"
          onClick={() => onNavigate("review")}
        />
        <MetricCard
          label="Verifications waiting"
          value={loading ? "—" : (data?.pendingVerifications ?? 0)}
          icon={BadgeCheck}
          accent="green"
          onClick={() => onNavigate("verifications")}
        />
        <MetricCard
          label="Registered members"
          value={loading ? "—" : (data?.totalUsers ?? 0)}
          icon={Users}
          accent="rose"
          onClick={() => onNavigate("members")}
        />
      </div>

      <div className="overview-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">NEEDS YOUR EYES</span>
              <h3>Pending sales</h3>
            </div>
            <button className="text-button" onClick={() => onNavigate("review")}>
              View queue <ArrowRight size={15} />
            </button>
          </div>
          {loading ? (
            <LoadingRows count={3} />
          ) : data?.pendingTransactions.length ? (
            <div className="mini-list">
              {data.pendingTransactions.slice(0, 4).map((transaction) => (
                <MiniTransaction key={transaction._id} transaction={transaction} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Check}
              title="All caught up"
              body="There are no sales waiting for review."
            />
          )}
        </section>
        <section className="panel backup-panel">
          <div className="backup-icon">
            <ArrowDownToLine size={21} />
          </div>
          <span className="eyebrow">DATA CARE</span>
          <h3>Secure backup</h3>
          <p>
            Download a complete database backup. This file may include sensitive personal
            information.
          </p>
          <button
            className="button button-secondary"
            onClick={() => void downloadBackup()}
            disabled={backupBusy}
          >
            {backupBusy ? (
              <>
                <span className="spinner" /> Preparing…
              </>
            ) : (
              <>
                <ArrowDownToLine size={16} /> Download backup
              </>
            )}
          </button>
          <span className="backup-caption">
            <ShieldCheck size={14} /> Administrator-only · No-store response
          </span>
        </section>
      </div>
      <div className="footnote">
        <Leaf size={15} />
        <span>Every careful review helps keep the Benguet flower market fair for everyone.</span>
      </div>
    </section>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  accent,
  onClick,
}: {
  label: string;
  value: number | string;
  icon: typeof Users;
  accent: "gold" | "green" | "rose";
  onClick: () => void;
}) {
  return (
    <button className="metric-card" onClick={onClick}>
      <span className={`metric-icon metric-${accent}`}>
        <Icon size={21} />
      </span>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-link">
        Open list <ArrowRight size={14} />
      </span>
    </button>
  );
}

function HistoryPage() {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [items, setItems] = useState<Transaction[]>([]);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [proofStatus, setProofStatus] = useState("");
  const [explaining, setExplaining] = useState<Transaction | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .transactions(page, debounced, proofStatus)
      .then((result) => {
        if (!active) return;
        setItems(result.transactions);
        setPages(result.pagination.pages);
        setTotal(result.pagination.total);
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Unable to load sale records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, debounced, proofStatus, reload]);

  return (
    <section className="panel table-panel">
      <div className="panel-heading history-heading">
        <div>
          <span className="eyebrow">RECORDS</span>
          <h3>All sale transactions</h3>
        </div>
        <div className="history-filters">
          <label className="select-box">
            <span className="sr-only">Proof status</span>
            <select
              value={proofStatus}
              onChange={(event) => {
                setProofStatus(event.target.value);
                setPage(1);
              }}
              aria-label="Filter by proof status"
            >
              <option value="">Any proof status</option>
              {Object.entries(PROOF_STATUS_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
          <label className="search-box">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search flower variety"
              aria-label="Search flower variety"
            />
            {search ? (
              <button aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={15} />
              </button>
            ) : null}
          </label>
        </div>
      </div>
      {error ? (
        <ErrorPanel message={error} onRetry={() => setReload((value) => value + 1)} />
      ) : null}
      {loading ? (
        <LoadingRows count={5} />
      ) : items.length ? (
        <div className="table-scroll">
          <table className="stack-table">
            <thead>
              <tr>
                <th>Flower variety</th>
                <th>Traders</th>
                <th>Sale details</th>
                <th>Price check</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item._id}>
                  <td data-label="Variety">
                    <strong className="table-primary">{item.flowerVariety}</strong>
                    {item.location ? <small className="table-sub">{item.location}</small> : null}
                  </td>
                  <td data-label="Traders">
                    {dealParties(item) ?? submitterName(item)}
                    <small className="table-sub">
                      {item.source === "manual" ? "Manual report" : "Accepted deal"}
                    </small>
                  </td>
                  <td data-label="Sale">
                    <strong>{formatCurrency(item.price)}</strong>
                    <small className="table-sub">{formatNumber(item.volume)} dozen</small>
                  </td>
                  <td data-label="Price check">
                    {flagSummary(item) ? (
                      <button className="flag-link" onClick={() => setExplaining(item)}>
                        <AlertTriangle size={14} aria-hidden="true" />
                        {flagSummary(item)}
                      </button>
                    ) : (
                      <span className="table-muted">Passed</span>
                    )}
                  </td>
                  <td data-label="Status">
                    <StatusBadge status={item.status} />
                    {item.proofStatus && item.proofStatus !== "not_required" ? (
                      <small className="table-sub">{PROOF_STATUS_LABEL[item.proofStatus]}</small>
                    ) : null}
                  </td>
                  <td data-label="Date" className="table-muted">
                    {formatDate(item.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !error ? (
        <EmptyState
          icon={TrendingUp}
          title="No sale records found"
          body={
            search || proofStatus
              ? "Try another flower variety or proof status."
              : "Sale transactions will appear here."
          }
        />
      ) : null}
      <Pagination page={page} pages={pages} total={total} pageSize={30} onChange={setPage} />
      {explaining ? (
        <Modal
          title={`Why this ${explaining.flowerVariety} sale was flagged`}
          onClose={() => setExplaining(null)}
        >
          <div className="stack-md">
            <p className="decision-sale">
              <strong>
                {formatNumber(explaining.volume)} dozen at {formatCurrency(explaining.price)}
              </strong>
              <span>
                {dealParties(explaining) ?? submitterName(explaining)} ·{" "}
                {formatDate(explaining.createdAt)}
              </span>
            </p>
            <ul className="reason-list">
              {reviewReasons(explaining)
                .filter((reason) => reason.tone !== "proof")
                .map((reason) => (
                  <li key={reason.code} className={`reason reason-${reason.tone}`}>
                    <AlertTriangle size={17} aria-hidden="true" />
                    <span>
                      <strong>{reason.title}</strong>
                      <span>{reason.detail}</span>
                    </span>
                  </li>
                ))}
            </ul>
            <p className="muted">
              Outcome: <StatusBadge status={explaining.status} />
              {explaining.reviewNote ? ` Note: ${explaining.reviewNote}` : ""}
            </p>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

function VerificationsPage({
  notify,
}: {
  notify: (message: string, tone?: Notice["tone"]) => void;
}) {
  const [status, setStatus] = useState<VerificationStatus>("pending");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<VerificationUser[]>([]);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [rejecting, setRejecting] = useState<VerificationUser | null>(null);
  const [reason, setReason] = useState("");
  // Approving a farmer confirms their farm size (m²), which sets how much they can list.
  const [approvingFarmer, setApprovingFarmer] = useState<VerificationUser | null>(null);
  const [farmAreaInput, setFarmAreaInput] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .verifications(status, page)
      .then((result) => {
        if (!active) return;
        setItems(result.users);
        setPages(result.pagination.pages);
        setTotal(result.pagination.total);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Unable to load verifications.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, page, reload]);

  const chooseStatus = (next: VerificationStatus) => {
    setStatus(next);
    setPage(1);
  };

  const decide = async (
    item: VerificationUser,
    decision: "approve" | "reject",
    rejectionReason?: string,
    farmArea?: number
  ) => {
    setBusyId(item._id);
    try {
      await adminApi.reviewVerification(item._id, decision, rejectionReason, farmArea);
      notify(`Verification ${decision === "approve" ? "approved" : "rejected"}.`);
      setRejecting(null);
      setReason("");
      setApprovingFarmer(null);
      setReload((value) => value + 1);
    } catch (cause) {
      notify(
        cause instanceof Error ? cause.message : "Could not review this verification.",
        "error"
      );
    } finally {
      setBusyId("");
    }
  };

  const submitRejection = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejecting || !reason.trim() || reason.trim().length > 300) return;
    void decide(rejecting, "reject", reason.trim());
  };

  const farmAreaValue = Number(farmAreaInput);
  const farmAreaValid = farmAreaValue > 0 && farmAreaValue <= MAX_FARM_AREA_SQM;
  const submitFarmerApproval = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!approvingFarmer || !farmAreaValid) return;
    void decide(approvingFarmer, "approve", undefined, farmAreaValue);
  };

  return (
    <div className="stack-md">
      <div className="filter-tabs" role="tablist" aria-label="Verification status">
        {(["pending", "approved", "rejected"] as const).map((value) => (
          <button
            key={value}
            role="tab"
            aria-selected={status === value}
            className={status === value ? "filter-tab active" : "filter-tab"}
            onClick={() => chooseStatus(value)}
          >
            {value === "pending"
              ? "Waiting review"
              : value === "approved"
                ? "Approved"
                : "Rejected"}
          </button>
        ))}
        <button
          className="icon-button filter-refresh"
          aria-label="Refresh verification queue"
          onClick={() => setReload((value) => value + 1)}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {error ? (
        <ErrorPanel message={error} onRetry={() => setReload((value) => value + 1)} />
      ) : null}
      {loading ? (
        <div className="verification-grid">
          <LoadingCard />
          <LoadingCard />
        </div>
      ) : items.length ? (
        <div className="verification-grid">
          {items.map((item) => (
            <VerificationCard
              key={item._id}
              item={item}
              status={status}
              busy={busyId === item._id}
              onApprove={() => {
                if (item.role === "farmer") {
                  setApprovingFarmer(item);
                  setFarmAreaInput(item.farmAreaDeclared ? String(item.farmAreaDeclared) : "");
                } else void decide(item, "approve");
              }}
              onReject={() => {
                setRejecting(item);
                setReason("");
              }}
            />
          ))}
        </div>
      ) : !error ? (
        <EmptyState
          icon={BadgeCheck}
          title={`No ${status} verifications`}
          body={
            status === "pending"
              ? "New member documents will appear here."
              : `There are no ${status} verification records.`
          }
        />
      ) : null}
      <Pagination page={page} pages={pages} total={total} onChange={setPage} />
      {rejecting ? (
        <Modal title={`Reject ${rejecting.name}'s verification`} onClose={() => setRejecting(null)}>
          <form className="stack-md" onSubmit={submitRejection}>
            <p className="muted">
              Give the member a clear reason so they know what to correct. The reason is shown to
              them in the app.
            </p>
            <label className="field">
              <span>
                Reason <small>Required · up to 300 characters</small>
              </span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={300}
                rows={4}
                placeholder="Explain what needs to be corrected…"
                required
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-quiet"
                onClick={() => setRejecting(null)}
              >
                Cancel
              </button>
              <button
                className="button button-danger"
                disabled={!reason.trim() || busyId === rejecting._id}
              >
                {busyId === rejecting._id ? "Submitting…" : "Reject verification"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
      {approvingFarmer ? (
        <Modal title={`Approve ${approvingFarmer.name}`} onClose={() => setApprovingFarmer(null)}>
          <form className="stack-md" onSubmit={submitFarmerApproval}>
            <p className="muted">
              Confirm the farm size printed on the Farmer ID. It sets how many dozens this farmer
              can list and sell per harvest cycle, and the farmer can&apos;t change it.
            </p>
            {approvingFarmer.farmAreaDeclared ? (
              <InlineAlert tone="info" title="Check the declared size">
                The farmer declared {formatArea(approvingFarmer.farmAreaDeclared)} at sign-up.
                Correct it if the ID shows a different size.
              </InlineAlert>
            ) : (
              <InlineAlert tone="warning" title="No farm size declared">
                Enter the land size printed on the Farmer ID.
              </InlineAlert>
            )}
            <FarmAreaField value={farmAreaInput} onChange={setFarmAreaInput} />
            <div className="modal-actions">
              <button
                type="button"
                className="button button-quiet"
                onClick={() => setApprovingFarmer(null)}
              >
                Cancel
              </button>
              <button
                className="button button-primary"
                disabled={!farmAreaValid || busyId === approvingFarmer._id}
              >
                {busyId === approvingFarmer._id ? "Approving…" : "Approve farmer"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

function VerificationCard({
  item,
  status,
  busy,
  onApprove,
  onReject,
}: {
  item: VerificationUser;
  status: VerificationStatus;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  const [imageUrl, setImageUrl] = useState("");
  const [imageError, setImageError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setImageError("");
    if (item.documentUrl) {
      adminApi
        .verificationImage(item.documentUrl)
        .then((url) => {
          objectUrl = url;
          if (active) setImageUrl(url);
          else URL.revokeObjectURL(url);
        })
        .catch((error) => {
          if (active)
            setImageError(error instanceof Error ? error.message : "Document unavailable.");
        });
    } else {
      setImageUrl("");
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.documentUrl]);

  return (
    <article className="verification-card">
      <div className="document-frame">
        {imageUrl ? (
          <button
            type="button"
            className="document-preview-trigger"
            aria-label={`Preview ${item.name}'s verification document`}
            onClick={() => setPreviewOpen(true)}
          >
            <img src={imageUrl} alt={`${item.name}'s verification document`} />
          </button>
        ) : (
          <div className="document-placeholder">
            <ShieldX size={25} />
            <span>{imageError || "No document on file"}</span>
          </div>
        )}
      </div>
      <div className="verification-body">
        <div className="verification-title">
          <div>
            <h3>{item.name}</h3>
            <span>{item.role === "farmer" ? "Farmer" : "Buyer"}</span>
          </div>
          <StatusBadge status={item.verificationStatus} />
        </div>
        <div className="verification-meta">
          <span>
            <Mail size={14} />
            {item.email}
          </span>
          {item.phone ? (
            <span>
              <UserRound size={14} />
              {item.phone}
            </span>
          ) : null}
        </div>
        <div className="location-line">
          {item.farmLocation || item.businessLocation ? (
            <>
              <MapPin size={14} />
              {item.farmLocation || item.businessLocation}
            </>
          ) : null}
          {item.buyerCategory ? <span>{item.buyerCategory}</span> : null}
        </div>
        {item.role === "farmer" ? (
          <p className="farm-size-line">
            <span>Farm size</span>
            <strong>
              {item.farmArea
                ? `${formatArea(item.farmArea)} · confirmed`
                : item.farmAreaDeclared
                  ? `${formatArea(item.farmAreaDeclared)} · declared, not yet confirmed`
                  : "Not declared"}
            </strong>
          </p>
        ) : null}
        {item.verificationNote ? (
          <InlineAlert tone="danger" title="Rejection reason" className="fb-alert-compact">
            {item.verificationNote}
          </InlineAlert>
        ) : null}
        <p className="submitted-date">Joined {formatDate(item.createdAt)}</p>
        {status === "pending" ? (
          <div className="verification-actions">
            <button className="button button-danger-soft" disabled={busy} onClick={onReject}>
              <X size={16} /> Reject
            </button>
            <button
              className="button button-primary"
              disabled={busy || !item.documentUrl}
              onClick={onApprove}
            >
              <Check size={16} /> Approve member
            </button>
          </div>
        ) : null}
      </div>
      {previewOpen && imageUrl ? (
        <Modal
          title={`${item.name}'s verification document`}
          className="document-preview-modal"
          onClose={() => setPreviewOpen(false)}
        >
          <div className="document-preview-image">
            <img src={imageUrl} alt={`${item.name}'s verification document`} />
          </div>
        </Modal>
      ) : null}
    </article>
  );
}

function MembersPage({ notify }: { notify: (message: string, tone?: Notice["tone"]) => void }) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [verified, setVerified] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AdminUser[]>([]);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [filterSearch, setFilterSearch] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilterSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .users({ search: filterSearch, role, status, verified, page })
      .then((result) => {
        if (!active) return;
        setItems(result.users);
        setPages(result.pagination.pages);
        setTotal(result.pagination.total);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load members.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filterSearch, role, status, verified, page, reload]);

  if (selectedId) {
    return (
      <MemberDetail
        id={selectedId}
        onBack={() => setSelectedId("")}
        onChanged={() => {
          setSelectedId("");
          setReload((value) => value + 1);
        }}
        notify={notify}
      />
    );
  }

  const changeFilter = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };

  return (
    <section className="panel table-panel">
      <div className="panel-heading members-heading">
        <div>
          <span className="eyebrow">DIRECTORY</span>
          <h3>
            Member accounts <span className="subtle-count">{total.toLocaleString()}</span>
          </h3>
        </div>
        <button
          className="icon-button"
          aria-label="Refresh members"
          onClick={() => setReload((value) => value + 1)}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      <div className="filter-bar">
        <label className="search-box">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or email"
            aria-label="Search name or email"
          />
          {search ? (
            <button aria-label="Clear search" onClick={() => setSearch("")}>
              <X size={15} />
            </button>
          ) : null}
        </label>
        <label className="select-box">
          <span className="sr-only">Filter by role</span>
          <select value={role} onChange={(event) => changeFilter(setRole, event.target.value)}>
            <option value="">All roles</option>
            <option value="farmer">Farmer</option>
            <option value="buyer">Buyer</option>
            <option value="admin">Admin</option>
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-box">
          <span className="sr-only">Filter by account status</span>
          <select value={status} onChange={(event) => changeFilter(setStatus, event.target.value)}>
            <option value="">All account statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-box">
          <span className="sr-only">Filter by email verification</span>
          <select
            value={verified}
            onChange={(event) => changeFilter(setVerified, event.target.value)}
          >
            <option value="">Any email status</option>
            <option value="true">Email verified</option>
            <option value="false">Email not verified</option>
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      {error ? (
        <ErrorPanel message={error} onRetry={() => setReload((value) => value + 1)} />
      ) : null}
      {loading ? (
        <LoadingRows count={4} />
      ) : items.length ? (
        <div className="table-scroll">
          <table className="stack-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Verification</th>
                <th>Account</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item._id}
                  className="row-clickable"
                  onClick={() => setSelectedId(item._id)}
                >
                  <td data-label="Member">
                    <div className="member-cell">
                      <span className="profile-monogram">
                        {item.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small className="table-sub">{item.email}</small>
                      </span>
                    </div>
                  </td>
                  <td data-label="Role">
                    <span className="role-pill">{item.role}</span>
                    {item.role === "farmer" &&
                    item.verificationStatus === "approved" &&
                    !item.farmArea ? (
                      <small className="table-sub table-warning">
                        No farm size: can&apos;t sell
                      </small>
                    ) : null}
                  </td>
                  <td data-label="Verification">
                    {item.role === "admin" ? (
                      <span className="table-muted">Not required</span>
                    ) : (
                      <StatusBadge status={item.verificationStatus} />
                    )}
                  </td>
                  <td data-label="Account">
                    <span
                      className={`account-state ${item.isActive ? "is-active" : "is-inactive"}`}
                    >
                      <i />
                      {item.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td data-label="Joined" className="table-muted">
                    {formatDate(item.createdAt)}
                  </td>
                  <td data-label="">
                    <button
                      className="button button-quiet button-sm"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedId(item._id);
                      }}
                    >
                      View account <ArrowRight size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !error ? (
        <EmptyState
          icon={Users}
          title="No members found"
          body="Try changing your search or filters."
        />
      ) : null}
      <Pagination page={page} pages={pages} total={total} onChange={setPage} />
    </section>
  );
}

function MemberDetail({
  id,
  onBack,
  onChanged,
  notify,
}: {
  id: string;
  onBack: () => void;
  onChanged: () => void;
  notify: (message: string, tone?: Notice["tone"]) => void;
}) {
  const confirm = useConfirm();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [activity, setActivity] = useState<{
    activeListings: number;
    transactions: Record<string, number>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [retention, setRetention] = useState<"anonymize" | "delete">("anonymize");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [capacity, setCapacity] = useState<LandCapacity | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .user(id)
      .then((result) => {
        if (active) {
          setUser(result.user);
          setActivity(result.activity);
          setCapacity(result.landCapacity ?? null);
        }
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Unable to load this account.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, reload]);

  const changeStatus = async () => {
    if (!user) return;
    const action = user.isActive ? "deactivate" : "reactivate";
    const detail = user.isActive
      ? "Active listings will be cancelled and open deals will be cancelled."
      : "This member will be able to sign in again.";
    const ok = await confirm({
      title: `${action === "deactivate" ? "Deactivate" : "Reactivate"} ${user.name}?`,
      body: detail,
      confirmLabel: action === "deactivate" ? "Deactivate member" : "Reactivate member",
      tone: action === "deactivate" ? "danger" : "primary",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const result = await adminApi.setUserStatus(id, !user.isActive);
      setUser(result.user);
      const cleanup = result.cleanup
        ? ` ${result.cleanup.listingsCancelled} active ${result.cleanup.listingsCancelled === 1 ? "listing" : "listings"} and ${result.cleanup.openDealsCancelled} open ${result.cleanup.openDealsCancelled === 1 ? "deal" : "deals"} cancelled.`
        : "";
      notify(`${result.message}.${cleanup}`);
      if (!result.user.isActive) onChanged();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not update this account.", "error");
    } finally {
      setBusy(false);
    }
  };

  const erase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || confirmEmail !== user.email) return;
    const transactionText =
      retention === "anonymize"
        ? "Transaction history will be anonymized and kept in the price index."
        : "The member's transaction history will also be deleted.";
    const ok = await confirm({
      title: `Permanently erase ${user.name}?`,
      body: [transactionText, "This cannot be undone."],
      confirmLabel: "Erase account permanently",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      const result = await adminApi.eraseUser(id, confirmEmail, retention);
      notify(result.message);
      onChanged();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not erase this account.";
      setError(message);
      notify(message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading)
    return (
      <div className="panel detail-loading">
        <span className="spinner" /> Loading member account…
      </div>
    );
  if (error && !user)
    return <ErrorPanel message={error} onRetry={() => setReload((value) => value + 1)} />;
  if (!user || !activity) return null;

  const transactionCount = Object.values(activity.transactions).reduce(
    (sum, count) => sum + count,
    0
  );

  return (
    <div className="stack-md">
      <button className="back-link" onClick={onBack}>
        <ArrowLeft size={16} /> Back to members
      </button>
      <section className="panel member-detail-panel">
        <div className="detail-profile">
          <span className="detail-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <div>
            <span className="eyebrow">MEMBER ACCOUNT</span>
            <h2>{user.name}</h2>
            <p>{user.email}</p>
          </div>
          {user.role !== "admin" ? <StatusBadge status={user.verificationStatus} /> : null}
        </div>
        <div className="detail-facts">
          <Fact label="Role" value={capitalize(user.role)} />
          <Fact label="Account status" value={user.isActive ? "Active" : "Inactive"} />
          <Fact label="Email verified" value={user.isEmailVerified ? "Yes" : "No"} />
          <Fact label="Joined FairBloom" value={formatDate(user.createdAt)} />
          {user.phone ? <Fact label="Phone" value={user.phone} /> : null}
          {user.farmLocation || user.businessLocation ? (
            <Fact label="Location" value={user.farmLocation || user.businessLocation || "—"} />
          ) : null}
          {user.buyerCategory ? <Fact label="Buyer category" value={user.buyerCategory} /> : null}
        </div>
        {user.verificationNote ? (
          <InlineAlert tone="danger" title="Rejection reason" className="detail-note">
            {user.verificationNote}
          </InlineAlert>
        ) : null}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">ACTIVITY SNAPSHOT</span>
            <h3>Member activity</h3>
          </div>
        </div>
        <div className="activity-grid">
          <Fact label="Active listings" value={activity.activeListings} />
          <Fact label="Transactions" value={transactionCount} />
          {Object.entries(activity.transactions).map(([key, value]) => (
            <Fact key={key} label={`${capitalize(key)} transactions`} value={value} />
          ))}
        </div>
      </section>
      {user.role === "farmer" ? (
        <FarmAreaPanel
          user={user}
          capacity={capacity}
          notify={notify}
          onSaved={(updated, nextCapacity) => {
            setUser(updated);
            setCapacity(nextCapacity);
          }}
        />
      ) : null}
      {user.role !== "admin" ? (
        <>
          <section className="panel action-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">ACCOUNT ACCESS</span>
                <h3>{user.isActive ? "Deactivate account" : "Reactivate account"}</h3>
              </div>
              <span className={`account-state ${user.isActive ? "is-active" : "is-inactive"}`}>
                <i />
                {user.isActive ? "Active" : "Inactive"}
              </span>
            </div>
            <p className="muted">
              {user.isActive
                ? "Deactivation cancels this member’s active listings and open deals, and blocks future sign-in."
                : "Reactivation restores this member’s ability to sign in."}
            </p>
            <button
              className={`button ${user.isActive ? "button-secondary" : "button-primary"}`}
              disabled={busy}
              onClick={() => void changeStatus()}
            >
              {user.isActive ? (
                <>
                  <Ban size={16} /> Deactivate member
                </>
              ) : (
                <>
                  <Check size={16} /> Reactivate member
                </>
              )}
            </button>
          </section>
          <section className="panel erase-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow eyebrow-danger">IRREVERSIBLE ACTION</span>
                <h3>Permanently erase account</h3>
              </div>
            </div>
            <p className="muted">
              This permanently removes the participant’s personal data. Choose what happens to their
              transactions, then confirm the account email.
            </p>
            <form className="erase-form" onSubmit={(event) => void erase(event)}>
              <label className="field">
                <span>Transaction handling</span>
                <select
                  value={retention}
                  onChange={(event) => setRetention(event.target.value as typeof retention)}
                >
                  <option value="anonymize">Anonymize and keep in price index</option>
                  <option value="delete">Delete transactions</option>
                </select>
              </label>
              <label className="field">
                <span>
                  <span>
                    Type <strong>{user.email}</strong> to confirm
                  </span>
                </span>
                <input
                  type="email"
                  autoComplete="off"
                  value={confirmEmail}
                  onChange={(event) => setConfirmEmail(event.target.value)}
                  placeholder="Member email address"
                />
              </label>
              {error ? (
                <InlineAlert tone="danger" title="Couldn't erase this account">
                  {error}
                </InlineAlert>
              ) : null}
              <button
                className="button button-danger"
                disabled={busy || confirmEmail !== user.email}
              >
                <ShieldX size={16} />
                {busy ? "Erasing…" : "Erase account permanently"}
              </button>
            </form>
          </section>
        </>
      ) : (
        <InlineAlert tone="info" title="Protected account">
          Administrator accounts can&apos;t be deactivated or erased here.
        </InlineAlert>
      )}
    </div>
  );
}
