
import React from 'react';

// 共用卡片
export const NordicCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => (
  <div
    onClick={onClick}
    className={`backdrop-blur-sm rounded-3xl p-5 nordic-shadow border-2 active:scale-[0.98] transition-all duration-200 cursor-pointer ${className}`}
    style={{
      backgroundColor: 'var(--trip-surface)',
      borderColor: 'var(--trip-primary)',
      color: 'var(--trip-text)',
    }}
  >
    {children}
  </div>
);

// 共用按鈕
export const NordicButton: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  className?: string;
  disabled?: boolean;
}> = ({
  children,
  onClick,
  variant = 'primary',
  className = '',
  disabled = false,
}) => {
  const base =
    "px-6 py-3 rounded-2xl font-bold transition-all active:scale-95 shadow-lg flex items-center justify-center gap-2";

  const variantStyles = {
    primary: {
      backgroundColor: 'var(--trip-primary)',
      color: '#FFFFFF',
      borderColor: 'var(--trip-primary)',
    },
    secondary: {
      backgroundColor: 'var(--trip-surface)',
      color: 'var(--trip-primary)',
      borderColor: 'var(--trip-primary)',
    },
    danger: {
      backgroundColor: 'var(--trip-accent)',
      color: '#FFFFFF',
      borderColor: 'var(--trip-accent)',
    },
  };

  return (
    <button
      onClick={onClick}
      className={`${base} border-2 ${className}`}
      style={{
        ...variantStyles[variant],
        opacity: disabled ? 0.5 : 1,
      }}
      disabled={disabled}
    >
      {children}
    </button>
  );
};

// 共用 Modal
export const Modal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-ink/60 backdrop-blur-md animate-in fade-in duration-300">
      <div
        className="w-full max-w-sm rounded-4xl p-6 relative animate-in zoom-in duration-300 shadow-2xl flex flex-col max-h-[85vh] border-2"
        style={{
          backgroundColor: 'var(--trip-background)',
          borderColor: 'var(--trip-surface)',
          color: 'var(--trip-text)',
        }}
      >
        <div className="flex justify-between items-center mb-6 flex-shrink-0 bg-transparent">
          <h2
            className="text-xl font-bold bg-transparent"
            style={{ color: 'var(--trip-primary)' }}
          >
            {title}
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full text-2xl transition-all"
            style={{
              backgroundColor: 'var(--trip-surface)',
              color: 'var(--trip-primary)',
            }}
          >
            &times;
          </button>
        </div>

        <div className="overflow-y-auto no-scrollbar flex-grow bg-transparent">
          {children}
        </div>
      </div>
    </div>
  );
};
