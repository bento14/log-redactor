[![make.fun](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/bento14/log-redactor/rank.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/bento14/log-redactor/reward.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

# Fastest Log Secret Redactor

Mask API keys, email addresses and card numbers in a log, in that
order, leaving every other byte as it was — entry for the
[make.fun bounty](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f),
where the least CPU time among exact entries wins.

`main.ts` (Node.js 22, standard library only) reads the log from the
single `.in` file in `MAKEFUN_INPUT_DIR` (fallback `/input`) and writes
the sanitized log to the matching `.out` file in `MAKEFUN_OUTPUT_DIR`
(fallback `/output`): every `(sk|pk|mfk)_[A-Za-z0-9_-]{12,}` becomes
`[KEY]`, then every email-pattern match becomes `[EMAIL]`, then every
16-digit card pattern match becomes `[CARD]`, each pass on the text the
previous one produced.

## How it works

- **Bytes, not decoded text.** Every character the patterns name is
  ASCII, and a byte >= 128 is a non-word character for them just as any
  non-ASCII character is. So the log is read and written as latin1
  (one char per byte): output bytes outside matches are the input
  bytes exactly (CRLF, missing final line end, multi-byte characters),
  with no UTF-8 decode/encode and no two-byte strings.
- **Keys and cards** use the brief's regexes directly (the card one
  unrolled), because the native regex scan beats a JavaScript loop for
  them — a hand-written card scanner and a hand-written key scanner
  were both benchmarked and were slower.
- **Emails** are the expensive regex: it tries a local part at every
  position and backtracks through domains (about 67 ms of the 75 ms
  the three-regex version takes on the 1.8 MB practice log locally).
  Instead the scan anchors on `@`: expand left over local-part
  characters, bounded by the previous match as the global regex
  resumes there; scan the domain-character run to the right; take the
  rightmost dot with a domain character before it and at least two
  letters after it, ending after the maximal letter run. That is the
  span the greedy domain part plus backtracking settles on, including
  `a@b.co1` -> `[EMAIL]1` and `a@b.com.x@y.org` -> `[EMAIL][EMAIL]`.
  A failed `@` cannot match with a shorter local part either, so the
  search moves to the next `@`, which finds matches starting inside a
  failed candidate (`a@b@c.io` -> `a@[EMAIL]`). Character classes are
  256-entry lookup tables.
- **Guards** skip a pass when its anchor cannot occur (`k_`, `@`, a
  digit); each anchor search stops at its first hit, so the guards
  cost almost nothing when a pass does run.

Locally (in-process, this machine) the practice log takes about
10 ms against about 75 ms for the three regexes on a latin1 string
and about 90 ms read as UTF-8; sparse, dense, non-ASCII, one-line
and near-miss synthetic logs of similar size take 4–13 ms.

## Verification

All four public examples match byte for byte, including the 1.8 MB
practice log. The pipeline was also compared against the brief's
three `replace` calls on fixed tricky cases from the rules (keys
inside words and inside emails, an email followed at once by a card,
second `@`, digit after the last part, five card groups, a card
starting at the second group, non-ASCII next to matches, CRLF) and on
40,000 randomized fuzz inputs over token and character alphabets built
from the patterns' pieces — all matching.
