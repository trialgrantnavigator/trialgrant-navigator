/**
 * Program checks (2026-11-06 after the Muse test, and the monthly check of
 * 2026-11-25): what a card promises has to match where its link lands.
 */
import { describe, expect, it } from 'vitest';
import { REAL_GRANTS } from '@/data/realGrants';
import { USING_SAMPLE_PROGRAMS } from '@/data/sampleProgramList';

const program = (id: string) => {
  const found = REAL_GRANTS.find((grant) => grant.id === id);
  if (!found) throw new Error(`no program ${id}`);
  return found;
};

describe.skipIf(USING_SAMPLE_PROGRAMS)('assistance programs match their own pages', () => {
  // Request form, 2026-11-25: no "gas card, rideshare, bus or train ticket
  // assistance for the remainder of 2026" (it said gas cards only on Nov 6).
  it('does not promise Mercy Medical Angels fuel cards or rides', () => {
    const mercy = program('mercy_medical_angels');
    const promised = `${mercy.description} ${mercy.covered_expenses.join(' ')}`;
    expect(promised).not.toMatch(/fuel|gas card|rideshare|ground/i);
    expect(mercy.es?.description).not.toMatch(/rideshare|terrestre/i);
    expect(mercy.status_note).toMatch(/gas card, rideshare, bus or train/i);
  });

  // Navigator applications were closed on Nov 6 and open again on Nov 25.
  // Grants are now only specific funds, applied for by the care team.
  it('describes Family Reach grants as they stand', () => {
    const reach = program('family_reach');
    expect(reach.application_url).toBe('https://familyreach.org/get-help/financial-resource-center/');
    expect(reach.status_note).toMatch(/social worker/i);
    expect(reach.status_note).toMatch(/300% of the Federal Poverty Level/);
    expect(reach.status_note).not.toMatch(/not accepting/i);
  });

  // The old link is a login page; this one lists which funds are open.
  it('links HealthWell to the public list of funds', () => {
    const well = program('healthwell_foundation');
    expect(well.application_url).toBe('https://www.healthwellfoundation.org/disease-funds/');
    expect(well.status_note).toMatch(/November 25, 2026/);
    expect(well.status_note).toMatch(/closed too \(AML, CLL,/);
    expect(well.es?.status_note).toMatch(/25 de noviembre de 2026/);
  });

  // miracleflights.org: "the child patient and up to two parents or legal
  // guardians"; income "up to 370% above the annual Federal Poverty
  // Guidelines"; neither page mentions clinical trials.
  it('describes Miracle Flights passengers, income and scope as stated', () => {
    const flights = program('miracle_flights');
    expect(flights.covered_expenses.join(' ')).toMatch(/up to two parents or guardians/);
    expect(flights.status_note).toMatch(/370%/);
    expect(flights.description).not.toMatch(/clinical trial/i);
  });

  // corpangelnetwork.org/patient-eligibility: "business aircraft (not
  // commercial airlines)"; donors and recipients only for a transplant.
  it('does not promise Corporate Angel Network commercial flights', () => {
    const can = program('corporate_angel_network');
    expect(can.description).not.toMatch(/commercial/i);
    expect(can.status_note).toMatch(/traveling for a transplant/);
  });
});
