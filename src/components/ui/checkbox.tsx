'use client';

import React from 'react';
import { cn } from '@/lib/utils/cn';

interface CheckboxProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

export function Checkbox({
  checked = false,
  onCheckedChange,
  className,
  ...props
}: CheckboxProps) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
      className={cn(
        'h-4 w-4 rounded border border-neutral-300',
        'text-rose-400 focus:ring-rose-400 focus:ring-2',
        'cursor-pointer',
        className
      )}
      {...props}
    />
  );
}