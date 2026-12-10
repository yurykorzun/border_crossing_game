# Russian glossary

Every game term has one Russian spelling, locked here. `src/i18n/terms.test.ts` reads the tables below: a row with a key fails the test when `ru[key]` differs from the Russian column, a word in the "Not" column fails it anywhere in `src/i18n/ru.ts`, and a line whose English names the term fails it when its Russian twin does not carry every word of the Russian column (its stem, so case endings may change). Common words Russian says by context (file, desk, officer and the others in `CONTEXT_WORDS`) skip that last check. Change a term here and in `ru.ts` in the same PR.

Source: `src/i18n/en.ts` as proofread in 67a.9 (English names as of 2026-12-03, before the world bible 0ts.1).

## Voice

1. Officials and the narrator say «вы» to the player, lowercase. It is how a border officer speaks, and past tense stays free of gender («вы показали»).
2. Family and friends say «ты» in their messages. Mom writes «папа», the narrator says «отец».
3. A line about the traveler in third person takes the traveler's gender: Лена is she («вернулась»), Марк is he («вернулся»).
4. Plain spoken Russian, short sentences. Officers sound like officers («Цель приезда?»), not like a form. No calques of English word order.
5. «ё» is always written (ещё, её, отдаёт).

## Typography

1. Quotes are «ёлочки». A quote inside a quote is „лапки“. No straight `"` anywhere in `ru.ts`.
2. The English "no em dash" rule is English style only. Russian uses a spaced dash ` — ` where grammar needs one (a missing verb, a dash between subject and predicate), never `--` and never an unspaced `—`.
3. A count is a plural key with all four forms: `#one` (1 час), `#few` (2 часа), `#many` (5 часов), `#other` (1,5 часа).
4. No Latin letters on screen. Halden Central and Orvek are written in Cyrillic.
5. A number and its unit never split across lines: `ru.ts` joins them with a non-breaking space (`{n} час`, `{n} минут`), and `src/i18n/units.test.ts` checks every string. The tables below write a plain space.

## Grammatical case in a sentence

A var that holds an id (`{contact}`, `{desk}` and the others in `src/i18n/index.ts`) can carry a case: `{contact@dat}` reads `contact.mother@dat` («маме»). Russian keys hold these forms next to the base key; English has none.

| Form | Case | Example |
|---|---|---|
| `@gen` | genitive | номер мамы |
| `@dat` | dative | позвонить маме |
| `@acc` | accusative | вы назвали маму |
| `@loc` | «на» + prepositional, for a desk | на таможне |

## Terms

| English | Русский | Key | Not |
|---|---|---|---|
| Purpose of Visit | Цель визита | ui.title | |
| Scrutiny | Внимание | ui.scrutiny | Подозрение, Подозрительность |
| Scrutiny n/3 | Внимание {n}/{max} | ui.scrutinyCount#other | |
| file (your border record) | досье | | личное дело |
| Your file | Ваше досье | ui.record.title | |
| Information recorded (on file) | Записано в досье | ui.onFile | |
| flag, flagged | пометка, с пометкой | | флаг |
| Flagged | С пометкой | ui.tier.flagged | |
| hour | {n} час | ui.hours#one | |
| hours (2, 3, 4) | {n} часа | ui.hours#few | |
| hours (5 and up) | {n} часов | ui.hours#many | |
| desk (a checkpoint's counter) | пост | | стойка |
| Passport control | Паспортный контроль | checkpoint.passport | |
| Customs | Таможня | checkpoint.customs | |
| Security interview | Собеседование | checkpoint.interview | |
| at passport control | на паспортном контроле | checkpoint.passport.at | |
| at customs | на таможне | checkpoint.customs.at | |
| at the security interview | на собеседовании | checkpoint.interview.at | |
| Clerk (passport, she) | Контролёр | officer.passport | |
| Inspector (customs, he) | Инспектор | officer.customs | |
| Officer (interview, he) | Офицер | officer.interview | |
| Supervisor (she) | Начальница смены | officer.inspection | |
| Secondary inspection | Дополнительный досмотр | | вторичный досмотр |
| town log (Orvek) | Журнал закрытого города | enc.p_purpose.shortTrip.event | журнал посетителей |
| Today's bulletin | Сводка на сегодня | ui.bulletin | |
| Father's medicine | Лекарства для отца | ui.medicine | |
| cool bag | сумка-холодильник | | |
| shuttle (to the airport) | шаттл | | |
| bus station | вокзал | | |
| Halden Central | Халден-Центральный | | Хальден, Холден |
| Orvek | Орвек | destination.north.town | Орвэк |

## Documents

The name, the packing label, then the form after «Показать» (accusative, `ev.<id>.the`) and the short word under an answer (`ev.<id>.short`).

| English | Русский | Key | Not |
|---|---|---|---|
| Hotel booking | Бронь отеля | ev.hotel.name | бронирование |
| Letter from your mother | Письмо от мамы | ev.motherLetter.name | |
| Mother's letter | Письмо мамы | ev.motherLetter.label | |
| Employer letter | Письмо работодателя | ev.employerLetter.name | |
| Hospital note | Справка из больницы | ev.hospitalNote.name | |
| Return ticket | Обратный билет | ev.returnTicket.name | |
| Apartment deed | Документы на квартиру | ev.deed.name | |
| Device declaration | Декларация на устройство | ev.deviceDeclaration.name | таможенная декларация |
| Relationship documents | Документы о родстве | ev.relationshipDocs.name | справка о родстве |
| your hotel booking | бронь отеля | ev.hotel.the | |
| the hospital note | справку из больницы | ev.hospitalNote.the | |

## People

| English | Русский | Key | Not |
|---|---|---|---|
| Lena | Лена | char.lena.name | Елена, Лина |
| Mark | Марк | char.mark.name | Марко |
| Ilya | Илья | msg.from.cousin | Илия, Иля |
| Tom | Том | msg.from.brother | Томас, Томми |
| Mom (a message's sender) | Мама | msg.from.mother | |
| your mother | мама | contact.mother | |
| your cousin Ilya | двоюродный брат Илья | contact.cousin | кузен |
| your brother Tom | брат Том | contact.brother | |

## Levels and endings

| English | Русский | Key | Not |
|---|---|---|---|
| Arrival | Въезд | level.arrival.title | |
| Departure | Выезд | level.departure.title | |
| The funeral | Похороны | level.funeral.title | |
| Home in time | Дома вовремя | ending.homeInTime.title | |
| Home at a cost | Дома, но какой ценой | ending.homeAtCost.title | |
| Too late | Слишком поздно | ending.tooLate.title | |
| Missed the bus | Автобус ушёл | ending.missedBus.title | |
| You turned back | Вы повернули назад | ending.turnedBack.title | |
| Free to go, for now | Пока свободны | ending.held.title | |
| Made the flight | Успели на рейс | departure:ending.homeInTime.title | |
| Made the flight, at a cost | Успели на рейс, но какой ценой | departure:ending.homeAtCost.title | |
| Missed the flight | Рейс улетел без вас | departure:ending.tooLate.title | |
| Missed the shuttle | Шаттл ушёл | departure:ending.missedBus.title | |
