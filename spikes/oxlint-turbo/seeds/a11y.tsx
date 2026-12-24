export function A11y({ onPick }: { onPick: () => void }) {
  return (
    <div>
      <img src="/x.png" />
      <div onClick={onPick}>pick</div>
    </div>
  );
}
