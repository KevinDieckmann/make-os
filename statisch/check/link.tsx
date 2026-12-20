// Ersatz für next/link in der statischen Fassung des Checks: ein gewöhnlicher Link (die Website ist statisch, es gibt keinen Router).
import type { AnchorHTMLAttributes, ReactNode } from 'react';

export default function Link({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode }) {
  return <a href={href} {...rest}>{children}</a>;
}
