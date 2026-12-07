import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BarChart3,
  Check,
  Clock3,
  FileImage,
  Flower2,
  ImageOff,
  RefreshCw,
  RotateCcw,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  adminApi,
  dealParties,
  formatCurrency,
  formatDate,
  formatNumber,
  submitterName,
  type Transaction,
  type TransactionProof,
} from "./api";
import {
  canApprove,
  PROOF_STATUS_LABEL,
  PROOF_TYPE_LABEL,
  reviewReasons,
  type ReasonTone,
} from "./flags";
import { EmptyState, ErrorPanel, LoadingRows, Modal } from "./ui";

type Notify = (message: string, tone?: "success" | "error") => void;
type Decision = "approve" | "reject" | "request_new_proof";
type Filter = "all" | "submitted" | "waiting" | "flagged";

const FILTERS: { value: Filter; label: string; match: (t: Transaction) => boolean }[] = [
  { value: "all", label: "All", match: () => true },
  { value: "submitted", label: "Proof to check", match: (t) => t.proofStatus === "submitted" },
  {
    value: "waiting",
    label: "Waiting for proof",
    match: (t) => t.proofStatus === "awaiting" || t.proofStatus === "rejected",
  },
  { value: "flagged", label: "Price flagged", match: (t) => t.flaggedForReview },
];

const REASON_ICON: Record<ReasonTone, LucideIcon> = {
  price: AlertTriangle,
  pattern: Users,
  data: BarChart3,
  proof: FileImage,
};

const partiesLabel = (t: Transaction) => dealParties(t) ?? submitterName(t);

/** Pending sales: flagged by the price check, waiting for proof of sale, or both. */
export function ReviewPage({ notify }: { notify: Notify }) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [deciding, setDeciding] = useState<{ item: Transaction; decision: Decision } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .pendingTransactions()
      .then(({ transactions }) => {
        if (active) setItems(transactions);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load sales.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.value, items.filter(f.match).length])),
    [items]
  );
  const shown = items.filter(FILTERS.find((f) => f.value === filter)!.match);

  const onDecided = (updated: Transaction, decision: Decision) => {
    setDeciding(null);
    if (decision === "request_new_proof") {
      // Still pending: keep it in the queue with its new proof status.
      setItems((current) =>
        current.map((t) =>
          // The response isn't populated, so keep the uploader names; the new deadline isn't overdue.
          t._id === updated._id ? { ...t, ...updated, proofs: t.proofs, proofOverdue: false } : t
        )
      );
      notify("Asked the traders for new proof.");
    } else {
      setItems((current) => current.filter((t) => t._id !== updated._id));
      notify(
        decision === "approve"
          ? "Sale approved. It now counts in the price index."
          : "Sale rejected."
      );
    }
  };

  return (
    <div className="stack-md">
      <div className="queue-summary">
        <span className="queue-icon">
          <Clock3 size={19} />
        </span>
        <span>
          <strong>
            {loading ? "Loading" : items.length} {items.length === 1 ? "sale" : "sales"} waiting
          </strong>
          <small>A sale counts in the FairBloom price index only after you approve it here.</small>
        </span>
        <button
          className="icon-button"
          aria-label="Refresh sales"
          onClick={() => setReload((value) => value + 1)}
        >
          <RefreshCw size={17} className={loading ? "spin-icon" : ""} />
        </button>
      </div>

      <div className="filter-tabs" role="tablist" aria-label="Filter sales">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            role="tab"
            aria-selected={filter === f.value}
            className={filter === f.value ? "filter-tab active" : "filter-tab"}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
            {!loading ? <span className="tab-count">{counts[f.value]}</span> : null}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReload((value) => value + 1)} />
      ) : null}

      {loading ? (
        <section className="panel">
          <LoadingRows count={4} />
        </section>
      ) : shown.length ? (
        <div className="review-list">
          {shown.map((item) => (
            <ReviewCard
              key={item._id}
              item={item}
              onDecide={(decision) => setDeciding({ item, decision })}
            />
          ))}
        </div>
      ) : !error ? (
        <section className="panel">
          <EmptyState
            icon={Check}
            title={filter === "all" ? "Nothing waiting" : "Nothing in this view"}
            body={
              filter === "all"
                ? "Every sale has been reviewed."
                : "No waiting sales match this filter."
            }
          />
        </section>
      ) : null}

      {deciding ? (
        <DecisionModal
          item={deciding.item}
          decision={deciding.decision}
          onClose={() => setDeciding(null)}
          onDone={onDecided}
          notify={notify}
        />
      ) : null}
    </div>
  );
}

function ReviewCard({
  item,
  onDecide,
}: {
  item: Transaction;
  onDecide: (decision: Decision) => void;
}) {
  const reasons = reviewReasons(item);
  const approvable = canApprove(item);
  const total = item.price * item.volume;

  return (
    <article className="panel review-card" aria-label={`${item.flowerVariety} sale`}>
      <header className="review-card-head">
        <span className="mini-flower-icon">
          <Flower2 size={17} />
        </span>
        <div className="review-card-title">
          <h3>
            {item.flowerVariety}
            {item.location ? <small> · {item.location}</small> : null}
          </h3>
          <span className="table-sub">
            {partiesLabel(item)} · {item.source === "manual" ? "Manual report" : "Accepted deal"} ·{" "}
            {formatDate(item.createdAt)}
          </span>
        </div>
        <div className="review-chips">
          {item.flaggedForReview ? <span className="chip chip-warning">Price flagged</span> : null}
          {item.proofStatus && item.proofStatus !== "not_required" ? (
            <span className={`chip chip-proof-${item.proofStatus}`}>
              {PROOF_STATUS_LABEL[item.proofStatus]}
            </span>
          ) : null}
          {item.proofOverdue ? <span className="chip chip-danger">Overdue</span> : null}
        </div>
      </header>

      <dl className="sale-figures">
        <div>
          <dt>Price per dozen</dt>
          <dd>{formatCurrency(item.price)}</dd>
        </div>
        <div>
          <dt>Volume</dt>
          <dd>{formatNumber(item.volume)} dozen</dd>
        </div>
        <div>
          <dt>Sale value</dt>
          <dd>{formatCurrency(total)}</dd>
        </div>
      </dl>

      <section className="reason-block" aria-label="Why this sale needs review">
        <h4>Why it&apos;s here</h4>
        {reasons.length ? (
          <ul className="reason-list">
            {reasons.map((reason) => {
              const Icon = REASON_ICON[reason.tone];
              return (
                <li key={reason.code} className={`reason reason-${reason.tone}`}>
                  <Icon size={17} aria-hidden="true" />
                  <span>
                    <strong>{reason.title}</strong>
                    <span>{reason.detail}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted">
            The price check passed and no proof is required. It is waiting for a final decision.
          </p>
        )}
      </section>

      {item.proofs?.length ? <ProofGallery proofs={item.proofs} /> : null}

      <footer className="review-actions">
        {!approvable ? (
          <span className="review-hint">
            <Clock3 size={15} /> Approve becomes available once proof is uploaded.
          </span>
        ) : null}
        <div className="table-actions">
          <button
            className="button button-danger-soft button-sm"
            onClick={() => onDecide("reject")}
          >
            <X size={15} /> Reject
          </button>
          {item.proofStatus === "submitted" ? (
            <button
              className="button button-quiet button-sm"
              onClick={() => onDecide("request_new_proof")}
            >
              <RotateCcw size={15} /> Ask for new proof
            </button>
          ) : null}
          <button
            className="button button-primary button-sm"
            disabled={!approvable}
            onClick={() => onDecide("approve")}
          >
            <Check size={15} /> Approve
          </button>
        </div>
      </footer>
    </article>
  );
}

/** Thumbnails of uploaded proof. Files are protected, so each is fetched with the admin token. */
function ProofGallery({ proofs }: { proofs: TransactionProof[] }) {
  const [open, setOpen] = useState<{ proof: TransactionProof; url: string } | null>(null);
  return (
    <section className="proof-block" aria-label="Proof of sale">
      <h4>Proof of sale</h4>
      <div className="proof-grid">
        {proofs.map((proof) => (
          <ProofTile key={proof._id} proof={proof} onOpen={(url) => setOpen({ proof, url })} />
        ))}
      </div>
      {open ? (
        <Modal
          title={PROOF_TYPE_LABEL[open.proof.type] ?? "Proof"}
          className="document-preview-modal"
          onClose={() => setOpen(null)}
        >
          <div className="document-preview-image">
            <img src={open.url} alt={PROOF_TYPE_LABEL[open.proof.type] ?? "Proof of sale"} />
          </div>
          <ProofMeta proof={open.proof} />
        </Modal>
      ) : null}
    </section>
  );
}

function ProofTile({ proof, onOpen }: { proof: TransactionProof; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    adminApi
      .fileUrl(proof.file)
      .then((value) => {
        objectUrl = value;
        if (active) setUrl(value);
        else URL.revokeObjectURL(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [proof.file]);

  return (
    <figure className="proof-tile">
      {url ? (
        <button
          type="button"
          className="proof-thumb"
          aria-label={`Open ${PROOF_TYPE_LABEL[proof.type] ?? "proof"}`}
          onClick={() => onOpen(url)}
        >
          <img src={url} alt="" />
        </button>
      ) : (
        <div className="proof-thumb proof-thumb-empty">
          {failed ? <ImageOff size={20} /> : <span className="spinner" />}
          <small>{failed ? "Couldn't load" : "Loading"}</small>
        </div>
      )}
      <figcaption>
        <ProofMeta proof={proof} />
      </figcaption>
    </figure>
  );
}

function ProofMeta({ proof }: { proof: TransactionProof }) {
  const uploader =
    proof.uploadedBy && typeof proof.uploadedBy === "object" ? proof.uploadedBy : null;
  return (
    <div className="proof-meta">
      <strong>{PROOF_TYPE_LABEL[proof.type] ?? "Proof"}</strong>
      {proof.referenceNumber ? <span>Ref. no. {proof.referenceNumber}</span> : null}
      {proof.note ? <span className="proof-note">“{proof.note}”</span> : null}
      <small>
        {uploader ? `${uploader.name} (${uploader.role}) · ` : ""}
        {formatDate(proof.uploadedAt)}
      </small>
    </div>
  );
}

const DECISION_COPY: Record<
  Decision,
  { title: string; button: string; reasonLabel: string; required: boolean; help: string }
> = {
  approve: {
    title: "Approve this sale",
    button: "Approve sale",
    reasonLabel: "",
    required: false,
    help: "The sale will count toward the FairBloom price index, and both traders are notified.",
  },
  reject: {
    title: "Reject this sale",
    button: "Reject sale",
    reasonLabel: "Reason (optional, shown to both traders)",
    required: false,
    help: "The sale won't count toward the price index. Both traders are notified.",
  },
  request_new_proof: {
    title: "Ask for new proof",
    button: "Send request",
    reasonLabel: "What's wrong with the proof? (required, shown to both traders)",
    required: true,
    help: "The traders get a new deadline to upload better proof. The sale stays in this queue.",
  },
};

function DecisionModal({
  item,
  decision,
  onClose,
  onDone,
  notify,
}: {
  item: Transaction;
  decision: Decision;
  onClose: () => void;
  onDone: (updated: Transaction, decision: Decision) => void;
  notify: Notify;
}) {
  const copy = DECISION_COPY[decision];
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reasons = reviewReasons(item).filter((r) => r.tone !== "proof");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (copy.required && !reason.trim()) return;
    setBusy(true);
    setError("");
    try {
      const { transaction } = await adminApi.reviewTransaction(
        item._id,
        decision,
        reason.trim() || undefined
      );
      onDone(transaction, decision);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not save this decision.";
      setError(message);
      notify(message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={copy.title} onClose={onClose}>
      <form className="stack-md" onSubmit={(event) => void submit(event)}>
        <p className="decision-sale">
          <strong>
            {formatNumber(item.volume)} dozen {item.flowerVariety} at {formatCurrency(item.price)}
          </strong>
          <span>{partiesLabel(item)}</span>
        </p>
        {decision === "approve" && reasons.length ? (
          <div className="info-banner info-banner-warning">
            <AlertTriangle size={18} />
            <span>
              You are approving a sale the price check flagged:{" "}
              {reasons.map((r) => r.title.toLowerCase()).join("; ")}.
            </span>
          </div>
        ) : null}
        <p className="muted">{copy.help}</p>
        {copy.reasonLabel ? (
          <label className="field">
            <span>
              {copy.reasonLabel} <small>Up to 300 characters</small>
            </span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              rows={3}
              required={copy.required}
              placeholder={
                decision === "request_new_proof"
                  ? "e.g. The screenshot is blurry and the amount can't be read."
                  : "e.g. The price doesn't match what the traders agreed."
              }
            />
          </label>
        ) : null}
        {error ? (
          <div className="form-error" role="alert">
            {error}
          </div>
        ) : null}
        <div className="modal-actions">
          <button type="button" className="button button-quiet" onClick={onClose}>
            Cancel
          </button>
          <button
            className={`button ${decision === "approve" ? "button-primary" : decision === "reject" ? "button-danger" : "button-secondary"}`}
            disabled={busy || (copy.required && !reason.trim())}
          >
            {busy ? "Saving…" : copy.button}
          </button>
        </div>
      </form>
    </Modal>
  );
}
