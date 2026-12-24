/** A state as a word, so it does not depend on colour. */
export function Badge({ children }: { children: string }) {
  return (
    <span className="rounded-full border px-2 text-xs font-medium">
      {children}
    </span>
  );
}
