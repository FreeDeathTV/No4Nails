'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

/**
 * Authority: Workflow.docx (Section 6: Booking Status Lifecycle)
 * This is the single source of truth for status colors.
 */
const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-neutral-900 text-neutral-50',
        secondary: 'border-transparent bg-neutral-100 text-neutral-900',
        destructive: 'border-transparent bg-red-500 text-neutral-50',
        outline: 'text-neutral-950 border-neutral-200',
        
        // Aligned with Data-Model.docx & Workflow.docx
        draft: 'bg-neutral-100 text-neutral-600 border-neutral-200',
        deposit_paid: 'bg-amber-300 text-amber-900 border-amber-400',
        confirmed: 'bg-indigo-300 text-indigo-900 border-indigo-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

/**
 * Named Export: Badge
 * Requirement: Must be used in appointment-card.tsx and booking-card.tsx
 */
export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}