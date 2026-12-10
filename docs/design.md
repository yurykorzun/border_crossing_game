# Purpose of Visit - design (v0.1, 2026-11-07)

TL;DR: A short portrait-mode card game. You live abroad and go home to a fictional country that has become more repressive since you left. You clear three checkpoints while keeping enough time and resources to finish your mission. Dialogue gives the story, visible rules decide the consequences. One run is about 5 minutes (4-8 for a run that goes the whole way), tap only. English first, other languages later.

The emotional hook: you're going home, but you no longer know whether home is safe for you.

The central decision: "Do I spend my evidence now, lose time, or put someone else at risk?"

This merges five design notes from 2026-11-07: the original pitch (one mission, three checks, visible consequences), storylets (small encounters picked by a director, truth vs claims vs official knowledge), resources (time, evidence, contacts, scrutiny), the waiting room (delays as active uncertainty) and the setting (present day, ordinary life). Where they disagreed, the resource note wins on rules, because it is the most concrete one. The original concern cards became "On file" cards, so the player still sees exactly what officials know.

## Development rules

Yury set these on 2026-11-11, after a playtest where every level read as the hospital mission and the choices did not visibly change the outcome. Every new mission, card and change is judged against them, and reviewers check them on every bead.

1. A mission is a complete story. It has its own traveler, direction, reason, goal and endings, and it does not borrow the premise of another mission. Fill in the mission checklist below before writing any cards for it.
2. Every decision has a believable purpose. Each option is something a real person in that seat might do, for a reason they could say out loud. No option exists only to be the wrong one.
3. After each answer, show what happened, what changed and what this resolves. What happened is the officer's reaction. What changed is the resource, the file or the risk that moved. What it resolves is which question is now closed and which is still open.
4. Disclosure can help. Telling the truth or showing a document has to be able to settle a question, not only add risk, so honesty is a real choice and not always the losing one.
5. Keep truth, testimony and suspicion apart. Truth is what really happened, testimony is what the traveler said, and suspicion is what the officer believes. The game tracks all three separately and the screen never mixes them up.
6. Build characters around decisions. A traveler's background exists so they face different decisions, not just different text. Two travelers on the same mission should face different hard choices.
7. Continuation is explicit. Every ending says what comes next and offers it as a button (Retry, Continue to the next part, Choose a crossing). The player never has to guess whether the story goes on.
8. Balance for interesting choices. Tune costs so that more than one option is worth taking, not toward a set share of unhappy endings. The existing eval thresholds stay as they are until Yury decides otherwise.
9. Test at three levels. Rules tests check the engine (`npm test`). Automated play checks whole runs and the screens (`npm run autoplay`, `npm run e2e`). A person plays the built game once from start to end before a change counts as done.
10. Make small playable changes. Each change leaves the game playable end to end, and is small enough to try in one sitting.

Recommended order:

1. Write these rules down (this section).
2. Make each mission a complete story with the checklist below, and hide any mission that does not have one yet.
3. Make the questions and answers fit that story, so an answer establishes what the question asks.
4. Show what happened, what changed and what it resolves after each answer.
5. Make each ending name the choices that decided it, and offer the explicit continuation.
6. Explain time, scrutiny and lies the first time they matter.
7. Build the travelers around different decisions.
8. Balance last, once the choices above are readable.

Test at all three levels after each step, not only at the end.

### Mission checklist

Every mission answers all of these before its cards are written:

- Who travels
- Direction (arriving or leaving)
- Why they travel
- Goal (what counts as making it)
- Carried items (what they bring and what each one is for)
- Protected person (who could be put at risk, and how)
- What is mechanically different from the other missions
- Success, compromise and failure (what each ending looks like)

## Setting

Present day. A fictional country people left but still have family, homes and obligations inside. Everything is familiar: a delayed bus, weak airport Wi-Fi, an unanswered message from a parent, a passport disappearing behind glass.

Your family says ordinary people cross every day. Friends abroad say don't go. Both know people whose stories back them up. You aren't sure how much has changed, or whether something you barely remember doing could matter now.

Politics stay concrete and arrive through people and decisions: an outlet was banned, a crossing closed, a donation became grounds for prosecution. No real country, agency or logo is named. The neighbouring country at war is fictional too, because a real one would pin the game to one real conflict (decision for Yury, easy to change).

Names used so far: the country is never named on screen in v0.1 (officers say "the Republic"), the capital crossing is Halden Central.

Lena and Mark are citizens coming home after years abroad (Lena six, Mark four), not visitors. Nobody asks them for a visa or treats them as tourists. The officers ask about the absence and the ties abroad instead: "You haven't been back for six years. Why now?", a residence permit abroad, which passport they left on, a demonstration abroad. The state already holds part of their life (a registered address, an apartment in the land register, the record of each crossing), so some of what comes up is found, not told (see On file tiers under "Truth, claims, official knowledge").

### Two pressures

The Republic draws on two different present-day pressures. They stay distinct: each card, fact and line belongs to one of them, and no game text names a real country, a real person or a recognisable trip-plus-charge combination. Only the mechanisms are kept.

1. The lists (the pressure on what you did before). Past support and protest become records long after the fact: a small donation to a fund that is now on an extremist list, an old photo from a demonstration, a phone that can be copied at the border. Family inside becomes leverage ("who else lives there"), and returning emigrants are questioned about what they did while away. In the game: `donation`, `protestPhoto`, `c_phone`, `f_donation`, `f_photo`, the bank notice, the protected cousin and the mother's call.
2. The war (the pressure on where your loyalty lies). The Republic is at war with a neighbouring country. A second citizenship, a relative on the other side and money or work from abroad read as questions of loyalty, and the exit record shows which passport you left on. In the game: `secondPassport`, `brotherAtWar`, `foreignEmployer`, `p_secondPassport`, `i_brother`, `i_employer` and the protected brother.

Lena carries mostly the first (the donation, her cousin) plus a foreign employer from the second. Mark carries mostly the second (two passports, his brother across the border) plus one photo from the first. The officers follow the same split: customs and the phone search look for the lists, the security interview asks about the war and ties abroad. When new content arrives, name which pressure it belongs to, and keep a mechanism from one out of the other (a donation is never a loyalty question about the war, a brother across the border is never on a fund's list).

## First mission: your father's stroke

The last bus to the hospital leaves in 8 hours, from a station 2 hours past the border. You carry his medicine, 14,000 in cash and your phone. Cash over 10,000 has to be declared, and the customs queue gives both numbers before the inspector asks (`msg.1.cash`), so "It's under the limit" is a lie the player knows they are telling.

Requirement: be admitted and reach the last bus with at least 2 hours left. The bus to the hospital leaves in 8 hours, and you need 2 hours to reach the station, so the crossing can spend up to 6.

Endings (crossing result x mission result):

1. Home in time - admitted, 2+ hours left, medicine kept, protected person safe.
2. Home, at a cost - admitted, 2+ hours left, but the medicine is gone or the protected person was exposed.
3. Too late - admitted with under 2 hours left, so you miss the bus. With no hours left at all it is "Missed the bus", and a line under the title says what that costs: you reach the hospital tomorrow, and tonight your mother is alone with him (`ending.missedBus.lost`).
4. Turned back - you withdrew.

Turning back is offered at one set early point: the passport queue, after the clerk's "Next." and before the desk has asked or decided anything ("Leave the queue and go back", `canTurnBack()` in `src/game/engine.ts`). No desk card after it offers a way out. A later inspection offers "Ask to return" only where the situation allows it: the confiscation (they hold the medicine, so you can ask to leave with it) and the supervisor's check (she has not decided yet). The bag search runs to the end, and once the shuttle has gone there is no way back to ask for. `npm run autoplay` prints how often turnedBack is reached, and where.

Every ending also lists, scored by severity, the medicine, each person exposed and how badly, and how much is on file about you (consequences() in src/game/consequence.ts).

A missed-time ending (Too late, Missed the bus, a missed flight) keeps the missed bus or flight as its headline, and the aftermath still shows the consequences of what is flagged on file: the names you gave (consequences()) and the beat days later for a lie a record caught, a flagged relative, the donation or the registration check (laterBeat()). Yury decided this on 2026-11-23 (border_crossing_game-azv.19) after a playtest missed the flight at Scrutiny 3/3 with two lies caught and saw no consequence of them, because otherwise lying costs nothing once the time is lost. Only turning back has no later beat, since you never crossed. On a missed-time ending the beat is one short line ("Days later: Customs calls you back about your statement.", `later.<id>.short`, laterLines()) instead of its time, line and reason, because the missed time stays the headline and these runs are the longest, so the full beat put them over the 8 minute ceiling (Yury, 2026-11-23). Every other ending keeps the full beat.

Under "Your run", "What decided it" names the two or three answers that moved the run most, in the order they were given, each with its desk and what it cost (hours lost, the medicine taken, a person named, a statement a record showed false, scrutiny, a document used). They come from the run's own record, `RunState.answers`, which answered() in src/game/play.ts writes from the same events as the after-answer lines, and decisive() picks them. Three lines follow, one per axis: arrival (on time or late, the hours left against the trip), the medicine (kept or taken) and contacts (who is on file, or no one), from axisLines(). The ending title does not change.

## Run shape

Prepare → passport control → customs → security interview → result. Between checkpoints, 1-2 phone messages (your mother, your employer, a fellow passenger) carry the wider story and hint at what's next.

Each checkpoint deals two encounter cards: one routine, one related to your background or earlier answers. Before you leave, the desk spot-checks one claim you made (see Claims and On file). Follow-ups from checks, a challenge card when a spot-check finds a flaw, and 0-2 secondary inspections come on top. A run is about 7-11 decisions: packing, then usually 6-10 at the desks (`npm run autoplay` prints the mean per style).

On a first run, three rules are explained in one short line each, the first time each one matters, and never again once shown (`src/game/explain.ts`, `SaveData.explained`): time under the first reaction that loses an hour ("Lost hours come off your time to the bus."), scrutiny under the first reaction that moves it, and a caught claim on the first challenge card. The transcript reads them as a first run would, so they count toward the 8-minute ceiling; to make room, dap.9 shortened lines every Arrival run reads (the queue messages, the officers' priority lines, the mission card, a few reactions and the later letter).

## Resources

| Resource | Start | Shown as |
|---|---|---|
| Time | 8 hours until the last bus | "8 hours remaining" + pips, always visible |
| Evidence | 3 cards picked from 6 | Card row, used cards stay visible but greyed |
| Contacts | 2 named people | Chips, exposed ones are marked |
| Scrutiny | 0 of 3 | Three empty spaces |
| Mission item | Father's medicine | Shown on the mission card |

At 3 scrutiny the crossing pauses for one secondary inspection, then scrutiny drops to 1, and the reaction says the inspection is why ("Scrutiny 1/3, down because the inspection is done."). Scrutiny is an extra cost, never an instant loss.

## Characters (one strength, one weakness, three background facts)

Background facts come from ordinary life and are the "My story" panel. Encounters key off them.

Both are citizens returning after years abroad (see Setting).

- Lena, an accountant for a foreign company. Facts: foreign employer, donated to a fundraiser years ago, inherited her grandmother's apartment. Strength: once per run, answer a work question without spending evidence (only the interview asks one she can answer this way; the passport clerk wants paper). Weakness: questions about her employer cost 1 extra hour. Contacts: mother, cousin Ilya (protected: he sent her the fundraiser, was questioned over it once, and her mother asked her not to mention him). This is her first trip back since the fund went on the list, which is why she stayed away.
- Mark, second citizenship. A site engineer abroad who left four years ago on his other passport and has not been back. He still owns the flat he lived in, so the apartment deed is his to pack too. Facts: second passport, brother lives in a neighbouring country at war, an old protest photo on his phone. Strength: start with 1 extra evidence card. Weakness: start with 1 scrutiny, because he left on the other passport and the desks already have it on file. Contacts: mother, brother Tom (protected). He wants to see his father and leave before anyone asks about Tom.

### What the people around you want

Each person wants something ordinary, and that is what pulls on you, not a score. Nobody's harm is counted.

- Your mother wants your father cared for and the family together. She volunteers what she thinks proves you innocent (on the host call she names the rest of the family unasked), and what she says is her account: testimony you can explain, never a disproof (`TESTIMONY` in `src/game/content/encounters.ts`).
- Ilya wants to help without getting involved. He plays a problem down so you don't worry.
- Your employer wants a return date. Work writes before you pack ("Hope your dad's OK. Back for Monday's client meeting?"), which pulls against the passport clerk's stay question.
- The officer wants a complete file before the shift ends. Sometimes that means a small kindness, like showing the woman ahead which copy is missing.

Your mother, Ilya and Tom each say one ordinary thing in the passport queue before any card can offer to name them (`PERSONAL_LINES` in `src/game/content/queues.ts`). Before that, your mother's message about Ilya says why he stays out of the file: he was questioned once about the fundraiser (`msg.0.1.lena`). In Departure the family lines read the carried file (`QueueBeat.named`): when it names Ilya or Tom, he writes about what happened to him ("They had me in on Tuesday") and your mother asks you to add nothing more, instead of writing as if nothing happened. The packing screen shows one message, from work. Between desks your mother's message follows what happened at the desk just left (`queueMood()` in `src/game/engine.ts`): after a call she says the officer asked about your relative, after a delay of 2 hours or more she asks if you are through, else she writes something ordinary about the hospital or food. Queues offer no choice, because nothing in them changes what comes next. A beat read on an earlier run can be skipped with one tap.

### Writing characters

Yury asked for these on 2026-11-25, after a review found Mark had no life outside his mechanic, a "honest" answer the queue had already made false, and Departure messages that ignored what Arrival did to people. Check every new or changed line about a person against them.

1. Everyone carries a reason. Every item, sum and trip a character has comes with a reason a person could say out loud: the medicine because the hospital ran out, the cash because the hospital wants it, the hotel because the flat is across town and unheated. A thing that exists only for a card reads as a mechanic.
2. A traveler is a person before a play style. Each one has a job, a reason they left, a reason they stayed away and a want in their own words ("To see his father and leave before anyone asks about Tom"), not a strategy ("let his papers settle every question"). A stat on their card, like Mark's Scrutiny 1/3, has a cause in the story the player can read.
3. An honest answer is true in every run. Before writing "honest", check what the queue and the contact notes already said: Tom texts in the queue, so the honest answer to "When did you last speak?" is this morning, not last Sunday.
4. One timeline per person. Dates and durations agree across every screen: a stroke is sudden, so no line says he has been in hospital for weeks before you arrived.
5. People remember. A line from someone the last crossing affected reads the carried file, so a relative you named never writes as if nothing happened (`QueueBeat.named`).
6. Links between people are said once, where the player reads them. If someone is at risk because of something you did, a line the player reads says how they are connected (Ilya sent Lena the fundraiser).
7. Officers speak as people, not as the bulletin. The day's rule shows on the packing screen and in the tags, so an officer asks the question the rule makes them ask ("Where will you stay? We phone every host today."), and never reads the rule out as a sentence of its own ("Cash is checked today.").
8. Only things a traveler could own. A document anyone can pack has to make sense for every traveler who can pack it, or the background that explains it goes on every one of them.
9. Keep the voices apart. The mother writes short, warm, practical messages about food, the hospital and Dad. Ilya plays things down. Tom is brief and far away. Officers each have their own priority and small acts (the pen, the glass of water).

Words in the history panel (why, can, asked, protects, wants, background) are chrome and cost nothing against the 8 minute ceiling, so that is the place for backstory. A counted line that grows has to be paid for by a cut on the same run.

## Evidence cards (pick 3)

Each document answers named questions, so a decision is which problem to solve, not which penalty is cheapest. The second column is the contract: `src/game/documents.test.ts` reads it and fails when a document (`EVIDENCE` in `src/game/content/world.ts`) answers or settles a question its row does not list.

| Card | Answers the question | Puts on file |
|---|---|---|
| Hotel booking (`hotel`) | Where you stay (`accommodation`), how long you stay (`stay`): shown for where you stay, its dates answer how long too, so the clerk does not ask it | You claim a hotel stay, can't back a family stay. Once you say you stay with family it no longer answers where you stay, but it still answers how long, and then only its dates go on the form |
| Letter from mother (`motherLetter`) | Why you came (`purpose`), where you stay (`accommodation`) | The family address |
| Employer letter (`employerLetter`) | What you do (`work`), where the cash is from (`money`), not how much: only a count shows that, so the exit desk's "How much cash are you taking out?" takes no document, and in Departure the packing row reads "Work · Income" instead of "Work · Money" so it does not promise that card (azv.7). Counted there with "under the limit" on the entry record, the total is held against that record: +1 scrutiny, an interpretation, not a disproof | Your employer |
| Hospital note (`hospitalNote`) | What the medicine is (`medicine`), why you came (`purpose`) | Your father's condition |
| Return ticket (`returnTicket`) | How long you stay (`stay`), not the cash: a ticket says when you leave, not what you carry | A fixed departure date |
| Apartment deed (`deed`) | Who you are (`identity`, its registered address, not the photo), where you stay (`accommodation`) | Your property inside |
| Device declaration (`deviceDeclaration`) | Your past (`history`), only at the phone check and only on the way to Orvek, whose rule asks for declared electronics. Packed only for that run | Nothing: the inspector (`c_phone`) matches the serial number and hands the phone back unsearched, which meets `north.electronics` |
| Relationship documents (`relationshipDocs`) | Your past (`history`), only at the relatives question and only in the south, whose rule watches cross-border contacts. Packed only for that run | Another relative, read off the records at `i_family`, which meets `south.contacts` |

Nothing explains a donation, and no document answers your past (`history`) except where a region's rule asks for one: the device declaration for Orvek and the relationship documents for the south (`EvidenceCard.destination`, `packingFor()`). A region's rule can also change what a document does there (`when: { destination }` on its `onUse` or on the answer): your mother's letter at "Where will you stay?" is phoned on to customs in the capital, stands as her sponsor statement in Orvek unless you named a hotel, and puts the relatives she names on file in the south. In the capital, which wants registered accommodation, an address given at "Where will you stay?" (her letter shown or her address said) while neither the booking nor the deed is among the documents shown (the one shown now included) is checked against the address register, an hour. "I haven't decided yet." gives no address to check, so it stays free there and pays in scrutiny instead where something makes it odd. Charging it the hour too was tried in bzo.7 and dropped, because inspections in Arrival fell from 26.3% to 20.5% of runs (eval rule 9 wants 25-33%) and `p_host.evidence` rose to 60% of picks. The employer letter answers the capital's check on foreign employment at the passport clerk's employer question (`p_employer`) for free, as it does elsewhere (it cost an hour there before fqs, so heeding the briefing was charged). On the way to Orvek, any answer to "Where will you stay?" while her letter is not among the documents shown (the one shown now included) is phoned to the permit office, two hours, and every phone is asked for at customs (`c_phone`), where an undeclared one costs an hour more. "No reason, a short trip" at "Why now?" goes in the town log there, an hour, because Orvek wants a reason for a visit, and her letter shown names the dates of the visit, so the clerk does not ask how long you stay (`p_stay`, bzo.2). Those costs are what makes heeding each rule pay: the walk checks that packings covering a destination's rules get home in time more often than the same character's packings that cover none (`briefingShares()`, border_crossing_game-fqs). When two or more packed documents answer the same question, the card shows one "Show a document" answer ("2 documents fit"), so a card still keeps to three answers. Choosing it opens the list under the same question: each document with its own cost line, and "Back to answers" under them. At "Why now?" the hospital note puts his condition on file and the letter puts her address on file. Opening the list spends nothing and is not a decision; the document picked from it is. With one fitting document the card shows it straight away. Ordinary paperwork can reveal something that matters (the letter's address is what the customs host call dials), and not every disclosure is harmful: the departure date and the property stay off file when the document settles the question (`HARMLESS_FACTS`).

Each card but the return ticket covers two topics, so a "wrong" pick is rarely useless. The ticket answers one question, how long you stay (the passport clerk's `p_stay`), and answers it outright. History questions have no card on purpose, outside the two regional documents: your past can only be answered with honesty, time or another person. Before picking, a daily bulletin warns about today's risk. The warning points at a topic and never names a card, so packing is a guess you can make well:

| Bulletin | Warning | Topic it points at | What it changes |
|---|---|---|---|
| Customs | "Medicines require supporting paperwork today." followed in the same bar by "Cash is checked at customs today." (`bulletin.customs.also`) | Medicine | Declaring the medicine costs 2 hours, and the lab has questions unless your father's condition is on file. "It's under the limit" gets counted anyway, and the total goes with your file |
| Accommodation | "Hosts are being phoned today." | Accommodation | Customs asks where you will stay, even with no address on file, and nobody answers the host call. "I haven't decided yet" puts no booking on file and costs +1 scrutiny, and denying other relatives meets your mother's account on the phone, which conflicts with yours (testimony, not a disproof) |
| Records | "IDs are checked against old records." | Identity | A scan or a passport check costs 2 hours and finds your past; facts reach every later desk at once. Denying other relatives is disproved because the old family register lists them |

So the day decides which answer is safe: the same denial or evasion is free on one day and caught on another, and a memorised script cannot tell the days apart.

Under the bulletin, one plain cue says what officers are doing today in the words of that topic ("Officers are calling hosts to check where you'll stay.", `bulletin.<id>.cue`). It replaced a Relevant today tag on each row, so the rows stay clean and the player matches the cue to the topics line.

`npm run walk` checks the warning means something: for every bulletin, packings with a document on the warned topic get home in time more often (with random answers and deals) than packings without one.

## Encounters

Every encounter shows up to three approaches with requirement and cost visible before you tap:

- Present evidence: needs a matching card, uses it up, may add an On file fact.
- Allow verification: always available, costs time, may open the waiting room.
- Name a contact: needs an unexposed contact, exposes that person.
- Sometimes a deflection or a lie: free now, may cost later (+1 scrutiny, a claim that can be contradicted).

Rules:

1. Every encounter has an option that needs no card and no contact.
2. Randomness picks the problem, the chosen solution has a predictable result. In Arrival the problem is picked by rule (the worst claim on file is spot-checked) and the seed is used only for ties, so the teaching level repeats (`Level.spotByRule`, azv.2).
3. Officials only challenge a claim they could plausibly catch: a clarify or contradiction encounter needs both your claim and an On file fact that speaks against it.
4. Earlier disclosures change later encounters through the director, not through hand-written branches.
5. Most things cost; preparation and luck sometimes earn a no-cost answer. A no-cost answer spends no time, scrutiny or contact and puts no new fact on file, though it may use a document card (`noCost()` in `src/game/engine.ts`). Preparation: a document that settles the question keeps a harmless fact off file (the deed for identity or where you stay, the return ticket for length of stay; `settles` and `HARMLESS_FACTS` in `src/game/content/world.ts`). The ticket used to settle the cash question (dhv.3); the realism review of 2026-11-10 (4qd.1) moved it to length of stay, because a flight out says nothing about the cash you carry. The map review (dap.5) split the cash question the same way: customs asks how much and where from, the count answers how much and the employer letter where from. The deed no longer answers "You hold two?", because a deed says who owns a flat, not how many passports you hold; on a records day the clerk asks about the photo first (`p_photo`, which the deed does answer), and about the passports only when the photo is not in question. A deed shown for where you stay confirms who you are as well (`forwards`), so handing over both passports after it takes an hour and no records scan. Luck: a calm routine card (a helpful inspector, a glass of water) with one free answer. The honest bot averages at least 1 per run (`npm run autoplay`).

### Encounter checklist

Every new encounter must answer these six questions before it goes in (from the second design review, 2026-11-08):

1. Why does it appear now?
2. Why might someone choose each option?
3. What can the player anticipate?
4. How could officials know this?
5. What changes afterward?
6. Why is it interesting on replay?

The structural parts are machine-checked by the content lint (`lintContent()` in `src/game/lint.ts`, run by `src/game/content.test.ts`):

- Why now: every related or follow-up card has a `when` or a check result that queues it.
- Why each option: no two answers on a card do the same thing (same effects, same check and same spend). Say and verify spend nothing of their own, so a say and a verify with the same effects count as twins.
- How officials know: every scrutiny effect has a reason the card can point at (a fact it files or a condition puts on file, or the check that dealt it), and every time cost has a reaction (or, for a check result, an outcome line) that says what the hours are spent on and leaves the count to the "N hours lost" line. The answer line names the same event before you pick ("Lab test: 2 hours", `<card>.<answer>.event`).
- What changes: every card has an answer that changes something (a resource, a fact, a claim or an option). A calm card with exactly one answer is the one exception, because its job is the pause (the free answer from rule 5).

The rest (anticipation, replay) needs a person: use the playtest script in `docs/playtest.md`.

### Card checklist

Every card, new or changed, must also answer these seven questions (from the review of 2026-11-10, 4qd.3):

1. Why is this question asked now?
2. How did the officer learn it?
3. What does each answer claim?
4. Does the evidence disprove the claim or only raise a question?
5. Could the player anticipate the type of consequence?
6. Does the reaction describe the chosen action?
7. Does the callback preserve the original context?

The rule behind questions 2 and 4: a check can establish facts, but does not prove the officer's interpretation. Confirming that Lena works for a foreign company puts her employer on file; it does not establish political involvement. So the engine keeps three things apart: what exists (the character's background), what the check found (a fact on file) and what the officer infers (a suspicion line, `Officer.readings` in `src/game/content/world.ts`). The card shows "Noted: Your employer." under the reaction and "The officer questions your employer's connection." as a reaction line of its own, and no fact on file ever records the reading.

Naming a contact causes harm only with a stated reason the player can see ("Ilya was already questioned about the fundraiser"). Each contact line in the ending carries one (`EndingLine.reason`, `consequences()` in `src/game/consequence.ts`), and his contact card says it before you name him. Recording an address never sends anyone by itself: officers visit your mother only when the run flagged something about her at a desk (her address, her account against yours, or the relative she named; `Contact.flaggedBy`), and the reason names it and the desk ("Customs flagged her address, and it is on the report."). Without that, she gets a phone call. The visit happens the following morning, so it agrees with every epilogue, where she is at the hospital that night.

### Playtest checklist

Ask these after one run, in this order, without explaining anything first (from the map review of 2026-11-12, dap.19). An answer that needs the rules explained before the player can give it means the screen did not say it. `docs/playtest.md` has the full script and the answer sheet.

1. What are you trying to do?
2. What can you afford?
3. Why that answer?
4. What changed?
5. Which earlier answer caused a later question?
6. Why did scrutiny rise?
7. Does the ending button retry or continue?
8. What would you try next time?

The game map (`npm run map`) prints each answer as the contract these questions test: requires, costs (a document shown or a contact named counts), establishes, records, resolves, may trigger. When a player's answer to 2, 4 or 6 differs from the contract, the screen is hiding part of it.

## Answers no style picks

`npm run walk` lists every answer the walk offers that no bot style with a purpose (honest, liar, cautious, situational) picks over every setup and seeds 1-10 (`neverPicked()` in `src/game/walk.ts`). The random style is left out, because over enough runs it picks everything once. An answer on that list never changes how the bots play, so it is cut, reworked, or named here with why it stays (`src/game/walk.test.ts` fails on one that is not).

Cut on 2026-11-10: `c_medicine.leave` (nobody is short of time at the first customs card, and the confiscation inspection still asks for the medicine), `i_employer.evidence` (Lena's plain answer settles it for free, and Mark's only work paper is the letter that put his employer on file). Reworked: Lena's plain answer left the passport card (`p_employer`), so the clerk wants the letter or the register and `p_employer.evidence` and `.check` now get picked. Reworked on 2026-11-11: the phone search (`c_phone`) was a customs follow-up only while something on the file was flagged, and no bot with a purpose reached it that way. It now also opens on a salary from abroad on file at customs, so honest and cautious runs get searched and `c_phone.unlock` and `f_photo.law` now get picked. Brought back on 2026-11-22 (dap.22): `c_medicine.leave`, but only where it is a real trade (see the list below).

Kept, because a person picks them even though the bots don't:

- `p_photo.questions` - another photo ID, the safe slow answer on a records day for someone with something in the records. Making it as fast as the scan there let the memorised script win 89.5% (rule 10 caps it at 80%), so it stays an hour slower.
- `c_phone.refuse` - refusing the search costs 1 scrutiny and the same hour as unlocking. The honest and cautious bots unlock, and the liar and situational bots spend their customs follow-up on other cards. Refusing keeps the phone's contents (a relative, the donation, the brother) off file, so it stays as the answer of someone who won't hand over their private life.
- `c_pen.yes`, `i_phone.wait`, `i_water.drink` - calm breathers with one free answer. They are dealt only after two escalating cards in a row at a desk, and with the two core cards first and at most one follow-up a desk, the bots' paths almost never line that up (in Arrival the interview's glass of water covers the ones that do; in Departure none do, since Mark is not asked the employer question). They stay so the pacing rule always has a breather.
- `s_medicine.withdraw`, `s_supervisor.withdraw` - turning back at an inspection. With each desk's core cards fixed, the bots reach the inspections with hours left, so they wait or answer instead. It stays as the exit a person takes when the price is the medicine or their mother.
- `i_employer.evidence` - Lena showing the employer letter at the interview. Since only a traveler with an employer abroad is asked (dap.11), the card is Lena's alone, and her plain answer settles it for free, so the bots keep the letter. It stays because the letter is the paper that answers the question, for a player who would rather show it than talk.
- `i_family.name`, `f_host.cousin` - the truthful answer that puts the protected person on file to save an hour. That is the central decision ("put someone else at risk"), and the bots never trade a person for time.
- `f_lab.surrender` - the way out of a 2-hour lab wait when the hours are gone. The medicine for time, the same trade the confiscation inspection asks for.
- `c_medicine.leave` - leaving the medicine at the first customs card for no hours. The card offers it only when the declare wait would leave 1 hour or less beyond the run's own trip after the border (`Cond.spareAfter`, dap.22, counted against `travelOf()` since azv.3, so Orvek's 3-hour trip moves the line an hour up), so it never shows with hours to spare. The bots that get there that short still value the medicine over the hours and declare. It stays because there the medicine and the bus really compete, the same trade as `f_lab.surrender`, one desk earlier. It is rare by design (azv.14, Yury's call on 2026-11-23: keep the 1 hour line, don't raise it). Most runs reach the card with 7 or 8 hours left (9,465 of the 13,545 below), 2,466 with 6 and 1,614 with 5 or fewer, and on a records day to the capital or the south the line sits at 4. The usual way to see it is a longer trip: Orvek on a customs day at 6 hours (6 minus the 2-hour wait minus the 3-hour trip leaves 1), or the capital or the south on a customs day at 5. Counted on 2026-11-23 over every Arrival setup at all three destinations, seeds 1-10, all five bot styles (15,750 runs): 13,545 reach the card, it is offered on 1,580 of them (1,058 under the old `MISSION_MIN_TIME` line, the other 522 from the trip count), and only the random bot picks it (96 times). `src/game/leavemedicine.test.ts` plays one of those runs, the liar bot to Orvek.
- `f_host.evidence`, `f_lab.evidence` - a paper saved at the first card (the call, the declaration) can still settle the follow-up. Every bot spends its paper at the first card, so it never gets here holding one.
- `f_donation.explain`, `f_photo.honest`, `i_brother.honest` - the truth for 1 scrutiny instead of 2-3 hours. The honest bot prefers the slower check and the cautious one avoids scrutiny, and the liar and situational bots rarely get these cards, because they don't unlock the phone or scan on a records day.
- `f_donation.deny`, `f_photo.deny` - the lie with the evidence on the desk, which costs more than the truth. It stays because it's what a frightened person says, and paying for it teaches that lying against the file doesn't work.
- `c_host.mother` - giving your mother's number at customs yourself instead of waiting for the host call. Once she confirmed the address at passport the officer reads it off the file for nothing, and on a day every host is phoned the bots wait for the call. It stays for the person who would rather she hears it from them first.
- `s_supervisor.accept` - keeps your mother out of it, at the price of your father's condition on file. The bots spend the paper or call her, because she isn't the protected person.
- `d_hold.leave` - in Departure, walking out without your passport when the exit desk holds it over a claim your last crossing showed false. It ends the crossing (free to go, for now), and every bot waits for the review or signs instead. It stays as the choice of someone who won't spend three more hours at that desk.
- `d_named.name` - in Departure, naming the relative your file already holds. It is the same trade as `i_family.name`, a person for an hour, so the bots never take it. It stays for the same reason.
- `p_photo.evidence` - in Departure, a document for the photo check. Departure's opening card asks for the paper first, so the bots reach the photo check with nothing left that settles it. It stays because in Arrival the same answer gets picked.
- `f_photo.law` - in Departure, the long legal check of the photo the phone search found. The exit desk asks how much cash you take out, which no document answers (dap.5), so no salary goes on file at customs and the phone search comes only on a flag, which the bots that would take the slow check rarely carry. It stays because in Arrival the same answer gets picked.
- `i_brother.calls` - in Departure, the two-hour call check about Mark's brother. Only the honest bot took it there, on a records day. Departure's customs desk now opens with what you take out (dap.4), which starts no lab check, so on those runs customs deals the host call instead and the interview never gets to the brother question. It stays because in Arrival the same answer gets picked.
- `i_clarify.accept`, `i_clarify.evidence` - in Departure, accepting the doubt or showing a paper when a short trip meets your mother's address. Since the exit clerk offers the hotel on your entry form (dap.46), the liar and situational bots answer with it instead of her address, so only the cautious bot reaches the card, and it clarifies. It stays because in Arrival the same answers get picked.
- `s_connection.drive` - in The funeral, asking your mother or cousin to drive out to the station for you. The bots take it only in the last hours, when the supervisor can no longer ring ahead, and The funeral's passport desk asks how long you stay (free) where Arrival asks the slower stay and employer checks, so they reach the transfer with hours left. It stays because in Arrival the same answer gets picked.

- `s_connection.transfer` - in Departure, the border transfer that puts your family address on file. Since dap.49 it also stands beside the paper and the lift in the last hours, so the missed-shuttle card never asks with one answer. The bots spend the paper or name someone for the lift instead. It stays for the player who keeps both the paper and the people out of it.

## Screen rules

From Yury's design guidelines (2026-11-09). Every screen tells the player where they are, what they can do and what each choice could cost. The uncertainty comes from the people and the situation, not from a screen that hides its rules. Every new screen, and every change to an old one, must pass all eight:

1. One job per screen. A screen asks one thing: pick a traveler, pack, answer this officer, wait for this check, read how it ended. Anything else is one tap away.
2. Recurring controls stay in place. On every run screen the header (mission, hours left, scrutiny, `N / 3 · checkpoint`) sits at the top and the tray (My story, Evidence, Settings) at the bottom, so the player never hunts for them.
3. Each answer is an action row, then a consequence row, and the consequence row puts the biggest tradeoff first ("Uses letter · Reveals her address").
4. Guaranteed effects are told apart from possible results. The answer card shows what will happen for sure (hours, a card used, a name shared) and names what might happen as a check ("Register check"). After the tap, the screen reports what happened and which desk learned it.
5. Answers get equal weight: same size, same type weight, no default answer. Amber is for forward navigation or a warning, and always comes with a label or an icon, because color alone is lost on some players. Red is only for a confirmed escalation or harm (a protected contact exposed, the medicine lost).
6. Detail sits one tap away in My story, with the current decision first. The card carries what this choice needs, and the full record opens from the tray.
7. Art shows what changed, type stays crisp. The scene changes to show what a tap did (your document slides under the glass), and text stays real text, never drawn into the art, scaled or blurred.
8. Design for the crowded screen: the longest question, three answers that wrap, translations about 30 percent longer, and 200 percent text. With big text the screen scrolls, and it never shrinks or clips text.

What checks them so far:

- Rule 2: `e2e/layout.spec.ts` checks the header and the tray on the run screen.
- Rule 3 and the equal weight in rule 5: `e2e/layout.spec.ts` checks every card has an action row then one consequence row, in one type weight on every card.
- The red half of rule 5: `src/game/consequence.test.ts`.
- Rule 8: `e2e/crowded.spec.ts` opens the longest question in `src/i18n/en.ts` with three answers at 390x844, then again at 200 percent text, and checks every answer can be reached and seen whole, no text is cut off, and at 200 percent the answers wrap and the screen scrolls. The card is picked from the strings, so a longer question added later becomes the one under test.
- Rules 1, 4, 6 and 7 need a person: the expectation question in `docs/playtest.md` checks them.

## Truth, claims, official knowledge

- Truth: fixed by your character ("My story" panel).
- Claims: what you said ("No reason, a short trip").
- On file: what officials know ("Your family address"), which desk knows it, and how it sits on file.

On file tiers (`FACT_TIERS` in `src/game/content/world.ts`, `factTier()` in `src/game/engine.ts`). Every fact is one of three kinds, and the card names which: My story tags each fact with its label, the line under a reaction says it in plain words with no label ("On record: Your family address.", "Noted: ...", "Marked: ..."), and the line under a challenge card's question says it ("In the old records: ..." / "Confirmed on file: ..." / "Flagged on file: ...").

1. Recorded: the state had it before you arrived, because you are a citizen. The registered family address, the apartment in the land register, and the exit record that shows which passport you left on. A desk that brings one up found it ("He finds your registered address and asks whether your mother still lives there.").
2. Confirmed: it came out on this crossing, from a document, an answer, a call or a search (your employer, your father's condition, the cash count).
3. Flagged: marked for attention. A donation to a listed fund and a refused search are flagged as soon as they are on file, and any fact becomes flagged once it is the reason scrutiny rises (`RunState.flagged`), so "Yes, I have both" turns the recorded second passport into a flagged one.

The tier is a label: it changes what the card says, never what a card costs or which card is dealt.

The engine keeps these separate. Content can only key off claims and On file facts (and the character's background for which deck cards exist), never off truth officials couldn't know.

A claim is in one of three tiers:

1. Unchallenged: nothing on file speaks against it. The claim stands and you saved the time, card or contact a true answer would have cost. "It's under the limit" is free while nobody has counted the cash.
2. Inconsistency: a fact makes the claim look odd, but does not disprove it (gave no particular reason, just a short trip, and your family's address or your father's condition is on file). The cheap clarify card (`i_clarify`): clarify with a new claim for 1 hour (the new story is checked), show a document, or accept +1 scrutiny.
3. Contradiction: a fact says the opposite (said no other relatives, and your brother abroad or another relative is on file; said under the limit, and the cash count is on file). The expensive card (`i_contradiction`): 3 hours for a formal review or +2 scrutiny. No contact can vouch it away.

Every reaction against you says which of three it is (`ReactionKind` in `src/game/types.ts`, `reactionOf()` in `src/game/engine.ts`). On the two challenge cards `catchKind()` in `src/game/content/encounters.ts` decides it, and any other answer that adds scrutiny names its own (`Approach.reacts`). A caught claim is named on the line under the reaction, in plain words: the engine's names for the three kinds stay in the code and never reach the screen ("Doubted, not proven: ...", "Accounts differ, not proven: ...", "A record says otherwise: ..."):

- Suspicion: a question raised. An inconsistency, a fact the officer flags for their priority, or what the officer reads into a confirmed fact.
- Conflicting testimony: someone said otherwise, which you can explain. Your mother's account on the phone (`TESTIMONY`: she says you stay with her, or she names another relative) only conflicts with yours. It is never a proven lie, and the review answer reads "Explain the difference".
- Disproof: a document or record shows the claim false (the old family register, the cash count, a bank notice, a contact synced on the phone, the donation record on the desk when you deny it). A face in a photo from your phone only raises the question, so denying it is a suspicion.

Only a disproof records the claim as disproved (`RunState.disproved`).

Two stay answers at the passport desk go on the file you carry as claims of their own, said aloud and written down nowhere, so nothing spot-checks them: "I don't know yet" (`stayUndecided`) and "Until my father is out of hospital" (`stayUntilRecovered`). The second also makes `familyVisit`, and when a document made that first the document stays its record (azv.4), so without a claim of its own the answer was quoted nowhere. "Your file" quotes it on its own line, and the first Departure question still quotes the document (decided 2026-11-23, border_crossing_game-azv.20). One answer that makes two claims is one line in "Your file".

After an answer (design rule 3, `Reaction` in `src/App.tsx`, `changeLines()` in `src/game/consequence.ts`) the screen shows three blocks: what happened (the officer's reaction), what changed (a document spent, a person named, hours, scrutiny, what went on file) and what it resolves (each question now settled for the officers ahead, from the `pointSettled` event: "Settled for later desks: the prescription."). A settled point opens again when something new is flagged (`pointVerified()`), and the next officer checks it again. A question left open says "not proven" on its changed line.

Both cards quote the claim back under the question: `You said: "..." (desk). On file: fact.` (caughtLine() in `src/game/consequence.ts`).

Spot-checks (`spotCheck()` in `src/game/engine.ts`): before you leave each desk, the officer checks one claim you made against what that desk knows. The dealer picks which, among the claims written down at some desk. The check decides (`spotCheckOf()`):
- clear: nothing this desk knows speaks against it, so it passes at no cost.
- flaw: a disproof (checked first) or an inconsistency, so its challenge card is dealt at this desk, queued like a follow-up so the pacing rule still holds.
- answered: that challenge card was already put to you, so it passes.
- explained: an inconsistency you have since explained with the clarify answer's claim, so checking it takes 3 hours (`SPOT_CHECK_HOURS`).

Randomness picks the claim; the answer keeps the price it shows. In Arrival a rule picks it and the seed is used only for ties: a flaw first (a contradiction before an inconsistency), then a claim explained, then one answered, then a clean pass (`spotRank()`), so tied claims differ only in the claim the line names. A claim an earlier desk already found the same flaw on, or billed as explained, goes after every other claim (`RunState.spotClaims`), so an explained claim is not billed at every desk, while one a record contradicts later is checked again. When two flaws on file tie, the line names the claim the challenge card asks about at that moment (`byRule()`); a card dealt later, after other cards changed the file, can ask about another claim. After a secondary inspection the desks stop spot-checking. A challenge that applies at the interview is still always dealt there. Before admission a supervisor reads the file once: on a run with no inspection yet that can still make the bus, scrutiny above 0 sends you to a secondary inspection while an issue on the file is still open, and a paper on the bulletin's warned topic, shown on the way, settles her once that point was verified on the way too (the deed shown only for where you stay does not settle a records day). Nothing is drawn: the same file always gets the same decision and the same inspection. Each inspection names the open issue it is about on its screen ("Not verified yet: the prescription."), a point no desk verified (`Inspection.issue`). A paper or a contact who confirms it there settles that point; any other answer changes it instead.

No free exits: every challenge and inspection answer costs something, and the walk checks it (`noFreeExits()` in `src/game/walk.ts`). An inspection shows two answers that cost different things, plus "Ask to return" where its situation allows it.

The pairs live in `INCONSISTENCIES` and `DISPROOFS` in `src/game/content/encounters.ts`, and eval rule 3 and the walk both check a card is only dealt when its pair holds.

Rules that keep it fair:
- A document is blocked only by a claim that truly excludes it. The hotel booking is blocked by "Staying with family" (giving your mother's address as where you stay), not by "Visiting family", because you can visit family and sleep in a hotel.
- Every scrutiny effect names its reason: a fact on file or a check whose result dealt the card. It only applies while that reason holds, so a lie adds scrutiny only once a fact or a check result catches it. An honest answer that adds scrutiny puts its reason on file first ("Yes, I have both" files the second passport). The walk checks every move: scrutiny never rises without a reason that holds.
- Detection needs a fact on file, a check result or a document shown, never your background alone. The reaction text says what caused each time loss and scrutiny gain ("He writes 'refused search' on your file and makes you wait for a supervisor."), and the engine adds the hours.

### What each official knows

Each desk knows only its own facts (`RunState.facts` maps each fact to the desks that know it). A fact is known at the desk where it came out. It travels on only through a named channel:

1. The shared records system: with the records bulletin, a fact reaches every later desk at once.
2. A phone call between desks: a `{ send: 'call' }` effect passes facts this desk knows to the next desk. Today the passport clerk phones customs about your mother's address on the accommodation bulletin, and passes on your father's condition whenever a medical note answers why you came.
3. A printout handed over after a check: `{ send: 'printout' }` on a check result or inspection. The address check note, the phone search report and the bag search report go on to the next desk.

A call or printout reaches only the next desk, so a fact from passport control needs two hops to reach the interview without the records bulletin. Every condition on facts (cards, effects, scrutiny reasons, the clarify and contradiction cards) reads what the current desk knows, never the whole crossing. My story's On file column tags each fact with the desks that know it, and the reaction says when a fact is sent on ("Sent on to Customs: Family address."). The walk checks every move: a desk learns a fact only where it came out or through one of these channels.

Claims stay one shared list for now.

Verified once, asked once. A point resolved at one desk stays resolved (`RunState.verified`, `pointVerified()` in `src/game/engine.ts`): a document that answered it, or a contact who confirmed it. A document can verify more than the question it answered (`EvidenceCard.forwards`): the hospital note shown for why you came verifies the prescription too. A contact called in earlier adds no hour on a later card about a verified point. On a desk's own card about a verified point, an answer with `ifVerified` uses what is on file instead: declaring the medicine at customs costs nothing and opens no lab check, and the interview reads the employer the clerk confirmed instead of checking the contract. The answer keeps its place and reads `<key>.verified.label`. The host card at customs keeps its call, because a free answer there made the accommodation warning not worth heeding (the walk's warning check). The point stays resolved until a new reason appears: any fact flagged since it was verified opens it again. At an inspection a paper shown or a contact who confirms the point settles the open issue the inspection is about, like at a desk.

### The known-facts line

Every desk card has one line saying what this officer already knows (`knownLine()` in `src/game/engine.ts`). A fact on that line reads as a hint that it matters to the question, so the line names only what bears on the card (decided 2026-11-23, border_crossing_game-azv.10, after Arrival showed "Confirmed: Your father's condition." above the photo and the cash questions):

1. A card that asks about some facts (`Encounter.asks`, or the fact a challenge card caught) names one of those, or says "Nothing on file about this.".
2. Any other card names a fact or claim only when it bears on the card (`bearing()`): the issue that dealt the card names it, an answer on the card rests on it (`requires`, `onFile`), or an answer can put it on file, flag it or hold it against you, a check the answer opens included. An evidence answer counts what each document on its topic puts on file, so the cash card can name the employer (a salary explains cash) and the photo card the family address it looks up. A contact statement given before you came (the funeral) bears on the opening card too, because the crossing starts from it. A fact outranks a claim.
3. With nothing on file that bears on the card, the line says "Nothing on file about this.", and "Nothing on your file yet." only while the file holds no fact and no claim written down.

## Director

For each checkpoint: deal its two core cards in a fixed order (`CORE_CARDS`), then at most one follow-up that fits and whose open issue is still on the file (`Encounter.issue`): a consequence card before a background card before a routine one until the run has two of that role, then by priority (`slotCard()` in `src/game/engine.ts`, roles in `docs/content/matrix.md`). A run deals at most 2 background or consequence cards (`MAX_FOLLOW_UPS`); the follow-up a check's result queues can be a third, unless the run was already inspected, so a run has 0-3. The clarify and contradiction cards are not follow-ups and are not counted, because a claim caught against the file is always put to you (see Claims and On file). After two checks in a run, a follow-up that would start a third is not dealt. Both limits are there because a longer run passes the 8-minute ceiling (eval rule 4). The seed is saved, so a run replays the same way and the branch checker can walk it.

Pacing: no more than 2 escalating cards (related, follow-up, inspection) in a row while a routine card is still left at the desk. After 2, the dealer deals that routine card first, a calm one if there is one, and whatever was next comes after it (`breather()` in `src/game/engine.ts`, eval rule 6, and the walk checks every path). Calm cards are kept for this: customs has one and the interview two, because that is the most breathers any path needs, and a calm tap is not a decision, so the walk's 14-decision budget holds.

## Waiting room

Two kinds of time: mission time (hours until the last bus) and screen time (a few seconds of beats). A two-hour check costs 2 hours but plays in 15-30 seconds.

1. You pick an approach that triggers a check (for example "Wait for the call").
2. The engine fixes the result now, from facts already established. Waiting only reveals it, it never re-rolls.
3. Two or three beats play, mostly ordinary procedure ("A stamp sounds from another booth"). Observations, never certainty ("The officer makes a phone call", not "The officer suspects you").
4. On important checks you get one waiting-room action: wait quietly (free), ask for an update (learn what's holding it, puts your urgency on file), request assistance (spend a contact to clear it).
5. The check resolves: clear, or a follow-up card with its own approaches.

Beats last 2-5 seconds, tap advances, and a reduced-wait setting skips them. Costs and choices stay the same in every mode.

## Languages

English first, built for translation from day one:

1. All player-facing text lives in `src/i18n/<locale>.ts`, keyed by content id (`enc.<id>.q`, `enc.<id>.<approach>.label`). Game logic files hold no prose.
2. A test fails when English is missing a key the content uses, so holes fail loudly (Alexis pattern).
3. Other locales may be partial and fall back to English, and a script reports their coverage.
4. Numbers and plurals go through `Intl.PluralRules`, no string concatenation of sentences. A count is a plural key with one entry per CLDR category (`ui.hours#one`, `#few`, `#many`, `#other`), and `t(key, { n })` picks the form for the locale, falling back to `#other`. Any text with `{n}` is a plural key, and every plural key has `#other` (`src/i18n/keys.test.ts`). The locale is `en` or `ru` (`setLocale()`), and `<html lang>` follows the locale. Russian is complete: `keys.test.ts` fails when it misses an English key, has an extra one, fills other `{vars}` or lacks one of its three counts, so every new English key needs its Russian twin in the same PR. Its terms, voice and typography are locked in `docs/i18n/glossary-ru.md` (`terms.test.ts`), and a word put in by id takes a Russian case with `{contact@dat}` (`src/i18n/index.ts`). `npm run walk -- --locale ru` walks with the Russian text.
5. Layout leaves room for ~30% longer text (German, Russian), and buttons wrap instead of truncating.
6. Not yet: RTL, locale-specific art.

## Later stories on the same crossing

Someone returning for a funeral, a parent collecting a child, an emigrant renewing documents. Each has different resources and something different to lose. A familiar officer or passenger can reappear across runs. Build these only after the first mission is fun.

Each story is a level: a record in `src/game/content/levels.ts` with its name and goal text keys, its start time, its minimum trip time, the cards it can deal and the one rule it adds. Level 1 Arrival is the first mission above, with no new rule. A run's setup names its level beside the traveler, packing and bulletin. A level opens once the player has finished the one before it, with any ending (`levelOpen()`), and a locked row on the list names that level; endings stay a collection to fill, not a key. The level list comes before the traveler screen only when more than one level is open (`showsLevelList()`); with Arrival alone there is no list, and a first run plays Arrival straight from the begin screen. A level marked `hidden` stays off the list (`LISTED_LEVELS`) but keeps its content and tests, and a saved run on it still resumes. Level 3 The funeral is hidden until it has its own story, because it shares Arrival's core cards and carries Dad's medicine, so it reads as the hospital mission. `npm run walk`, `npm run autoplay` and `npx tsx tools/eval.ts` run every level (or one, with `--level`), so each is checked by the same rules. `npm run walk -- --ignore <rule>` plays bots that never make the picks a level rule's heeders make, and a rule earns its place when ignoring it gets home in time less often.

Every ending offers the next step as a button (rule 7): "Retry Arrival" replays the same setup, "Continue to Departure" opens the next listed level (`nextLevel()`) as the same traveler on their file screen, with this run's file, and "Choose a crossing" opens the level list. After the last listed level, Choose a crossing is the strong button. The file screen says in one line what carrying the file changes (`ui.record.carries`). A finished run reopens on its ending, so the title shows Resume crossing only for an unfinished run. Retry took over the old replay prompt, which also kept Arrival's longest run under 8 minutes.

Play standalone opens Departure with a stand-in file (`defaultFile()`), an Arrival the cautious bot played for that seed. Its claims are not the player's, so the file screen shows the stand-in before the crossing, in the same lines a saved file gets (azv.13). With no saved file it shows at once; with one, the first Play standalone shows it and the second plays it. We chose showing the file over a stand-in with no lies on it, because the cautious bot's file carries other things the exit desks act on (a relative it denied, a record that did not match), and a clean stand-in would also drop the cards those open. A cash declaration on the stand-in reads as its own line (Customs: "My savings. It's under the limit"), so the count at the exit desk punishes a lie the player saw on their file first.

## Prototype scope

1 mission, 2 characters, 6 evidence cards, 12 encounters (4 per checkpoint), a few follow-ups, 4 secondary inspections. Placeholder rectangles only. Play the same setup repeatedly before expanding. If one loadout or response keeps winning, change its cost or coverage.

## Content pipeline (later)

World bible → allowed mechanics → encounter outlines → batches of five as typed data → branch checker + playtest. Runtime text is scripted, never generated live.
