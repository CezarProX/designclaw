import type { MouseEvent } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';

/** A Link that cross-fades like the rest of the app. Modified clicks (new tab etc.) behave normally. */
export function TransitionLink({ to, onClick, ...rest }: LinkProps & { readonly to: string }) {
  const navigate = useAnimatedNavigate();
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <Link to={to} onClick={handleClick} {...rest} />;
}
