
import React from 'react';

const Disclaimer: React.FC = () => {
  return (
    <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 mt-8 border-t border-slate-200 dark:border-slate-800" data-preserve="true">
      <div className="text-xs text-slate-500 dark:text-slate-400 text-center">
        <p className="font-semibold text-slate-700 dark:text-slate-300">Disclaimer</p>
        <p className="mt-1">
          Finsight provides educational financial guidance only. The information and AI-generated insights are not personalized investment advice, financial planning, or a solicitation to buy or sell any securities. All financial decisions should be made with the help of a SEBI-registered financial advisor. We are not liable for any financial losses.
        </p>
      </div>
    </footer>
  );
};

export default Disclaimer;