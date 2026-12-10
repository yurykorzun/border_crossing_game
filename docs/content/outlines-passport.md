# Passport outlines (bzo.2)

Outlines for the variety gaps at passport control, taken from `npm run variety` on the
base (40167c0, after #117). O1 to O3 are in the game. O4 to O6 are not, and each says why.

## The passport rows on the base

- Never changes (2 cards): `p_purpose` is always `shortTrip` for Lena and Mark (5 runs
  each), and `p_secondPassport` is always `both` for Mark (2 runs).
- Put on file and never come back: `claim:hotelStay` (4 runs), `fact:familyAddress` (3),
  `fact:fatherCondition` (2), `fact:hostStatement` (2).
- Identical between Lena and Mark: `p_purpose`, 5 of 5 paired runs.
- Over 60 percent: `p_purpose.shortTrip` 10/10, `p_employer.evidence` 3/3,
  `p_secondPassport.both` 2/2, `s_supervisor.evidence` 2/2, `p_stay.evidence` 1/1,
  `i_clarify.accept` 4/6.

The situational bot looks one answer ahead, so an answer that costs nothing now wins
unless the run makes another one cheaper. "No reason, a short trip" cost nothing in every
region, and "Yes, I have both" cost one mark where handing the passports over cost two
hours. So the fix is a place where the free answer stops being free, or where the other
answer is free, and that place has to be a fact of the run (the region, the papers shown),
never a dice roll.

## O1. Orvek asks for a reason (in the game)

- Row: `p_purpose` never changes (both characters), `p_purpose.shortTrip` 10/10.
- What: a regional variant of `p_purpose` through `destination: 'north'`. No new card.
- Role: routine (the desk's own question).
- Prerequisite: the run goes to Orvek (north).
- Approaches:
  - Show a document (the letter or the hospital note): spends the paper. Your mother's
    letter puts her address and her sponsor statement on file here. Attractive when you
    packed the letter for Orvek's sponsor rule anyway.
  - "My family needs me here.": the register check, an hour. Attractive with no paper for
    why you came.
  - "No reason, a short trip.": an hour too, because Orvek is restricted and a trip there
    with no reason goes in the town log (`enc.p_purpose.shortTrip.north.*`). Still the
    answer that keeps your family off the file, so it stays attractive to a player hiding
    the family.
- Delayed consequence: the letter shown here puts her address on file at passport, so at
  "Who will you stay with?" "I haven't decided" reads off the file and costs a mark. On a
  hosts or records day customs then has her
  address too and deals its host call (`c_host`).
- Channel: the entry form. The clerk fills it in and it names the town, so she knows where
  you go without asking.
- Not always inferior: the short trip costs the same hour as the register check, and it is
  the only answer that leaves no family on file.

## O2. Her invitation has the dates (in the game)

- Row: keeps `p_stay.unsure` under 60 percent once O1 lands. Without it the two Orvek runs
  of Lena and one of Mark's are asked how long they stay, and "I don't know yet" wins 2 of
  3 offers, because the hospital call costs two hours.
- What: a regional variant of `p_stay`'s open issue. On the way to Orvek, your mother's
  letter shown (here or at any earlier answer) closes "How long are you staying?", like the
  booking and the return ticket do.
- Role: background (asked because of what you did not show).
- Prerequisite: the run goes to Orvek and the letter was shown.
- Approaches (unchanged where the card is still dealt): show the ticket or the booking
  (a paper, nothing on file), "Until my father is out of hospital." (two hours, or free
  with his condition on file), "I don't know yet." (an hour, an open stay on file).
- Delayed consequence: the passport slot stays free, so a records day in Orvek deals the
  second passport question (`p_secondPassport`) to Mark rather than the stay question.
- Channel: the document shown at this desk. The reaction says so
  (`enc.p_purpose.evidence.destination.north.motherLetter.reaction`: she types in the
  dates the invitation gives).
- Not always inferior: nothing new on screen. It removes a question the paper already
  answered.

## O3. The deed already matched you (in the game)

- Row: `p_secondPassport` never changes (Mark, 2 runs), `p_secondPassport.both` 2/2.
- What: a variant of `p_secondPassport.handOver` through what the desk already verified.
  With who you are confirmed at this desk (the deed shown for where you stay), handing over
  both passports is now free: she notes the second one and hands both back. It cost an hour
  before, so "Yes, I have both" (one mark) still won.
- Role: background (asked because of the exit record on file from the start).
- Prerequisite: a records day, Mark, and the deed shown at "Who will you stay with?".
- Approaches:
  - "Yes, I have both.": one mark, and the second passport flagged on your file. Attractive
    when nothing proved who you are and the hours are short.
  - Hand over both passports: two hours and a records check (which can put Tom on file), or
    nothing at all once the deed confirmed who you are. Attractive when you showed the deed.
- Delayed consequence: "both" makes the second passport the reason for a mark, so it is
  flagged on your file for the rest of the crossing, and the mark counts toward the
  supervisor's inspection at three. Handing them over on a records day without the deed
  runs the records check, which notes Tom across the border.
- Channel: the exit record, on file at every desk from the start (`Character.onFile`), and
  the deed shown at this desk.
- Not always inferior: without the deed "both" is the cheaper answer in hours. With it,
  handing over is free, which is what the records bulletin promises a paper that proves who
  you are.

## O4. The capital's register hour for "I haven't decided" (not in the game)

- Row: `p_host.undecided`, 6/10 (60 percent) on the base and 4/10 after O1. The same two
  capital runs and the south run pick it in both, because it is the one free answer there.
- What: `docs/design.md` says any answer to "Who will you stay with?" in the capital, with
  neither the booking nor the deed shown, costs the address register's hour. The code charges
  the document and the mother answers but not "I haven't decided". The variant adds the hour.
- Role: routine. Prerequisite: the capital, no booking or deed shown.
- Approaches: the booking or the deed (a paper), her address (an hour, she goes on file),
  "I haven't decided" (an hour, a mark on a hosts day).
- Delayed consequence: a booking shown claims a hotel stay, which the missed connection
  later checks (`s_connection`).
- Channel: the entry form names the capital.
- Why not now: measured on the variety runs it moves the two capital runs that said "I
  haven't decided" to the booking, so `p_host.evidence` goes to 6/8 (75 percent). It swaps
  one approach over 60 percent for another. Filed as border_crossing_game-bzo.7, because it is a mismatch
  between the design and the code either way.

## O5. A passport consequence card for the short trip (not in the game)

- Row: the matrix gap. Passport has no consequence card in Arrival or The funeral.
- What: "You said a short trip. When do you fly back?" dealt for the short trip claim
  when no ticket or booking was shown.
- Role: consequence. Prerequisite: `shortTrip` claimed at "Why now?".
- Approaches: show the ticket (a paper), name a date (free now, a claim the departure desk
  reads back), "When my father is better" (gives the reason, his condition on file).
- Delayed consequence: the date said goes on the entry record, and Departure's stay
  question (`d_stay`) quotes it.
- Channel: the entry form, where the clerk wrote the short trip.
- Why not now: the slot deals a consequence card before any background card until the run
  has two (`slotCard()`), and the short trip is still claimed in 6 of 10 variety runs. The
  card would take the slot from `p_secondPassport`, `p_employer` and `p_stay` in most runs,
  which is what broke eval rules 4, 9 and 10 in #117. It needs its own priority work.

## O6. Lena's flat in the capital (not in the game)

- Row: `p_purpose` and `p_host` identical between Lena and Mark.
- What: Lena inherited her grandmother's flat (`apartment`). With O4 in, the capital's
  address register finds it, so "I haven't decided" costs her nothing there while Mark pays
  the hour.
- Role: routine. Prerequisite: the capital, Lena, O4.
- Approaches: as O4, with Lena's "I haven't decided" free and her flat put on file
  (`property`, harmless).
- Delayed consequence: the flat on file could answer the records-day photo question
  (`p_photo`) for free, as the deed does today.
- Channel: the address register, which the clerk reads at the desk.
- Why not now: it depends on O4.

## Result

`npm run variety` on the base and after O1 to O3, passport rows only. The PR body has both
full outputs.

| Row | Base | After |
|---|---|---|
| Cards that never change | 2 (`p_purpose`, `p_secondPassport`) | 0 |
| Approaches over 60 percent | 6 | 3 (all three over on the base too) |
| Facts and claims that never come back | 4 | 3 |
| Identical between Lena and Mark | 1 (`p_purpose`) | 2 (`p_purpose`, `p_host`) |

"I haven't decided yet." was two answers in the code (`undecided`, and `undecidedOnFile`
once her address is on file) with the same words on screen. O1 puts her address on file in
the Orvek runs, so those runs were offered the second id, and the first went to 4/6 (67
percent) on fewer offers. They are one answer now, the on-file cost under `when`, so the
variety count reads 4/10 (40 percent), as a player would count it.

`p_host` became identical between Lena and Mark because both now give the same answer in
Orvek (O6 is the outline for that row).

Customs, outside this bead's rows: Orvek on a hosts or records day now deals the host call
(`c_host`), because her address is on file there. It was not dealt on the base runs at all.
It is answered "call" in both runs that offered a choice (2/2), and its follow-up
`f_host.again` 1/1, so customs shows two cards that never change (one on the base) and those
two shares over 60 percent on samples of one or two.

Not fixed here, because the bead's rows are passport's and every fix tried only moves the
share to another customs card. Measured: leaving `c_host` out once the deed was shown (the
two records-day runs, where the call is a free read-off) deals the phone search (`c_phone`)
in its slot, and the device declaration answers it in both runs, so `c_phone.evidence` goes
to 2/2 instead. Making the call cost its hour there would flip both runs to her number, 2/2
the other way (by the bot's values on that card: the call 48 and 44, her number 45 and 41,
so an hour off the call puts it 7 below). With two runs, one deterministic bot and Lena and Mark in the same spot, any card
newly dealt there reads 100 percent. The base had the same thing on `c_shortTrip`, which
these runs dealt instead (4/4).

Yury decided on 2026-12-10 that this bead's over 60 percent row is passport only. The
customs and interview shares belong to bzo.3 and bzo.4, and the Orvek customs shares above
(`c_host.call` 2/2, `f_host.again` 1/1, and `c_phone.evidence` 2/2 if `c_host` is left out
after the deed) are noted on bzo.3 to fix there.
