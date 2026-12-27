import React, { useState, useMemo, useEffect } from 'react';
import Card from './Card';
import MethodologyTooltip from './MethodologyTooltip';
import type { KycProfile, User } from '../types';
import { computeKycRiskProfile, maskPanNumber, validatePanFormat } from '../utils/analyst';
import {
  createFinSightKycForm,
  fetchGoogleFormResponses,
  getGoogleForm,
  updateGoogleFormInfo,
  type GoogleFormInfoSummary,
} from '../services/googleFormsService';

interface KycOnboardingProps {
  user: User;
  kycProfile: KycProfile;
  onSaveKycProfile: (profile: KycProfile) => void;
  isAuthenticated: boolean;
  workspaceAccessToken: string | null;
  onConnectWorkspace: () => Promise<string | null>;
  isDemoSandbox?: boolean;
}

const DEFAULT_CONFIRM_MODAL = {
  open: false,
  action: 'create' as 'create' | 'update',
};

const KycOnboarding: React.FC<KycOnboardingProps> = ({
  user,
  kycProfile,
  onSaveKycProfile,
  isAuthenticated,
  workspaceAccessToken,
  onConnectWorkspace,
  isDemoSandbox = false,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [rawPan, setRawPan] = useState('');
  const [panMasked, setPanMasked] = useState(kycProfile.panMasked || '');
  const [panError, setPanError] = useState<string | null>(null);

  const [residencyCity, setResidencyCity] = useState<KycProfile['residencyCity']>(
    kycProfile.residencyCity || 'Mumbai'
  );
  const [annualIncomeBracket, setAnnualIncomeBracket] = useState<KycProfile['annualIncomeBracket']>(
    kycProfile.annualIncomeBracket || '5L-15L'
  );
  const [horizonYears, setHorizonYears] = useState<number>(kycProfile.horizonYears || 10);
  const [drawdownTolerance, setDrawdownTolerance] = useState<KycProfile['drawdownTolerance']>(
    kycProfile.drawdownTolerance || 'Moderate'
  );
  const [acknowledgedDisclosures, setAcknowledgedDisclosures] = useState<boolean>(
    kycProfile.acknowledgedDisclosures
  );

  // Google Forms state
  const [linkedFormId, setLinkedFormId] = useState(kycProfile.linkedFormId || '');
  const [linkedFormUrl, setLinkedFormUrl] = useState(kycProfile.linkedFormUrl || '');
  const [formSummary, setFormSummary] = useState<GoogleFormInfoSummary | null>(null);
  const [editFormTitle, setEditFormTitle] = useState('');
  const [editFormDesc, setEditFormDesc] = useState('');
  const [formsLoading, setFormsLoading] = useState(false);
  const [formsMessage, setFormsMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmModal, setConfirmModal] = useState(DEFAULT_CONFIRM_MODAL);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setPanMasked(kycProfile.panMasked || '');
    setResidencyCity(kycProfile.residencyCity || 'Mumbai');
    setAnnualIncomeBracket(kycProfile.annualIncomeBracket || '5L-15L');
    setHorizonYears(kycProfile.horizonYears || 10);
    setDrawdownTolerance(kycProfile.drawdownTolerance || 'Moderate');
    setAcknowledgedDisclosures(kycProfile.acknowledgedDisclosures);
    setLinkedFormId(kycProfile.linkedFormId || '');
    setLinkedFormUrl(kycProfile.linkedFormUrl || '');
  }, [kycProfile]);

  const riskEvaluation = useMemo(
    () =>
      computeKycRiskProfile({
        annualIncomeBracket,
        horizonYears,
        drawdownTolerance,
      }),
    [annualIncomeBracket, horizonYears, drawdownTolerance]
  );

  const handleValidateAndMaskPan = () => {
    setPanError(null);
    if (!validatePanFormat(rawPan)) {
      setPanError('Invalid Indian PAN format. Expected 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F).');
      return;
    }
    const masked = maskPanNumber(rawPan);
    setPanMasked(masked);
    setRawPan('');
    setSavedBanner(`PAN format validated locally and masked to ${masked}. Middle characters cleared from memory.`);
  };

  const handleSaveProfile = (explicitStatus?: KycProfile['status']) => {
    if (isDemoSandbox) {
      setSavedBanner('Exit Demo Sandbox to persist KYC readiness changes.');
      return;
    }
    const derivedStatus: KycProfile['status'] =
      explicitStatus ||
      (panMasked && acknowledgedDisclosures ? 'verified_ready' : 'in_progress');

    const nextProfile: KycProfile = {
      status: derivedStatus,
      panMasked: panMasked || undefined,
      residencyCity,
      annualIncomeBracket,
      horizonYears,
      drawdownTolerance,
      riskScore: riskEvaluation.riskScore,
      riskTier: riskEvaluation.riskTier,
      acknowledgedDisclosures,
      linkedFormId: linkedFormId.trim() || undefined,
      linkedFormUrl: linkedFormUrl.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    onSaveKycProfile(nextProfile);
    setSavedBanner(
      `KYC Suitability saved (${nextProfile.riskTier}, score ${nextProfile.riskScore}/100, status: ${nextProfile.status}).`
    );
  };

  const handleConnectGoogleForms = async () => {
    setFormsMessage(null);
    setFormsLoading(true);
    try {
      const token = await onConnectWorkspace();
      if (token) {
        setFormsMessage({
          ok: true,
          text: 'Google Forms & Drive OAuth connected in memory for this session.',
        });
      } else {
        setFormsMessage({
          ok: false,
          text: 'Google sign-in completed, but no Workspace access token was granted. Ensure Drive/Forms checkboxes are approved in the consent popup.',
        });
      }
    } catch (err) {
      setFormsMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to connect Google Forms workspace.',
      });
    } finally {
      setFormsLoading(false);
    }
  };

  const handleInspectLinkedForm = async () => {
    if (!workspaceAccessToken || !linkedFormId.trim()) return;
    setFormsLoading(true);
    setFormsMessage(null);
    try {
      const info = await getGoogleForm(workspaceAccessToken, linkedFormId);
      setFormSummary(info);
      setEditFormTitle(info.title);
      setEditFormDesc(info.description);
      setLinkedFormUrl(info.responderUri);
      setFormsMessage({ ok: true, text: `Loaded Google Form "${info.title}".` });
    } catch (err) {
      setFormsMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to inspect Google Form.',
      });
    } finally {
      setFormsLoading(false);
    }
  };

  const handleConfirmedGoogleFormMutation = async () => {
    const action = confirmModal.action;
    setConfirmModal(DEFAULT_CONFIRM_MODAL);
    if (!workspaceAccessToken) return;

    setFormsLoading(true);
    setFormsMessage(null);
    try {
      if (action === 'create') {
        const created = await createFinSightKycForm(workspaceAccessToken, user.name);
        setFormSummary(created);
        setLinkedFormId(created.formId);
        setLinkedFormUrl(created.responderUri);
        setEditFormTitle(created.title);
        setEditFormDesc(created.description);
        onSaveKycProfile({
          ...kycProfile,
          residencyCity,
          annualIncomeBracket,
          horizonYears,
          drawdownTolerance,
          riskScore: riskEvaluation.riskScore,
          riskTier: riskEvaluation.riskTier,
          acknowledgedDisclosures,
          panMasked: panMasked || undefined,
          linkedFormId: created.formId,
          linkedFormUrl: created.responderUri,
          updatedAt: new Date().toISOString(),
        });
        setFormsMessage({
          ok: true,
          text: `Created Google Form "${created.title}" in your Google Drive and linked Form ID ${created.formId}.`,
        });
      } else {
        const updated = await updateGoogleFormInfo(
          workspaceAccessToken,
          linkedFormId,
          editFormTitle,
          editFormDesc
        );
        setFormSummary(updated);
        setFormsMessage({
          ok: true,
          text: `Updated Google Form metadata for "${updated.title}".`,
        });
      }
    } catch (err) {
      setFormsMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Google Forms operation failed.',
      });
    } finally {
      setFormsLoading(false);
    }
  };

  const handleImportResponses = async () => {
    if (!workspaceAccessToken || !linkedFormId.trim()) return;
    setFormsLoading(true);
    setFormsMessage(null);
    try {
      const formMeta = formSummary || (await getGoogleForm(workspaceAccessToken, linkedFormId));
      setFormSummary(formMeta);
      const parsed = await fetchGoogleFormResponses(
        workspaceAccessToken,
        linkedFormId,
        formMeta.questions
      );
      if (parsed.responseCount === 0) {
        setFormsMessage({
          ok: false,
          text: 'No submissions found on this Google Form yet. Open the responder link, submit a response, then click Sync Responses.',
        });
        return;
      }

      const nextCity = parsed.residencyCity || residencyCity;
      const nextBracket = parsed.annualIncomeBracket || annualIncomeBracket;
      const nextHorizon = parsed.horizonYears || horizonYears;
      const nextTolerance = parsed.drawdownTolerance || drawdownTolerance;
      const nextAck = parsed.acknowledgedDisclosures ?? acknowledgedDisclosures;

      setResidencyCity(nextCity);
      setAnnualIncomeBracket(nextBracket);
      setHorizonYears(nextHorizon);
      setDrawdownTolerance(nextTolerance);
      setAcknowledgedDisclosures(nextAck);

      const recomputed = computeKycRiskProfile({
        annualIncomeBracket: nextBracket,
        horizonYears: nextHorizon,
        drawdownTolerance: nextTolerance,
      });

      onSaveKycProfile({
        status: panMasked && nextAck ? 'verified_ready' : 'in_progress',
        panMasked: panMasked || undefined,
        residencyCity: nextCity,
        annualIncomeBracket: nextBracket,
        horizonYears: nextHorizon,
        drawdownTolerance: nextTolerance,
        riskScore: recomputed.riskScore,
        riskTier: recomputed.riskTier,
        acknowledgedDisclosures: nextAck,
        linkedFormId: linkedFormId.trim(),
        linkedFormUrl: formMeta.responderUri || linkedFormUrl || undefined,
        updatedAt: new Date().toISOString(),
      });

      setFormsMessage({
        ok: true,
        text: `Imported latest submission (${parsed.responseCount} total response(s)) and updated Risk Tier to ${recomputed.riskTier} (${recomputed.riskScore}/100).`,
      });
    } catch (err) {
      setFormsMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to sync Google Form responses.',
      });
    } finally {
      setFormsLoading(false);
    }
  };

  const statusBadge =
    kycProfile.status === 'verified_ready'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-500/40'
      : kycProfile.status === 'in_progress'
        ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40'
        : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              KYC Readiness &amp; Google Forms Suitability
            </h2>
            <MethodologyTooltip
              title="Deterministic Suitability Scoring"
              formula="Risk Score (0-100) = Income Bracket (12-32) + Horizon (10-35) + Drawdown Tolerance (10-33)"
              source="FinSight Analyst Risk Rubric (utils/analyst.ts) & Google Forms API v1"
              limitation="PAN format is validated and masked client-side before persistence; FinSight does not perform statutory KRA/CKYC e-KYC submission."
            />
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Complete investor suitability checks, validate &amp; mask PAN identifiers, and synchronize KYC questionnaires via Google Forms.
          </p>
        </div>
        <span className={`inline-flex items-center rounded-md border px-3 py-1 text-xs font-semibold uppercase ${statusBadge}`}>
          Status: {kycProfile.status.replace('_', ' ')}
        </span>
      </div>

      {savedBanner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-800 dark:border-blue-500/40 dark:bg-blue-950/30 dark:text-blue-200"
        >
          <span>{savedBanner}</span>
          <button type="button" onClick={() => setSavedBanner(null)} className="ml-3 font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Stepper Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 1 as const, title: '1. Identity & PAN Mask' },
          { id: 2 as const, title: '2. Residency & Income' },
          { id: 3 as const, title: '3. Suitability Scoring' },
          { id: 4 as const, title: '4. Google Forms Sync' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStep(item.id)}
            className={`rounded-lg border px-4 py-3 text-left text-xs font-semibold transition-colors ${
              step === item.id
                ? 'border-[#2563EB] bg-[#2563EB] text-white'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#162238]'
            }`}
          >
            {item.title}
          </button>
        ))}
      </div>

      {/* Step 1: Identity & PAN */}
      {step === 1 && (
        <Card className="space-y-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Step 1: Identity &amp; PAN Format Check
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Raw PAN strings are validated locally and immediately masked (e.g., <code className="font-mono">ABC***234F</code>) so middle digits never touch browser storage or Firestore.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Account Holder</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{user.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{user.email}</p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Authentication Trust</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                {isAuthenticated ? 'Google OAuth Verified' : 'Local Guest Session'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Persisted PAN Mask:{' '}
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {panMasked || 'Not verified yet'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
            <div className="w-full sm:max-w-xs">
              <label htmlFor="kyc-pan" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Enter PAN for Format Validation (Never Stored Raw)
              </label>
              <input
                id="kyc-pan"
                type="text"
                maxLength={10}
                value={rawPan}
                onChange={(e) => setRawPan(e.target.value.toUpperCase())}
                placeholder="ABCDE1234F"
                className="form-input w-full font-mono uppercase"
              />
            </div>
            <button
              type="button"
              onClick={handleValidateAndMaskPan}
              className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white h-[38px] transition-colors"
            >
              Validate &amp; Mask PAN
            </button>
          </div>
          {panError && <p className="text-xs text-[#DC2626] dark:text-red-400">{panError}</p>}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Continue to Residency &amp; Income →
            </button>
          </div>
        </Card>
      )}

      {/* Step 2: Residency & Financial Bracket */}
      {step === 2 && (
        <Card className="space-y-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Step 2: Residency &amp; Income Profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Aligns city-level cost inflation multipliers with annual income capacity.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="kyc-city" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Primary City of Residence
              </label>
              <select
                id="kyc-city"
                value={residencyCity}
                onChange={(e) => setResidencyCity(e.target.value as KycProfile['residencyCity'])}
                className="form-select w-full"
              >
                <option value="Mumbai">Mumbai</option>
                <option value="Delhi">Delhi</option>
                <option value="Bangalore">Bangalore</option>
                <option value="Kolkata">Kolkata</option>
                <option value="Other">Other (All-India Average)</option>
              </select>
            </div>
            <div>
              <label htmlFor="kyc-income" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Annual Income Bracket (INR)
              </label>
              <select
                id="kyc-income"
                value={annualIncomeBracket}
                onChange={(e) => setAnnualIncomeBracket(e.target.value as KycProfile['annualIncomeBracket'])}
                className="form-select w-full"
              >
                <option value="<5L">&lt; ₹5 Lakhs</option>
                <option value="5L-15L">₹5L – ₹15 Lakhs</option>
                <option value="15L-30L">₹15L – ₹30 Lakhs</option>
                <option value="30L+">₹30 Lakhs+</option>
              </select>
            </div>
          </div>
          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              ← Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Continue to Suitability Scoring →
            </button>
          </div>
        </Card>
      )}

      {/* Step 3: Risk Suitability & Disclosure */}
      {step === 3 && (
        <Card className="space-y-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Step 3: Risk Horizon &amp; Suitability Score
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Computes your deterministic suitability classification before capital deployment or AI guidance.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                <span>Primary Investment Horizon</span>
                <span className="font-mono font-bold tabular-nums">{horizonYears} Years</span>
              </div>
              <input
                type="range"
                min={1}
                max={35}
                value={horizonYears}
                onChange={(e) => setHorizonYears(Number(e.target.value))}
                aria-label="Primary investment horizon years"
                className="w-full accent-[#2563EB] cursor-pointer"
              />
            </div>

            <div>
              <label htmlFor="kyc-drawdown" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Drawdown Tolerance
              </label>
              <select
                id="kyc-drawdown"
                value={drawdownTolerance}
                onChange={(e) => setDrawdownTolerance(e.target.value as KycProfile['drawdownTolerance'])}
                className="form-select w-full"
              >
                <option value="Low">Low (&le; 10% temporary decline)</option>
                <option value="Moderate">Moderate (10%–25% drawdown)</option>
                <option value="High">High (25%+ equity cycle volatility)</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Computed Suitability Classification</p>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {riskEvaluation.riskTier}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">Deterministic Score</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#2563EB] dark:text-[#3B82F6]">
                {riskEvaluation.riskScore} / 100
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={acknowledgedDisclosures}
              onChange={(e) => setAcknowledgedDisclosures(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-[#2563EB] focus:ring-[#2563EB]"
            />
            <span>
              I acknowledge FinSight provides analytical and educational wealth tracking only, and that official KYC / investment execution requires a SEBI-registered intermediary.
            </span>
          </label>

          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              ← Back
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleSaveProfile()}
                className="rounded-lg bg-[#059669] hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Save KYC Readiness Profile
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Next: Google Forms Sync →
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Step 4: Google Forms Integration */}
      {step === 4 && (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Step 4: Google Forms KYC &amp; Suitability Integration
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Create or link a Google Form in your Google Drive to collect structured investor suitability answers and sync responses straight into FinSight.
              </p>
            </div>
            <span
              className={`rounded border px-2.5 py-0.5 text-[11px] font-semibold ${
                workspaceAccessToken
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {workspaceAccessToken ? 'Workspace OAuth Active' : 'Forms OAuth Disconnected'}
            </span>
          </div>

          {formsMessage && (
            <div
              role="status"
              className={`rounded-lg border px-4 py-2.5 text-xs ${
                formsMessage.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              {formsMessage.text}
            </div>
          )}

          {!workspaceAccessToken ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-6 text-center space-y-4">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Connect Your Google Account to Enable Google Forms Sync
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                Uses client-side Google OAuth with Google Forms &amp; Drive scopes (<code className="font-mono">forms.body</code>, <code className="font-mono">forms.responses.readonly</code>, <code className="font-mono">drive.file</code>). Tokens remain strictly in memory for your active session and are never persisted to storage.
              </p>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => void handleConnectGoogleForms()}
                  disabled={formsLoading}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {formsLoading ? 'Connecting...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmModal({ open: true, action: 'create' })}
                  disabled={formsLoading || isDemoSandbox}
                  className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Create FinSight KYC Google Form
                </button>
                <button
                  type="button"
                  onClick={() => void handleConnectGoogleForms()}
                  disabled={formsLoading}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Reconnect OAuth
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label htmlFor="gf-form-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Linked Google Form ID
                  </label>
                  <input
                    id="gf-form-id"
                    type="text"
                    value={linkedFormId}
                    onChange={(e) => setLinkedFormId(e.target.value)}
                    placeholder="Paste existing Form ID or create one above"
                    className="form-input w-full font-mono text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleInspectLinkedForm()}
                    disabled={formsLoading || !linkedFormId.trim()}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40"
                  >
                    Inspect Form
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleImportResponses()}
                    disabled={formsLoading || !linkedFormId.trim()}
                    className="flex-1 rounded-lg bg-[#059669] hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Sync Responses
                  </button>
                </div>
              </div>

              {(linkedFormUrl || formSummary) && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1426] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formSummary?.title || 'Linked KYC Google Form'}
                    </span>
                    {linkedFormUrl && (
                      <a
                        href={linkedFormUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#2563EB] dark:text-blue-400 font-semibold hover:underline"
                      >
                        Open Responder Form ↗
                      </a>
                    )}
                  </div>

                  {formSummary && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <input
                        type="text"
                        value={editFormTitle}
                        onChange={(e) => setEditFormTitle(e.target.value)}
                        aria-label="Edit Google Form title"
                        placeholder="Form Title"
                        className="form-input text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editFormDesc}
                          onChange={(e) => setEditFormDesc(e.target.value)}
                          aria-label="Edit Google Form description"
                          placeholder="Form Description"
                          className="form-input flex-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setConfirmModal({ open: true, action: 'update' })}
                          disabled={formsLoading || !editFormTitle.trim()}
                          className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Update Header
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              ← Back to Suitability Score
            </button>
            <button
              type="button"
              onClick={() => handleSaveProfile()}
              className="rounded-lg bg-[#059669] hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Finalize &amp; Save Profile
            </button>
          </div>
        </Card>
      )}

      {/* Explicit Confirmation Modal Before Creating/Modifying User's Google Form */}
      {confirmModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gf-confirm-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B2E] p-6 shadow-2xl space-y-4">
            <h4 id="gf-confirm-title" className="text-lg font-bold text-slate-900 dark:text-white">
              {confirmModal.action === 'create'
                ? 'Create Google Form in Your Drive?'
                : 'Update Google Form Details?'}
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmModal.action === 'create'
                ? 'FinSight will create a new 5-question Investor KYC & Suitability questionnaire in your Google Drive using your authorized session token.'
                : `FinSight will update the title and description of Google Form ID "${linkedFormId}" in your Google Drive.`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(DEFAULT_CONFIRM_MODAL)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmedGoogleFormMutation()}
                className="rounded-lg bg-[#2563EB] hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm &amp; Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KycOnboarding;
