import React from 'react';

export default function Button({ children, variant = 'primary', className = '', ...props }) {
  const styles = {
    primary: 'bg-[#0B74E5] hover:bg-[#0284C7] text-white shadow-xs',
    secondary: 'bg-sky-50 hover:bg-sky-100 text-[#0284C7] border border-sky-200',
    outline: 'border border-sky-200 bg-white hover:bg-sky-50 text-slate-700',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
  };
  return (
    <button
      className={`px-4 py-2 rounded-xl font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${styles[variant] || styles.primary} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
