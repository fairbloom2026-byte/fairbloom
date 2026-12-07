// Plain-language explanations for why a sale is in the review queue.
//
// Source of truth: backend/utils/priceValidation.js (the checks) and
// backend/utils/transactionService.js (REASON_TEXT, what is saved on the sale).
// A sale stores only `flagReason` (comma-separated codes) and `deviationPercent`.
// The median and the allowed band are not saved, so they are never shown or guessed here.
import { formatCurrency, formatDate, formatNumber, type Transaction } from "./api";

export type ReasonTone = "price" | "pattern" | "data" | "proof";

export interface ReviewReason {
  code: string;
  tone: ReasonTone;
  title: string;
  detail: string;
}

/** Price-check reasons, worded from the backend's REASON_TEXT. */
function priceReason(code: string, t: Transaction): ReviewReason {
  switch (code) {
    case "outside_band":
      return {
        code,
        tone: "price",
        title: "Price is outside the normal range",
        detail:
          t.deviationPercent !== null
            ? `${formatCurrency(t.price)} per dozen is ${formatNumber(t.deviationPercent)}% away from the typical recent price of approved ${t.flowerVariety} sales. That is more than the price check allows for this variety right now.`
            : `${formatCurrency(t.price)} per dozen is outside the normal range of recent approved ${t.flowerVariety} sales.`,
      };
    case "repeated_pair":
      return {
        code,
        tone: "pattern",
        title: "Same two traders, again and again",
        detail: `This farmer and buyer have already traded ${t.flowerVariety} several times in a short period. Repeated deals between the same two accounts can be used to push the market price up or down, so the sale is held for a check.`,
      };
    case "insufficient_data":
      return {
        code,
        tone: "data",
        title: "Not enough sales to judge the price",
        detail: `There are too few approved ${t.flowerVariety} sales in the last 30 days to tell whether ${formatCurrency(t.price)} per dozen is normal, so an administrator decides instead.`,
      };
    default:
      return {
        code,
        tone: "price",
        title: "Flagged by the price check",
        detail: `The price check reported "${code}".`,
      };
  }
}

/** Every reason a sale needs attention, price check first, then proof of sale. */
export function reviewReasons(t: Transaction): ReviewReason[] {
  const reasons: ReviewReason[] = [];
  const codes = (t.flagReason ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  if (codes.length) {
    codes.forEach((code) => reasons.push(priceReason(code, t)));
  } else if (t.flaggedForReview) {
    // Recorded before reason codes were saved: the older check compared against the VWAP.
    reasons.push(
      t.deviationPercent !== null
        ? {
            code: "legacy_vwap",
            tone: "price",
            title: "Price was far from the market average",
            detail: `${formatCurrency(t.price)} per dozen was ${formatNumber(t.deviationPercent)}% away from the 30-day average price (VWAP) of ${t.flowerVariety} when it was recorded, which was over the allowed limit at the time.`,
          }
        : {
            code: "legacy_unknown",
            tone: "price",
            title: "Flagged by an earlier price check",
            detail:
              "This sale was flagged before FairBloom saved the reason, so the exact cause isn't available.",
          }
    );
  }

  switch (t.proofStatus) {
    case "awaiting":
      reasons.push({
        code: "proof_awaiting",
        tone: "proof",
        title: t.proofOverdue ? "Proof of sale is overdue" : "Waiting for proof of sale",
        detail: `Neither trader has uploaded a payment screenshot, receipt or delivery slip yet${
          t.proofDueAt ? ` (due ${formatDate(t.proofDueAt)})` : ""
        }. It can't be approved until proof arrives.`,
      });
      break;
    case "submitted":
      reasons.push({
        code: "proof_submitted",
        tone: "proof",
        title: "Proof of sale to check",
        detail: `${t.proofs?.length ?? 0} proof ${t.proofs?.length === 1 ? "file was" : "files were"} uploaded. Check that it matches the sale before approving.`,
      });
      break;
    case "rejected":
      reasons.push({
        code: "proof_rejected",
        tone: "proof",
        title: t.proofOverdue ? "New proof is overdue" : "Waiting for new proof",
        detail: `You asked for new proof${t.proofNote ? `: "${t.proofNote.replace(/[.\s]+$/, "")}"` : ""}${
          t.proofDueAt ? `. Due ${formatDate(t.proofDueAt)}` : ""
        }.`,
      });
      break;
    default:
      break;
  }
  return reasons;
}

/** Short label for a table cell: the first price reason, plus how many more. */
export function flagSummary(t: Transaction): string | null {
  const price = reviewReasons(t).filter((r) => r.tone !== "proof");
  if (!price.length) return null;
  return price.length > 1 ? `${price[0].title} +${price.length - 1} more` : price[0].title;
}

export const PROOF_TYPE_LABEL: Record<string, string> = {
  payment: "Payment screenshot",
  receipt: "Official receipt",
  delivery: "Delivery slip",
  other: "Other proof",
};

export const PROOF_STATUS_LABEL: Record<string, string> = {
  not_required: "Not required",
  awaiting: "Waiting for proof",
  submitted: "Proof to check",
  rejected: "New proof requested",
  verified: "Proof verified",
};

/** Approve is refused by the backend (PROOF_MISSING) until proof is uploaded. */
export const canApprove = (t: Transaction) =>
  !["awaiting", "rejected"].includes(t.proofStatus ?? "");
