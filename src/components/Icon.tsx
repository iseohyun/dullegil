interface Props {
  name: string;
  size?: 14 | 20 | 24;
  className?: string;
}

export function Icon({ name, size = 20, className }: Props) {
  const cls = size === 24 ? 'ico ico-24' : size === 14 ? 'ico ico-14' : 'ico';
  return (
    <svg className={className ? `${cls} ${className}` : cls} aria-hidden="true">
      <use href={`./icons.svg#${name}`} />
    </svg>
  );
}
