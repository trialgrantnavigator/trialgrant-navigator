/**
 * Fabricated grant records. Design doc §3.4 schema.
 *
 * Organizations here are invented outright rather than being stand-ins for the
 * real partner non-profits named in §3.4. Attaching fabricated award amounts,
 * eligibility rules, or contact details to a real charity's name would be
 * misleading if it ever surfaced in the UI, so no real organization appears.
 * URLs use the reserved `example.org` domain and resolve nowhere.
 *
 * Field spread is deliberate: varied `eligible_cancers`, `eligible_countries`,
 * `min_distance_miles`, and currencies give the deterministic grant filter
 * (§3.4 rec 3, built in Phase 4) real boundary cases to be tested against.
 */

import type { GrantDoc } from '@/types';

export const SEED_GRANTS: GrantDoc[] = [
  {
    id: 'meridian_travel_trust',
    organization: 'Meridian Patient Travel Trust',
    program_name: 'Meridian Trial Access Travel Grant',
    description:
      'Reimburses travel and lodging costs for patients enrolling in an approved clinical trial, including one accompanying caregiver.',
    application_url: 'https://example.org/meridian/trial-access-grant',
    contact_email: 'grants@example.org',
    covered_expenses: [
      'Airfare or rail travel to the trial site',
      'Lodging for up to 10 nights per treatment cycle',
      'Ground transportation between lodging and the trial site',
    ],
    currency: 'USD',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['United States'],
    max_grant_amount: 2500,
    min_distance_miles: 100,
    last_verified: '2026-08-15',
    synthetic: true,
  },
  {
    id: 'northstar_lodging_fund',
    organization: 'Northstar Cancer Care Fund',
    program_name: 'Northstar Extended Stay Lodging Program',
    description:
      'Provides free or heavily subsidized overnight accommodation near participating cancer centers for patients receiving treatment away from home.',
    application_url: 'https://example.org/northstar/lodging',
    contact_email: 'lodging@example.org',
    covered_expenses: [
      'Free overnight lodging at participating centers',
      'Shared kitchen and laundry facilities',
      'Shuttle service to affiliated treatment centers',
    ],
    currency: 'USD',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['United States', 'Canada'],
    max_grant_amount: 0,
    min_distance_miles: 50,
    last_verified: '2026-07-30',
    synthetic: true,
  },
  {
    id: 'harbourlight_ireland',
    organization: 'Harbourlight Oncology Support',
    program_name: 'Harbourlight Cross-Border Treatment Grant',
    description:
      'Supports patients in Ireland and the United Kingdom traveling to a trial site outside their home region, including cross-border referrals.',
    application_url: 'https://example.org/harbourlight/cross-border',
    contact_email: 'support@example.org',
    covered_expenses: [
      'Ferry, rail, or air travel to the treating center',
      'Accommodation for patient and one companion',
      'Per-diem meal allowance during treatment weeks',
    ],
    currency: 'EUR',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['Ireland', 'United Kingdom'],
    max_grant_amount: 2000,
    min_distance_miles: 75,
    last_verified: '2026-08-02',
    synthetic: true,
  },
  {
    id: 'southern_cross_transit',
    organization: 'Southern Cross Patient Transit Alliance',
    program_name: 'Regional Patient Transit Subsidy',
    description:
      'Assists patients in Australia and New Zealand traveling from regional or remote areas to metropolitan trial centers.',
    application_url: 'https://example.org/southern-cross/transit',
    contact_email: 'transit@example.org',
    covered_expenses: [
      'Domestic airfare from regional airports',
      'Accommodation near the treating center',
      'Fuel reimbursement for long-distance driving',
    ],
    currency: 'AUD',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['Australia', 'New Zealand'],
    max_grant_amount: 3200,
    min_distance_miles: 150,
    last_verified: '2026-08-20',
    synthetic: true,
  },
  {
    id: 'kestrel_pancreatic_fund',
    organization: 'Kestrel Foundation for Digestive Cancers',
    program_name: 'Kestrel Pancreatic & Hepatobiliary Travel Award',
    description:
      'Targeted assistance for patients with pancreatic, liver, or biliary tract cancers seeking specialist trial enrollment.',
    application_url: 'https://example.org/kestrel/travel-award',
    contact_email: 'awards@example.org',
    covered_expenses: [
      'Travel to a specialist hepatobiliary center',
      'Lodging during diagnostic workup and trial screening',
      'Second-opinion consultation fees',
    ],
    currency: 'USD',
    eligible_cancers: ['Pancreatic Cancer', 'Liver Cancer', 'Biliary Tract Cancer'],
    eligible_countries: ['United States', 'Ireland', 'Germany'],
    max_grant_amount: 4000,
    min_distance_miles: 100,
    last_verified: '2026-06-11',
    synthetic: true,
  },
  {
    id: 'willowbrook_hematology',
    organization: 'Willowbrook Blood Cancer Trust',
    program_name: 'Willowbrook Transplant & Trial Support Grant',
    description:
      'Financial support for patients with blood cancers relocating temporarily for transplant or cell-therapy trial participation.',
    application_url: 'https://example.org/willowbrook/support-grant',
    contact_email: 'help@example.org',
    covered_expenses: [
      'Extended-stay accommodation during conditioning and recovery',
      'Caregiver travel and lodging',
      'Household expense stipend during the treatment period',
    ],
    currency: 'EUR',
    eligible_cancers: ['Hematologic', 'Leukemia', 'Lymphoma', 'Multiple Myeloma'],
    eligible_countries: ['Ireland', 'Germany', 'France', 'Netherlands', 'Spain', 'Italy'],
    max_grant_amount: 5000,
    min_distance_miles: 0,
    last_verified: '2026-08-08',
    synthetic: true,
  },
  {
    id: 'cairnhill_solid_tumor',
    organization: 'Cairnhill Precision Oncology Fund',
    program_name: 'Cairnhill Molecular Trial Access Stipend',
    description:
      'Supports patients matched to biomarker-selected trials for advanced solid tumors, where the nearest eligible site is far from home.',
    application_url: 'https://example.org/cairnhill/access-stipend',
    contact_email: 'stipend@example.org',
    covered_expenses: [
      'Travel to biomarker-selected trial sites',
      'Molecular testing costs not covered by insurance',
      'Lodging during screening visits',
    ],
    currency: 'USD',
    eligible_cancers: ['Solid Tumors'],
    eligible_countries: ['United States', 'Australia', 'New Zealand', 'Ireland'],
    max_grant_amount: 1800,
    min_distance_miles: 250,
    last_verified: '2026-05-22',
    synthetic: true,
  },
  {
    id: 'ambergate_caregiver',
    organization: 'Ambergate Caregiver Relief Society',
    program_name: 'Ambergate Caregiver Companion Grant',
    description:
      'Covers costs for a caregiver accompanying a patient to trial treatment, including lost-wage offset for time away from work.',
    application_url: 'https://example.org/ambergate/companion-grant',
    contact_email: 'caregivers@example.org',
    covered_expenses: [
      'Caregiver travel and accommodation',
      'Partial lost-wage reimbursement',
      'Childcare costs during treatment travel',
    ],
    currency: 'USD',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['United States', 'Canada', 'United Kingdom', 'Ireland'],
    max_grant_amount: 1200,
    min_distance_miles: 0,
    last_verified: '2026-07-14',
    synthetic: true,
  },
  {
    id: 'verdemar_europe',
    organization: 'Fundación Verdemar Oncología',
    program_name: 'Verdemar European Trial Mobility Grant',
    description:
      'Assists patients in southern and central Europe traveling across member states to reach an eligible trial site.',
    application_url: 'https://example.org/verdemar/mobility-grant',
    contact_email: 'movilidad@example.org',
    covered_expenses: [
      'Cross-border rail and air travel within the EU',
      'Accommodation near the treating center',
      'Translation and administrative support for enrollment paperwork',
    ],
    currency: 'EUR',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['Spain', 'Italy', 'France', 'Germany', 'Netherlands'],
    max_grant_amount: 2800,
    min_distance_miles: 120,
    last_verified: '2026-08-19',
    synthetic: true,
  },
];
