import type { Rng } from './rng';

const ONSETS = [
  '',
  'b',
  'c',
  'd',
  'f',
  'g',
  'h',
  'k',
  'l',
  'm',
  'n',
  'p',
  'r',
  's',
  't',
  'v',
  'z',
  'th',
  'kr',
  'st',
  'dr',
  'qu',
  'sh',
  'vr',
];
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ou', 'y'];
const CODAS = ['', '', 'n', 'r', 's', 'x', 'l', 'th', 'm', 'rn', 'ss'];

const syllable = (rng: Rng): string =>
  ONSETS[rng.int(ONSETS.length)]! + VOWELS[rng.int(VOWELS.length)]! + CODAS[rng.int(CODAS.length)]!;

export const starName = (rng: Rng): string => {
  const word = Array.from({ length: rng.int(4) === 0 ? 3 : 2 }, () => syllable(rng)).join('');
  return word.charAt(0).toUpperCase() + word.slice(1);
};
