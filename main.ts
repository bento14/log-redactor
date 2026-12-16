// Log secret redactor: [KEY], then [EMAIL], then [CARD], byte-exact elsewhere.
//
// The three patterns name only ASCII characters, and every byte >= 128 is a
// non-word character for them just as every non-ASCII character is, so the
// log is processed as a latin1 string (one char per byte) and written back
// as latin1: the output bytes are exactly the input bytes outside matches,
// with no UTF-8 decode/encode and no two-byte string slowdown.
//
// Keys and cards use the brief's regexes directly (native scan beats a JS
// loop for them). The email regex is the expensive one -- it tries a local
// part at every position and backtracks through domains -- so emails are
// found by anchoring on '@' instead: expand left over local-part characters
// (bounded by the previous match, as the global regex resumes there), scan
// the domain-character run to the right, then take the rightmost dot that
// has at least one domain character before it and at least two letters
// after it, ending after the maximal letter run. That is exactly the span
// the greedy domain part plus backtracking settles on. A failed '@' (no
// local part, or no such dot) cannot start a match with any shorter local
// part either, so the search moves to the next '@', which also finds
// matches starting inside a failed candidate (a@b@c.io -> a@[EMAIL]).
const fs = require('fs');

const LOC = new Uint8Array(256);
const DOM = new Uint8Array(256);
const ALP = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const a = (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  const d = c >= 48 && c <= 57;
  ALP[c] = a;
  LOC[c] = a || d || c === 46 || c === 95 || c === 37 || c === 43 || c === 45;
  DOM[c] = a || d || c === 46 || c === 45;
}

function redactEmails(s) {
  let out = null;
  let last = 0;
  let at = s.indexOf('@');
  const n = s.length;
  while (at !== -1) {
    let start = at;
    while (start > last && LOC[s.charCodeAt(start - 1)]) start--;
    let end = -1;
    if (start < at) {
      let run = at + 1;
      while (run < n && DOM[s.charCodeAt(run)]) run++;
      for (let p = run - 3; p >= at + 2; p--) {
        if (s.charCodeAt(p) === 46 && ALP[s.charCodeAt(p + 1)] && ALP[s.charCodeAt(p + 2)]) {
          end = p + 3;
          while (end < run && ALP[s.charCodeAt(end)]) end++;
          break;
        }
      }
    }
    if (end !== -1) {
      if (out === null) out = [];
      out.push(s.slice(last, start), '[EMAIL]');
      last = end;
      at = s.indexOf('@', end);
    } else {
      at = s.indexOf('@', at + 1);
    }
  }
  if (out === null) return s;
  out.push(s.slice(last));
  return out.join('');
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
let s = fs.readFileSync(inDir + '/' + name, 'latin1');
if (s.includes('k_')) s = s.replace(/(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');
if (s.includes('@')) s = redactEmails(s);
// [ -] and [- ] are the same class; interleaved local benchmarks of the
// card pass on the practice log put [ -] consistently a hair ahead.
if (/[0-9]/.test(s)) s = s.replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[CARD]');
fs.writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), s, 'latin1');
