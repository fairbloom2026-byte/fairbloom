import { createContext, useContext } from "react";

export interface ConfirmOptions {
  title: string;
  /** One or more short paragraphs. */
  body: string | string[];
  confirmLabel: string;
  cancelLabel?: string;
  /** "danger" for actions that remove or block something. */
  tone?: "primary" | "danger";
}

export const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(
  null
);

/** Asks for confirmation in a themed Bootstrap dialog (replaces window.confirm). */
export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside ConfirmProvider");
  return confirm;
}
