import React from 'react';

export interface BidiTextProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  as?: 'span' | 'p' | 'div' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  dir?: 'ltr' | 'rtl' | 'auto';
  className?: string;
}

/**
 * BidiText protects mixed Arabic-Latin strings from bidirectional isolation issues.
 * Uses the HTML <bdi> element to isolate bidirectional text algorithms.
 */
export function BidiText({
  children,
  as: Component = 'span',
  dir = 'auto',
  className = '',
  ...rest
}: BidiTextProps) {
  if (children === null || children === undefined || children === '') {
    return null;
  }

  return (
    <Component className={className} {...rest}>
      <bdi dir={dir}>{children}</bdi>
    </Component>
  );
}
