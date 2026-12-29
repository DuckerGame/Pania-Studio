import type { Provider } from './data';

/** Who from Pania Land plays whom in the office. The colour of the clothes still tells the provider, as the shirts did. */
const OUTFITS: Record<Provider, string[]> = {
  claude: ['shooter', 'journeyman', 'blacksmith'],
  codex: ['scout', 'apprentice', 'alchemist'],
  cursor: ['mage', 'artist'],
  gemini: ['cleric', 'painter'],
};
/** subagents */
const HELPERS = ['male-town-boy', 'female-town-girl'];
export const LEAD_PERSON = 'male-gunner';
export const DJ = 'female-bard';

/** every model the office can put on stage; scripts/import-pania-assets.mjs exports exactly these */
export const CAST = [...Object.values(OUTFITS).flat().flatMap((o) => [`male-${o}`, `female-${o}`]), ...HELPERS, LEAD_PERSON, DJ];

// the hair and skin palettes of the game's character creation (tripo_palette_options.gd)
export const HAIR_COLORS = ['#393039', '#80513e', '#c1774f', '#dcb579', '#d0ccd9', '#c4879c', '#a49bc9', '#4d6488'];
export const SKIN_TONES = ['#f7deca', '#edc1a2', '#d8aa83', '#f7deca', '#bb885f', '#edc1a2', '#946445', '#694735'];

export function castFor(provider: Provider, helper: boolean, h: number) {
  const outfits = OUTFITS[provider] ?? OUTFITS.cursor;
  return helper ? HELPERS[h % 2] : `${h % 2 ? 'fe' : ''}male-${outfits[(h >>> 11) % outfits.length]}`;
}
