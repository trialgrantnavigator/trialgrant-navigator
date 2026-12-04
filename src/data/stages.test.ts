import { describe, expect, it } from 'vitest';
import { STRINGS } from '@/ui/strings';
import { stageLabel } from './stages';

describe('stageLabel', () => {
  it('shows the stage in Spanish on the Spanish site', () => {
    expect(stageLabel('Stage IV', STRINGS.es.stageNames, 'es')).toBe('Estadio IV (avanzado)');
    expect(stageLabel('Stage IIB', STRINGS.es.stageNames, 'es')).toBe('Estadio IIB');
  });

  it('leaves English as read', () => {
    expect(stageLabel('Stage IV', STRINGS.en.stageNames, 'en')).toBe('Stage IV');
    expect(stageLabel('Stage IIB', STRINGS.en.stageNames, 'en')).toBe('Stage IIB');
  });
});
