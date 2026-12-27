import type { KycProfile } from '../types';

export interface GoogleFormQuestionSummary {
  questionId: string;
  title: string;
}

export interface GoogleFormInfoSummary {
  formId: string;
  title: string;
  documentTitle: string;
  description: string;
  responderUri: string;
  revisionId: string;
  questions: GoogleFormQuestionSummary[];
}

export interface ParsedFormSuitabilityResponse {
  responseCount: number;
  latestSubmittedAt: string | null;
  residencyCity?: KycProfile['residencyCity'];
  annualIncomeBracket?: KycProfile['annualIncomeBracket'];
  horizonYears?: number;
  drawdownTolerance?: KycProfile['drawdownTolerance'];
  acknowledgedDisclosures?: boolean;
}

interface GoogleFormApiRaw {
  formId?: string;
  responderUri?: string;
  revisionId?: string;
  info?: {
    title?: string;
    documentTitle?: string;
    description?: string;
  };
  items?: Array<{
    title?: string;
    questionItem?: {
      question?: {
        questionId?: string;
      };
    };
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

interface GoogleFormResponsesRaw {
  responses?: Array<{
    responseId?: string;
    lastSubmittedTime?: string;
    answers?: Record<
      string,
      {
        questionId?: string;
        textAnswers?: {
          answers?: Array<{ value?: string }>;
        };
      }
    >;
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

function buildFormsError(status: number, payload: { error?: { message?: string } }): Error {
  if (status === 401 || status === 403) {
    return new Error(
      'Google Forms authorization expired or insufficient permissions. Click "Reconnect Google Forms" to refresh OAuth consent.'
    );
  }
  return new Error(payload?.error?.message || `Google Forms API request failed (HTTP ${status}).`);
}

function summarizeForm(raw: GoogleFormApiRaw): GoogleFormInfoSummary {
  const questions: GoogleFormQuestionSummary[] = (raw.items || [])
    .map((item) => ({
      questionId: item.questionItem?.question?.questionId || '',
      title: item.title || '',
    }))
    .filter((q) => Boolean(q.questionId) && Boolean(q.title));

  return {
    formId: String(raw.formId || ''),
    title: String(raw.info?.title || 'FinSight KYC Questionnaire'),
    documentTitle: String(raw.info?.documentTitle || raw.info?.title || 'FinSight KYC'),
    description: String(raw.info?.description || ''),
    responderUri: String(raw.responderUri || ''),
    revisionId: String(raw.revisionId || ''),
    questions,
  };
}

/**
 * Creates a standardized FinSight Investor KYC & Risk Suitability Google Form in the user's Drive.
 * Requires explicit user confirmation in the UI prior to invocation.
 */
export async function createFinSightKycForm(
  accessToken: string,
  investorName: string
): Promise<GoogleFormInfoSummary> {
  const cleanName = investorName.trim() || 'Investor';
  const createRes = await fetch('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      info: {
        title: `FinSight Investor KYC & Suitability — ${cleanName}`,
        documentTitle: `FinSight KYC Suitability (${cleanName})`,
      },
    }),
  });

  const created = (await createRes.json()) as GoogleFormApiRaw;
  if (!createRes.ok || !created.formId) {
    throw buildFormsError(createRes.status, created);
  }

  const safeFormId = encodeURIComponent(created.formId.trim());
  const batchRes = await fetch(
    `https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        includeFormInResponse: true,
        requests: [
          {
            updateFormInfo: {
              info: {
                description:
                  'FinSight KYC Readiness & Suitability Questionnaire. Collects residency city, income bracket, investment horizon, and drawdown tolerance without storing raw PAN digits.',
              },
              updateMask: 'description',
            },
          },
          {
            createItem: {
              item: {
                title: 'Residency City (India Inflation Benchmark)',
                questionItem: {
                  question: {
                    required: true,
                    choiceQuestion: {
                      type: 'RADIO',
                      options: [
                        { value: 'Delhi' },
                        { value: 'Mumbai' },
                        { value: 'Bangalore' },
                        { value: 'Kolkata' },
                        { value: 'Other' },
                      ],
                    },
                  },
                },
              },
              location: { index: 0 },
            },
          },
          {
            createItem: {
              item: {
                title: 'Annual Income Bracket (INR)',
                questionItem: {
                  question: {
                    required: true,
                    choiceQuestion: {
                      type: 'RADIO',
                      options: [
                        { value: '<5L' },
                        { value: '5L-15L' },
                        { value: '15L-30L' },
                        { value: '30L+' },
                      ],
                    },
                  },
                },
              },
              location: { index: 1 },
            },
          },
          {
            createItem: {
              item: {
                title: 'Primary Investment Horizon (Years)',
                questionItem: {
                  question: {
                    required: true,
                    textQuestion: { paragraph: false },
                  },
                },
              },
              location: { index: 2 },
            },
          },
          {
            createItem: {
              item: {
                title: 'Maximum Drawdown Tolerance',
                questionItem: {
                  question: {
                    required: true,
                    choiceQuestion: {
                      type: 'RADIO',
                      options: [{ value: 'Low' }, { value: 'Moderate' }, { value: 'High' }],
                    },
                  },
                },
              },
              location: { index: 3 },
            },
          },
          {
            createItem: {
              item: {
                title: 'SEBI Educational Research Disclosure',
                questionItem: {
                  question: {
                    required: true,
                    choiceQuestion: {
                      type: 'CHECKBOX',
                      options: [{ value: 'I acknowledge educational guidance only' }],
                    },
                  },
                },
              },
              location: { index: 4 },
            },
          },
        ],
      }),
    }
  );

  const updated = (await batchRes.json()) as {
    form?: GoogleFormApiRaw;
    error?: { code?: number; message?: string };
  };
  if (!batchRes.ok || !updated.form) {
    throw buildFormsError(batchRes.status, updated);
  }
  return summarizeForm(updated.form);
}

export async function getGoogleForm(
  accessToken: string,
  formId: string
): Promise<GoogleFormInfoSummary> {
  const cleanId = formId.trim();
  if (!cleanId) throw new Error('Google Form ID is required.');
  const safeFormId = encodeURIComponent(cleanId);
  const res = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json()) as GoogleFormApiRaw;
  if (!res.ok) {
    throw buildFormsError(res.status, data);
  }
  return summarizeForm(data);
}

export async function updateGoogleFormInfo(
  accessToken: string,
  formId: string,
  title: string,
  description: string
): Promise<GoogleFormInfoSummary> {
  const cleanId = formId.trim();
  if (!cleanId) throw new Error('Google Form ID is required.');
  const safeFormId = encodeURIComponent(cleanId);
  const res = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      includeFormInResponse: true,
      requests: [
        {
          updateFormInfo: {
            info: {
              title: title.trim(),
              description: description.trim(),
            },
            updateMask: 'title,description',
          },
        },
      ],
    }),
  });
  const data = (await res.json()) as {
    form?: GoogleFormApiRaw;
    error?: { code?: number; message?: string };
  };
  if (!res.ok || !data.form) {
    throw buildFormsError(res.status, data);
  }
  return summarizeForm(data.form);
}

/**
 * Pure deterministic parser mapping Google Form responses into FinSight KYC suitability fields.
 */
export function mapFormResponsesToSuitability(
  rawResponses: GoogleFormResponsesRaw,
  questions: GoogleFormQuestionSummary[]
): ParsedFormSuitabilityResponse {
  const responses = Array.isArray(rawResponses.responses) ? rawResponses.responses : [];
  if (responses.length === 0) {
    return { responseCount: 0, latestSubmittedAt: null };
  }

  const sorted = [...responses].sort((a, b) =>
    String(b.lastSubmittedTime || '').localeCompare(String(a.lastSubmittedTime || ''))
  );
  const latest = sorted[0];
  const titleById = new Map<string, string>();
  questions.forEach((q) => titleById.set(q.questionId, q.title.toLowerCase()));

  const result: ParsedFormSuitabilityResponse = {
    responseCount: responses.length,
    latestSubmittedAt: latest.lastSubmittedTime || null,
  };

  const answers = latest.answers || {};
  for (const [key, ans] of Object.entries(answers)) {
    const qId = ans.questionId || key;
    const title = titleById.get(qId) || '';
    const value = ans.textAnswers?.answers?.[0]?.value?.trim() || '';
    if (!value) continue;

    if (
      title.includes('city') ||
      ['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Other'].includes(value)
    ) {
      if (['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Other'].includes(value)) {
        result.residencyCity = value as KycProfile['residencyCity'];
      }
    } else if (
      title.includes('income') ||
      ['<5L', '5L-15L', '15L-30L', '30L+'].includes(value)
    ) {
      if (['<5L', '5L-15L', '15L-30L', '30L+'].includes(value)) {
        result.annualIncomeBracket = value as KycProfile['annualIncomeBracket'];
      }
    } else if (title.includes('horizon')) {
      const yrs = parseInt(value, 10);
      if (Number.isFinite(yrs) && yrs >= 1 && yrs <= 40) {
        result.horizonYears = yrs;
      }
    } else if (
      title.includes('drawdown') ||
      ['Low', 'Moderate', 'High'].includes(value)
    ) {
      if (['Low', 'Moderate', 'High'].includes(value)) {
        result.drawdownTolerance = value as KycProfile['drawdownTolerance'];
      }
    } else if (title.includes('disclosure') || value.toLowerCase().includes('acknowledge')) {
      result.acknowledgedDisclosures = true;
    }
  }

  return result;
}

export async function fetchGoogleFormResponses(
  accessToken: string,
  formId: string,
  questions: GoogleFormQuestionSummary[]
): Promise<ParsedFormSuitabilityResponse> {
  const cleanId = formId.trim();
  if (!cleanId) throw new Error('Google Form ID is required.');
  const safeFormId = encodeURIComponent(cleanId);
  const res = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}/responses`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json()) as GoogleFormResponsesRaw;
  if (!res.ok) {
    throw buildFormsError(res.status, data);
  }
  return mapFormResponsesToSuitability(data, questions);
}
