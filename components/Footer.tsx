
import React, { useState } from 'react';
import Card from './Card';
import { logEvent } from '../services/loggingService';

const Footer: React.FC = () => {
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
    <footer className="bg-slate-100/70 dark:bg-[#0B1426] py-16 sm:py-20 border-t border-slate-200 dark:border-slate-800">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <Card className="p-8 md:p-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 md:gap-8">
            {/* Contact Information */}
            <div className="flex flex-col items-center md:items-start text-center md:text-left">
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Contact Information</h3>
              <p className="mt-2 text-slate-600 dark:text-slate-400">
                Have questions or feedback? Reach out to us.
              </p>
              <a
                href="mailto:khushwantrajpurohit18@gmail.com"
                className="mt-4 text-[#2563EB] dark:text-[#3B82F6] hover:underline transition-colors duration-200 underline-offset-4"
              >
                khushwantrajpurohit18@gmail.com
              </a>
            </div>

            {/* Email Submission Form */}
            <div className="flex flex-col items-center md:items-start text-center md:text-left">
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Get the Pro Version for Free</h3>
              <p className="mt-2 text-slate-600 dark:text-slate-400">
                Submit your email to join the waitlist.
              </p>
              <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-3 w-full max-w-md">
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
                  className="form-input flex-auto rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1426] px-3.5 py-2 text-slate-900 dark:text-white shadow-sm focus:ring-2 focus:ring-inset focus:ring-primary sm:text-sm sm:leading-6"
                  placeholder="Enter your email"
                  disabled={isSubmitting}
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-none rounded-md bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit'}
                </button>
              </form>
              {submitStatus && (
                <p
                  role="status"
                  className={`mt-3 text-xs font-medium ${
                    submitStatus.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'
                  }`}
                >
                  {submitStatus.text}
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>
    </footer>
  );
};

export default Footer;
