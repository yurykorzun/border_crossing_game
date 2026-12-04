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
