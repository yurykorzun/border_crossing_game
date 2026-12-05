# Russian wording from the screen review, 2026-12-04

Gemini looked at the Russian phone screens on 2026-12-04 and flagged three kinds of line (bead border_crossing_game-9xq.7, items 12, 13 and 19 of that review). This note lists every key changed in `src/i18n/ru.ts`, so Yury can approve the wording on the PR before it merges.

How the wording was picked: `docs/i18n/glossary-ru.md` wins over the review's suggestion (вы register, «досье», Scrutiny stays «Внимание»), and the shorter line wins when both fit. English did not change. No native speaker has checked them yet, so Yury's review of the table below is that check.

What changed:

1. The "uses" line under an answer said «Уйдёт: документы», a singular verb next to a plural document. «Используете: …» reads the same for «письмо» and «документы». The blocked line had the same problem («Не подходит: документы») and now reads «Не по этому вопросу: …», with no verb to agree.
2. The previews under an answer mixed past («Записано как причина приезда») with future («Его имя попадёт в досье»), so an answer you have not picked read as if it already happened. Every "recorded as" preview is now future («Запишут как …»), including the "said aloud" branch of the same line.
3. Four lines were calqued from English: a possessive Russian drops, «им» in a talk with one officer, and «волнуют» where «важны» is what people say.

`src/i18n/wording.test.ts` checks the first two: the uses line with a singular and a plural document, and that no "recorded as" preview uses a past participle.

| Key | Old | New | Why |
|---|---|---|---|
| ui.line.uses | Уйдёт: {cardShort} | Используете: {cardShort} | «Уйдёт: документы» breaks number agreement; a вы verb fits both |
| ui.blocked.notFor | Не подходит: {cardShort} | Не по этому вопросу: {cardShort} | Same problem as the uses line («Не подходит: документы»), so the line drops the verb (bead border_crossing_game-qmf) |
| claim.familyVisit.recorded | Записано как причина приезда | Запишут как причину приезда | Future, because the answer is not picked yet |
| claim.shortTrip.recorded | Записано как причина приезда | Запишут как причину приезда | Same |
| claim.hotelStay.recorded | Записано как место проживания | Запишут как место проживания | Same |
| claim.noOtherFamily.recorded | Записано, что вы это отрицаете | Запишут, что вы это отрицаете | Same |
| claim.noFamilyAbroad.recorded | Записано, что вы это отрицаете | Запишут, что вы это отрицаете | Same |
| claim.neverDonated.recorded | Записано, что вы это отрицаете | Запишут, что вы это отрицаете | Same |
| claim.stayingWithFamily.recorded | Записано как место проживания | Запишут как место проживания | Same |
| claim.cashUnderLimit.recorded | Записано как ваша декларация наличных | Запишут как вашу декларацию наличных | Same |
| claim.stayDays.recorded | Записано как срок пребывания | Запишут как срок пребывания | Same |
| claim.stayWeeks.recorded | Записано как срок пребывания | Запишут как срок пребывания | Same |
| claim.stayUndecided.recorded | Записано как срок пребывания | Запишут как срок пребывания | Same |
| claim.stayUntilRecovered.recorded | Записано как срок пребывания | Запишут как срок пребывания | Same |
| departure:claim.familyVisit.recorded | Записано как причина поездки | Запишут как причину поездки | Same, Departure level |
| departure:claim.shortTrip.recorded | Записано как причина поездки | Запишут как причину поездки | Same, Departure level |
| claim.said | Сказано вслух, не записано | Скажете устно, записывать не будут | Same slot as the claim previews, so the same tense (`ui.saidAloud` on the file screen keeps the past, because there it already happened) |
| fact.cashCount.reveal | Сумма наличных записана | Сумму наличных запишут | Future, like the other previews |
| enc.f_host.again.reveal | Её слова записаны | Её слова запишут | Same |
| fact.employer.reveal | Раскрывает вашего работодателя | Раскрывает работодателя | Russian drops the possessive the English needs |
| enc.i_employer.contract.label | Дать проверить ваш договор | Дать проверить договор | Same |
| officer.interview.priority | Этого офицера волнуют не бумаги, а то, кого вы знаете. | Этому офицеру важны не бумаги, а то, кого вы знаете. | «Волнуют» reads as worry; «важны» is the plain way to say it |
| enc.i_family.why.label | Спросить, зачем им это | Спросить, зачем это нужно | «Им» reads as a group, but you talk to one officer |
| enc.d_named.why.label | Спросить, зачем им это | Спросить, зачем это нужно | Same |
| ui.untilLastBus | {hours} до последнего автобуса | {hours} до автобуса | The clock wrapped to two lines at 390 px next to «Внимание 0/3» (240 px of text in 168 px), and no layout fits it without pushing Scrutiny under the clock on every screen; the goal line and «Автобус ушёл» already say it is the last bus (bead border_crossing_game-9xq.3) |
| departure:ui.untilLastBus | {hours} до последнего шаттла | {hours} до шаттла | Same clock, Departure level |
