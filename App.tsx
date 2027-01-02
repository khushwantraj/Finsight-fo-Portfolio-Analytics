import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import CommandPalette from './components/CommandPalette';
import Dashboard from './components/Dashboard';
import WatchlistView from './components/WatchlistView';
import PersonalInflationCalculator from './components/PersonalInflationCalculator';
import InvestmentPortfolio from './components/InvestmentPortfolio';
import InvestmentRealityCheck from './components/InvestmentRealityCheck';
import AiAdvisor from './components/AiAdvisor';
import EmergencyFundTool from './components/EmergencyFundTool';
import AccountPage from './components/AccountPage';
import KycOnboarding from './components/KycOnboarding';
import DataQualityCentre from './components/DataQualityCentre';
import Disclaimer from './components/Disclaimer';
import Chatbot from './components/Chatbot';
import VoiceAssistant from './components/VoiceAssistant';
import PremiumLockPage from './components/PremiumLockPage';
import Homepage from './components/Homepage';
import WealthTrajectory3D from './components/WealthTrajectory3D';
import ResearchOverview from './components/research/ResearchOverview';
import FundUniverseView from './components/research/FundUniverseView';
import FundDetailView from './components/research/FundDetailView';
import ResearchMandatesView from './components/research/ResearchMandatesView';
import ResearchCollectionsView from './components/research/ResearchCollectionsView';
import ResearchDocumentsView from './components/research/ResearchDocumentsView';
import ResearchDataQualityView from './components/research/ResearchDataQualityView';
import ResearchSettingsView from './components/research/ResearchSettingsView';
import ResearchShowcaseView from './components/research/ResearchShowcaseView';
import QuantitativeScreenerView from './components/research/QuantitativeScreenerView';
import ScreeningResultsView from './components/research/ScreeningResultsView';
import SensitivityAnalysisView from './components/research/SensitivityAnalysisView';
import ResearchShortlistView from './components/research/ResearchShortlistView';
import FinancialMethodologyView from './components/research/FinancialMethodologyView';
import InvestmentComparisonView from './components/research/InvestmentComparisonView';
import ResearchEvidenceTracker from './components/research/ResearchEvidenceTracker';
import ResearchFindingsView from './components/research/ResearchFindingsView';
import ResearchReportPreview from './components/research/ResearchReportPreview';
import AmfiAddModal from './components/research/AmfiAddModal';
import ManualSecurityModal from './components/research/ManualSecurityModal';
import ResearchImportModal, { applyImportBatchToState } from './components/research/ResearchImportModal';

import type {
  Expense,
  Investment,
  Page,
  PersonalFinanceData,
  AiMode,
  User,
  SupportedCurrency,
  ThemePreference,
  VerifiedPricePoint,
  ImportedInflationRate,
  VerifiedMarketState,
  WatchlistItem,
  KycProfile,
  WorkspaceMode,
} from './types';
import type {
  AnalystFindingRecord,
  BenchmarkRecord,
  DueDiligenceQuestion,
  EvidenceChecklistStatus,
  ExchangeListing,
  FreshnessPolicy,
  FundShareClass,
  FundStrategy,
  HistoricalNavSeries,
  InvestmentMandate,
  ResearchCandidateLead,
  ResearchCollection,
  ResearchDocument,
  ResearchFilterState,
  ResearchPersistenceStatus,
  ResearchPreferences,
  ResearchShortlist,
  ResearchWorkspaceState,
  ScreeningMethodology,
  ScreeningRunSnapshot,
  StrategyScreeningResult,
} from './types/research';
import {
  DEFAULT_RESEARCH_FILTERS,
  createInitialResearchState,
  createPublicCaseStudyDemoState,
} from './data/researchSeed';
import {
  createPreliminaryDiscoveryLeads,
  WORKSPACE_MODE_LABELS,
} from './data/researchCandidates';
import {
  clearLocalResearchState,
  loadLocalResearchState,
  saveLocalResearchState,
} from './services/researchStorage';
import {
  generateResearchId,
} from './utils/researchEngine';
import { computeResearchAudit } from './utils/research/researchQuality';
import { ExpenseCategory } from './types';
import { DEFAULT_INVESTMENT_TYPES, GUEST_DEFAULT_USER } from './constants';
import {
  DEMO_SANDBOX_EXPENSES,
  DEMO_SANDBOX_INVESTMENTS,
  DEMO_SANDBOX_PRICE_HISTORY,
  DEMO_SANDBOX_USER,
} from './data/demoSandbox';
import {
  calculatePersonalFinanceData,
  setCurrency as setEngineCurrency,
  setFxUsdToInr as setEngineFxUsdToInr,
} from './utils/calculations';
import { buildWorkspaceBackupJson, type ParsedWorkspaceBackup } from './utils/portfolioAnalytics';
import {
  fetchAmfiSchemeNavSeries,
  fetchVerifiedFxRate,
  fetchVerifiedIndiaCpi,
} from './services/marketDataService';
import { getLatestStockQuote } from './services/alphaVantageService';
import { buildDataQualityRegistry, type ProviderTelemetry } from './services/dataQualityService';
import { logEvent } from './services/loggingService';
import {
  auth,
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  logOut,
  signInWithGoogle,
} from './lib/firebase';
import {
  createExpenseDoc,
  createInvestmentDoc,
  deleteExpenseDoc,
  deleteInvestmentDoc,
  deleteWatchlistItemDoc,
  ensureAndLoadWorkspace,
  importLocalWorkspaceToCloud,
  renameInvestmentCategoryInCloud,
  saveBudgets,
  saveImportedInflationBatch,
  saveInvestmentCategories,
  saveKycProfile,
  saveVerifiedPricesBatch,
  saveWatchlistItemDoc,
  updateExpenseDoc,
  updateInvestmentDoc,
  updateUserProfileFields,
} from './services/firestoreService';

function loadStoredState<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function loadThemePreference(): ThemePreference {
  try {
    const raw = localStorage.getItem('finsight_theme');
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function buildDefaultKycProfile(user: User): KycProfile {
  return (
    user.kycProfile || {
      status: 'not_started',
      residencyCity: user.city || 'Mumbai',
      annualIncomeBracket: '5L-15L',
      horizonYears: 10,
      drawdownTolerance: 'Moderate',
      riskScore: 60,
      riskTier: 'Moderately Aggressive',
      acknowledgedDisclosures: false,
      updatedAt: new Date().toISOString(),
    }
  );
}

function getFriendlyError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(error.message) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'Your account does not have permission to update this record.';
      }
      return parsed.error;
    }
  } catch {
    if (error.message.includes('popup-closed-by-user')) {
      return 'Sign-in popup was closed before finishing.';
    }
    if (error.message.includes('popup-blocked')) {
      return 'Sign-in popup was blocked by the browser. Please allow popups and try again.';
    }
    return error.message || fallback;
  }
  return fallback;
}

const INITIAL_TELEMETRY: ProviderTelemetry = {
  failedCalls: 0,
  lastSuccess: null,
  lastError: null,
  rateLimited: false,
  rateLimitMessage: null,
};

const App: React.FC = () => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [workspaceAccessToken, setWorkspaceAccessToken] = useState<string | null>(() =>
    getWorkspaceAccessToken()
  );

  // Design system chrome: Theme, Collapsible Sidebar, Command Palette
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadStoredState('finsight_sidebar_collapsed', false)
  );
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<User>(() =>
    loadStoredState('finsight_user', GUEST_DEFAULT_USER)
  );
  const [activePage, setActivePage] = useState<Page>(() => {
    try {
      const hashRouteMap: Record<string, Page> = {
        '#/research/showcase': 'researchShowcase',
        '#/research/overview': 'researchOverview',
        '#/research/universe': 'fundUniverse',
        '#/research/screener': 'quantitativeScreener',
        '#/research/results': 'screeningResults',
        '#/research/shortlist': 'researchShortlist',
        '#/research/sensitivity': 'sensitivityAnalysis',
        '#/research/methodology': 'researchMethodology',
        '#/research/mandates': 'researchMandates',
        '#/research/collections': 'researchCollections',
        '#/research/documents': 'researchDocuments',
        '#/research/quality': 'researchDataQuality',
        '#/research/settings': 'researchSettings',
        '#/research/comparison': 'fundComparison',
        '#/research/evidence': 'researchEvidence',
        '#/research/findings': 'researchFindings',
        '#/research/report': 'researchReport',
      };
      const hash = window.location.hash.split('?')[0].toLowerCase();
      if (hashRouteMap[hash]) return hashRouteMap[hash];
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'dashboard';
    } catch {
      // ignore URL parsing errors
    }
    return 'homepage';
  });
  const [expenses, setExpenses] = useState<Expense[]>(() => loadStoredState('finsight_expenses', []));
  const [investments, setInvestments] = useState<Investment[]>(() =>
    loadStoredState('finsight_investments', [])
  );
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    loadStoredState('finsight_watchlist', [])
  );
  const [investmentCategories, setInvestmentCategories] = useState<string[]>(() =>
    loadStoredState('finsight_inv_categories', DEFAULT_INVESTMENT_TYPES)
  );
  const [initialAiMode, setInitialAiMode] = useState<AiMode | null>(null);
  const [budgets, setBudgets] = useState<Partial<Record<ExpenseCategory, number>>>(() =>
    loadStoredState('finsight_budgets', {})
  );
  const [currency, setCurrencyState] = useState<SupportedCurrency>('INR');
  const [hasLocalDataToImport, setHasLocalDataToImport] = useState(false);

  // Verified external & CSV datasets (never mixed with Demo Sandbox)
  const [verifiedPrices, setVerifiedPrices] = useState<VerifiedPricePoint[]>(() =>
    loadStoredState('finsight_verified_prices', [])
  );
  const [importedInflation, setImportedInflation] = useState<ImportedInflationRate[]>(() =>
    loadStoredState('finsight_imported_inflation', [])
  );
  const [isDemoSandbox, setIsDemoSandbox] = useState(false);

  const [marketState, setMarketState] = useState<VerifiedMarketState>({
    fxUsdToInr: null,
    fxObservationDate: null,
    fxSource: 'European Central Bank (Frankfurter API)',
    fxLastSynced: null,
    fxError: null,
    officialIndiaCpi: null,
    officialCpiYear: null,
    officialCpiSource: 'World Bank Open Data (Official India CPI)',
    officialCpiLastSynced: null,
    officialCpiError: null,
  });
  const [isSyncingFx, setIsSyncingFx] = useState(false);
  const [isSyncingCpi, setIsSyncingCpi] = useState(false);
  const [isRefreshingQuotes, setIsRefreshingQuotes] = useState(false);

  const [alphaVantageTelemetry, setAlphaVantageTelemetry] =
    useState<ProviderTelemetry>(INITIAL_TELEMETRY);
  const [amfiTelemetry, setAmfiTelemetry] = useState<ProviderTelemetry>(INITIAL_TELEMETRY);
  const [geminiTelemetry, setGeminiTelemetry] = useState<ProviderTelemetry>(INITIAL_TELEMETRY);

  // Dual-Workspace & Isolated Research State (separate from Personal & Demo Sandbox)
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(() => {
    try {
      const hash = window.location.hash.toLowerCase();
      if (hash.startsWith('#/research/')) return 'research';
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'personal';
      const saved = localStorage.getItem('finsight_workspace_mode');
      return saved === 'research' ? 'research' : 'personal';
    } catch {
      return 'personal';
    }
  });
  const [isResearchDemoMode, setIsResearchDemoMode] = useState<boolean>(() => {
    try {
      return window.location.hash.toLowerCase().startsWith('#/research/showcase');
    } catch {
      return false;
    }
  });
  const [localResearchState, setLocalResearchState] = useState<ResearchWorkspaceState>(() =>
    createInitialResearchState()
  );
  // Immutable deep-frozen Published Research Showcase — NEVER mutated by visitors or sandbox actions
  const [publishedShowcaseState] = useState<ResearchWorkspaceState>(() => {
    const deepFreeze = <T,>(obj: T): T => {
      if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
        Object.freeze(obj);
        for (const value of Object.values(obj as Record<string, unknown>)) {
          deepFreeze(value);
        }
      }
      return obj;
    };
    return deepFreeze(createPublicCaseStudyDemoState());
  });
  // Separate temporary Research Sandbox session — isolated from both Published Showcase and Private Workspace
  const [sandboxResearchState, setSandboxResearchState] = useState<ResearchWorkspaceState>(() =>
    createPublicCaseStudyDemoState()
  );
  const [researchHydrated, setResearchHydrated] = useState(false);
  const [researchPersistenceStatus, setResearchPersistenceStatus] =
    useState<ResearchPersistenceStatus>('saved_local');
  const [researchPersistenceBackend, setResearchPersistenceBackend] = useState<string>('indexeddb');
  const [researchFilters, setResearchFilters] = useState<ResearchFilterState>({
    ...DEFAULT_RESEARCH_FILTERS,
  });
  const [activeFundId, setActiveFundId] = useState<string | null>(null);
  const [activeShareClassId, setActiveShareClassId] = useState<string | undefined>(undefined);
  const [isAmfiModalOpen, setIsAmfiModalOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isResearchImportOpen, setIsResearchImportOpen] = useState(false);

  const isAuthenticated = Boolean(firebaseUser);

  // Hydrate local Research workspace from IndexedDB (never touches Personal storage)
  useEffect(() => {
    let active = true;
    void loadLocalResearchState().then((res) => {
      if (!active) return;
      setLocalResearchState(res.state);
      setResearchPersistenceStatus(res.status);
      setResearchPersistenceBackend(res.backend);
      setResearchHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('finsight_workspace_mode', workspaceMode);
    } catch {
      // ignore storage errors
    }
  }, [workspaceMode]);

  useEffect(() => {
    if (!researchHydrated || isResearchDemoMode) return;
    void saveLocalResearchState(localResearchState).then((res) => {
      setResearchPersistenceStatus(res.status);
      setResearchPersistenceBackend(res.backend);
    });
  }, [researchHydrated, isResearchDemoMode, localResearchState]);

  const isViewingPublishedShowcase = activePage === 'researchShowcase';
  const rawActiveResearchState = isViewingPublishedShowcase
    ? publishedShowcaseState
    : isResearchDemoMode
      ? sandboxResearchState
      : localResearchState;
  const fallbackDiscoveryLeads = useMemo(() => createPreliminaryDiscoveryLeads(), []);
  const activeResearchState = useMemo(() => {
    if (isViewingPublishedShowcase) return rawActiveResearchState;
    if (rawActiveResearchState.discoveryLeads && rawActiveResearchState.discoveryLeads.length > 0) {
      return rawActiveResearchState;
    }
    return { ...rawActiveResearchState, discoveryLeads: fallbackDiscoveryLeads };
  }, [isViewingPublishedShowcase, rawActiveResearchState, fallbackDiscoveryLeads]);
  const setActiveResearchState = useCallback(
    (updater: (prev: ResearchWorkspaceState) => ResearchWorkspaceState) => {
      // Strictly block ANY mutation against the frozen Published Showcase snapshot
      if (isResearchDemoMode) {
        setSandboxResearchState(updater);
      } else {
        setLocalResearchState(updater);
      }
    },
    [isResearchDemoMode]
  );

  const researchAudit = useMemo(
    () => computeResearchAudit(activeResearchState),
    [activeResearchState]
  );
  const researchWarnings = researchAudit.legacyWarnings;

  // Refresh-safe hash routing synchronization for deep-linked Research routes
  useEffect(() => {
    const pageToHash: Partial<Record<Page, string>> = {
      researchShowcase: '#/research/showcase',
      researchOverview: '#/research/overview',
      fundUniverse: '#/research/universe',
      quantitativeScreener: '#/research/screener',
      screeningResults: '#/research/results',
      researchShortlist: '#/research/shortlist',
      sensitivityAnalysis: '#/research/sensitivity',
      researchMethodology: '#/research/methodology',
      researchMandates: '#/research/mandates',
      researchCollections: '#/research/collections',
      researchDocuments: '#/research/documents',
      researchDataQuality: '#/research/quality',
      researchSettings: '#/research/settings',
      fundComparison: '#/research/comparison',
      researchEvidence: '#/research/evidence',
      researchFindings: '#/research/findings',
      researchReport: '#/research/report',
    };
    const nextHash = pageToHash[activePage];
    if (nextHash && window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    } else if (!nextHash && window.location.hash.startsWith('#/research/')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [activePage]);

  useEffect(() => {
    const hashToPage: Record<string, Page> = {
      '#/research/showcase': 'researchShowcase',
      '#/research/overview': 'researchOverview',
      '#/research/universe': 'fundUniverse',
      '#/research/screener': 'quantitativeScreener',
      '#/research/results': 'screeningResults',
      '#/research/shortlist': 'researchShortlist',
      '#/research/sensitivity': 'sensitivityAnalysis',
      '#/research/methodology': 'researchMethodology',
      '#/research/mandates': 'researchMandates',
      '#/research/collections': 'researchCollections',
      '#/research/documents': 'researchDocuments',
      '#/research/quality': 'researchDataQuality',
      '#/research/settings': 'researchSettings',
      '#/research/comparison': 'fundComparison',
      '#/research/evidence': 'researchEvidence',
      '#/research/findings': 'researchFindings',
      '#/research/report': 'researchReport',
    };
    const onHashChange = () => {
      const h = window.location.hash.split('?')[0].toLowerCase();
      const target = hashToPage[h];
      if (target) {
        setWorkspaceMode('research');
        if (target === 'researchShowcase') {
          setIsResearchDemoMode(true);
        }
        setActivePage(target);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSwitchWorkspace = useCallback((mode: WorkspaceMode) => {
    setWorkspaceMode(mode);
    if (mode === 'research') {
      setActivePage('researchOverview');
    } else {
      setIsResearchDemoMode(false);
      setActivePage('dashboard');
    }
  }, []);

  const handleExploreResearchCaseStudy = useCallback(() => {
    setWorkspaceMode('research');
    setIsResearchDemoMode(true);
    setActivePage('researchShowcase');
  }, []);

  const handleStartResearchSandbox = useCallback(() => {
    setWorkspaceMode('research');
    setIsResearchDemoMode(true);
    setActivePage('quantitativeScreener');
    setStatusBanner(
      'Research Sandbox — Temporary Session started. Changes stay isolated and never alter the Published Research Showcase.'
    );
  }, []);

  const handleResetResearchSandbox = useCallback(() => {
    setSandboxResearchState(createPublicCaseStudyDemoState());
    setStatusBanner('Research Sandbox reset to clean baseline. Published Research Showcase remains unchanged.');
  }, []);

  const handleCreatePrivateCopyFromShowcase = useCallback(() => {
    const sourceState = isViewingPublishedShowcase ? publishedShowcaseState : activeResearchState;
    const cloned = JSON.parse(JSON.stringify(sourceState)) as ResearchWorkspaceState;
    cloned.lastRefreshedAt = new Date().toISOString();
    setLocalResearchState(cloned);
    setIsResearchDemoMode(false);
    setWorkspaceMode('research');
    setActivePage('researchOverview');
    setStatusBanner(
      'Created a private editable copy in your local Research Workspace (isolated from Personal Finance and Public Showcase).'
    );
  }, [activeResearchState, isViewingPublishedShowcase, publishedShowcaseState]);

  const handleSaveAmfiInstrument = useCallback(
    (params: {
      strategy: FundStrategy;
      shareClass: FundShareClass;
      navSeries: HistoricalNavSeries;
      isNewStrategy: boolean;
    }) => {
      setActiveResearchState((prev) => {
        const nextStrategies = params.isNewStrategy
          ? [params.strategy, ...prev.strategies]
          : prev.strategies.map((s) =>
              s.strategyId === params.strategy.strategyId ? params.strategy : s
            );
        const alreadyHasSc = prev.shareClasses.some(
          (c) =>
            c.amfiSchemeCode &&
            params.shareClass.amfiSchemeCode &&
            c.amfiSchemeCode === params.shareClass.amfiSchemeCode
        );
        const nextShareClasses = alreadyHasSc
          ? prev.shareClasses.map((c) =>
              c.amfiSchemeCode === params.shareClass.amfiSchemeCode ? params.shareClass : c
            )
          : [params.shareClass, ...prev.shareClasses];
        return {
          ...prev,
          strategies: nextStrategies,
          shareClasses: nextShareClasses,
          navSeries: {
            ...prev.navSeries,
            [params.shareClass.shareClassId]: params.navSeries,
          },
          lastRefreshedAt: new Date().toISOString(),
        };
      });
      setStatusBanner(
        `Added ${params.shareClass.shareClassName} (AMFI:${params.shareClass.amfiSchemeCode}) to Research Universe with ${params.navSeries.observations.length} verified NAV observations.`
      );
    },
    [setActiveResearchState]
  );

  const handleManualSecuritySave = useCallback(
    (params: { strategy?: FundStrategy; shareClass?: FundShareClass; listing?: ExchangeListing }) => {
      setActiveResearchState((prev) => ({
        ...prev,
        strategies: params.strategy ? [params.strategy, ...prev.strategies] : prev.strategies,
        shareClasses: params.shareClass ? [params.shareClass, ...prev.shareClasses] : prev.shareClasses,
        listings: params.listing ? [params.listing, ...prev.listings] : prev.listings,
        lastRefreshedAt: new Date().toISOString(),
      }));
      setStatusBanner('Saved instrument to Security Master.');
    },
    [setActiveResearchState]
  );

  const handleOpenFundDetail = useCallback((strategyId: string, shareClassId?: string) => {
    setWorkspaceMode('research');
    setActiveFundId(strategyId);
    setActiveShareClassId(shareClassId);
    setActivePage('fundDetail');
  }, []);

  const handleAddStrategyToCollection = useCallback(
    (collectionId: string, strategyId: string, shareClassId?: string) => {
      const nowIso = new Date().toISOString();
      setActiveResearchState((prev) => ({
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.collectionId !== collectionId) return c;
          if (c.instruments.some((i) => i.strategyId === strategyId)) return c;
          return {
            ...c,
            instruments: [
              ...c.instruments,
              { strategyId, shareClassId, addedAt: nowIso, status: 'Included' },
            ],
            history: [
              { timestamp: nowIso, action: 'added_fund', detail: `Added ${strategyId}` },
              ...c.history,
            ],
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [setActiveResearchState]
  );

  const handleBulkAddToCollection = useCallback(
    (collectionId: string, strategyIds: string[]) => {
      strategyIds.forEach((sid) => handleAddStrategyToCollection(collectionId, sid));
    },
    [handleAddStrategyToCollection]
  );

  const handleLinkMandate = useCallback(
    (mandateId: string, strategyId: string) => {
      const nowIso = new Date().toISOString();
      setActiveResearchState((prev) => ({
        ...prev,
        mandates: prev.mandates.map((m) =>
          m.mandateId !== mandateId || m.linkedStrategyIds.includes(strategyId)
            ? m
            : { ...m, linkedStrategyIds: [...m.linkedStrategyIds, strategyId], updatedAt: nowIso }
        ),
      }));
    },
    [setActiveResearchState]
  );

  const handleAddResearchNote = useCallback(
    (strategyId: string, shareClassId: string | undefined, content: string) => {
      const nowIso = new Date().toISOString();
      setActiveResearchState((prev) => ({
        ...prev,
        notes: [
          {
            noteId: generateResearchId('note'),
            strategyId,
            shareClassId,
            author: 'Research Analyst',
            content,
            createdAt: nowIso,
          },
          ...prev.notes,
        ],
      }));
    },
    [setActiveResearchState]
  );

  const handleSaveMandate = useCallback(
    (m: InvestmentMandate) => {
      setActiveResearchState((prev) => ({ ...prev, mandates: [m, ...prev.mandates] }));
    },
    [setActiveResearchState]
  );

  const handleUpdateMandate = useCallback(
    (m: InvestmentMandate, changeSummary: string) => {
      setActiveResearchState((prev) => ({
        ...prev,
        mandates: prev.mandates.map((old) => {
          if (old.mandateId !== m.mandateId) return old;
          const nextVer = old.versions.length + 1;
          const snap = { ...m } as Omit<InvestmentMandate, 'versions'> & { versions?: unknown };
          delete snap.versions;
          return {
            ...m,
            versions: [
              ...old.versions,
              {
                version: nextVer,
                createdAt: new Date().toISOString(),
                changeSummary,
                snapshot: snap,
              },
            ],
          };
        }),
      }));
    },
    [setActiveResearchState]
  );

  const handleSaveCollection = useCallback(
    (col: ResearchCollection) => {
      setActiveResearchState((prev) => {
        const exists = prev.collections.some((c) => c.collectionId === col.collectionId);
        return {
          ...prev,
          collections: exists
            ? prev.collections.map((c) => (c.collectionId === col.collectionId ? col : c))
            : [col, ...prev.collections],
        };
      });
    },
    [setActiveResearchState]
  );

  const handleSaveDocument = useCallback(
    (doc: ResearchDocument) => {
      setActiveResearchState((prev) => {
        const exists = prev.documents.some((d) => d.documentId === doc.documentId);
        return {
          ...prev,
          documents: exists
            ? prev.documents.map((d) => (d.documentId === doc.documentId ? doc : d))
            : [doc, ...prev.documents],
        };
      });
    },
    [setActiveResearchState]
  );

  const handleUpdateResearchPreferences = useCallback(
    (prefs: ResearchPreferences) => {
      setActiveResearchState((prev) => ({ ...prev, preferences: prefs }));
    },
    [setActiveResearchState]
  );

  const handleUpdateRiskFreeRate = useCallback(
    (ratePct: number | null, source: string) => {
      setActiveResearchState((prev) => ({
        ...prev,
        riskFreeRatePct: ratePct,
        riskFreeRateSource: source,
        lastRefreshedAt: new Date().toISOString(),
      }));
      setStatusBanner(
        ratePct === null
          ? 'Cleared Risk-Free Rate — Sharpe, Treynor, M-Squared, and Alpha will display N/A.'
          : `Updated Risk-Free Rate to ${ratePct.toFixed(2)}% (${source || 'Manual'}).`
      );
    },
    [setActiveResearchState]
  );

  const handleUpdateFreshnessPolicy = useCallback(
    (policy: FreshnessPolicy) => {
      setActiveResearchState((prev) => ({
        ...prev,
        freshnessPolicy: policy,
        lastRefreshedAt: new Date().toISOString(),
      }));
      setStatusBanner('Updated NAV freshness thresholds.');
    },
    [setActiveResearchState]
  );

  const handleSaveBenchmark = useCallback(
    (bm: BenchmarkRecord) => {
      setActiveResearchState((prev) => {
        const list = prev.benchmarks || [];
        const exists = list.some((b) => b.benchmarkId === bm.benchmarkId);
        return {
          ...prev,
          benchmarks: exists
            ? list.map((b) => (b.benchmarkId === bm.benchmarkId ? bm : b))
            : [bm, ...list],
          lastRefreshedAt: new Date().toISOString(),
        };
      });
      setStatusBanner(`Saved benchmark "${bm.name}".`);
    },
    [setActiveResearchState]
  );

  const handleDeleteBenchmark = useCallback(
    (benchmarkId: string) => {
      setActiveResearchState((prev) => ({
        ...prev,
        benchmarks: (prev.benchmarks || []).filter((b) => b.benchmarkId !== benchmarkId),
        lastRefreshedAt: new Date().toISOString(),
      }));
      setStatusBanner('Removed benchmark from registry.');
    },
    [setActiveResearchState]
  );

  const handleSaveMethodology = useCallback(
    (m: ScreeningMethodology) => {
      setActiveResearchState((prev) => {
        const list = prev.methodologies || [];
        const exists = list.some((x) => x.methodologyId === m.methodologyId);
        return {
          ...prev,
          methodologies: exists
            ? list.map((x) => (x.methodologyId === m.methodologyId ? m : x))
            : [m, ...list],
          activeMethodologyId: m.methodologyId,
          lastRefreshedAt: new Date().toISOString(),
        };
      });
      setStatusBanner(`Saved screening methodology "${m.name}".`);
    },
    [setActiveResearchState]
  );

  const handleExecuteScreeningRun = useCallback(
    (run: ScreeningRunSnapshot) => {
      setActiveResearchState((prev) => ({
        ...prev,
        screeningRuns: [run, ...(prev.screeningRuns || [])],
        activeRunId: run.runId,
        lastRefreshedAt: new Date().toISOString(),
      }));
      setStatusBanner(
        `Completed screening run ${run.runId}: ${run.passedCount} passed, ${run.excludedCount} excluded, ${run.insufficientDataCount} insufficient data.`
      );
    },
    [setActiveResearchState]
  );

  const handleSaveShortlist = useCallback(
    (sl: ResearchShortlist) => {
      setActiveResearchState((prev) => {
        const list = prev.shortlists || [];
        const exists = list.some((x) => x.shortlistId === sl.shortlistId);
        return {
          ...prev,
          shortlists: exists
            ? list.map((x) => (x.shortlistId === sl.shortlistId ? sl : x))
            : [sl, ...list],
          lastRefreshedAt: new Date().toISOString(),
        };
      });
    },
    [setActiveResearchState]
  );

  const handleAddResultToShortlist = useCallback(
    (result: StrategyScreeningResult) => {
      const nowIso = new Date().toISOString();
      setActiveResearchState((prev) => {
        const existing = prev.shortlists || [];
        let target: ResearchShortlist;
        if (existing.length === 0) {
          target = {
            shortlistId: generateResearchId('sl'),
            name: 'Primary Research Shortlist',
            asOfDate: nowIso.slice(0, 10),
            items: [],
            snapshots: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        } else {
          target = existing[0];
        }
        if (target.items.some((i) => i.strategyId === result.strategyId)) {
          return prev;
        }
        const updatedTarget: ResearchShortlist = {
          ...target,
          updatedAt: nowIso,
          items: [
            ...target.items,
            {
              strategyId: result.strategyId,
              shareClassId: result.selectedShareClassId ?? undefined,
              addedAt: nowIso,
              originalOutcome: result.outcome,
              inclusionRationale: `Added from screening run ${prev.activeRunId || 'manual'}.`,
              outstandingQuestions: '',
              missingDocuments: '',
              evidenceRequirements: '',
              analystObservations: '',
            },
          ],
        };
        const nextList =
          existing.length === 0
            ? [updatedTarget]
            : existing.map((s, idx) => (idx === 0 ? updatedTarget : s));
        return { ...prev, shortlists: nextList, lastRefreshedAt: nowIso };
      });
      setStatusBanner(`Added "${result.officialName}" to Research Shortlist.`);
    },
    [setActiveResearchState]
  );

  const handleRollbackImportBatch = useCallback(
    (batchId: string) => {
      setActiveResearchState((prev) => {
        const batch = prev.importBatches.find((b) => b.batchId === batchId);
        if (!batch || !batch.rollbackData || batch.rolledBack) return prev;
        const { addedStrategyIds, addedShareClassIds, addedListingIds, addedDocumentIds } =
          batch.rollbackData;
        return {
          ...prev,
          strategies: prev.strategies.filter((s) => !addedStrategyIds.includes(s.strategyId)),
          shareClasses: prev.shareClasses.filter((c) => !addedShareClassIds.includes(c.shareClassId)),
          listings: prev.listings.filter((l) => !addedListingIds.includes(l.listingId)),
          documents: prev.documents.filter((d) => !addedDocumentIds.includes(d.documentId)),
          importBatches: prev.importBatches.map((b) =>
            b.batchId === batchId ? { ...b, rolledBack: true, canRollback: false } : b
          ),
        };
      });
      setStatusBanner(`Rolled back import batch ${batchId}.`);
    },
    [setActiveResearchState]
  );

  const handleResetLocalResearch = useCallback(() => {
    void clearLocalResearchState();
    setLocalResearchState(createInitialResearchState());
    setStatusBanner('Cleared local FinSight Research workspace. Personal finance data is untouched.');
  }, []);

  // Apply light/dark/system theme class on <html> and persist preference
  useEffect(() => {
    try {
      localStorage.setItem('finsight_theme', theme);
    } catch {
      // ignore storage errors
    }

    const mediaQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const applyClass = () => {
      const prefersDark = mediaQuery ? mediaQuery.matches : true;
      const shouldBeDark = theme === 'dark' || (theme === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', shouldBeDark);
    };

    applyClass();

    if (theme === 'system' && mediaQuery) {
      mediaQuery.addEventListener('change', applyClass);
      return () => mediaQuery.removeEventListener('change', applyClass);
    }
    return undefined;
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('finsight_sidebar_collapsed', JSON.stringify(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const cycleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : prev === 'light' ? 'system' : 'dark'));
  }, []);

  const syncFxRate = useCallback(async (): Promise<number | null> => {
    setIsSyncingFx(true);
    const res = await fetchVerifiedFxRate();
    setIsSyncingFx(false);
    if (res.ok && res.usdToInr) {
      setEngineFxUsdToInr(res.usdToInr);
      setMarketState((prev) => ({
        ...prev,
        fxUsdToInr: res.usdToInr!,
        fxObservationDate: res.observationDate || null,
        fxSource: res.source || 'European Central Bank (Frankfurter API)',
        fxLastSynced: res.syncedAt,
        fxError: null,
      }));
      return res.usdToInr;
    } else {
      setEngineFxUsdToInr(null);
      setMarketState((prev) => ({
        ...prev,
        fxError: res.error || 'Failed to sync USD/INR rate.',
      }));
      return null;
    }
  }, []);

  const syncIndiaCpi = useCallback(async (): Promise<void> => {
    setIsSyncingCpi(true);
    const res = await fetchVerifiedIndiaCpi();
    setIsSyncingCpi(false);
    if (res.ok && res.rate !== undefined) {
      setMarketState((prev) => ({
        ...prev,
        officialIndiaCpi: res.rate!,
        officialCpiYear: res.year || null,
        officialCpiSource: res.source || 'World Bank Open Data (Official India CPI)',
        officialCpiLastSynced: res.syncedAt,
        officialCpiError: null,
      }));
    } else {
      setMarketState((prev) => ({
        ...prev,
        officialCpiError: res.error || 'Failed to sync World Bank India CPI.',
      }));
    }
  }, []);

  // Sync verified public macro references (ECB FX + World Bank India CPI) once on startup
  useEffect(() => {
    void syncFxRate();
    void syncIndiaCpi();
  }, [syncFxRate, syncIndiaCpi]);

  // Keep calculation engine currency & FX rate synchronized with React state
  useEffect(() => {
    setEngineCurrency(currency);
  }, [currency]);

  useEffect(() => {
    setEngineFxUsdToInr(marketState.fxUsdToInr);
  }, [marketState.fxUsdToInr]);

  const checkPendingLocalData = useCallback(
    (cloudExpensesCount: number, cloudInvestmentsCount: number) => {
      const localExpenses = loadStoredState<Expense[]>('finsight_expenses', []);
      const localInvestments = loadStoredState<Investment[]>('finsight_investments', []);
      setHasLocalDataToImport(
        cloudExpensesCount === 0 &&
          cloudInvestmentsCount === 0 &&
          (localExpenses.length > 0 || localInvestments.length > 0)
      );
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        clearWorkspaceAccessToken();
        setWorkspaceAccessToken(null);
        setCurrentUser(loadStoredState('finsight_user', GUEST_DEFAULT_USER));
        setExpenses(loadStoredState('finsight_expenses', []));
        setInvestments(loadStoredState('finsight_investments', []));
        setWatchlist(loadStoredState('finsight_watchlist', []));
        setInvestmentCategories(
          loadStoredState('finsight_inv_categories', DEFAULT_INVESTMENT_TYPES)
        );
        setBudgets(loadStoredState('finsight_budgets', {}));
        setVerifiedPrices(loadStoredState('finsight_verified_prices', []));
        setImportedInflation(loadStoredState('finsight_imported_inflation', []));
        setHasLocalDataToImport(false);
        setAuthReady(true);
        return;
      }

      // Guarantee Demo Sandbox turns off automatically upon authenticated sign-in
      setIsDemoSandbox(false);
      setAuthLoading(true);
      setSyncError(null);
      try {
        const workspace = await ensureAndLoadWorkspace(user);
        setCurrentUser(workspace.profile);
        setExpenses(workspace.expenses);
        setInvestments(workspace.investments);
        setWatchlist(workspace.watchlist);
        setInvestmentCategories(workspace.investmentCategories);
        setBudgets(workspace.budgets);
        if (workspace.verifiedPrices.length > 0) {
          setVerifiedPrices(workspace.verifiedPrices);
        }
        if (workspace.importedInflation.length > 0) {
          setImportedInflation(workspace.importedInflation);
        }
        setWorkspaceAccessToken(getWorkspaceAccessToken());
        checkPendingLocalData(workspace.expenses.length, workspace.investments.length);
      } catch (error) {
        setSyncError(getFriendlyError(error, 'Failed to load your saved account data.'));
      } finally {
        setAuthLoading(false);
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [checkPendingLocalData]);

  // Persist signed-out user workspace only (never persist Demo Sandbox!)
  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_user', JSON.stringify(currentUser));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, currentUser]);

  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_expenses', JSON.stringify(expenses));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, expenses]);

  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_investments', JSON.stringify(investments));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, investments]);

  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_watchlist', JSON.stringify(watchlist));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, watchlist]);

  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_inv_categories', JSON.stringify(investmentCategories));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, investmentCategories]);

  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_budgets', JSON.stringify(budgets));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, budgets]);

  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_verified_prices', JSON.stringify(verifiedPrices));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, verifiedPrices]);

  useEffect(() => {
    if (!authReady || isAuthenticated || isDemoSandbox) return;
    try {
      localStorage.setItem('finsight_imported_inflation', JSON.stringify(importedInflation));
    } catch (e) {
      console.error(e);
    }
  }, [authReady, isAuthenticated, isDemoSandbox, importedInflation]);

  // Active workspace selectors (Demo Sandbox strictly isolated from real user data)
  const activeUser = isDemoSandbox ? DEMO_SANDBOX_USER : currentUser;
  const activeExpenses = isDemoSandbox ? DEMO_SANDBOX_EXPENSES : expenses;
  const activeInvestments = isDemoSandbox ? DEMO_SANDBOX_INVESTMENTS : investments;
  const activeVerifiedPrices = isDemoSandbox ? DEMO_SANDBOX_PRICE_HISTORY : verifiedPrices;

  const personalFinanceData: PersonalFinanceData = useMemo(
    () =>
      calculatePersonalFinanceData(
        activeExpenses,
        activeInvestments,
        activeUser?.monthlyIncome || 0,
        investmentCategories,
        activeUser?.incomeTaxRate || 0,
        activeUser?.city,
        {
          importedInflationRates: importedInflation,
          verifiedNationalCpi:
            marketState.officialIndiaCpi !== null
              ? {
                  rate: marketState.officialIndiaCpi,
                  source: `${marketState.officialCpiSource}${
                    marketState.officialCpiYear ? ` (${marketState.officialCpiYear})` : ''
                  }`,
                }
              : null,
        }
      ),
    [
      activeExpenses,
      activeInvestments,
      activeUser?.monthlyIncome,
      investmentCategories,
      activeUser?.incomeTaxRate,
      activeUser?.city,
      importedInflation,
      marketState.officialIndiaCpi,
      marketState.officialCpiSource,
      marketState.officialCpiYear,
    ]
  );

  const dataQualityProviders = useMemo(
    () =>
      buildDataQualityRegistry({
        investments: activeInvestments,
        verifiedPrices: activeVerifiedPrices,
        importedInflation,
        marketState,
        alphaVantageTelemetry,
        amfiTelemetry,
        geminiTelemetry,
        isAuthenticated,
        isDemoSandbox,
      }),
    [
      activeInvestments,
      activeVerifiedPrices,
      importedInflation,
      marketState,
      alphaVantageTelemetry,
      amfiTelemetry,
      geminiTelemetry,
      isAuthenticated,
      isDemoSandbox,
    ]
  );

  const handleSignIn = async () => {
    setAuthLoading(true);
    setSyncError(null);
    try {
      await signInWithGoogle();
      setWorkspaceAccessToken(getWorkspaceAccessToken());
    } catch (error) {
      setSyncError(getFriendlyError(error, 'Unable to sign in right now.'));
      setAuthLoading(false);
    }
  };

  const handleConnectWorkspace = async (): Promise<string | null> => {
    setSyncError(null);
    try {
      const res = await connectGoogleWorkspace();
      setWorkspaceAccessToken(res.accessToken);
      return res.accessToken;
    } catch (error) {
      setSyncError(getFriendlyError(error, 'Unable to authorize Google Workspace / Forms access.'));
      return null;
    }
  };

  const handleSignOut = async () => {
    setSyncError(null);
    try {
      await logOut();
      setWorkspaceAccessToken(null);
    } catch (error) {
      setSyncError(getFriendlyError(error, 'Unable to sign out right now.'));
    }
  };

  const handleImportLocalData = async () => {
    if (!firebaseUser) return;
    setAuthLoading(true);
    setSyncError(null);
    try {
      const localExpenses = loadStoredState<Expense[]>('finsight_expenses', []);
      const localInvestments = loadStoredState<Investment[]>('finsight_investments', []);
      const localBudgets = loadStoredState<Partial<Record<ExpenseCategory, number>>>(
        'finsight_budgets',
        {}
      );
      const localCategories = loadStoredState<string[]>(
        'finsight_inv_categories',
        DEFAULT_INVESTMENT_TYPES
      );
      await importLocalWorkspaceToCloud(
        firebaseUser.uid,
        localExpenses,
        localInvestments,
        localBudgets,
        localCategories
      );
      const workspace = await ensureAndLoadWorkspace(firebaseUser);
      setCurrentUser(workspace.profile);
      setExpenses(workspace.expenses);
      setInvestments(workspace.investments);
      setWatchlist(workspace.watchlist);
      setInvestmentCategories(workspace.investmentCategories);
      setBudgets(workspace.budgets);
      setHasLocalDataToImport(false);
    } catch (error) {
      setSyncError(getFriendlyError(error, 'Could not import your previous local records.'));
    } finally {
      setAuthLoading(false);
    }
  };

  const blockIfSandbox = () => {
    if (!isDemoSandbox) return false;
    setStatusBanner(
      'Demo Sandbox is read-only to protect your real portfolio. Exit Demo Sandbox to edit or save changes.'
    );
    return true;
  };

  const updateCurrentUser = (updatedFields: Partial<User>) => {
    if (blockIfSandbox()) return;
    const previous = currentUser;
    setCurrentUser((prev) => ({ ...prev, ...updatedFields }));
    logEvent(activePage, 'update_user_profile', updatedFields);
    if (firebaseUser) {
      const allowedProfileFields: Partial<
        Pick<User, 'name' | 'email' | 'picture' | 'incomeTaxRate' | 'monthlyIncome' | 'city'>
      > = {};
      if (updatedFields.name !== undefined) allowedProfileFields.name = updatedFields.name;
      if (updatedFields.email !== undefined) allowedProfileFields.email = updatedFields.email;
      if (updatedFields.picture !== undefined) allowedProfileFields.picture = updatedFields.picture;
      if (updatedFields.incomeTaxRate !== undefined) {
        allowedProfileFields.incomeTaxRate = updatedFields.incomeTaxRate;
      }
      if (updatedFields.monthlyIncome !== undefined) {
        allowedProfileFields.monthlyIncome = updatedFields.monthlyIncome;
      }
      if (updatedFields.city !== undefined) allowedProfileFields.city = updatedFields.city;

      if (Object.keys(allowedProfileFields).length > 0) {
        void updateUserProfileFields(firebaseUser.uid, allowedProfileFields).catch((error) => {
          setCurrentUser(previous);
          setSyncError(getFriendlyError(error, 'Failed to save profile changes.'));
        });
      }
    }
  };

  const handleSaveKycProfile = (profile: KycProfile) => {
    if (blockIfSandbox()) return;
    const previous = currentUser;
    setCurrentUser((prev) => ({
      ...prev,
      city: profile.residencyCity,
      kycProfile: profile,
    }));
    logEvent(activePage, 'update_kyc_profile', {
      status: profile.status,
      riskTier: profile.riskTier,
      hasLinkedForm: Boolean(profile.linkedFormId),
    });
    if (firebaseUser) {
      void saveKycProfile(firebaseUser.uid, profile).catch((error) => {
        setCurrentUser(previous);
        setSyncError(getFriendlyError(error, 'Failed to save KYC profile to cloud.'));
      });
    }
  };

  const addExpense = (expense: Omit<Expense, 'id' | 'date'>) => {
    if (blockIfSandbox()) return;
    const newExpense: Expense = {
      ...expense,
      id: `exp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: new Date().toISOString().split('T')[0],
    };
    setExpenses((prev) => [newExpense, ...prev]);
    logEvent(activePage, 'add_expense', {
      expense_name: newExpense.name,
      expense_category: newExpense.category,
      expense_amount: newExpense.amount,
    });
    if (firebaseUser) {
      void createExpenseDoc(firebaseUser.uid, newExpense).catch((error) => {
        setExpenses((prev) => prev.filter((e) => e.id !== newExpense.id));
        setSyncError(getFriendlyError(error, 'Failed to save expense.'));
      });
    }
  };

  const updateExpense = (expenseToUpdate: Expense) => {
    if (blockIfSandbox()) return;
    const previous = expenses;
    setExpenses((prev) => prev.map((e) => (e.id === expenseToUpdate.id ? expenseToUpdate : e)));
    logEvent(activePage, 'update_expense', {
      expense_id: expenseToUpdate.id,
      expense_name: expenseToUpdate.name,
      expense_category: expenseToUpdate.category,
      expense_amount: expenseToUpdate.amount,
    });
    if (firebaseUser) {
      void updateExpenseDoc(firebaseUser.uid, expenseToUpdate).catch((error) => {
        setExpenses(previous);
        setSyncError(getFriendlyError(error, 'Failed to update expense.'));
      });
    }
  };

  const deleteExpense = (expenseId: string) => {
    if (blockIfSandbox()) return;
    const previous = expenses;
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
    logEvent(activePage, 'delete_expense', { deleted_expense_id: expenseId });
    if (firebaseUser) {
      void deleteExpenseDoc(firebaseUser.uid, expenseId).catch((error) => {
        setExpenses(previous);
        setSyncError(getFriendlyError(error, 'Failed to delete expense.'));
      });
    }
  };

  const addInvestment = (investment: Omit<Investment, 'id'>): Investment => {
    if (isDemoSandbox) {
      setStatusBanner('Exit Demo Sandbox in Data Quality Centre to add real investments.');
      return { ...investment, id: 'blocked-demo' };
    }
    const newInvestment: Investment = {
      ...investment,
      priceSource: investment.priceSource || 'Manual Entry',
      lastRefreshed: investment.lastRefreshed || new Date().toISOString(),
      id: `inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    setInvestments((prev) => [...prev, newInvestment]);
    logEvent(activePage, 'add_investment', {
      investment_name: newInvestment.name,
      investment_type: newInvestment.type,
      investment_symbol: newInvestment.symbol,
      investment_quantity: newInvestment.quantity,
      investment_purchase_price: newInvestment.purchasePrice,
      investment_current_price: newInvestment.currentPrice,
      investment_purchase_date: newInvestment.purchaseDate,
    });
    if (firebaseUser) {
      void createInvestmentDoc(firebaseUser.uid, newInvestment).catch((error) => {
        setInvestments((prev) => prev.filter((i) => i.id !== newInvestment.id));
        setSyncError(getFriendlyError(error, 'Failed to save investment.'));
      });
    }
    return newInvestment;
  };

  const updateInvestment = (investmentToUpdate: Investment) => {
    if (blockIfSandbox()) return;
    const previous = investments;
    setInvestments((prev) =>
      prev.map((i) => (i.id === investmentToUpdate.id ? investmentToUpdate : i))
    );
    logEvent(activePage, 'update_investment', {
      investment_id: investmentToUpdate.id,
      investment_name: investmentToUpdate.name,
      investment_type: investmentToUpdate.type,
      investment_symbol: investmentToUpdate.symbol,
      investment_quantity: investmentToUpdate.quantity,
      investment_purchase_price: investmentToUpdate.purchasePrice,
      investment_current_price: investmentToUpdate.currentPrice,
      investment_purchase_date: investmentToUpdate.purchaseDate,
    });
    if (firebaseUser) {
      void updateInvestmentDoc(firebaseUser.uid, investmentToUpdate).catch((error) => {
        setInvestments(previous);
        setSyncError(getFriendlyError(error, 'Failed to update investment.'));
      });
    }
  };

  const deleteInvestment = (investmentId: string) => {
    if (blockIfSandbox()) return;
    const previous = investments;
    setInvestments((prev) => prev.filter((i) => i.id !== investmentId));
    logEvent(activePage, 'delete_investment', { deleted_investment_id: investmentId });
    if (firebaseUser) {
      void deleteInvestmentDoc(firebaseUser.uid, investmentId).catch((error) => {
        setInvestments(previous);
        setSyncError(getFriendlyError(error, 'Failed to delete investment.'));
      });
    }
  };

  const handleAddWatchlistItem = (item: Omit<WatchlistItem, 'id'>) => {
    if (blockIfSandbox()) return;
    const newItem: WatchlistItem = {
      ...item,
      id: `wl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    setWatchlist((prev) => [newItem, ...prev]);
    logEvent('watchlist', 'add_watchlist_item', { symbol: newItem.symbol, kind: newItem.assetKind });
    if (firebaseUser) {
      void saveWatchlistItemDoc(firebaseUser.uid, newItem, true).catch((error) => {
        setWatchlist((prev) => prev.filter((w) => w.id !== newItem.id));
        setSyncError(getFriendlyError(error, 'Failed to save watchlist item.'));
      });
    }
  };

  const handleUpdateWatchlistItem = (item: WatchlistItem) => {
    if (blockIfSandbox()) return;
    const previous = watchlist;
    setWatchlist((prev) => prev.map((w) => (w.id === item.id ? item : w)));
    if (firebaseUser) {
      void saveWatchlistItemDoc(firebaseUser.uid, item, false).catch((error) => {
        setWatchlist(previous);
        setSyncError(getFriendlyError(error, 'Failed to update watchlist item.'));
      });
    }
  };

  const handleDeleteWatchlistItem = (itemId: string) => {
    if (blockIfSandbox()) return;
    const previous = watchlist;
    setWatchlist((prev) => prev.filter((w) => w.id !== itemId));
    if (firebaseUser) {
      void deleteWatchlistItemDoc(firebaseUser.uid, itemId).catch((error) => {
        setWatchlist(previous);
        setSyncError(getFriendlyError(error, 'Failed to delete watchlist item.'));
      });
    }
  };

  const handleImportHistoricalPrices = useCallback(
    (rows: VerifiedPricePoint[]) => {
      if (isDemoSandbox) return;
      setVerifiedPrices((prev) => {
        const merged = new Map<string, VerifiedPricePoint>();
        prev.forEach((p) => merged.set(`${p.symbol}|${p.date}`, p));
        rows.forEach((p) => merged.set(`${p.symbol}|${p.date}`, p));
        return Array.from(merged.values()).sort((a, b) => a.date.localeCompare(b.date));
      });
      if (firebaseUser && rows.length > 0) {
        void saveVerifiedPricesBatch(firebaseUser.uid, rows).catch((error) => {
          setSyncError(getFriendlyError(error, 'Failed to persist verified price history.'));
        });
      }
      setStatusBanner(`Stored ${rows.length} verified historical price observation(s).`);
    },
    [firebaseUser, isDemoSandbox]
  );

  const handleImportInflationRates = useCallback(
    (rows: ImportedInflationRate[]) => {
      if (isDemoSandbox) return;
      setImportedInflation((prev) => {
        const merged = new Map<string, ImportedInflationRate>();
        prev.forEach((r) => merged.set(r.category.toLowerCase(), r));
        rows.forEach((r) => merged.set(r.category.toLowerCase(), r));
        return Array.from(merged.values());
      });
      if (firebaseUser && rows.length > 0) {
        void saveImportedInflationBatch(firebaseUser.uid, rows).catch((error) => {
          setSyncError(getFriendlyError(error, 'Failed to persist imported inflation rates.'));
        });
      }
      setStatusBanner(`Applied ${rows.length} verified category inflation override(s).`);
    },
    [firebaseUser, isDemoSandbox]
  );

  const handleRefreshQuote = async (inv: Investment): Promise<{ ok: boolean; message: string }> => {
    if (isDemoSandbox) {
      return {
        ok: false,
        message: 'Live quote refreshes are disabled inside Demo Sandbox.',
      };
    }
    if (!inv.symbol) {
      return {
        ok: false,
        message: `${inv.name} has no ticker symbol. Edit the holding to add an exchange ticker (e.g., RELIANCE.BSE) or AMFI code (e.g., AMFI:120503).`,
      };
    }

    const cleanSym = inv.symbol.trim().toUpperCase();
    if (cleanSym.startsWith('AMFI:')) {
      const schemeCode = cleanSym.replace(/^AMFI:/i, '').trim();
      const res = await fetchAmfiSchemeNavSeries(schemeCode);
      if (res.ok && res.result) {
        const updated: Investment = {
          ...inv,
          currentPrice: res.result.latestNav,
          priceSource: 'AMFI Mutual Fund API',
          lastRefreshed: new Date().toISOString(),
        };
        updateInvestment(updated);
        if (res.result.points.length > 0) {
          handleImportHistoricalPrices(res.result.points);
        }
        setAmfiTelemetry((prev) => ({
          ...prev,
          lastSuccess: new Date().toISOString(),
          lastError: null,
          rateLimited: false,
          rateLimitMessage: null,
        }));
        return {
          ok: true,
          message: `Synced ${res.result.schemeName} NAV ₹${res.result.latestNav.toLocaleString('en-IN')} (${res.result.latestDate}) + ${res.result.points.length} history points.`,
        };
      }
      const msg = res.error || 'Failed to fetch AMFI NAV.';
      setAmfiTelemetry((prev) => ({
        ...prev,
        failedCalls: prev.failedCalls + 1,
        lastError: msg,
      }));
      return { ok: false, message: msg };
    }

    const res = await getLatestStockQuote(inv.symbol);
    if (res.price !== null && res.price > 0 && !res.error) {
      const updated: Investment = {
        ...inv,
        currentPrice: res.price,
        priceSource: 'Alpha Vantage',
        lastRefreshed: new Date().toISOString(),
      };
      updateInvestment(updated);
      setAlphaVantageTelemetry((prev) => ({
        ...prev,
        lastSuccess: new Date().toISOString(),
        lastError: null,
        rateLimited: false,
        rateLimitMessage: null,
      }));
      return {
        ok: true,
        message: `Updated ${inv.symbol} to ₹${res.price.toLocaleString('en-IN')} (${res.tradingDay || 'latest'}).`,
      };
    }

    const msg = res.error || 'Failed to fetch live quote.';
    setAlphaVantageTelemetry((prev) => ({
      ...prev,
      failedCalls: prev.failedCalls + 1,
      lastError: msg,
      rateLimited: Boolean(res.rateLimited),
      rateLimitMessage: res.rateLimited ? msg : prev.rateLimitMessage,
    }));
    return { ok: false, message: msg };
  };

  const handleRefreshAllQuotes = async () => {
    if (blockIfSandbox()) return;
    const withSymbols = investments.filter((i) => Boolean((i.symbol || '').trim()));
    if (withSymbols.length === 0) {
      setStatusBanner(
        'None of your holdings have a ticker or AMFI code yet. Edit holdings to attach tickers (e.g. RELIANCE.BSE) or AMFI:120503.'
      );
      return;
    }
    setIsRefreshingQuotes(true);
    let updatedCount = 0;
    let firstError: string | null = null;
    for (const inv of withSymbols) {
      const res = await handleRefreshQuote(inv);
      if (res.ok) {
        updatedCount++;
      } else if (!firstError) {
        firstError = res.message;
      }
    }
    setIsRefreshingQuotes(false);
    if (firstError) {
      setStatusBanner(`Refreshed ${updatedCount}/${withSymbols.length} quote(s). Note: ${firstError}`);
    } else {
      setStatusBanner(`Refreshed ${updatedCount} verified market quote(s) and NAVs.`);
    }
  };

  const addInvestmentCategory = (name: string) => {
    if (blockIfSandbox()) return;
    const trimmed = name.trim();
    if (!trimmed || investmentCategories.find((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    const previous = investmentCategories;
    const next = [...investmentCategories, trimmed];
    setInvestmentCategories(next);
    logEvent(activePage, 'add_investment_category', { category_name: trimmed });
    if (firebaseUser) {
      void saveInvestmentCategories(firebaseUser.uid, next).catch((error) => {
        setInvestmentCategories(previous);
        setSyncError(getFriendlyError(error, 'Failed to save investment category.'));
      });
    }
  };

  const updateInvestmentCategory = (oldName: string, newName: string) => {
    if (blockIfSandbox()) return;
    const trimmed = newName.trim();
    if (
      !trimmed ||
      oldName === trimmed ||
      investmentCategories.find((c) => c.toLowerCase() === trimmed.toLowerCase())
    ) {
      return;
    }
    const previousCategories = investmentCategories;
    const previousInvestments = investments;
    const nextCategories = investmentCategories.map((c) => (c === oldName ? trimmed : c));
    const affectedIds = investments.filter((inv) => inv.type === oldName).map((inv) => inv.id);

    setInvestmentCategories(nextCategories);
    setInvestments((prev) =>
      prev.map((inv) => (inv.type === oldName ? { ...inv, type: trimmed } : inv))
    );
    logEvent(activePage, 'update_investment_category', { old_name: oldName, new_name: trimmed });
    if (firebaseUser) {
      void renameInvestmentCategoryInCloud(
        firebaseUser.uid,
        nextCategories,
        affectedIds,
        trimmed
      ).catch((error) => {
        setInvestmentCategories(previousCategories);
        setInvestments(previousInvestments);
        setSyncError(getFriendlyError(error, 'Failed to rename investment category.'));
      });
    }
  };

  const deleteInvestmentCategory = (name: string) => {
    if (blockIfSandbox()) return;
    const previous = investmentCategories;
    const next = investmentCategories.filter((c) => c !== name);
    setInvestmentCategories(next);
    logEvent(activePage, 'delete_investment_category', { deleted_category_name: name });
    if (firebaseUser) {
      void saveInvestmentCategories(firebaseUser.uid, next).catch((error) => {
        setInvestmentCategories(previous);
        setSyncError(getFriendlyError(error, 'Failed to remove investment category.'));
      });
    }
  };

  const updateBudget = (category: ExpenseCategory, amount: number) => {
    if (blockIfSandbox()) return;
    const previous = budgets;
    const next = { ...budgets };
    if (amount > 0) {
      next[category] = amount;
    } else {
      delete next[category];
    }
    setBudgets(next);
    logEvent(activePage, 'update_budget', { budget_category: category, budget_amount: amount });
    if (firebaseUser) {
      void saveBudgets(firebaseUser.uid, next).catch((error) => {
        setBudgets(previous);
        setSyncError(getFriendlyError(error, 'Failed to save budget.'));
      });
    }
  };

  const handleImportHoldings = (rows: Omit<Investment, 'id'>[]) => {
    if (blockIfSandbox()) return;
    rows.forEach((row) => {
      addInvestment(row);
    });
    setStatusBanner(`Imported ${rows.length} holding(s) into your portfolio.`);
  };

  const handleExportWorkspace = () => {
    const result = buildWorkspaceBackupJson({
      user: currentUser,
      expenses,
      investments,
      watchlist,
      investmentCategories,
      budgets,
      verifiedPrices,
      importedInflation,
      isDemoSandbox,
    });
    if (!result.ok || !result.json) {
      setStatusBanner(result.error || 'Unable to export workspace backup.');
      return;
    }
    const blob = new Blob([result.json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finsight_workspace_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    logEvent('dataQuality', 'export_workspace_backup', {
      expenses: expenses.length,
      investments: investments.length,
      watchlist: watchlist.length,
    });
    setStatusBanner('Downloaded full FinSight workspace JSON backup (Demo Sandbox excluded).');
  };

  const handleRestoreWorkspace = (backup: ParsedWorkspaceBackup) => {
    if (blockIfSandbox()) return;

    const nextCategories =
      backup.investmentCategories.length > 0 ? backup.investmentCategories : investmentCategories;

    setExpenses(backup.expenses);
    setInvestments(backup.investments);
    setWatchlist(backup.watchlist);
    setInvestmentCategories(nextCategories);
    setBudgets(backup.budgets);
    setVerifiedPrices(backup.verifiedPrices);
    setImportedInflation(backup.importedInflation);

    if (Object.keys(backup.profileOverrides).length > 0) {
      setCurrentUser((prev) => ({ ...prev, ...backup.profileOverrides }));
    }

    logEvent('dataQuality', 'restore_workspace_backup', {
      expenses: backup.expenses.length,
      investments: backup.investments.length,
      watchlist: backup.watchlist.length,
      verifiedPrices: backup.verifiedPrices.length,
      importedInflation: backup.importedInflation.length,
      strippedDemoRows: backup.strippedDemoRows,
      strippedRawPan: backup.strippedRawPan,
    });

    if (firebaseUser) {
      const uid = firebaseUser.uid;
      const tasks: Promise<unknown>[] = [
        saveInvestmentCategories(uid, nextCategories),
        saveBudgets(uid, backup.budgets),
      ];
      if (backup.verifiedPrices.length > 0) {
        tasks.push(saveVerifiedPricesBatch(uid, backup.verifiedPrices));
      }
      if (backup.importedInflation.length > 0) {
        tasks.push(saveImportedInflationBatch(uid, backup.importedInflation));
      }
      if (Object.keys(backup.profileOverrides).length > 0) {
        tasks.push(updateUserProfileFields(uid, backup.profileOverrides));
      }
      backup.expenses.forEach((exp) => tasks.push(createExpenseDoc(uid, exp)));
      backup.investments.forEach((inv) => tasks.push(createInvestmentDoc(uid, inv)));
      backup.watchlist.forEach((item) => tasks.push(saveWatchlistItemDoc(uid, item, false)));
      void Promise.allSettled(tasks).then((results) => {
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed > 0) {
          setSyncError(
            `Restored workspace locally, but ${failed} Firestore write(s) failed during cloud sync.`
          );
        }
      });
    }

    const warnings: string[] = [];
    if (backup.strippedDemoRows > 0) {
      warnings.push(`stripped ${backup.strippedDemoRows} Demo Sandbox row(s)`);
    }
    if (backup.strippedRawPan) {
      warnings.push('stripped raw PAN field(s)');
    }
    const suffix = warnings.length > 0 ? ` Safety filter: ${warnings.join(' and ')}.` : '';
    setStatusBanner(
      `Restored ${backup.expenses.length} expenses, ${backup.investments.length} holdings, and ${backup.watchlist.length} watchlist items from backup.${suffix}`
    );
  };

  const toggleCurrency = async () => {
    if (currency === 'USD') {
      setCurrencyState('INR');
      setStatusBanner(null);
      return;
    }
    let fx = marketState.fxUsdToInr;
    if (!fx) {
      fx = await syncFxRate();
    }
    if (!fx) {
      setStatusBanner(
        'Verified USD/INR FX rate is currently unavailable from ECB. Keeping base INR rather than substituting a hardcoded FX rate.'
      );
      return;
    }
    setCurrencyState('USD');
  };

  const geminiMeta = useMemo(
    () => ({
      onSuccess: () =>
        setGeminiTelemetry((prev) => ({
          ...prev,
          lastSuccess: new Date().toISOString(),
          lastError: null,
          rateLimited: false,
        })),
      onError: (msg: string, rateLimited?: boolean) =>
        setGeminiTelemetry((prev) => ({
          ...prev,
          failedCalls: prev.failedCalls + 1,
          lastError: msg,
          rateLimited: Boolean(rateLimited),
        })),
    }),
    []
  );

  const renderPage = () => {
    if (activeUser.subscription !== 'premium') {
      if (activePage === 'investments' || activePage === 'ai' || activePage === 'realityCheck') {
        return <PremiumLockPage setActivePage={setActivePage} />;
      }
    }

    switch (activePage) {
      case 'homepage':
        return (
          <Homepage
            setActivePage={setActivePage}
            onStartDemoSandbox={() => {
              setWorkspaceMode('personal');
              setIsDemoSandbox(true);
            }}
            onExitDemoSandbox={() => setIsDemoSandbox(false)}
            onExploreResearch={() => {
              setIsResearchDemoMode(false);
              setWorkspaceMode('research');
              setActivePage('researchOverview');
            }}
            onExploreResearchCaseStudy={handleExploreResearchCaseStudy}
            fxUsdToInr={marketState.fxUsdToInr}
            watchlistCount={watchlist.length}
          />
        );
      case 'dashboard':
        return (
          <Dashboard
            data={personalFinanceData}
            setActivePage={setActivePage}
            expenses={activeExpenses}
            investments={activeInvestments}
            currentUser={activeUser}
            budgets={budgets}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
            isDemoSandbox={isDemoSandbox}
            onToggleDemoSandbox={() => setIsDemoSandbox((prev) => !prev)}
          />
        );
      case 'watchlist':
        return (
          <WatchlistView
            watchlist={watchlist}
            onAddWatchlistItem={handleAddWatchlistItem}
            onUpdateWatchlistItem={handleUpdateWatchlistItem}
            onDeleteWatchlistItem={handleDeleteWatchlistItem}
            onConvertToPortfolio={(inv) => {
              addInvestment(inv);
              setActivePage('investments');
              setStatusBanner(`Converted "${inv.name}" from watchlist into your active portfolio.`);
            }}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
            isDemoSandbox={isDemoSandbox}
            setActivePage={setActivePage}
          />
        );
      case 'inflation':
        return (
          <PersonalInflationCalculator
            expenses={activeExpenses}
            addExpense={addExpense}
            updateExpense={updateExpense}
            deleteExpense={deleteExpense}
            data={personalFinanceData}
            setActivePage={setActivePage}
            user={activeUser}
            updateUser={updateCurrentUser}
            budgets={budgets}
            updateBudget={updateBudget}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
          />
        );
      case 'investments':
        return (
          <InvestmentPortfolio
            data={personalFinanceData}
            investments={activeInvestments}
            verifiedPrices={activeVerifiedPrices}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
            isDemoSandbox={isDemoSandbox}
            kycRiskTier={activeUser.kycProfile?.riskTier}
            onRefreshQuote={handleRefreshQuote}
            onRefreshAllQuotes={handleRefreshAllQuotes}
            onImportHistoricalPrices={handleImportHistoricalPrices}
            isRefreshingQuotes={isRefreshingQuotes}
            setActivePage={setActivePage}
            addInvestment={addInvestment}
            updateInvestment={updateInvestment}
            deleteInvestment={deleteInvestment}
            investmentCategories={investmentCategories}
            addInvestmentCategory={addInvestmentCategory}
            updateInvestmentCategory={updateInvestmentCategory}
            deleteInvestmentCategory={deleteInvestmentCategory}
          />
        );
      case 'realityCheck':
        return (
          <InvestmentRealityCheck
            personalInflation={personalFinanceData.personalInflation}
            data={personalFinanceData}
            setActivePage={setActivePage}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
          />
        );
      case 'trajectory3d':
        return (
          <WealthTrajectory3D
            data={personalFinanceData}
            setActivePage={setActivePage}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
          />
        );
      case 'ai':
        return (
          <AiAdvisor
            expenses={activeExpenses}
            investments={activeInvestments}
            data={personalFinanceData}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
            geminiMeta={geminiMeta}
            initialMode={initialAiMode}
            clearInitialMode={() => setInitialAiMode(null)}
          />
        );
      case 'tools':
        return (
          <EmergencyFundTool
            data={personalFinanceData}
            currency={currency}
            fxUsdToInr={marketState.fxUsdToInr}
            incomeTaxRate={activeUser.incomeTaxRate}
          />
        );
      case 'dataQuality':
        return (
          <DataQualityCentre
            providers={dataQualityProviders}
            data={personalFinanceData}
            investments={activeInvestments}
            expenses={activeExpenses}
            verifiedPrices={activeVerifiedPrices}
            importedInflation={importedInflation}
            marketState={marketState}
            alphaVantageTelemetry={alphaVantageTelemetry}
            currency={currency}
            isDemoSandbox={isDemoSandbox}
            isAuthenticated={isAuthenticated}
            isSyncingFx={isSyncingFx}
            isSyncingCpi={isSyncingCpi}
            isRefreshingQuotes={isRefreshingQuotes}
            onSyncFx={async () => {
              await syncFxRate();
            }}
            onSyncCpi={syncIndiaCpi}
            onRefreshAllQuotes={handleRefreshAllQuotes}
            onImportHoldings={handleImportHoldings}
            onImportHistoricalPrices={handleImportHistoricalPrices}
            onImportInflationRates={handleImportInflationRates}
            onClearHistoricalPrices={() => setVerifiedPrices([])}
            onClearInflationOverrides={() => setImportedInflation([])}
            onToggleDemoSandbox={() => setIsDemoSandbox((prev) => !prev)}
            onExportWorkspace={handleExportWorkspace}
            onRestoreWorkspace={handleRestoreWorkspace}
          />
        );
      case 'kyc':
        return (
          <KycOnboarding
            user={activeUser}
            kycProfile={buildDefaultKycProfile(activeUser)}
            onSaveKycProfile={handleSaveKycProfile}
            isAuthenticated={isAuthenticated}
            workspaceAccessToken={workspaceAccessToken}
            onConnectWorkspace={handleConnectWorkspace}
            isDemoSandbox={isDemoSandbox}
          />
        );
      case 'account':
        return (
          <AccountPage
            user={activeUser}
            updateUser={updateCurrentUser}
            isAuthenticated={isAuthenticated}
            authLoading={authLoading}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            hasLocalDataToImport={hasLocalDataToImport}
            onImportLocalData={handleImportLocalData}
            setActivePage={setActivePage}
            isGoogleFormsConnected={Boolean(workspaceAccessToken)}
          />
        );
      case 'researchOverview':
        return (
          <ResearchOverview
            state={activeResearchState}
            warnings={researchWarnings}
            persistenceStatus={isResearchDemoMode ? 'read_only_demo' : researchPersistenceStatus}
            persistenceBackend={researchPersistenceBackend}
            isDemoMode={isResearchDemoMode}
            onOpenFilteredUniverse={(preset) => {
              setResearchFilters({ ...DEFAULT_RESEARCH_FILTERS, ...preset });
              setActivePage('fundUniverse');
            }}
            onOpenAmfiAdd={() => setIsAmfiModalOpen(true)}
            onOpenImport={() => setIsResearchImportOpen(true)}
            onGoMandates={() => setActivePage('researchMandates')}
            onGoCollections={() => setActivePage('researchCollections')}
            onGoDataQuality={() => setActivePage('researchDataQuality')}
            onRefreshResearch={() => {
              setActiveResearchState((prev) => ({ ...prev, lastRefreshedAt: new Date().toISOString() }));
              setStatusBanner('Refreshed Research Workspace metrics and data quality checks.');
            }}
          />
        );
      case 'fundUniverse':
        return (
          <FundUniverseView
            state={activeResearchState}
            filters={researchFilters}
            onChangeFilters={setResearchFilters}
            onSaveFilterConfig={(cfg) =>
              handleUpdateResearchPreferences({
                ...activeResearchState.preferences,
                savedFilters: [cfg, ...activeResearchState.preferences.savedFilters],
              })
            }
            onRenameFilterConfig={(id, name) =>
              handleUpdateResearchPreferences({
                ...activeResearchState.preferences,
                savedFilters: activeResearchState.preferences.savedFilters.map((f) =>
                  f.id === id ? { ...f, name } : f
                ),
              })
            }
            onSaveTableLayout={(layout) =>
              handleUpdateResearchPreferences({
                ...activeResearchState.preferences,
                savedTableLayouts: [layout, ...activeResearchState.preferences.savedTableLayouts],
              })
            }
            onOpenFundDetail={handleOpenFundDetail}
            onOpenAmfiAdd={() => setIsAmfiModalOpen(true)}
            onOpenManualAdd={() => setIsManualModalOpen(true)}
            onOpenImport={() => setIsResearchImportOpen(true)}
            onBulkAddToCollection={handleBulkAddToCollection}
          />
        );
      case 'fundDetail':
        return (
          <FundDetailView
            strategyId={activeFundId || activeResearchState.strategies[0]?.strategyId || ''}
            initialShareClassId={activeShareClassId}
            state={activeResearchState}
            onBack={() => setActivePage('fundUniverse')}
            onAddToCollection={handleAddStrategyToCollection}
            onLinkMandate={handleLinkMandate}
            onAddNote={handleAddResearchNote}
            onGoDocuments={() => setActivePage('researchDocuments')}
          />
        );
      case 'researchMandates':
        return (
          <ResearchMandatesView
            state={activeResearchState}
            onCreateMandate={handleSaveMandate}
            onUpdateMandate={handleUpdateMandate}
            onOpenFundDetail={handleOpenFundDetail}
          />
        );
      case 'researchCollections':
        return (
          <ResearchCollectionsView
            state={activeResearchState}
            onSaveCollection={handleSaveCollection}
            onOpenFundDetail={handleOpenFundDetail}
          />
        );
      case 'researchDocuments':
        return (
          <ResearchDocumentsView
            state={activeResearchState}
            onSaveDocument={handleSaveDocument}
          />
        );
      case 'researchDataQuality':
        return (
          <ResearchDataQualityView
            state={activeResearchState}
            warnings={researchWarnings}
            onOpenFundDetail={handleOpenFundDetail}
            onGoCentralDataQuality={() => setActivePage('dataQuality')}
          />
        );
      case 'researchSettings':
        return (
          <ResearchSettingsView
            state={activeResearchState}
            persistenceStatus={isResearchDemoMode ? 'read_only_demo' : researchPersistenceStatus}
            persistenceBackend={researchPersistenceBackend}
            isDemoMode={isResearchDemoMode}
            onUpdatePreferences={handleUpdateResearchPreferences}
            onUpdateRiskFreeRate={handleUpdateRiskFreeRate}
            onUpdateFreshnessPolicy={handleUpdateFreshnessPolicy}
            onSaveBenchmark={handleSaveBenchmark}
            onDeleteBenchmark={handleDeleteBenchmark}
            onResetLocalResearch={handleResetLocalResearch}
          />
        );
      case 'researchShowcase':
        return (
          <ResearchShowcaseView
            state={publishedShowcaseState}
            isDemoMode={isResearchDemoMode}
            onStartSandbox={handleStartResearchSandbox}
            onCreatePrivateCopy={handleCreatePrivateCopyFromShowcase}
            onOpenScreener={() => {
              setIsResearchDemoMode(true);
              setActivePage('quantitativeScreener');
            }}
            onOpenResults={() => {
              setIsResearchDemoMode(true);
              setActivePage('screeningResults');
            }}
            onOpenUniverse={() => {
              setIsResearchDemoMode(true);
              setActivePage('fundUniverse');
            }}
            onOpenMethodology={() => setActivePage('researchMethodology')}
          />
        );
      case 'quantitativeScreener': {
        const activeRun =
          (activeResearchState.screeningRuns || []).find(
            (r) => r.runId === activeResearchState.activeRunId
          ) ||
          (activeResearchState.screeningRuns && activeResearchState.screeningRuns[0]) ||
          null;
        return (
          <QuantitativeScreenerView
            state={activeResearchState}
            activeRun={activeRun}
            onSaveMethodology={handleSaveMethodology}
            onExecuteRun={handleExecuteScreeningRun}
            onOpenResults={() => setActivePage('screeningResults')}
            onOpenSensitivity={() => setActivePage('sensitivityAnalysis')}
            onOpenDataQuality={() => setActivePage('researchDataQuality')}
          />
        );
      }
      case 'screeningResults': {
        const activeRun =
          (activeResearchState.screeningRuns || []).find(
            (r) => r.runId === activeResearchState.activeRunId
          ) ||
          (activeResearchState.screeningRuns && activeResearchState.screeningRuns[0]) ||
          null;
        return (
          <ScreeningResultsView
            state={activeResearchState}
            activeRun={activeRun}
            onSelectRun={(runId) =>
              setActiveResearchState((prev) => ({ ...prev, activeRunId: runId }))
            }
            onOpenFundDetail={handleOpenFundDetail}
            onAddToShortlist={handleAddResultToShortlist}
            onOpenScreener={() => setActivePage('quantitativeScreener')}
            onOpenSensitivity={() => setActivePage('sensitivityAnalysis')}
          />
        );
      }
      case 'sensitivityAnalysis': {
        const activeRun =
          (activeResearchState.screeningRuns || []).find(
            (r) => r.runId === activeResearchState.activeRunId
          ) ||
          (activeResearchState.screeningRuns && activeResearchState.screeningRuns[0]) ||
          null;
        return (
          <SensitivityAnalysisView
            state={activeResearchState}
            activeRun={activeRun}
            onOpenScreener={() => setActivePage('quantitativeScreener')}
          />
        );
      }
      case 'researchShortlist':
        return (
          <ResearchShortlistView
            state={activeResearchState}
            onSaveShortlist={handleSaveShortlist}
            onOpenFundDetail={handleOpenFundDetail}
          />
        );
      case 'researchMethodology':
        return <FinancialMethodologyView state={activeResearchState} />;
      case 'fundComparison': {
        const asOf =
          activeResearchState.screeningRuns?.[0]?.asOfDate ||
          new Date().toISOString().slice(0, 10);
        return (
          <InvestmentComparisonView
            state={activeResearchState}
            asOfDate={asOf}
            onOpenDataHub={() => setIsResearchImportOpen(true)}
            onOpenWorkbook={() => setActivePage('researchReport')}
          />
        );
      }
      case 'researchEvidence': {
        const asOf =
          activeResearchState.screeningRuns?.[0]?.asOfDate ||
          new Date().toISOString().slice(0, 10);
        return (
          <ResearchEvidenceTracker
            state={activeResearchState}
            asOfDate={asOf}
            isReadOnly={isViewingPublishedShowcase}
            onUpdateLeadStatus={(leadId: string, status: ResearchCandidateLead['verificationStatus'], notes?: string) => {
              setActiveResearchState((prev) => {
                const base = prev.discoveryLeads && prev.discoveryLeads.length > 0 ? prev.discoveryLeads : fallbackDiscoveryLeads;
                return {
                  ...prev,
                  discoveryLeads: base.map((l) =>
                    l.leadId === leadId
                      ? { ...l, verificationStatus: status, notes: notes ?? l.notes, updatedAt: new Date().toISOString() }
                      : l
                  ),
                };
              });
            }}
            onUpdateEvidenceOverride={(strategyId: string, itemKey: string, status: EvidenceChecklistStatus, sourceUrl?: string) => {
              setActiveResearchState((prev) => ({
                ...prev,
                evidenceOverrides: {
                  ...(prev.evidenceOverrides || {}),
                  [strategyId]: {
                    ...((prev.evidenceOverrides || {})[strategyId] || {}),
                    [itemKey]: {
                      status,
                      sourceUrl,
                      asOfDate: asOf,
                      updatedAt: new Date().toISOString(),
                    },
                  },
                },
              }));
            }}
            onOpenDataHub={() => setIsResearchImportOpen(true)}
          />
        );
      }
      case 'researchFindings': {
        const asOf =
          activeResearchState.screeningRuns?.[0]?.asOfDate ||
          new Date().toISOString().slice(0, 10);
        return (
          <ResearchFindingsView
            state={activeResearchState}
            asOfDate={asOf}
            isReadOnly={isViewingPublishedShowcase}
            onSaveFinding={(record: AnalystFindingRecord) => {
              setActiveResearchState((prev) => ({
                ...prev,
                analystFindings: {
                  ...(prev.analystFindings || {}),
                  [record.strategyId]: record,
                },
              }));
            }}
            onUpdateDdqStatus={(questionId: string, status: DueDiligenceQuestion['answerStatus'], analystNote?: string) => {
              setActiveResearchState((prev) => {
                const existing = prev.dueDiligenceQuestions || [];
                const idx = existing.findIndex((q) => q.questionId === questionId);
                if (idx >= 0) {
                  return {
                    ...prev,
                    dueDiligenceQuestions: existing.map((q, i) =>
                      i === idx ? { ...q, answerStatus: status, analystNote: analystNote ?? q.analystNote } : q
                    ),
                  };
                }
                return {
                  ...prev,
                  dueDiligenceQuestions: [
                    ...existing,
                    {
                      questionId,
                      strategyId: '',
                      category: 'Data Quality',
                      question: questionId,
                      triggeringEvidence: 'Status updated in DDQ log',
                      reasonForAsking: 'Analyst tracking',
                      priority: 'Medium',
                      requiredDocument: 'Primary evidence',
                      answerStatus: status,
                      analystNote,
                    },
                  ],
                };
              });
            }}
          />
        );
      }
      case 'researchReport': {
        const activeRun =
          activeResearchState.screeningRuns?.find((r) => r.runId === activeResearchState.activeRunId) ||
          activeResearchState.screeningRuns?.[0] ||
          null;
        const asOf = activeRun?.asOfDate || new Date().toISOString().slice(0, 10);
        return (
          <ResearchReportPreview
            state={activeResearchState}
            activeRun={activeRun}
            asOfDate={asOf}
          />
        );
      }
      default:
        return (
          <Homepage
            setActivePage={setActivePage}
            onStartDemoSandbox={() => {
              setWorkspaceMode('personal');
              setIsDemoSandbox(true);
            }}
            onExitDemoSandbox={() => setIsDemoSandbox(false)}
            onExploreResearch={() => {
              setIsResearchDemoMode(false);
              setWorkspaceMode('research');
              setActivePage('researchOverview');
            }}
            onExploreResearchCaseStudy={handleExploreResearchCaseStudy}
            fxUsdToInr={marketState.fxUsdToInr}
            watchlistCount={watchlist.length}
          />
        );
    }
  };

  const isHomepage = activePage === 'homepage';
  const isResearchPage =
    activePage === 'researchShowcase' ||
    activePage === 'researchOverview' ||
    activePage === 'fundUniverse' ||
    activePage === 'fundDetail' ||
    activePage === 'quantitativeScreener' ||
    activePage === 'screeningResults' ||
    activePage === 'sensitivityAnalysis' ||
    activePage === 'researchShortlist' ||
    activePage === 'researchMethodology' ||
    activePage === 'researchMandates' ||
    activePage === 'researchCollections' ||
    activePage === 'researchDocuments' ||
    activePage === 'researchDataQuality' ||
    activePage === 'researchSettings' ||
    activePage === 'fundComparison' ||
    activePage === 'researchEvidence' ||
    activePage === 'researchFindings' ||
    activePage === 'researchReport';

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#141416] font-sans text-[#1C1D1F] dark:text-[#F3EFE6] transition-colors lg:border-[10px] lg:border-[#ECE7DD] dark:lg:border-[#0E0E10]">
      <div className="flex min-h-screen">
        {!isHomepage && (
          <Sidebar
            activePage={activePage}
            setActivePage={setActivePage}
            workspaceMode={workspaceMode}
            onSwitchWorkspace={handleSwitchWorkspace}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
            isDemoSandbox={isDemoSandbox}
            isResearchDemoMode={isResearchDemoMode}
            watchlistCount={watchlist.length}
            researchStrategyCount={activeResearchState.strategies.length}
            fxUsdToInr={marketState.fxUsdToInr}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          <Header
            activePage={activePage}
            setActivePage={setActivePage}
            workspaceMode={workspaceMode}
            onSwitchWorkspace={handleSwitchWorkspace}
            user={activeUser}
            toggleCurrency={() => {
              void toggleCurrency();
            }}
            currency={currency}
            researchCurrency={activeResearchState.preferences.defaultCurrency}
            fxUsdToInr={marketState.fxUsdToInr}
            isDemoSandbox={isDemoSandbox}
            theme={theme}
            onCycleTheme={cycleTheme}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            isAuthenticated={isAuthenticated}
            onSignIn={handleSignIn}
            showSidebarChrome={!isHomepage}
          />

          {isResearchDemoMode && !isHomepage && (
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mt-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#0D9488] bg-teal-50 dark:bg-teal-950/35 px-4 py-2.5 text-xs text-teal-950 dark:text-teal-200">
                <span>
                  <strong className="font-mono uppercase tracking-wider">
                    {isViewingPublishedShowcase
                      ? `${WORKSPACE_MODE_LABELS.PUBLIC_READ_ONLY}:`
                      : `${WORKSPACE_MODE_LABELS.SANDBOX_TEMP}:`}
                  </strong>{' '}
                  {isViewingPublishedShowcase
                    ? 'Immutable public case study snapshot. Sandbox experiments and private edits can never contaminate this published view.'
                    : 'Temporary interactive session isolated from both the Published Research Showcase and your Private Research Workspace.'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {!isViewingPublishedShowcase && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActivePage('researchShowcase')}
                        className="rounded-none border border-[#0D9488] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-teal-950 dark:text-teal-100 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                      >
                        Return to Published Research
                      </button>
                      <button
                        type="button"
                        onClick={handleResetResearchSandbox}
                        className="rounded-none border border-amber-700 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                      >
                        Reset Sandbox
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsResearchDemoMode(false);
                      setActivePage('researchOverview');
                    }}
                    className="rounded-none border border-[#0D9488] bg-[#0D9488] px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-white hover:bg-teal-800"
                  >
                    Exit {isViewingPublishedShowcase ? 'Showcase' : 'Sandbox'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {isDemoSandbox && !isHomepage && (
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mt-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#B45309] dark:border-amber-500/60 bg-[#FFF7ED] dark:bg-amber-950/35 px-4 py-2.5 text-xs text-[#7C2D12] dark:text-amber-200">
                <span>
                  <strong className="font-mono uppercase tracking-wider">Isolated Demo Sandbox:</strong>{' '}
                  Viewing isolated sample portfolio &amp; price history (<code>data/demoSandbox.ts</code>). Real workspace &amp; Firestore data are untouched.
                </span>
                <button
                  type="button"
                  onClick={() => setIsDemoSandbox(false)}
                  className="rounded-none border border-[#9A3412] bg-[#9A3412] px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-white hover:bg-[#7C2D12]"
                >
                  Exit Sandbox
                </button>
              </div>
            </div>
          )}

          {statusBanner && (
            <div role="status" className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mt-3">
              <div className="flex items-center justify-between gap-4 rounded-none border border-[#1C1D1F] dark:border-[#F3EFE6]/50 bg-white dark:bg-[#1C1D20] px-4 py-2.5 text-xs text-[#1C1D1F] dark:text-[#F3EFE6]">
                <span>{statusBanner}</span>
                <button
                  type="button"
                  onClick={() => setStatusBanner(null)}
                  className="font-mono text-[10px] uppercase tracking-wider px-2 py-1 border border-[#1C1D1F]/30 dark:border-[#F3EFE6]/30 hover:bg-[#1C1D1F] hover:text-[#F7F5F0] dark:hover:bg-[#F3EFE6] dark:hover:text-[#141416]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {syncError && (
            <div role="alert" className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mt-3">
              <div className="flex items-center justify-between gap-4 rounded-none border border-[#B91C1C] dark:border-red-500/60 bg-red-50 dark:bg-red-950/45 px-4 py-3 text-sm text-[#991B1B] dark:text-red-200">
                <span>{syncError}</span>
                <button
                  type="button"
                  onClick={() => setSyncError(null)}
                  className="font-mono text-[10px] uppercase tracking-wider px-2 py-1 border border-[#B91C1C]/40 hover:bg-[#B91C1C] hover:text-white"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {isHomepage ? (
            <main className="flex-1">{renderPage()}</main>
          ) : (
            <main className="flex-1 w-full p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
              {renderPage()}
            </main>
          )}
          <Disclaimer />
        </div>
      </div>

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        setActivePage={setActivePage}
        onSwitchWorkspace={handleSwitchWorkspace}
        onOpenFundDetail={handleOpenFundDetail}
        investments={activeInvestments}
        watchlist={watchlist}
        expenses={activeExpenses}
        researchState={activeResearchState}
        isResearchDemoMode={isResearchDemoMode}
        currency={currency}
        onToggleCurrency={() => {
          void toggleCurrency();
        }}
        theme={theme}
        onCycleTheme={cycleTheme}
        onRefreshQuotes={() => {
          void handleRefreshAllQuotes();
        }}
      />

      <AmfiAddModal
        isOpen={isAmfiModalOpen}
        onClose={() => setIsAmfiModalOpen(false)}
        existingStrategies={activeResearchState.strategies}
        onSaveInstrument={handleSaveAmfiInstrument}
        readOnly={isResearchDemoMode}
      />

      <ManualSecurityModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        existingStrategies={activeResearchState.strategies}
        onSave={handleManualSecuritySave}
      />

      <ResearchImportModal
        isOpen={isResearchImportOpen}
        onClose={() => setIsResearchImportOpen(false)}
        state={activeResearchState}
        onCommitImport={(params) => {
          const { nextState, batch } = applyImportBatchToState(activeResearchState, params);
          setActiveResearchState(() => nextState);
          return batch;
        }}
        onRollbackBatch={handleRollbackImportBatch}
      />

      {!isResearchPage && (
        <>
          <Chatbot data={personalFinanceData} geminiMeta={geminiMeta} />
          <VoiceAssistant
            expenses={activeExpenses}
            onAddExpense={addExpense}
            onAddInvestment={(inv) =>
              addInvestment({
                ...inv,
                currentPrice: inv.purchasePrice,
                purchaseDate: new Date().toISOString().split('T')[0],
              })
            }
            onUpdateIncome={(amount) => updateCurrentUser({ monthlyIncome: amount })}
            onUpdateBudget={updateBudget}
            onRemoveExpense={deleteExpense}
            onUpdateExpense={updateExpense}
            onNavigate={setActivePage}
          />
        </>
      )}
    </div>
  );
};

export default App;
