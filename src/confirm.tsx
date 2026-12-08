import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import BsModal from "react-bootstrap/Modal";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { ConfirmContext, type ConfirmOptions } from "./confirm-context";

/** One confirmation dialog for the whole workspace; useConfirm() opens it and resolves true/false. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);
  const titleId = useId();
  const bodyId = useId();

  const confirm = useCallback((next: ConfirmOptions) => {
    resolver.current?.(false); // a new question cancels any unanswered one
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const answer = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOptions(null);
  };

  const paragraphs = options ? (Array.isArray(options.body) ? options.body : [options.body]) : [];
  const danger = options?.tone === "danger";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <BsModal
        show={!!options}
        onHide={() => answer(false)}
        centered
        dialogClassName={`fb-modal fb-confirm ${danger ? "fb-confirm-danger" : "fb-confirm-primary"}`}
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        // An alert dialog: the admin has to answer before going on.
        role="alertdialog"
      >
        <BsModal.Body>
          <span className="fb-confirm-badge" aria-hidden="true">
            {danger ? <AlertTriangle size={26} /> : <HelpCircle size={26} />}
          </span>
          <h2 className="fb-confirm-title" id={titleId}>
            {options?.title}
          </h2>
          <div id={bodyId}>
            {paragraphs.map((text) => (
              <p key={text} className="fb-confirm-text">
                {text}
              </p>
            ))}
          </div>
        </BsModal.Body>
        <BsModal.Footer>
          <button type="button" className="button button-quiet" onClick={() => answer(false)}>
            {options?.cancelLabel ?? "Cancel"}
          </button>
          <button
            type="button"
            // Focus the safe choice for destructive actions, the action itself otherwise.
            autoFocus={!danger}
            className={`button ${danger ? "button-danger" : "button-primary"}`}
            onClick={() => answer(true)}
          >
            {options?.confirmLabel}
          </button>
        </BsModal.Footer>
      </BsModal>
    </ConfirmContext.Provider>
  );
}
