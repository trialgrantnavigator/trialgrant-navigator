/**
 * Program cards follow the language on screen, including a language switched
 * after the search ran. Found by the 2026-11-06 Muse run: descriptions and
 * "Check before applying" warnings stayed in English under Spanish headings.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { coversTravel } from '@/lib/gates';
import { grantText, normalizeGrant } from '@/lib/normalize';
import type { GrantDoc } from '@/types';
import { GrantCard } from './Results';
import { STRINGS } from './strings';

const DOC: GrantDoc = {
  id: 'fixture_lodging',
  organization: 'Fixture Society',
  program_name: 'Fixture Lodge',
  description: 'Free lodging near treatment.',
  application_url: 'https://fixture.test/apply',
  contact_email: '',
  covered_expenses: ['Overnight lodging', 'Airfare to a treating center'],
  currency: 'USD',
  eligible_cancers: ['All Cancers'],
  eligible_countries: ['United States'],
  max_grant_amount: 0,
  min_distance_miles: 0,
  last_verified: '2026-11-06',
  source_url: 'https://fixture.test/',
  verification_status: 'needs_review',
  status_note: 'Call 1-800-555-0100 first.',
  es: {
    description: 'Alojamiento gratuito cerca del tratamiento.',
    covered_expenses: ['Alojamiento nocturno', 'Pasajes aéreos a un centro de tratamiento'],
    status_note: 'Llame primero al 1-800-555-0100.',
  },
};

const card = (doc: GrantDoc, language: 'en' | 'es') =>
  renderToStaticMarkup(
    <GrantCard
      item={{ grant: normalizeGrant(doc), distanceCheck: 'no_threshold' }}
      t={STRINGS[language]}
      language={language}
      nearestMiles={null}
      onDraft={() => {}}
    />,
  );

describe('program card language', () => {
  it('shows the description, covered expenses and status note in Spanish', () => {
    const html = card(DOC, 'es');
    expect(html).toContain('Alojamiento gratuito cerca del tratamiento.');
    expect(html).toContain('Alojamiento nocturno');
    expect(html).toContain('Llame primero al 1-800-555-0100.');
    expect(html).not.toContain('Free lodging near treatment.');
    expect(html).not.toContain('Overnight lodging');
    expect(html).not.toContain('Call 1-800-555-0100 first.');
  });

  it('shows the closing note of a discontinued program in Spanish', () => {
    const html = card({ ...DOC, verification_status: 'discontinued' }, 'es');
    expect(html).toContain('Llame primero al 1-800-555-0100.');
    expect(html).not.toContain('Call 1-800-555-0100 first.');
  });

  it('stays in English on the English site', () => {
    const html = card(DOC, 'en');
    expect(html).toContain('Free lodging near treatment.');
    expect(html).toContain('Overnight lodging');
    expect(html).toContain('Call 1-800-555-0100 first.');
    expect(html).not.toContain('Alojamiento');
  });

  it('keeps the English for a record with no Spanish, as on a live record before the seed', () => {
    const { es: _es, ...english } = DOC;
    const html = card(english, 'es');
    expect(html).toContain('Free lodging near treatment.');
    expect(html).toContain('Call 1-800-555-0100 first.');
  });
});

describe('grantText', () => {
  it('falls back to English one field at a time', () => {
    const grant = normalizeGrant({
      ...DOC,
      es: { description: 'Alojamiento gratuito.', covered_expenses: [] },
    });
    expect(grantText(grant, 'es')).toEqual({
      description: 'Alojamiento gratuito.',
      coveredExpenses: grant.coveredExpenses,
      statusNote: grant.statusNote,
    });
  });

  it('never shows part of a covered expenses list', () => {
    const grant = normalizeGrant({
      ...DOC,
      es: { ...DOC.es!, covered_expenses: ['Alojamiento nocturno'] },
    });
    expect(grantText(grant, 'es').coveredExpenses).toEqual(grant.coveredExpenses);
  });

  it('leaves the English fields that sort programs into groups alone', () => {
    const grant = normalizeGrant(DOC);
    expect(grant.coveredExpenses).toEqual(DOC.covered_expenses);
    expect(coversTravel(grant.coveredExpenses)).toBe(true);
  });
});
