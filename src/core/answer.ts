// Whether a card answers what a group asked for.
import type { Card } from './card.ts';
import type { Claim } from './claims.ts';

/** One card, about one launch or any ('*'), with the group's name on the label. */
export type Request = { claim: Claim; token: string; group: string };

/** The name on a card made for this group, or null if it was made for something else. */
export function nameFor(note: string, group: string): string | null {
  const suffix = ` for ${group}`;
  return group && note.endsWith(suffix) ? note.slice(0, -suffix.length) : null;
}

/** Cyrillic and Greek letters that look like Latin ones, each followed by its twin. */
const TWINS = new Map('аaвbсcԁdеeнhһhіiјjкkӏlмmоoрpԛqѕsтtуyѵvԝwхxαaβbεeηnιiκkνvοoρpτtυuχx'.match(/../g)!.map(([letter, twin]) => [letter, twin] as const));

/** A name as people read it: without invisible characters, look-alike letters in one form, any case. */
export const nameKey = (name: string) =>
  name.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/./gu, (letter) => TWINS.get(letter) ?? letter);

/**
 * Why a card does not let its owner in, or null if it does. `list` is the published list with the card's root, and `names`
 * are the people who are in already. Practice cards count only when somebody is trying out the samples.
 */
export function refusal(card: Card, valid: boolean, list: { claim: string; token: string; practice?: true; replaced?: string } | null, asked: Request, names: Set<string>, sample = false): string | null {
  if (!valid) return 'The proof is fake';
  if (!list) return 'It is for a list we do not publish';
  if (list.replaced) return 'Made with a list we replaced';
  if (list.practice && !sample) return 'A practice card';
  if (list.claim !== asked.claim || list.token !== asked.token) return 'Not the card you asked for';
  const name = nameFor(card.note, asked.group);
  if (!name) return 'Not made for this group';
  return names.has(nameKey(name)) ? 'This name is in already' : null;
}
