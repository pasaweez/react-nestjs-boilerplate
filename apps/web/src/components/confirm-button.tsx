import { useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Trans, useLingui } from '@lingui/react/macro';

/** A button that asks first, in a native modal dialog. An error stays in the dialog. */
export function ConfirmButton({
  label,
  name,
  message,
  onConfirm,
  children,
}: {
  label: string;
  /** What the row is about, for screen readers. */
  name?: string;
  message: string;
  onConfirm: (data: FormData) => Promise<unknown>;
  /** Extra inputs of the dialog. */
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { t } = useLingui();
  const id = useId();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm(data: FormData) {
    setBusy(true);
    setError('');
    try {
      await onConfirm(data);
      dialog.current?.close();
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={name && t`${label} ${name}`}
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        // Also after Escape: no typed password stays in the page.
        onClose={(event) => {
          event.currentTarget.querySelector('form')?.reset();
          setError('');
        }}
        className="m-auto w-full max-w-sm rounded-md border bg-background p-4 text-foreground backdrop:bg-black/50"
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void confirm(new FormData(event.currentTarget));
          }}
        >
          <p id={id} className="text-sm break-words">
            {message}
          </p>
          {children}
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              autoFocus
              onClick={() => dialog.current?.close()}
            >
              <Trans>Cancel</Trans>
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              {label}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
