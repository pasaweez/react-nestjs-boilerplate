import { attachmentTypeSchema, MAX_ATTACHMENT_BYTES } from '@repo/schemas';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/mutator.ts';
import {
  getDownloadAttachmentUrl,
  useCreateAttachment,
  useDeleteAttachment,
  useListAttachments,
} from '../../api/gen/api.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { API_URL, BASE_PATH } from '../../config.ts';
import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';

// By status, not by the text of api: a 413 can come from the gateway, with an HTML body.
const ERRORS: Partial<Record<number, MessageDescriptor>> = {
  404: msg`This task no longer exists. It was deleted elsewhere.`,
  409: msg`You have 20 files. Delete one first.`,
  413: msg`The file is larger than 5 MB.`,
  415: msg`Only PNG, JPEG and PDF files are allowed.`,
};

/** The files of one task. Closed at first, and the list loads when it opens. */
export function Attachments({
  taskId,
  title,
}: {
  taskId: string;
  title: string;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const list = useListAttachments(taskId, { query: { enabled: open } });
  const upload = useCreateAttachment();
  const remove = useDeleteAttachment();
  const [error, setError] = useState('');

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (upload.isPending) return;
    const form = event.currentTarget;
    const file = new FormData(form).get('file') as File;
    setError('');
    // A large file on a slow line can lose the 413 of the gateway.
    if (file.size > MAX_ATTACHMENT_BYTES) return setError(t(ERRORS[413]!));
    try {
      await upload.mutateAsync({ id: taskId, data: { file } });
      form.reset();
      await list.refetch();
    } catch (failure) {
      const known = failure instanceof ApiError && ERRORS[failure.status];
      setError(known ? t(known) : (failure as Error).message);
    }
  }

  return (
    <details
      className="basis-full text-sm"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary aria-label={t`Attachments of ${title}`}>
        <Trans>Attachments</Trans>
      </summary>
      <div className="grid gap-2 py-2">
        {open && <QueryState query={list} empty={t`No files yet.`} />}
        <ul aria-label={t`Files of ${title}`} className="grid gap-2">
          {list.data?.map(({ id, name }) => (
            <li key={id} className="flex items-center gap-2">
              <a
                className="min-w-0 flex-1 underline wrap-anywhere"
                href={`${API_URL}${BASE_PATH}${getDownloadAttachmentUrl(id)}`}
                download
              >
                {name}
              </a>
              <ConfirmButton
                label={t`Delete`}
                name={name}
                message={t`Delete ${name}? This cannot be undone.`}
                onConfirm={async () => {
                  try {
                    await remove.mutateAsync({ id });
                  } catch (failure) {
                    // Already gone: the same result.
                    if (!(
                      failure instanceof ApiError && failure.status === 404
                    ))
                      throw failure;
                  }
                  await list.refetch();
                }}
              />
            </li>
          ))}
        </ul>
        <form
          aria-label={t`Add a file to ${title}`}
          aria-busy={upload.isPending}
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => void add(event)}
        >
          <Input
            type="file"
            name="file"
            required
            aria-label={t`File, PNG, JPEG or PDF, at most 5 MB`}
            accept={attachmentTypeSchema.options.join()}
            className="min-w-0 flex-1 basis-48"
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={upload.isPending}
          >
            {upload.isPending ? (
              <Trans>Uploading...</Trans>
            ) : (
              <Trans>Add file</Trans>
            )}
          </Button>
        </form>
        <p role="alert" className="text-destructive empty:sr-only">
          {error}
        </p>
      </div>
    </details>
  );
}
