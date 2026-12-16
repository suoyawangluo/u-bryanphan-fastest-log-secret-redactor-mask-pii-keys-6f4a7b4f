import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const id = name.slice(0, -3);

// The three patterns name only ASCII characters and matches never hold a
// non-ASCII character, so working on the latin1 view of the bytes (one
// character per byte) gives byte-identical results to decoding UTF-8,
// while keeping the string one-byte for the regex engine.
const text = readFileSync(inDir + '/' + name, 'latin1');
const keyed = text.replace(/(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');

// The email pattern /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g is
// the slow pass: the engine tries its local part at every word. Scanning
// for '@' instead is equivalent. For a given '@' the local part can only
// be the maximal run of local characters right before it (the class holds
// no '@'), and if that run's domain fails, every later start in the run
// fails on the same '@' too. The domain is the maximal run of domain
// characters after the '@'; the greedy [A-Za-z0-9.-]+ backtracks to the
// rightmost dot that has at least two letters after it (and at least one
// domain character before it), and the match ends after those letters.
// After a match the search resumes at its end, so the next local run is
// clamped there.
const LOCAL = new Uint8Array(256);
const DOMAIN = new Uint8Array(256);
const LETTER = new Uint8Array(256);
for (let c = 48; c <= 57; c++) LOCAL[c] = DOMAIN[c] = 1;
for (let c = 65; c <= 90; c++) LOCAL[c] = DOMAIN[c] = LETTER[c] = 1;
for (let c = 97; c <= 122; c++) LOCAL[c] = DOMAIN[c] = LETTER[c] = 1;
for (const ch of '._%+-') LOCAL[ch.charCodeAt(0)] = 1;
DOMAIN[46] = DOMAIN[45] = 1; // '.' '-'

function redactEmails(s) {
  let at = s.indexOf('@');
  if (at < 0) return s;
  const parts = [];
  let copied = 0; // s[0..copied) is already in parts
  let resume = 0; // matches must start at or after here
  while (at >= 0) {
    let start = at;
    while (start > resume && LOCAL[s.charCodeAt(start - 1)]) start--;
    let end = -1;
    if (start < at) {
      let dEnd = at + 1;
      while (dEnd < s.length && DOMAIN[s.charCodeAt(dEnd)]) dEnd++;
      // rightmost dot in (at+1 .. dEnd) with two letters after it
      for (let p = dEnd - 1; p > at + 1; p--) {
        if (s.charCodeAt(p) === 46 &&
            p + 2 < dEnd + 1 &&
            LETTER[s.charCodeAt(p + 1)] &&
            LETTER[s.charCodeAt(p + 2)]) {
          end = p + 3;
          while (end < dEnd && LETTER[s.charCodeAt(end)]) end++;
          break;
        }
      }
    }
    if (end > 0) {
      parts.push(s.slice(copied, start), '[EMAIL]');
      copied = end;
      resume = end;
      at = s.indexOf('@', end);
    } else {
      at = s.indexOf('@', at + 1);
    }
  }
  if (copied === 0) return s;
  parts.push(s.slice(copied));
  return parts.join('');
}

const out = redactEmails(keyed).replace(/\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, '[CARD]');
writeFileSync(outDir + '/' + id + '.out', out, 'latin1');
