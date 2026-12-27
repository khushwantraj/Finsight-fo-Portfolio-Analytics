import test from 'node:test';
import assert from 'node:assert/strict';
import { mapFormResponsesToSuitability } from './googleFormsService';

test('mapFormResponsesToSuitability extracts latest response fields deterministically', () => {
  const parsed = mapFormResponsesToSuitability(
    {
      responses: [
        {
          responseId: 'r-old',
          lastSubmittedTime: '2026-04-10T10:00:00Z',
          answers: {
            q1: { questionId: 'q1', textAnswers: { answers: [{ value: 'Delhi' }] } },
            q2: { questionId: 'q2', textAnswers: { answers: [{ value: '<5L' }] } },
            q3: { questionId: 'q3', textAnswers: { answers: [{ value: '3' }] } },
            q4: { questionId: 'q4', textAnswers: { answers: [{ value: 'Low' }] } },
          },
        },
        {
          responseId: 'r-new',
          lastSubmittedTime: '2026-04-20T12:30:00Z',
          answers: {
            q1: { questionId: 'q1', textAnswers: { answers: [{ value: 'Mumbai' }] } },
            q2: { questionId: 'q2', textAnswers: { answers: [{ value: '15L-30L' }] } },
            q3: { questionId: 'q3', textAnswers: { answers: [{ value: '12' }] } },
            q4: { questionId: 'q4', textAnswers: { answers: [{ value: 'High' }] } },
            q5: {
              questionId: 'q5',
              textAnswers: { answers: [{ value: 'I acknowledge educational guidance only' }] },
            },
          },
        },
      ],
    },
    [
      { questionId: 'q1', title: 'Residency City (India Inflation Benchmark)' },
      { questionId: 'q2', title: 'Annual Income Bracket (INR)' },
      { questionId: 'q3', title: 'Primary Investment Horizon (Years)' },
      { questionId: 'q4', title: 'Maximum Drawdown Tolerance' },
      { questionId: 'q5', title: 'SEBI Educational Research Disclosure' },
    ]
  );

  assert.equal(parsed.responseCount, 2);
  assert.equal(parsed.latestSubmittedAt, '2026-04-20T12:30:00Z');
  assert.equal(parsed.residencyCity, 'Mumbai');
  assert.equal(parsed.annualIncomeBracket, '15L-30L');
  assert.equal(parsed.horizonYears, 12);
  assert.equal(parsed.drawdownTolerance, 'High');
  assert.equal(parsed.acknowledgedDisclosures, true);
});
