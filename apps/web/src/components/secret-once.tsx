import { useState } from 'react';
import { Button } from '@/components/ui/button';

/** A secret the server sends one time only. */
export function SecretOnce({
  title,
  value,
  filename,
  onDone,
}: {
  title: string;
  value: string;
  /** Adds a Download button. */
  filename?: string;
  onDone: () => void;
}) {
  const [status, setStatus] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copied.');
    } catch {
      setStatus('Could not copy. Select the text and copy it.');
    }
  }

  return (
    <section className="grid gap-2 rounded-md border-2 p-3">
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm">Copy it now. It will not be shown again.</p>
      <pre className="rounded-md bg-muted p-2 text-sm break-all whitespace-pre-wrap">
        {value}
      </pre>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          Copy
        </Button>
        {filename && (
          <Button variant="outline" size="sm" asChild>
            <a
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(value)}`}
              download={filename}
            >
              Download
            </a>
          </Button>
        )}
        <Button size="sm" onClick={onDone}>
          Done
        </Button>
        <output className="text-sm">{status}</output>
      </div>
    </section>
  );
}
