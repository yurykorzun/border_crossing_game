# Proofread fixes, 2026-12-03

Gemini 4 Neon and Codex gpt-6.1-sol proofread `src/i18n/en.ts` and `src/i18n/ru.ts` on 2026-12-03 (base 11a3dd8). This note lists what changed for the 30 lines both of them flagged (bead border_crossing_game-cmb.10), plus three new `departure:` overrides for the empty medicine box.

How the wording was picked: where the two suggestions differ, the one that follows `docs/i18n/glossary-ru.md` and keeps the English meaning, and the shorter one when both do. English changes only where a reviewer flagged the English. The suggestions were not checked by a native speaker.

## The 30 agreed lines

| Key | Lang | Old | New | Wording from |
|---|---|---|---|---|
| change.verified.work | EN | Job offer verified. | Employment verified. | Both (same) |
| check.phoneSearch.explain.label | RU | Самому всё объяснить первым | Объяснить всё до его вопросов | Both (same) |
| ev.deed.desc | EN | … Does not prove a photo. Puts your apartment on file. | … Has no photo on it. Puts your apartment on file. | Gemini (Codex's "does not verify your passport photo" is wrong, because the deed answers the photo card through the address) |
| ev.deed.desc | RU | … Фото не подтверждает. Квартира попадёт в досье. | … Фотографии в них нет. Квартира попадёт в досье. | Gemini |
| funeral:mission.body | RU | … Вы везёте папины лекарства. | … Вы везёте лекарства для отца. | Gemini (glossary: «Лекарства для отца», the narrator says «отец») |
| insp.issue.accommodation.reopened | RU | Снова открыто: где вы остановитесь. Новая пометка: {fact}. | Снова открыто: ваш адрес здесь. Новая пометка: {fact}. | Gemini (fits Departure too, and keeps «Снова открыто» like the other reopened lines) |
| insp.s_medicine.withdraw.label | RU | Попросить вернуться назад с лекарствами | Попроситься обратно с лекарствами | Gemini (Codex's issue is the Departure override below) |
| reading.employer.interview | RU | Офицер сомневается в связях вашего работодателя. | У офицера вопросы к связям вашего работодателя. | Gemini (keeps the suspicion the English and rules.test.ts carry, so the English stays) |
| reading.employer.passport | RU | Контролёр сомневается в связях вашего работодателя. | У контролёра вопросы к связям вашего работодателя. | Gemini (same reason) |
| spot.answered | RU | Проверено: {claim}. Вы уже ответили за это. | Проверено: {claim}. На этот вопрос вы уже ответили. | Codex |
| supervisor.announce.accommodation | EN | … Left open with any scrutiny, she inspects you. | … If it stays open with any scrutiny, she inspects you. | Gemini (shorter) |
| supervisor.announce.accommodation | RU | Начальница смены проверит, где вы остановитесь. … | Начальница смены проверит ваш адрес здесь. … | Gemini |
| supervisor.announce.accommodation.reopened | EN | … Left open with any scrutiny, she inspects you. | … If it stays open with any scrutiny, she inspects you. | Gemini |
| supervisor.announce.accommodation.reopened | RU | Начальница смены проверит, где вы остановитесь. … | Начальница смены проверит ваш адрес здесь. … | Gemini |
| ui.crossingRefused | RU | Вы отказались от въезда | Вы отказались от перехода | Both (same) |
| ui.used | RU | использован | использовано | Gemini (same form as resolve.used.*) |
| change.medicine | RU | Лекарств больше нет. | Вы остались без лекарств. | Gemini (Codex's issue is the Departure override below) |
| char.lena.wants | EN | … without anyone opening that old donation. | … without anyone bringing up that old donation. | Gemini, keeping "home" |
| char.lena.wants | RU | … чтобы никто не поднял то старое пожертвование. | … чтобы никто не вспомнил о том старом пожертвовании. | Gemini, keeping «домой» |
| claim.noFamilyAbroad | RU | Родных за границей нет | Родных по ту сторону границы нет | Both (same, matches said.noFamilyAbroad) |
| claim.stayUndecided | RU | Дата отъезда не решена | Дата отъезда не определена | Gemini |
| contact.brother.can | RU | Может подтвердить: ничего из того, о чём спрашивают посты | Не может подтвердить ничего из того, о чём спрашивают на постах | Gemini (glossary: desk is «пост») |
| enc.f_lab.q | RU | «Лаборатория хочет рецепт на это». | «В лаборатории просят рецепт на эти лекарства». | Codex (sounds like an officer speaking) |
| enc.p_secondPassport.handOver.verified.reaction | RU | Ваше имя уже совпало с собственником … | Ваше имя уже совпало с именем собственника … | Gemini (smallest change) |
| file.declared.under | RU | {crossing}: наличные заявлены как меньше лимита. | {crossing}: вы заявили, что наличных меньше лимита. | Codex («вы» register) |
| supervisor.announce.medicine | EN | … Left open with any scrutiny, she inspects you. | … If it stays open with any scrutiny, she inspects you. | Gemini |
| supervisor.announce.medicine.reopened | EN | … Left open with any scrutiny, she inspects you. | … If it stays open with any scrutiny, she inspects you. | Gemini |
| supervisor.announce.purpose | EN | … Left open with any scrutiny, she inspects you. | … If it stays open with any scrutiny, she inspects you. | Gemini |
| supervisor.announce.purpose.reopened | EN | … Left open with any scrutiny, she inspects you. | … If it stays open with any scrutiny, she inspects you. | Gemini |
| ui.borderRecords | RU | Записи границы | Записи пограничников | Codex |
| ui.line.free | RU | Пока бесплатно | Пока без потерь | Gemini (shorter) |
| ui.medicineLostDesc | EN | Customs kept it. It does not come with you. | They kept it at the border. It does not come with you. | Codex (the supervisor's s_medicine and the lab follow-up take it too, not only customs) |
| ui.medicineLostDesc | RU | Их оставили на таможне. Дальше они с вами не едут. | Лекарства забрали на границе. Дальше вы едете без них. | Both: Codex's «на границе», Gemini's «вы едете без них», and «забрали» so it does not read as you left them |
| ui.scrutinyHelp.max | EN | At Scrutiny {max}/{max}, a supervisor takes you to secondary inspection before you can go on, even at the last desk. Below that, she inspects only for the one open point she names on your way to the last desk, and only if it is still open when that desk is done and your scrutiny is above 0. … After an inspection, scrutiny drops back to {after}. | At Scrutiny {max}/{max}, a supervisor takes you to secondary inspection before you go on. This can happen even at the last desk. With less scrutiny, she checks the one point she names on the way to the last desk. She inspects you only if that point is still open after the desk and your scrutiny is above 0. … After an inspection, scrutiny drops to {after}. | Codex, with "point" kept for "issue" |
| ui.scrutinyHelp.max | RU | … Ниже этого она досматривает только по одному вопросу, который назовёт по пути к последнему посту, и только если после него вопрос всё ещё открыт … | … При меньшем внимании она устраивает досмотр только по тому вопросу, который назовёт по пути к последнему посту, и только если после этого поста вопрос всё ещё открыт … | Gemini |
| ui.seeOnFile | RU | Смотреть записи границы | Смотреть записи пограничников | Codex's noun, «Смотреть» kept |

## Departure overrides for the empty medicine box

On the way out you carry your father's empty medicine box (enc.d_out.say.label), so these three lines had Arrival's wording about the medicine. Codex suggested the overrides; the wording names the empty box.

| Key | Lang | Old (Arrival's line, shown on Departure) | New |
|---|---|---|---|
| departure:change.medicine | EN | The medicine is gone. | The empty medicine box is gone. |
| departure:change.medicine | RU | Лекарств больше нет. | Пустой коробки от лекарств больше нет. |
| departure:ui.medicineLostDesc | EN | Customs kept it. It does not come with you. | They kept the empty medicine box at the border. It does not come with you. |
| departure:ui.medicineLostDesc | RU | Их оставили на таможне. Дальше они с вами не едут. | Пустую коробку от лекарств забрали на границе. Дальше вы едете без неё. |
| departure:insp.s_medicine.withdraw.label | EN | Ask to return with the medicine | Ask to return with the empty medicine box |
| departure:insp.s_medicine.withdraw.label | RU | Попросить вернуться назад с лекарствами | Попроситься обратно с пустой коробкой от лекарств |

`src/game/departurebox.test.ts` plays Departure bot runs until one loses the box at s_medicine and checks these lines show in English and Russian.

## More of the empty box on the way out (cmb.11)

The rest of the s_medicine inspection, its cost line, the lost tag, the ending line and the supervisor's notes still talked about the medicine, the cool bag or the prescription on the way out. These overrides name the empty box instead. The withdraw reaction also walks you out, not to departures, because on Departure you are already leaving. The lines a run reads are no longer than Arrival's, because `tools/sweep.ts` holds Departure to 8 minutes of reading and the first, longer wording put a customs bulletin run at 8.03.

| Key | Lang | Old (Arrival's line, shown on Departure) | New |
|---|---|---|---|
| departure:insp.s_medicine.q | EN | They hold the medicine for testing. | They check the empty medicine box. |
| departure:insp.s_medicine.q | RU | Лекарства задерживают для анализа. | Пустую коробку от лекарств задерживают для проверки. |
| departure:insp.s_medicine.surrender.label | EN | Leave without it | Leave the box |
| departure:insp.s_medicine.surrender.label | RU | Уйти без них | Уйти без коробки |
| departure:insp.s_medicine.surrender.reaction | EN | You watch the cool bag go behind a door. | You watch the empty box go behind a door. |
| departure:insp.s_medicine.surrender.reaction | RU | Вы смотрите, как сумка-холодильник исчезает за дверью. | Вы смотрите, как коробка исчезает за дверью. |
| departure:insp.s_medicine.wait.reaction | EN | They test the medicine, then the bag comes back. | They check the label, then the box comes back. |
| departure:insp.s_medicine.wait.reaction | RU | Лекарства проверяют, потом сумку возвращают. | Этикетку проверяют, потом коробку возвращают. |
| departure:insp.s_medicine.withdraw.reaction | EN | The cool bag comes back to you, and so does your passport. An officer walks you to departures. | The box comes back to you, and so does your passport. An officer walks you out. |
| departure:insp.s_medicine.withdraw.reaction | RU | Вам возвращают сумку-холодильник, а с ней и паспорт. Офицер провожает вас в зал выезда. | Вам возвращают коробку, а с ней и паспорт. Офицер провожает вас к выходу. |
| departure:ui.line.medicine | EN | Lose the medicine | Lose the box |
| departure:ui.line.medicine | RU | Лишиться лекарств | Лишиться коробки |
| departure:ui.medicineLost | EN | Medicine lost | Medicine box lost |
| departure:ui.medicineLost | RU | Лекарства изъяты | Коробка от лекарств изъята |
| departure:ending.line.medicineLost.title | EN | The medicine stays at the border | The medicine box stays at the border |
| departure:ending.line.medicineLost.title | RU | Лекарства остаются на границе | Коробка от лекарств остаётся на границе |
| departure:supervisor.announce.medicine | EN | A supervisor checks the prescription. … | A supervisor checks the medicine box. … |
| departure:supervisor.announce.medicine | RU | Начальница смены проверит рецепт. … | Начальница смены проверит коробку от лекарств. … |
| departure:supervisor.announce.medicine.reopened | EN | A supervisor checks the prescription. New flag: {fact}. … | A supervisor checks the medicine box. New flag: {fact}. … |
| departure:supervisor.announce.medicine.reopened | RU | Начальница смены проверит рецепт. Новая пометка: {fact}. … | Начальница смены проверит коробку от лекарств. Новая пометка: {fact}. … |
| departure:supervisor.instead.medicine | EN | Scrutiny 3/3: she checks the prescription instead. | Scrutiny 3/3: she checks the medicine box instead. |
| departure:supervisor.instead.medicine | RU | Внимание 3/3: вместо этого она проверяет рецепт. | Внимание 3/3: вместо этого она проверяет коробку от лекарств. |

## Your address here, the RU siblings (cmb.11)

The 30 agreed lines moved insp.issue.accommodation.reopened and supervisor.announce.accommodation to «ваш адрес здесь», matching the English "your address here". Their siblings still said «где вы остановитесь», so they move too.

| Key | Lang | Old | New |
|---|---|---|---|
| insp.issue.accommodation | RU | Ещё не подтверждено: где вы остановитесь. | Ещё не подтверждено: ваш адрес здесь. |
| insp.issue.accommodation.verified | RU | Уже проверено: где вы остановитесь. | Уже проверено: ваш адрес здесь. |
| supervisor.instead.accommodation | RU | Внимание 3/3: вместо этого она проверяет, где вы остановитесь. | Внимание 3/3: вместо этого она проверяет ваш адрес здесь. |
