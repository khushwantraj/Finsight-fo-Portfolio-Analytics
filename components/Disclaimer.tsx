
import React from 'react';

const Disclaimer: React.FC = () => {
  return (
    <footer
      className="w-full border-t-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 bg-[#EFECE5] dark:bg-[#1A1A1D] px-4 sm:px-6 lg:px-10 py-4 font-mono text-[10px] text-[#5A5D64] dark:text-[#A8A29E]"
      data-preserve="true"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="max-w-4xl leading-relaxed">
          <strong className="uppercase tracking-[0.08em] text-[#1C1D1F] dark:text-[#F3EFE6]">Disclaimer:</strong>{' '}
          FinSight provides educational financial guidance only. The information and AI-generated insights are not personalized investment advice, financial planning, or a solicitation to buy or sell any securities. All financial decisions should be made with the help of a SEBI-registered financial advisor. We are not liable for any financial losses.
        </p>
        <div className="shrink-0 uppercase tracking-[0.1em] text-[#1C1D1F] dark:text-[#F3EFE6] font-bold sm:text-right">
          Volume XI // Mumbai
        </div>
      </div>
    </footer>
  );
};

export default Disclaimer;