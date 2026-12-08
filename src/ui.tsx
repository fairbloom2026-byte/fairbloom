import { useId, type ReactNode } from "react";
import Alert from "react-bootstrap/Alert";
import BsModal from "react-bootstrap/Modal";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  Flower2,
  Info,
  RefreshCw,
  ShieldX,
} from "lucide-react";
import {
  capitalize,
  dealParties,
  formatArea,
  formatCurrency,
  formatDate,
  formatNumber,
  MAX_FARM_AREA_SQM,
  submitterName,
  type Transaction,
  type TransactionStatus,
  type VerificationStatus,
} from "./api";

// Shared building blocks used by every admin page.

export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="fact">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function MiniTransaction({ transaction }: { transaction: Transaction }) {
  return (
    <div className="mini-transaction">
      <span className="mini-flower-icon">
        <Flower2 size={17} />
      </span>
      <span className="mini-transaction-copy">
        <strong>{transaction.flowerVariety}</strong>
        <small>
          {dealParties(transaction) ?? submitterName(transaction)} ·{" "}
          {formatDate(transaction.createdAt)}
        </small>
      </span>
      <strong className="mini-price">{formatCurrency(transaction.price)}</strong>
    </div>
  );
}

export function StatusBadge({ status }: { status: TransactionStatus | VerificationStatus }) {
  const label = status === "pending" ? "Pending" : capitalize(status);
  return (
    <span className={`status-badge status-${status}`}>
      <i />
      {label}
    </span>
  );
}

export function Pagination({
  page,
  pages,
  total,
  onChange,
  pageSize = 20,
}: {
  page: number;
  pages: number;
  total: number;
  pageSize?: number;
  onChange: (page: number) => void;
}) {
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <div className="pagination">
      <span>
        Showing{" "}
        <strong>
          {first}–{last}
        </strong>{" "}
        of <strong>{total.toLocaleString()}</strong>
      </span>
      <div>
        <button
          className="icon-button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ArrowLeft size={16} />
        </button>
        <span>
          Page {page} of {Math.max(pages, 1)}
        </span>
        <button
          className="icon-button"
          aria-label="Next page"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
}: {
  icon: typeof Check;
  title: string;
  body: string;
}) {
  return (
    <div className="empty-state">
      <span>
        <Icon size={23} />
      </span>
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}

export type AlertTone = "danger" | "warning" | "success" | "info";
export const ALERT_ICON: Record<AlertTone, typeof Check> = {
  danger: ShieldX,
  warning: AlertTriangle,
  success: CircleCheck,
  info: Info,
};

/**
 * Inline message (Bootstrap alert in the FairBloom palette): accent bar, icon badge, an optional
 * bold heading, then the message. Errors are announced right away; other tones politely.
 */
export function InlineAlert({
  tone,
  title,
  children,
  action,
  className = "",
}: {
  tone: AlertTone;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const Icon = ALERT_ICON[tone];
  return (
    <Alert
      variant={tone}
      className={`fb-alert ${title ? "" : "fb-alert-plain"} ${className}`.trim()}
      role={tone === "danger" ? "alert" : "status"}
    >
      <span className="fb-alert-badge" aria-hidden="true">
        <Icon size={17} />
      </span>
      <div className="fb-alert-body">
        {title ? <strong className="fb-alert-title">{title}</strong> : null}
        <div className="fb-alert-text">{children}</div>
      </div>
      {action ? <div className="fb-alert-action">{action}</div> : null}
    </Alert>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <InlineAlert
      tone="danger"
      title="Something went wrong"
      action={
        <button className="button button-quiet button-sm" onClick={onRetry}>
          <RefreshCw size={14} /> Try again
        </button>
      }
    >
      {message}
    </InlineAlert>
  );
}

export function LoadingRows({ count }: { count: number }) {
  return (
    <div className="loading-rows" aria-label="Loading">
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-row" key={index}>
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

export function LoadingCard() {
  return (
    <div className="panel loading-card">
      <div className="skeleton-image" />
      <LoadingRows count={2} />
    </div>
  );
}

export function Modal({
  title,
  children,
  onClose,
  className = "",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
}) {
  const titleId = useId();
  const wide = className.includes("document-preview-modal");
  return (
    // Bootstrap modal: traps focus, closes on Escape or a backdrop click, returns focus on close.
    <BsModal
      show
      onHide={onClose}
      centered
      size={wide ? "lg" : undefined}
      dialogClassName={`fb-modal ${className}`.trim()}
      aria-labelledby={titleId}
      // Start in the first field so the admin can type straight away.
      onEntered={(node: HTMLElement) =>
        node.querySelector<HTMLElement>(".modal-body textarea, .modal-body input")?.focus()
      }
    >
      <BsModal.Header closeButton closeLabel="Close">
        <BsModal.Title as="h2" id={titleId}>
          {title}
        </BsModal.Title>
      </BsModal.Header>
      <BsModal.Body>{children}</BsModal.Body>
    </BsModal>
  );
}

/** Farm size in m², with the hectare equivalent shown as the admin types. */
export function FarmAreaField({
  value,
  onChange,
  label = "Farm size on the Farmer ID",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const sqm = Number(value);
  const valid = sqm > 0 && sqm <= MAX_FARM_AREA_SQM;
  return (
    <label className="field">
      <span>
        {label} <small>Square metres · 1 hectare = 10,000 m²</small>
      </span>
      <div className="input-suffix">
        <input
          type="number"
          inputMode="decimal"
          min={1}
          max={MAX_FARM_AREA_SQM}
          step="any"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="e.g. 2500"
          required
        />
        <span aria-hidden="true">m²</span>
      </div>
      <small className={value && !valid ? "field-error" : "field-hint"}>
        {!value
          ? "Enter the land size exactly as shown on the ID."
          : valid
            ? `= ${formatArea(sqm)}`
            : `Enter a size above 0 and up to ${formatNumber(MAX_FARM_AREA_SQM)} m² (100 ha).`}
      </small>
    </label>
  );
}
