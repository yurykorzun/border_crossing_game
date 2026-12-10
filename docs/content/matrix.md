# Content matrix

How many cards each desk has per role, against the target. `src/game/matrix.test.ts`
fails when a "now" count here differs from `src/game/content/encounters.ts`, or when a
card has no role, so update this table in the same change as the cards.

## The roles

Every encounter's `kind` is its role (`Role` in `src/game/types.ts`):

- **routine**: the desk's own question, asked of everyone (its two core cards), or a
  calm breather. Calm cards are counted on their own below, because only the pacing
  rule deals them.
- **background**: asked because of what was on file before you spoke, or what you did
  or did not prepare: your past (a second passport, Tom abroad, a salary abroad), the
  bulletin, a contact's statement, a date out you did not show (`p_stay`, `d_stay`).
- **consequence**: asked because of something you said or did this run or last
  crossing: a claim (`c_shortTrip`), a claim against a fact (`i_clarify`,
  `i_contradiction`), a disproved claim on your entry record (`d_hold`). A follow-up a
  check or spot-check queues (checkpoint `followup`) is a consequence too.

## How the dealer uses them

Each desk deals its two core cards (routine), then at most one follow-up. Queued
follow-ups always come first. For the follow-up slot `slotCard()` in
`src/game/engine.ts` takes a consequence card before a background card before a
routine one, until the run has two cards of that role (`ROLE_TARGET`), then falls back
to the next role that has a card, and once every role is full starts the order again.
Within a role the higher priority wins. `npm run walk` checks every slot deal against
that order and prints the composition line: how many cards of each role an end state
dealt.

Today the role order agrees with the old priorities at every desk, so no run deals a
different card than before (the sweep, eval and walk balance are unchanged). The
gaps below are where new cards should go.

## Targets and counts

Each cell is `now / target`. The target per desk is two cards of each role, so the
slot can always choose. Follow-ups have no target: a check's result decides them.

| Level | Desk | routine | background | consequence | calm |
|---|---|---|---|---|---|
| arrival | passport | 2 / 2 | 4 / 2 | 0 / 2 | 0 / - |
| arrival | customs | 2 / 2 | 1 / 2 | 2 / 2 | 1 / - |
| arrival | interview | 2 / 2 | 1 / 2 | 2 / 2 | 2 / - |
| arrival | followup | 0 / - | 0 / - | 4 / - | 0 / - |
| departure | passport | 2 / 2 | 4 / 2 | 1 / 2 | 0 / - |
| departure | customs | 2 / 2 | 1 / 2 | 2 / 2 | 1 / - |
| departure | interview | 2 / 2 | 1 / 2 | 2 / 2 | 2 / - |
| departure | followup | 0 / - | 0 / - | 3 / - | 0 / - |
| funeral | passport | 2 / 2 | 3 / 2 | 0 / 2 | 0 / - |
| funeral | customs | 2 / 2 | 1 / 2 | 2 / 2 | 1 / - |
| funeral | interview | 2 / 2 | 1 / 2 | 2 / 2 | 2 / - |
| funeral | followup | 0 / - | 0 / - | 4 / - | 0 / - |

## Gaps

- Passport has no consequence card in Arrival or The funeral, because it is the first
  desk and nothing has been said yet except the purpose. A card on what the purpose
  answer itself claimed would fill it. bzo.2 outlined one (O5 in
  `docs/content/outlines-passport.md`) and left it out, because a consequence card takes
  the slot from every background card and the short trip is still claimed in most runs.
  Its passport variety fixes (O1 to O3) are regional and state variants of existing
  cards, so no count above changed.
- Customs and the interview have one background card each (`c_phone`, `i_brother`).
