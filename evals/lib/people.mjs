// The one rule for "this line says something about a real person's relations".
// Used by evals/people.mjs (every tracked file), by the publish scan's `person` check and by
// the notes' privacy check, so there is one list and one rule, not three.
//
// The list is every common relation word, A to Z, one per line: all generations, both sexes,
// nothing picked out. It says nothing about anyone. One word per line also means no line of
// this file trips rule 2.
export const RELATIONS = `
aunt
auntie
baby
boyfriend
brother
child
children
cousin
dad
daddy
daughter
family
father
fiance
fiancee
girlfriend
grandchild
grandchildren
granddad
granddaughter
grandfather
grandkid
grandma
grandmother
grandpa
grandparent
grandson
husband
infant
kid
kiddo
mom
mommy
mother
mum
mummy
nephew
newborn
niece
parent
partner
sibling
sister
son
spouse
toddler
twin
uncle
wife
wives
`.trim().split("\n");

// Relation words that code and layout prose also use for things (a node, a font, a process).
// Two of these side by side are not a list of people.
export const THINGS = `
child
children
family
kid
parent
sibling
twin
`.trim().split("\n");

// Whose: first and third person, a name with 's (a capital letter), or one of these nouns with 's.
// A lower-case noun with 's (an element's, a font's) is a thing, and a contraction isn't a possessive.
export const POSSESSIVES = `
my
our
his
her
their
`.trim().split("\n");
export const PEOPLE = `
author
owner
`.trim().split("\n");
const CONTRACTIONS = `
he
here
it
let
she
that
there
what
who
`.trim().split("\n");

const L = "[\\p{L}\\p{N}_]";
const REL = `(?:${RELATIONS.join("|")})`;
const END = `(?:s|es)?(?:['’]s)?(?!${L})`;
// Rule 1, "whose": a possessive, at most two words (an age, an adjective, a friend's), then a
// relation word.
// Both patterns sit in a lookahead, so every starting point is tried: a contraction in front
// ("it's my ...") can't swallow the possessive after it.
const WHOSE = new RegExp(`(?<![\\\\\\p{L}\\p{N}_])(?=(${POSSESSIVES.join("|")}|${L}+['’]s)\\s+(?:[\\p{L}\\p{N}'’-]+\\s+){0,2}?${REL}${END})`, "giu");
const whose = (m) => {
  const stem = m[1].replace(/['’]s$/i, "");
  if (stem === m[1]) return true; // my, our, his, her, their
  if (CONTRACTIONS.includes(stem.toLowerCase())) return false;
  return /^\p{Lu}/u.test(stem) || PEOPLE.includes(stem.toLowerCase());
};
// Rule 2, "list": two relation words with only a comma, bar or slash between them (a hand-picked
// list of examples, in prose or in a pattern), unless both are also words for things.
const LIST = new RegExp(`(?<![\\\\\\p{L}\\p{N}_])(?=(${REL})${END}["'\u0060]?\\s*[,|/]\\s*["'\u0060]?(${REL})${END})`, "giu");
const list = (m) => {
  const [a, b] = [m[1].toLowerCase(), m[2].toLowerCase()];
  return a !== b && !(THINGS.includes(a) && THINGS.includes(b));
};

// Which rules a line trips: [] for none, else "whose" and/or "list". Never returns the words.
export function personRules(line) {
  const text = String(line).normalize("NFKC");
  const rules = [];
  if ([...text.matchAll(WHOSE)].some(whose)) rules.push("whose");
  if ([...text.matchAll(LIST)].some(list)) rules.push("list");
  return rules;
}
// A path is checked as words: separators become spaces.
export const personRulesInPath = (path) => personRules(String(path).replace(/[-_./]+/g, " "));
