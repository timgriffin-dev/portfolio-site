// The GitHub path of the private repo behind the covered seedling (E12), built from parts so that
// no tracked file spells it (E259). The same was done for another repo in spec 013.
const OWNER = ["timgriffin", "dev"].join("-");
const WORDS = ["some", "lights", "on"];
const SEP = "(?:[^a-z0-9\\s]|%2f){1,4}"; // a slash, an escaped slash, a colon, an encoded slash

// OWNER/NAME for a repo whose name is these words joined by hyphens.
export const spell = (words = WORDS, sep = "/") => [OWNER, words.join("-")].join(sep);

// E12's search: a link to the repo on GitHub, as a built page would hold it.
export const privateRepoLink = () => new RegExp(["github\\.com", OWNER, WORDS.join("-")].join("\\/"), "i");

// E259's search: the owner, then the name, with only separators between them, however the name's
// words are joined. `words` lets a control search for a repo path that is known to be in the tree.
export const repoPath = (words = WORDS) => new RegExp(`${OWNER}\\s*${SEP}\\s*${words.join("[-_]?")}(?![a-z0-9])`, "i");
