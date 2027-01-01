import React, { useState } from 'react';
import type { Page } from '../types';
import ConsentModal from './ConsentModal';
import Footer from './Footer';

interface HomepageProps {
  setActivePage: (page: Page) => void;
  onStartDemoSandbox?: () => void;
  onExitDemoSandbox?: () => void;
  onExploreResearch?: () => void;
  onExploreResearchCaseStudy?: () => void;
  fxUsdToInr?: number | null;
  watchlistCount?: number;
}

const INDEX_ITEMS: { page: Page; label: string }[] = [
  { page: 'homepage', label: 'Broadside Home' },
  { page: 'dashboard', label: 'Executive Dashboard' },
  { page: 'investments', label: 'Portfolio & Analytics' },
  { page: 'watchlist', label: 'Watchlists' },
  { page: 'realityCheck', label: 'Reality Check' },
  { page: 'trajectory3d', label: '3D Wealth Terrain' },
  { page: 'ai', label: 'FinSight AI Research' },
  { page: 'inflation', label: 'Inflation & Budgets' },
  { page: 'tools', label: 'Financial Tools' },
  { page: 'dataQuality', label: 'Data Quality Centre' },
  { page: 'kyc', label: 'KYC & Google Forms' },
  { page: 'account', label: 'Account & Security' },
];

const FOLIO_NOTES = [
  {
    index: 'NOTE I',
    title: 'Personal Inflation Insights',
    body: 'Calculate your unique weighted inflation rate based on actual household expenditure and verified or imported CPI tables rather than generic headline averages.',
  },
  {
    index: 'NOTE II',
    title: 'Portfolio Reality Check',
    body: 'Model equity, mutual fund, debt, and gold growth directly against your personal inflation rate to measure true purchasing power over compounding horizons.',
  },
  {
    index: 'NOTE III',
    title: 'Grounded Research Assistant',
    body: 'Qualitative explanations anchored strictly in your deterministic mathematical calculation engine and cited live sources — never hallucinated numbers.',
  },
];

const Homepage: React.FC<HomepageProps> = ({
  setActivePage,
  onStartDemoSandbox,
  onExitDemoSandbox,
  onExploreResearch,
  onExploreResearchCaseStudy,
  fxUsdToInr = null,
  watchlistCount = 0,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingSandboxMode, setPendingSandboxMode] = useState(false);
  const [showToast, setShowToast] = useState(false);

  const handleConfirm = () => {
    setIsModalOpen(false);
    if (pendingSandboxMode) {
      onStartDemoSandbox?.();
    } else {
      onExitDemoSandbox?.();
    }
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
      setActivePage('dashboard');
    }, 600);
  };

  const openModal = (sandbox: boolean) => {
    setPendingSandboxMode(sandbox);
    setIsModalOpen(true);
  };

  return (
    <>
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-8 lg:gap-10">
          {/* Index / Table of Contents Rail */}
          <aside className="hidden lg:flex flex-col justify-between border-r border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pr-7 min-h-[620px]">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-[#EA580C] mb-5">
                Index of Registers
              </p>
              <ul className="space-y-2">
                {INDEX_ITEMS.map((item) => {
                  const isActive = item.page === 'homepage';
                  return (
                    <li key={item.page}>
                      <button
                        type="button"
                        onClick={() => setActivePage(item.page)}
                        className={`w-full flex items-center gap-2.5 text-left py-0.5 font-serif text-[1.15rem] leading-snug transition-colors ${
                          isActive
                            ? 'text-[#1C1D1F] dark:text-[#F3EFE6] font-bold'
                            : 'text-[#5A5D64] dark:text-[#A8A29E] hover:text-[#1C1D1F] dark:hover:text-[#F3EFE6]'
                        }`}
                      >
                        {isActive ? (
                          <span aria-hidden="true" className="font-mono text-xs text-[#9A3412] dark:text-[#EA580C]">
                            →
                          </span>
                        ) : (
                          <span aria-hidden="true" className="font-mono text-xs opacity-0">
                            →
                          </span>
                        )}
                        <span className="truncate">{item.label}</span>
                        {item.page === 'watchlist' && watchlistCount > 0 && (
                          <span className="ml-auto font-mono text-[10px] tabular-nums border border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 px-1.5 py-0.5">
                            {watchlistCount}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pt-4 mt-8 font-mono text-[10px] uppercase tracking-[0.06em] leading-relaxed text-[#5A5D64] dark:text-[#A8A29E] tabular-nums">
              <p>EDITION: QUARTERLY RESERVE</p>
              <p>SPOT PARITY: {fxUsdToInr ? `₹${fxUsdToInr.toFixed(2)}` : 'UNSYNCED'}</p>
              <p>CLEARING: SEBI AMFI</p>
            </div>
          </aside>

          {/* Main Broadside Content */}
          <div className="space-y-8 lg:space-y-10 min-w-0 homepage-hero">
            {/* Hero Spread */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-8 lg:gap-10 border-b-2 border-[#1C1D1F] dark:border-[#F3EFE6]/75 pb-8 lg:pb-10 items-stretch">
              <div className="xl:col-span-7 flex flex-col justify-between">
                <div>
                  <h1
                    className="font-serif text-[clamp(3.6rem,8vw,6rem)] font-bold leading-[0.88] tracking-[-0.04em] text-[#1C1D1F] dark:text-[#F3EFE6]"
                    data-preserve="true"
                  >
                    Fin<em className="font-normal text-[#9A3412] dark:text-[#EA580C]">Sight</em>
                  </h1>
                  <p className="mt-4 font-serif text-2xl sm:text-[1.65rem] italic leading-snug text-[#1C1D1F] dark:text-[#F3EFE6]">
                    Investment Research. Portfolio Intelligence. Real Wealth.
                  </p>
                  <p className="mt-3.5 text-sm sm:text-[0.95rem] leading-[1.65] text-[#5A5D64] dark:text-[#A8A29E] max-w-2xl">
                    FinSight turns verified spending, live AMFI mutual fund and market quotes, and deterministic mathematical modeling into transparent real-wealth forecasts.
                  </p>
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onExploreResearch?.()}
                    className="rounded-none border border-[#0F4C81] bg-[#0F4C81] hover:bg-[#0B3A63] px-5 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-white transition-colors"
                  >
                    Explore Investment Research
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal(false)}
                    className="editorial-btn-solid px-5 py-2.5"
                  >
                    Explore Personal Finance
                  </button>
                  <button
                    type="button"
                    onClick={() => onExploreResearchCaseStudy?.()}
                    className="rounded-none border border-[#0D9488] bg-teal-50 dark:bg-teal-950/35 px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-teal-900 dark:text-teal-200 hover:bg-[#0D9488] hover:text-white transition-colors"
                  >
                    Public Research Showcase
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal(true)}
                    className="editorial-btn px-4 py-2.5"
                  >
                    Personal Demo Sandbox
                  </button>
                </div>
                <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.06em] text-[#5A5D64] dark:text-[#A8A29E]">
                  Zero login required for the Public Research Showcase: &ldquo;India Equity Fund Selection for UK Investors&rdquo; (Research in Preparation · independent educational project, not endorsed by TAM Asset Management).
                </p>
              </div>

              <div className="xl:col-span-5 bg-white dark:bg-[#1C1D20] border border-[#1C1D1F] dark:border-[#F3EFE6]/60 p-6 sm:p-7 flex flex-col justify-between gap-6">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-[#EA580C] mb-2.5">
                    Editorial Brief
                  </p>
                  <h2 className="font-serif text-3xl sm:text-[2rem] font-bold leading-[1.08] text-[#1C1D1F] dark:text-[#F3EFE6]">
                    About FinSight
                  </h2>
                  <p className="mt-3 text-sm leading-[1.65] text-[#5A5D64] dark:text-[#A8A29E]">
                    We help individual investors and analysts measure purchasing power erosion, track verified portfolio growth across Equity, Debt, Gold, and Mutual Funds, and inspect full data provenance behind every calculation.
                  </p>
                </div>
                <div className="border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pt-4 flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.08em] text-[#5A5D64] dark:text-[#A8A29E]">
                  <span>Provenance Model:</span>
                  <span className="font-bold text-[#1C1D1F] dark:text-[#F3EFE6] text-right">
                    Grounded CPI &amp; AMFI Engine
                  </span>
                </div>
              </div>
            </section>

            {/* Folio [III] — Feature Triptych */}
            <section className="border-b border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pb-8 lg:pb-10">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-[#EA580C] mb-6">
                Folio [III] — What Makes Us Different
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-7 lg:gap-9">
                {FOLIO_NOTES.map((note) => (
                  <article
                    key={note.index}
                    className="flex flex-col border-t border-[#1C1D1F]/25 dark:border-[#F3EFE6]/25 pt-4"
                  >
                    <span className="font-mono text-[10px] font-bold tracking-[0.1em] text-[#9A3412] dark:text-[#EA580C] mb-2">
                      {note.index}
                    </span>
                    <h3 className="font-serif text-[1.55rem] font-bold leading-[1.12] text-[#1C1D1F] dark:text-[#F3EFE6] mb-2.5">
                      {note.title}
                    </h3>
                    <p className="text-[0.84rem] leading-[1.6] text-[#5A5D64] dark:text-[#A8A29E]">
                      {note.body}
                    </p>
                  </article>
                ))}
              </div>
            </section>

            {/* Registry Split / CTA & Waitlist */}
            <Footer onVisitDashboard={() => openModal(false)} />
          </div>
        </div>
      </div>

      <ConsentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirm}
      />

      {showToast && (
        <div
          className="fixed bottom-10 left-1/2 bg-[#1C1D1F] dark:bg-[#F3EFE6] text-[#F7F5F0] dark:text-[#141416] border border-[#9A3412] px-6 py-3 rounded-none font-mono text-xs uppercase tracking-[0.08em] shadow-[4px_4px_0_#9A3412] z-[100] animate-fade-in-out"
          role="alert"
        >
          {pendingSandboxMode ? 'Loading isolated demo sandbox…' : 'Loading your workspace…'}
        </div>
      )}
    </>
  );
};

export default Homepage;