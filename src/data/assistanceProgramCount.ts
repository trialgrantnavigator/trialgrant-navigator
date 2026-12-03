/**
 * How many open assistance programs the site lists, counted from the data
 * rather than typed into the copy (isOpenAdultProgram explains which count).
 * The homepage's "N assistance programs" follows this.
 */
import { isOpenAdultProgram } from '@/lib/gates/grantFilter';
import { REAL_GRANTS } from './realGrants';

export const ASSISTANCE_PROGRAM_COUNT = REAL_GRANTS.filter(isOpenAdultProgram).length;
