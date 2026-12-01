# Playtest fixture: hand-computed answers

The scoring script never reads this note. `playtest-fixture/` holds six
synthetic testers, one file per page session, and `playtest-fixture.expected.txt`
holds the output worked out below. A tester is the file name up to its first
dot. `points` is not read by the script, and the fixture is not a reachable
trace: its points, racks and rides only need to be self-consistent enough to
carry the choices and events the script reads.

- `alice` (stake 1), `bram` (stake 3), `cora` (bram's lines, a repeat across
  files is allowed).
- `dana` (stake 1): her second bust record is `bust/declare`, she declared in
  that bust's feedback, and no later record follows.
- `erin` (stake 1): her last record is the second bust, `bust/pass`.
- `fay` and `fay.2`: one tester with two page sessions. `fay.2.jsonl`'s first
  line equals `fay.jsonl`'s first line, which is legitimate after a reload (runs
  restart at 1 and the opening hand is fixed), so it must be accepted.

## q of the racks

q = 0.2 + 0.8 x covered / 45, where 0.2 is `KIND_EQUATION_RATE`, 45 is the
count of unordered pairs a x b with 1 <= a <= b <= 9, and a pair is covered
when the digits of its product are all in the rack. Operands do not matter.

| Rack | Covered | q |
|---|---|---|
| `0123456789` | 45, every pair | 0.2 + 0.8 = 1.0000 |
| `123456789` | 41: the 4 pairs whose product has a 0 (2x5=10, 4x5=20, 5x6=30, 5x8=40) drop out | 0.2 + 0.8 x 41/45 = 0.9289 |
| `1234` | 13: 1x1=1, 1x2=2, 1x3=3, 1x4=4, 2x2=4, 2x6=12, 2x7=14, 3x4=12, 3x7=21, 3x8=24, 4x6=24, 4x8=32, 6x7=42 | 0.2 + 0.8 x 13/45 = 0.4311 |
| `12` | 5: 1x1=1, 1x2=2, 2x6=12, 3x4=12, 3x7=21 | 0.2 + 0.8 x 5/45 = 0.2889 |

## Criterion 1

- `declare` records (q = 1.0000 on `0123456789`, 0.9289 on `123456789`): alice 4
  (1, 0.9289, 1, 1), bram 2 (0.9289, 1), cora 2 (the same), dana 3 (1 each), erin 2
  (1 each). Sum = 3.9289 + 1.9289 + 1.9289 + 3 + 2 = 12.7867 over 13, mean
  0.9836, printed 0.984.
- `pass` records: alice 2 (`1234`, `123456789`), bram 1 (`12`), cora 1 (`12`), erin 1
  (`12`, the last record). Sum = 0.4311 + 0.9289 + 0.2889 x 3 = 2.2267 over 5,
  mean 0.4453, printed 0.445.
- Difference 0.9836 - 0.4453 = 0.5383, printed 0.538. Over 0.05, so keep.
- The boundary (drop at a gap of 0.05 or less, including negative gaps) is
  not reachable by this fixture: a q is 0.2 + 0.8 x covered / 45, so gaps move
  in steps of 0.0178 and 0.05 would need an average cover gap of 45/16. It is
  pinned instead by a self-check at the top of `score-playtest.ts` on
  `isRackBlind`, which runs on every use: a gap of exactly 0.05 drops, 0.0500001
  keeps, a negative gap drops. (0.55 - 0.5 is 0.05000000000000004 in floating
  point, so the check passes the gap's operands as 0.05 and 0.)

## Criterion 2, and why the two readings differ

"After the second bust" includes the second bust's own record, because that
record's choice was made in the bust's feedback, where a call is open.

- alice busts in rounds 4 and 6 of run 1. From her second bust on she has a
  `declare` (round 7): yes, and a chance.
- bram (and cora) bust in rounds 2 and 8. From the second bust on there is the
  bust itself (`none`) and round 9 (`none`): 2 points against a stake of 3, so no
  call was open. Never declared, and no chance.
- dana busts in rounds 2 and 4. Her second bust record is `bust/declare`: she
  declared in that feedback, and nothing follows. Declared, and a chance. Reading
  from after the bust's record would call her never-declared with no chance.
- erin busts in rounds 2 and 4. Her last record is `bust/pass`: she could call
  and did not. Never declared, but she had the chance, so the eligible-only
  reading keeps her.
- Approved rule: bram, cora and erin never declared, 3 of 5, and 2 x 3 > 5,
  so DROP.
- Eligible only: alice, dana and erin. Only erin never declared, 1 of 3, so keep.
  bram and cora are excluded, 2 of 5.
- fay has no bust and is not counted.

## For reading

- Banked rides: alice run 1 round 9 (tsumo) and alice run 2 round 6 (limit).
  A bank leaves `ride` null, so the answers are the previous record's answers
  plus one: 1 + 1 = 2, and 4 + 1 = 5. Mean 3.5 over 2 rides.
- Bank rule at m = 1 (bank when (1 - q) x (pot + stake) > q x the next gain),
  which reduces to q < 0.5 at any stake, since pot + stake and the next gain
  are both stake x 2^answers. The ten `ride` or `tsumo` choices (dana, erin and fay add none):

| Record | q | Bot banks | Chose | Disagrees |
|---|---|---|---|---|
| alice 1:2 | 1.0000 | no | ride | no |
| alice 1:3 | 0.4311 | yes | ride | yes |
| alice 1:8 | 1.0000 | no | ride | no |
| alice 1:9, 2 answers, pot 3 | 1.0000 | no | tsumo | yes |
| alice 2:2 | 1.0000 | no | ride | no |
| alice 2:3 | 1.0000 | no | ride | no |
| alice 2:4 | 1.0000 | no | ride | no |
| alice 2:5 | 0.9289 | no | ride | no |
| bram 1:7, stake 3 | 0.4311 | yes | ride | yes |
| cora 1:7, stake 3 | 0.4311 | yes | ride | yes |

  4 of 10. The limit bank (alice 2:6) chose `none` and is not counted.
