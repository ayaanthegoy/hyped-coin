/** Buttons. Every IconButton needs a `label` (its accessible name and tooltip). Minimum 32 px, 44 px on touch. */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-on hover:brightness-110 border border-transparent',
  secondary: 'bg-surface text-fg border border-line-strong hover:bg-surface-2',
  ghost: 'bg-transparent text-muted border border-transparent hover:bg-surface-2 hover:text-fg',
  danger: 'bg-transparent text-danger border border-line-strong hover:bg-danger-soft',
};
const SIZE = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-9 px-4 text-sm gap-2' } as const;

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: keyof typeof SIZE; icon?: ReactNode };

export const Button = forwardRef<HTMLButtonElement, Props>(function Button({ variant = 'secondary', size = 'md', icon, className, children, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={cn('tap inline-flex select-none items-center justify-center whitespace-nowrap rounded font-medium transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-50', VARIANT[variant], SIZE[size], className)} {...rest}>
      {icon}
      {children}
    </button>
  );
});

type IconProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { label: string; variant?: ButtonVariant; size?: 'sm' | 'md'; children: ReactNode };

export const IconButton = forwardRef<HTMLButtonElement, IconProps>(function IconButton({ label, variant = 'ghost', size = 'md', className, children, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} aria-label={label} title={label} className={cn('tap inline-grid shrink-0 place-items-center rounded transition-colors duration-100 disabled:opacity-50', VARIANT[variant], size === 'sm' ? 'h-7 w-7' : 'h-8 w-8', className)} {...rest}>
      {children}
    </button>
  );
});
