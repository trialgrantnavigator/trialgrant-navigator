/**
 * Raw XML -> IsrctnTrial[]. Isolated from isrctnNormalize.ts so the parsing
 * library is the only thing that changes if ISRCTN's response format ever
 * does. `fast-xml-parser` runs identically in the browser and in Node, unlike
 * `DOMParser`, which the test environment (vitest, `environment: 'node'`)
 * does not provide.
 */

import { XMLParser } from 'fast-xml-parser';
import type { IsrctnTrial } from './isrctnTypes';

// 'country' is deliberately not forced to an array here: it appears both
// under recruitmentCountries (which this app does not read) and under each
// trialCentre (a single string), and fast-xml-parser's isArray matches by
// tag name alone, so forcing it would have turned every trial centre's
// country into a one-element array instead — caught by testing against a
// real response rather than assumed schema.
const ARRAY_ELEMENTS = new Set(['fullTrial', 'trialCentre', 'condition', 'intervention']);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  isArray: (name) => ARRAY_ELEMENTS.has(name),
});

interface ParsedResponse {
  allTrials?: {
    fullTrial?: Array<{ trial?: IsrctnTrial }>;
  };
}

export function parseIsrctnXml(xmlText: string): IsrctnTrial[] {
  const parsed = parser.parse(xmlText) as ParsedResponse;
  const fullTrials = parsed.allTrials?.fullTrial ?? [];
  return fullTrials.map((t) => t.trial).filter((t): t is IsrctnTrial => t !== undefined);
}
