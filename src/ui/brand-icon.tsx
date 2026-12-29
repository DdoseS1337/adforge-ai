import { iconUrl } from './urls';

export function BrandIcon({
  workspace,
  name,
  sha256,
}: {
  workspace: string;
  name: string;
  sha256: string | null;
}) {
  return (
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-white text-sm font-semibold text-on-mark ring-1 ring-line">
      {sha256 ? (
        <img src={iconUrl(workspace, sha256)} alt="" className="size-6 object-contain" />
      ) : (
        <span aria-hidden>{name.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}
