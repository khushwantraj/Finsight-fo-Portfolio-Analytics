import React, { useState } from 'react';
import type { Page } from '../types';
import ConsentModal from './ConsentModal';
import Card from './Card';
import Footer from './Footer';
import { ScaleIcon, ArrowTrendingUpIcon, SparklesIcon } from './Icons';

interface HomepageProps {
  setActivePage: (page: Page) => void;
  onStartDemoSandbox?: () => void;
  onExitDemoSandbox?: () => void;
}

const Homepage: React.FC<HomepageProps> = ({
  setActivePage,
  onStartDemoSandbox,
  onExitDemoSandbox,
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
      <div className="relative isolate overflow-hidden">
        {/* Background Gradient */}
        <div
          className="absolute inset-x-0 -top-40 -z-10 transform-gpu overflow-hidden blur-3xl sm:-top-80"
          aria-hidden="true"
        >
          <div
            className="relative left-[calc(50%-11rem)] aspect-[1155/678] w-[36.125rem] -translate-x-1/2 rotate-[30deg] bg-gradient-to-tr from-[#8B5CF6] to-[#3B82F6] opacity-20 sm:left-[calc(50%-30rem)] sm:w-[72.1875rem]"
            style={{
              clipPath:
                'polygon(74.1% 44.1%, 100% 61.6%, 97.5% 26.9%, 85.5% 0.1%, 80.7% 2%, 72.5% 32.5%, 60.2% 62.4%, 52.4% 68.1%, 47.5% 58.3%, 45.2% 34.5%, 27.5% 76.7%, 0.1% 64.9%, 17.9% 100%, 27.6% 76.8%, 76.1% 97.7%, 74.1% 44.1%)',
            }}
          />
        </div>

        {/* Hero Section */}
        <section className="min-h-[calc(100vh-80px)] flex items-center justify-center text-center px-6 py-24 sm:py-32 lg:px-8">
          <div className="mx-auto max-w-3xl homepage-hero">
            <h1
              className="text-5xl font-black tracking-tight text-slate-900 dark:text-white sm:text-7xl lg:text-8xl inline-block"
              data-preserve="true"
            >
              Fin
              <span className="text-[#2563EB] dark:text-[#3B82F6]">
                Sight
              </span>
            </h1>
            <p className="mt-4 text-xl leading-8 text-slate-700 dark:text-slate-300">
              <em>Investment Research. Portfolio Intelligence. Real Wealth.</em>
            </p>
            <p className="mt-6 text-base leading-7 text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
              FinSight turns verified spending, market quotes, and deterministic mathematical modeling into transparent real-wealth forecasts.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => openModal(true)}
                className="rounded-lg bg-white dark:bg-[#111B2E] px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-white shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Explore Demo Sandbox
              </button>
              <button
                type="button"
                onClick={() => openModal(false)}
                className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors"
              >
                Proceed to Dashboard
              </button>
            </div>
          </div>
        </section>

        {/* About Section */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-4xl px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
              <div className="md:col-span-1 flex justify-center text-[#2563EB] dark:text-[#3B82F6]">
                <span className="material-symbols-outlined text-8xl opacity-40">query_stats</span>
              </div>
              <div className="md:col-span-2">
                <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                  <em>About FinSight</em>
                </h2>
                <p className="mt-6 text-lg leading-8 text-slate-600 dark:text-slate-400">
                  We help individual investors and analysts measure purchasing power erosion, track verified portfolio growth, and inspect data provenance across every calculation.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* What Makes Us Different Section */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <div className="mx-auto max-w-2xl lg:text-center">
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                <em>What Makes Us Different</em>
              </h2>
            </div>
            <div className="mx-auto mt-16 grid max-w-2xl grid-cols-1 gap-8 sm:mt-20 lg:mx-0 lg:max-w-none lg:grid-cols-3">
              <Card className="flex flex-col p-8">
                <div className="text-[#2563EB] dark:text-[#3B82F6] mb-4">
                  <ScaleIcon className="h-8 w-8" />
                </div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Personal Inflation Insights</h3>
                <p className="mt-2 flex-auto text-sm text-slate-600 dark:text-slate-400">
                  Calculate your unique weighted inflation rate based on actual expenditure and verified or imported CPI tables.
                </p>
              </Card>
              <Card className="flex flex-col p-8">
                <div className="text-[#2563EB] dark:text-[#3B82F6] mb-4">
                  <ArrowTrendingUpIcon className="h-8 w-8" />
                </div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Portfolio Reality Check</h3>
                <p className="mt-2 flex-auto text-sm text-slate-600 dark:text-slate-400">
                  Model your investment growth against your personal inflation to measure real purchasing power.
                </p>
              </Card>
              <Card className="flex flex-col p-8">
                <div className="text-[#2563EB] dark:text-[#3B82F6] mb-4">
                  <SparklesIcon className="h-8 w-8" />
                </div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Gemini Research Assistant</h3>
                <p className="mt-2 flex-auto text-sm text-slate-600 dark:text-slate-400">
                  Qualitative explanations anchored strictly in your deterministic financial calculation engine and grounded sources.
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* Final CTA Section */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-2xl text-center px-6 lg:px-8">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              <em>Ready to see your financial future in motion?</em>
            </h2>
            <p className="mt-6 text-lg leading-8 text-slate-600 dark:text-slate-400">
              Take the next step — view your personalized dashboard.
            </p>
            <div className="mt-10">
              <button
                type="button"
                onClick={() => openModal(false)}
                className="rounded-lg bg-[#2563EB] px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors"
              >
                Visit Dashboard →
              </button>
            </div>
          </div>
        </section>

        <Footer />
      </div>

      <ConsentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirm}
      />

      {showToast && (
        <div
          className="fixed bottom-10 left-1/2 bg-positive text-white px-6 py-3 rounded-full shadow-lg z-[100] animate-fade-in-out"
          role="alert"
        >
          {pendingSandboxMode ? 'Loading isolated demo sandbox…' : 'Loading your workspace…'}
        </div>
      )}
    </>
  );
};

export default Homepage;