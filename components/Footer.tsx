import React, { useState } from 'react';
import { logEvent } from '../services/loggingService';

interface FooterProps {
  onVisitDashboard?: () => void;
}

const Footer: React.FC<FooterProps> = ({ onVisitDashboard }) => {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email) return;

    setIsSubmitting(true);
    setSubmitStatus(null);
    try {
      await logEvent('homepage', 'join_waitlist', { email });
      setSubmitStatus({
        ok: true,
        text: 'Thank you for joining the waitlist! We have recorded your email.',
      });
      setEmail('');
    } catch (error) {
      console.error('Error submitting email:', error);
      setSubmitStatus({
        ok: false,
        text: 'Unable to record your waitlist signup right now. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Workspace access and waitlist"
      className="bg-white dark:bg-[#1C1D20] border border-[#1C1D1F] dark:border-[#F3EFE6]/60 p-6 sm:p-8 lg:p-9"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 lg:border-r lg:border-[#1C1D1F]/15 lg:dark:border-[#F3EFE6]/15 lg:pr-8">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-[#EA580C] mb-2">
              Dispatch &amp; Access
            </p>
            <h2 className="font-serif text-3xl sm:text-[2.1rem] font-bold leading-[1.08] text-[#1C1D1F] dark:text-[#F3EFE6]">
              Ready to see your financial future in motion?
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#5A5D64] dark:text-[#A8A29E]">
              Take the next step — open your personalized institutional dashboard with deterministic calculations and live AMFI tracking.
            </p>
          </div>
          {onVisitDashboard && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onVisitDashboard}
                className="editorial-btn-accent px-5 py-2.5"
              >
                Visit Dashboard →
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div>
            <h3 className="font-serif text-2xl font-bold leading-tight text-[#1C1D1F] dark:text-[#F3EFE6]">
              Get the Pro Version for Free
            </h3>
            <p className="mt-1.5 text-sm text-[#5A5D64] dark:text-[#A8A29E]">
              Submit your email to join the early access waitlist.
            </p>
            <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col sm:flex-row gap-2.5">
              <label htmlFor="email-address" className="sr-only">
                Email address
              </label>
              <input
                id="email-address"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="form-input flex-1 font-mono text-xs py-2.5"
                placeholder="Enter your email address"
                disabled={isSubmitting}
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="editorial-btn-solid px-6 py-2.5 shrink-0"
              >
                {isSubmitting ? 'Submitting…' : 'Submit'}
              </button>
            </form>
            {submitStatus && (
              <p
                role="status"
                className={`mt-2.5 font-mono text-[11px] ${
                  submitStatus.ok
                    ? 'text-[#059669] dark:text-emerald-400'
                    : 'text-[#B91C1C] dark:text-red-400'
                }`}
              >
                {submitStatus.text}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-[#1C1D1F]/12 dark:border-[#F3EFE6]/12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5D64] dark:text-[#A8A29E]">
                Contact Information
              </p>
              <p className="text-xs text-[#5A5D64] dark:text-[#A8A29E]">
                Questions, feedback, or research correspondence:
              </p>
            </div>
            <a
              href="mailto:khushwantrajpurohit18@gmail.com"
              className="font-mono text-xs text-[#9A3412] dark:text-[#F97316] underline underline-offset-4 hover:text-[#7C2D12] dark:hover:text-[#FDBA74] transition-colors"
            >
              khushwantrajpurohit18@gmail.com
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Footer;
