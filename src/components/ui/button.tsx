'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

/**
 * Authority: CONTRIBUTING.docx & Navigation.docx
 * Standardized buttons that support the Professional/Personal palette.
 */
const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-xl text-xs font-black uppercase tracking-widest transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 active:scale-95',
  {
    variants: {
      variant: {
        // Aligned with Technician/Professional Palette
        default: 'bg-neutral-900 text-neutral-50 shadow hover:bg-neutral-800',
        destructive: 'bg-red-500 text-white shadow-sm hover:bg-red-600',
        outline: 'border border-neutral-200 bg-transparent hover:bg-neutral-100 text-neutral-900',
        secondary: 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200',
        ghost: 'hover:bg-neutral-100 hover:text-neutral-900',
        link: 'text-neutral-900 underline-offset-4 hover:underline',
        // Branding specific (Rose)
        primary: 'bg-rose-500 text-white hover:bg-rose-600 shadow-md',
      },
      size: {
        default: 'h-12 px-6 py-2',
        sm: 'h-9 px-3',
        lg: 'h-14 px-10',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

/**
 * Named Export: Button
 * Usage: <Button variant="outline">Label</Button>
 */
export function Button({ 
  className, 
  variant, 
  size, 
  asChild = false, 
  ...props 
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}