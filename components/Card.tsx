import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

const Card: React.FC<CardProps> = ({ children, className = '', ...props }) => {
  return (
    <div
      className={`rounded-none border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/15 bg-white dark:bg-[#1C1D20] p-6 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export default Card;
