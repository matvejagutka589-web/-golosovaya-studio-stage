/**
 * Extensible Russian Semantic Analyzer (zero paid LLM API required).
 *
 * Extracts:
 * - Persistent characters & identities (names, roles, gender, age, appearance, wardrobe)
 * - Historical era (ancient .. near_future)
 * - Environments & time of day + weather/atmosphere
 * - Props & ownership
 * - Actions (base posture/locomotion + upper-body gestures) & multi-actor interactions
 * - Emotions, intensity & gaze direction
 * - Sequential event graph & causal/temporal dependencies
 * - Explicit detection of out-of-library / unsupported physical actions or props
 *
 * Extensibility:
 * Pass custom plugins implementing `{ name, beforeAnalyze?, enrichBeat?, afterAnalyze? }`
 * or subclass `SemanticAnalyzer` to connect local/external NLU or LLM adapters.
 */

export function normalizeRu(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»„“"']/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cyrillic-safe word-boundary regex builder.
 * JS `\b` and `\w` only handle ASCII; this translates `\w` to Cyrillic+Latin+digits
 * and wraps alternatives in negative lookbehind/lookahead word boundaries.
 */
function ruWords(body, flags = 'i') {
  const cyr = body.replace(/\\w/g, '[а-яёa-z0-9]');
  return new RegExp(`(?<![а-яёa-z0-9])(?:${cyr})(?![а-яёa-z0-9])`, flags);
}

const MALE_NAMES = new Set([
  'иван', 'алексей', 'дмитрий', 'сергей', 'николай', 'павел', 'михаил', 'андрей',
  'виктор', 'максим', 'артем', 'петр', 'владимир', 'александр', 'евгений', 'олег',
  'игорь', 'роман', 'денис', 'антон', 'кирилл', 'василий', 'григорий', 'федор',
  'борис', 'леонид', 'константин', 'степан', 'матвей', 'егор', 'тимур', 'илья',
  'даниил', 'юрий', 'валентин', 'аркадий', 'семен', 'геннадий', 'леша', 'дима',
  'саша', 'коля', 'паша', 'миша', 'витя', 'макс', 'петя', 'вова', 'женя', 'сережа',
]);

const FEMALE_NAMES = new Set([
  'анна', 'елена', 'мария', 'ольга', 'наталья', 'софья', 'софия', 'екатерина',
  'светлана', 'дарья', 'вера', 'надежда', 'любовь', 'татьяна', 'ирина', 'марина',
  'юлия', 'анастасия', 'виктория', 'полина', 'алина', 'ксения', 'валерия', 'галина',
  'людмила', 'нина', 'тамара', 'лариса', 'лидия', 'зинаида', 'варвара', 'лиза',
  'елизавета', 'катя', 'лена', 'маша', 'оля', 'наташа', 'света', 'даша', 'таня',
  'ира', 'настя', 'вика', 'аня', 'соня', 'клавдия', 'евдокия', 'прасковья', 'марфа',
]);

const NAME_STEMS_MALE = [
  ['иван', 'Иван'], ['алексе', 'Алексей'], ['дмитри', 'Дмитрий'], ['серге', 'Сергей'],
  ['никола', 'Николай'], ['павл', 'Павел'], ['павел', 'Павел'], ['михаил', 'Михаил'],
  ['андре', 'Андрей'], ['виктор', 'Виктор'], ['максим', 'Максим'], ['артем', 'Артём'],
  ['петр', 'Пётр'], ['владимир', 'Владимир'], ['александр', 'Александр'], ['евгени', 'Евгений'],
  ['олег', 'Олег'], ['игор', 'Игорь'], ['роман', 'Роман'], ['денис', 'Денис'],
  ['антон', 'Антон'], ['кирилл', 'Кирилл'], ['васили', 'Василий'], ['григори', 'Григорий'],
  ['федор', 'Фёдор'], ['борис', 'Борис'], ['леонид', 'Леонид'], ['константин', 'Константин'],
  ['степан', 'Степан'], ['матве', 'Матвей'], ['егор', 'Егор'], ['иль', 'Илья'],
  ['юри', 'Юрий'], ['аркади', 'Аркадий'], ['семен', 'Семён'], ['миш', 'Миша'],
  ['саш', 'Саша'], ['дим', 'Дима'], ['кол', 'Коля'], ['паш', 'Паша'], ['леш', 'Лёша'],
];

const NAME_STEMS_FEMALE = [
  ['анн', 'Анна'], ['елен', 'Елена'], ['мари', 'Мария'], ['ольг', 'Ольга'],
  ['наталь', 'Наталья'], ['софь', 'Софья'], ['софи', 'София'], ['екатерин', 'Екатерина'],
  ['светлан', 'Светлана'], ['дарь', 'Дарья'], ['вер', 'Вера'], ['надежд', 'Надежда'],
  ['татья', 'Татьяна'], ['ирин', 'Ирина'], ['марин', 'Марина'], ['юли', 'Юлия'],
  ['анастаси', 'Анастасия'], ['виктори', 'Виктория'], ['полин', 'Полина'], ['алин', 'Алина'],
  ['ксени', 'Ксения'], ['галин', 'Галина'], ['людмил', 'Людмила'], ['нин', 'Нина'],
  ['тамар', 'Тамара'], ['лиди', 'Лидия'], ['варвар', 'Варвара'], ['елизавет', 'Елизавета'],
  ['кат', 'Катя'], ['маш', 'Маша'], ['даш', 'Даша'], ['тан', 'Таня'], ['наст', 'Настя'],
  ['аню', 'Аня'], ['сон', 'Соня'], ['лен', 'Лена'], ['ол', 'Оля'], ['клавди', 'Клавдия'],
];

const ROLE_PATTERNS = [
  { key: 'role_grandfather', label: 'Дедушка', regex: ruWords('дедушк\\w*|дед\\w*|старик\\w*|ветеран\\w*', 'gi'), gender: 'male', ageGroup: 'elder', role: 'elder' },
  { key: 'role_grandmother', label: 'Бабушка', regex: ruWords('бабушк\\w*|старушк\\w*|бабк\\w*', 'gi'), gender: 'female', ageGroup: 'elder', role: 'elder' },
  { key: 'role_mother', label: 'Мать', regex: ruWords('мам\\w*|матер\\w*|мать', 'gi'), gender: 'female', ageGroup: 'adult', role: 'family' },
  { key: 'role_father', label: 'Отец', regex: ruWords('пап\\w*|отц\\w*|отец', 'gi'), gender: 'male', ageGroup: 'adult', role: 'family' },
  { key: 'role_son', label: 'Сын', regex: ruWords('сын\\w*|мальчик\\w*|школьник\\w*', 'gi'), gender: 'male', ageGroup: 'child', role: 'child' },
  { key: 'role_daughter', label: 'Дочь', regex: ruWords('доч\\w*|дочк\\w*|девочк\\w*|школьниц\\w*', 'gi'), gender: 'female', ageGroup: 'child', role: 'child' },
  { key: 'role_detective', label: 'Следователь', regex: ruWords('следовател\\w*|детектив\\w*|сыщик\\w*|инспектор\\w*', 'gi'), gender: 'male', ageGroup: 'adult', role: 'formal' },
  { key: 'role_doctor', label: 'Врач', regex: ruWords('врач\\w*|доктор\\w*|хирург\\w*|медсестр\\w*', 'gi'), gender: 'male', ageGroup: 'adult', role: 'medical' },
  { key: 'role_professor', label: 'Профессор', regex: ruWords('профессор\\w*|учен\\w*|историк\\w*|архивариус\\w*|академик\\w*', 'gi'), gender: 'male', ageGroup: 'middle_aged', role: 'formal' },
  { key: 'role_officer', label: 'Офицер', regex: ruWords('офицер\\w*|капитан\\w*|полковник\\w*|лейтенант\\w*|солдат\\w*|генерал\\w*', 'gi'), gender: 'male', ageGroup: 'adult', role: 'worker' },
  { key: 'role_worker', label: 'Мастер', regex: ruWords('машинист\\w*|механик\\w*|рабоч\\w*|инженер\\w*|смотрител\\w*|сторож\\w*|техник\\w*|курьер\\w*', 'gi'), gender: 'male', ageGroup: 'adult', role: 'worker' },
  { key: 'role_boss', label: 'Начальник', regex: ruWords('начальник\\w*|директор\\w*|руководител\\w*|чиновник\\w*|судь\\w*', 'gi'), gender: 'male', ageGroup: 'middle_aged', role: 'formal' },
  { key: 'role_teacher', label: 'Учительница', regex: ruWords('учител\\w*|библиотекар\\w*|журналистк\\w*|репортер\\w*', 'gi'), gender: 'female', ageGroup: 'adult', role: 'formal' },
  { key: 'role_woman', label: 'Женщина', regex: ruWords('женщин\\w*|девушк\\w*|жен\\w*|подруг\\w*|соседк\\w*|сестр\\w*|хозяйк\\w*|незнакомк\\w*|княгин\\w*', 'gi'), gender: 'female', ageGroup: 'young_adult', role: 'civilian' },
  { key: 'role_man', label: 'Мужчина', regex: ruWords('мужчин\\w*|парн\\w*|парен\\w*|муж\\w*|друг\\w*|сосед\\w*|брат\\w*|незнакомц\\w*|княз\\w*|купец\\w*|студент\\w*', 'gi'), gender: 'male', ageGroup: 'young_adult', role: 'civilian' },
];

const ERA_RULES = [
  { era: 'ancient', label: 'Древность / Средневековье', yearRange: [-3000, 1699], patterns: [ruWords('древн\\w*|княжеств\\w*|рыцар\\w*|летопис\\w*|век\\s*(?:x|xi|xii|xiii|xiv|xv|xvi)|средневеков\\w*|царств\\w*|крепост\\w*')] },
  { era: 'imperial_19c', label: 'XIX век / Российская империя', yearRange: [1700, 1916], patterns: [ruWords('18\\d\\d|190\\d|191[0-6]|xix\\s*век|император\\w*|губерн\\w*|усадьб\\w*|карет\\w*|керосин\\w*|дворян\\w*|княгин\\w*|княз\\w*|гимнази\\w*|купец\\w*|петербург\\w*\\s+18|свеч\\w*\\s+на\\s+стол|сто\\s+лет\\s+назад')] },
  { era: 'early_20c', label: 'Начало XX века (1917–1945)', yearRange: [1917, 1945], patterns: [ruWords('191[7-9]|192\\d|193\\d|194[0-5]|революц\\w*|военн\\w*\\s+год|фронт\\w*|блокад\\w*|эшелон\\w*|телеграмм\\w*|паровоз\\w*|1941|1942|1943|1944|1945')] },
  { era: 'soviet_mid20c', label: 'Советская эпоха (1946–1985)', yearRange: [1946, 1985], patterns: [ruWords('194[6-9]|195\\d|196\\d|197\\d|198[0-5]|советск\\w*|ссср|комсомол\\w*|коммуналк\\w*|пионер\\w*|заводск\\w*\\s+газет|хрущевк\\w*|дисков\\w*\\s+телефон|телеграф\\w*|космонавтик\\w*')] },
  { era: 'late_20c', label: 'Конец XX века (1986–2004)', yearRange: [1986, 2004], patterns: [ruWords('198[6-9]|199\\d|200[0-4]|девяност\\w*|перестройк\\w*|кассет\\w*|магнитофон\\w*|пейджер\\w*|таксофон\\w*')] },
  { era: 'near_future', label: 'Ближайшее будущее (2035+)', yearRange: [2035, 2200], patterns: [ruWords('20[4-9]\\d|21\\d\\d|будущ\\w*|нейроинтерфейс\\w*|голограмм\\w*|орбитальн\\w*|кибер\\w*')] },
  { era: 'contemporary', label: 'Современность (2005–2034)', yearRange: [2005, 2034], patterns: [ruWords('200[5-9]|201\\d|202\\d|203[0-4]|смартфон\\w*|ноутбук\\w*|соцсет\\w*|тикток\\w*|мессенджер\\w*|чат\\w*|курьер\\w*|кофейн\\w*|офис\\w*|интернет\\w*|онлайн\\w*')] },
];

const ENVIRONMENT_RULES = [
  { id: 'env_historic_station', score: 3, patterns: [ruWords('вокзал\\w*|станци\\w*|перрон\\w*|поезд\\w*|вагон\\w*|платформ\\w*|рельс\\w*|паровоз\\w*|эшелон\\w*')] },
  { id: 'env_domestic_kitchen', score: 3, patterns: [ruWords('кухн\\w*|плит\\w*|чайник\\w*|завтрак\\w*|ужин\\w*|обед\\w*|холодильник\\w*|столов\\w*')] },
  { id: 'env_cafe_interior', score: 3, patterns: [ruWords('кафе|кофейн\\w*|ресторан\\w*|бар\\w*|столик\\w*|официант\\w*')] },
  { id: 'env_office_archive', score: 3, patterns: [ruWords('кабинет\\w*|архив\\w*|библиотек\\w*|офис\\w*|допрос\\w*|суд\\w*|контор\\w*|редакц\\w*|письменн\\w*\\s+стол')] },
  { id: 'env_workshop_lab', score: 3, patterns: [ruWords('лаборатори\\w*|мастерск\\w*|завод\\w*|цех\\w*|гараж\\w*|бункер\\w*|серверн\\w*|эксперимент\\w*|изобрет\\w*')] },
  { id: 'env_historic_hall', score: 3, patterns: [ruWords('дворц\\w*|дворец\\w*|усадьб\\w*|замк\\w*|замок\\w*|храм\\w*|собор\\w*|музе\\w*|тронн\\w*|бальн\\w*\\s+зал|каменн\\w*\\s+зал')] },
  { id: 'env_dramatic_corridor', score: 3, patterns: [ruWords('коридор\\w*|больниц\\w*|больничн\\w*|палат\\w*|подъезд\\w*|лестничн\\w*|отделени\\w*|приемн\\w*|школ\\w*|университет\\w*|холл\\w*')] },
  { id: 'env_forest_path', score: 3, patterns: [ruWords('лес\\w*|парк\\w*|троп\\w*|деревн\\w*|сад\\w*|рек\\w*|берег\\w*|пол[еяю]|гор[аыуе]|горах|горн\\w*|сквер\\w*|скамейк\\w*')] },
  { id: 'env_historic_street', score: 2, patterns: [ruWords('улиц\\w*|переул\\w*|площад\\w*|мостов\\w*|город\\w*|двор\\w*|проспект\\w*|фонар\\w*\\s+на\\s+улиц|под\\s+дожд\\w*')] },
  { id: 'env_domestic_living', score: 2, patterns: [ruWords('квартир\\w*|комнат\\w*|гостин\\w*|прихож\\w*|дома|дом[еуа]?|диван\\w*|кресл\\w*|окн\\w*')] },
];

const TIME_OF_DAY_RULES = [
  { id: 'dawn', label: 'Рассвет', patterns: [ruWords('рассвет\\w*|на\\s+заре|ранним\\s+утром|предр\\w*')] },
  { id: 'morning', label: 'Утро', patterns: [ruWords('утром|утро|утренн\\w*|завтрак\\w*')] },
  { id: 'noon', label: 'День', patterns: [ruWords('днем|полдень|ярк\\w*\\s+солнц|обед\\w*|дневн\\w*|день')] },
  { id: 'golden_hour', label: 'Закат / золотой час', patterns: [ruWords('закат\\w*|сумерк\\w*|под\\s+вечер|золотой\\s+час')] },
  { id: 'dusk', label: 'Вечер', patterns: [ruWords('вечером|вечер\\w*|поздно\\s+вечером|ужин\\w*')] },
  { id: 'night', label: 'Ночь', patterns: [ruWords('ночью|ночь|ночи|ночн\\w*|полноч\\w*|темнот\\w*|во\\s+тьме|в\\s+темноте|поздней\\s+ночью')] },
];

const WEATHER_RULES = [
  { id: 'rain', patterns: [ruWords('дожд\\w*|ливн\\w*|мокр\\w*|зонт\\w*|лужа\\w*')] },
  { id: 'fog', patterns: [ruWords('туман\\w*|дымк\\w*|мгл\\w*')] },
  { id: 'snow', patterns: [ruWords('снег\\w*|снегу|заснежен\\w*|метел\\w*|вьюг\\w*|мороз\\w*|зим\\w*')] },
];

const PROP_RULES = [
  { id: 'prop_letter_document', patterns: [ruWords('письм\\w*|документ\\w*|папк\\w*|записк\\w*|дневник\\w*|карт\\w*|чертеж\\w*|приказ\\w*|конверт\\w*|договор\\w*|справк\\w*|газет\\w*|телеграмм\\w*|бумаг\\w*|спис\\w*|листок\\w*|листк\\w*')] },
  { id: 'prop_cup_mug', patterns: [ruWords('чашк\\w*|кружк\\w*|кофе|ча[йюя]|стакан\\w*|бокал\\w*')] },
  { id: 'prop_smartphone', patterns: [ruWords('смартфон\\w*|телефон\\w*|экран\\w*|сообщени\\w*|смс|чат\\w*|уведомлени\\w*')] },
  { id: 'prop_vintage_phone', patterns: [ruWords('дисков\\w*\\s+телефон\\w*|телефонн\\w*\\s+трубк\\w*|проводн\\w*\\s+телефон\\w*')] },
  { id: 'prop_suitcase_bag', patterns: [ruWords('чемодан\\w*|сумк\\w*|портфел\\w*|рюкзак\\w*|саквояж\\w*|багаж\\w*')] },
  { id: 'prop_lantern_lamp', patterns: [ruWords('фонар\\w*|ламп\\w*|свеч\\w*|керосинк\\w*|подсвечник\\w*')] },
  { id: 'prop_book_ledger', patterns: [ruWords('книг\\w*|журнал\\w*|летопис\\w*|тетрад\\w*|альбом\\w*|фотоальбом\\w*|фотограф\\w*|сним[оа]к\\w*|фото|учебник\\w*|издани\\w*')] },
  { id: 'prop_laptop_computer', patterns: [ruWords('ноутбук\\w*|компьютер\\w*|монитор\\w*|клавиатур\\w*')] },
  { id: 'prop_keys_watch', patterns: [ruWords('ключ\\w*|час[ыов]\\w*|медальон\\w*|кольц\\w*|монет\\w*|компас\\w*|билет\\w*')] },
  { id: 'prop_radio_device', patterns: [ruWords('радио\\w*|приемник\\w*|прибор\\w*|датчик\\w*|телеграф\\w*|диктофон\\w*|магнитофон\\w*|микрофон\\w*|раци\\w*')] },
  { id: 'prop_box_parcel', patterns: [ruWords('коробк\\w*|посылк\\w*|ящик\\w*|шкатулк\\w*|сундук\\w*|подар[оа]к\\w*|сверт[оа]к\\w*')] },
];

const ACTION_RULES = [
  { id: 'act_run_urgent', layer: 'base', patterns: [ruWords('беж\\w*|побеж\\w*|вбега\\w*|подбега\\w*|добега\\w*|бросил\\w*сь|броса\\w*сь|мчал\\w*|убега\\w*|догоня\\w*|рванул\\w*|спеш\\w*')] },
  { id: 'act_walk_steady', layer: 'base', patterns: [ruWords('шел|шла|шли|идет|идут|пошел|пошла|вошел|вошла|вышел|вышла|подошел|подошла|прошел|прошла|шага\\w*|уход\\w*|брел\\w*|вернул\\w*ся|возвраща\\w*')] },
  { id: 'act_sit_chair', layer: 'base', patterns: [ruWords('сид\\w*|сел[аи]?|присел\\w*|сад[ия]т\\w*|за\\s+столом|на\\s+скамейк\\w*|в\\s+кресл\\w*|на\\s+диван\\w*')] },
  { id: 'act_react_shock', layer: 'full', patterns: [ruWords('вздрогну\\w*|вздрагива\\w*|отшатнул\\w*|отшатыва\\w*|замер\\w*|замира\\w*|оцепене\\w*|вскрикну\\w*|ахну\\w*|побледне\\w*|бледне\\w*|испугал\\w*')] },
  { id: 'act_comfort_embrace', layer: 'full', patterns: [ruWords('обнял\\w*|обнима\\w*|утеш\\w*|поддержа\\w*|положил\\w*\\s+руку\\s+на\\s+плеч\\w*|пожал\\w*\\s+руку|жмет\\s+\\w*\\s*руку|пожима\\w*\\s+\\w*\\s*руку')] },
  { id: 'act_kneel_search', layer: 'full', patterns: [ruWords('наклонил\\w*|наклоня\\w*|поднял\\w*\\s+с\\s+пола|поднима\\w*\\s+с\\s+пола|присел\\w*\\s+на\\s+колен\\w*|выронил\\w*|роня\\w*|упал\\w*\\s+на\\s+пол|искал\\w*\\s+на\\s+полу|ищет\\s+под\\s+столом')] },
  { id: 'act_turn_look', layer: 'full', patterns: [ruWords('обернул\\w*|оборачива\\w*|оглянул\\w*|оглядыва\\w*|повернул\\w*|прислуша\\w*|прислушива\\w*|выгляну\\w*')] },
  { id: 'act_open_door', layer: 'upper', patterns: [ruWords('открыл\\w*\\s+двер\\w*|открыва\\w*\\s+двер\\w*|распахнул\\w*|постучал\\w*|стуч\\w*\\s+в\\s+двер\\w*|закрыл\\w*\\s+двер\\w*|открыва\\w*\\s+замок|повернул\\w*\\s+ключ')] },
  { id: 'act_give_receive', layer: 'upper', patterns: [ruWords('переда\\w*|протянул\\w*|протягива\\w*|вручил\\w*|отдал\\w*|подал\\w*|подарил\\w*|взял\\w*\\s+из\\s+рук')] },
  { id: 'act_phone_call', layer: 'upper', patterns: [ruWords('позвонил\\w*|звонил\\w*|звонит|набрал\\w*\\s+номер|поднял\\w*\\s+трубк\\w*|поднима\\w*\\s+трубк\\w*|снима\\w*\\s+\\w*\\s*трубк\\w*|взял\\w*\\s+трубк\\w*|достал\\w*\\s+телефон|достает\\s+смартфон|пришло\\s+сообщени\\w*|экран\\s+телефон\\w*')] },
  { id: 'act_drink_cup', layer: 'upper', patterns: [ruWords('пил[аи]?|пьет|пьют|выпил\\w*|отпил\\w*|сделал\\w*\\s+глоток|делает\\s+глоток|налил\\w*\\s+ча\\w*|налива\\w*\\s+ча\\w*|налил\\w*\\s+кофе|заварива\\w*\\s+кофе')] },
  { id: 'act_write_work', layer: 'upper', patterns: [ruWords('писал\\w*|пишет|запис\\w*|подписа\\w*|подписыва\\w*|печата\\w*|чертил\\w*|собирал\\w*|чинил\\w*|чинит|паяет|настраива\\w*|переключа\\w*|работал\\w*\\s+за|готовил\\w*')] },
  { id: 'act_inspect_object', layer: 'upper', patterns: [ruWords('чита\\w*|прочита\\w*|разверну\\w*|разворачива\\w*|открыл\\w*\\s+(?:письм|папк|дневник|книг|коробк|шкатулк)\\w*|открыва\\w*\\s+(?:письм|папк|дневник|книг|коробк|шкатулк|документ)\\w*|рассматрива\\w*|изуча\\w*|проверя\\w*|нашел|нашла|находит|обнаружи\\w*|увидел\\w*\\s+(?:записк|подпис|фото|дат)\\w*|листа\\w*')] },
  { id: 'act_speak_gesture', layer: 'upper', patterns: [ruWords('сказа\\w*|говори\\w*|спроси\\w*|спрашива\\w*|ответи\\w*|отвеча\\w*|объясн\\w*|рассказ\\w*|шепну\\w*|шепчет|крикну\\w*|кричит|спори\\w*|спорят|признал\\w*|признает\\w*|предупреди\\w*|предупрежда\\w*|попроси\\w*|обвини\\w*|обвиня\\w*|восклица\\w*|произнос\\w*')] },
];

const EMOTION_RULES = [
  { id: 'emo_shock_disbelief', intensity: 0.92, patterns: [ruWords('шок\\w*|вдруг|внезапн\\w*|неожиданн\\w*|потряс\\w*|ошелом\\w*|невероятн\\w*|замер\\w*|замира\\w*|исчез\\w*|пропал\\w*|оказалось|катастроф\\w*|вскрикну\\w*|ужас\\w*|изумлен\\w*|не\\s+может\\s+быть')] },
  { id: 'emo_angry_conflict', intensity: 0.85, patterns: [ruWords('злост\\w*|гнев\\w*|ярост\\w*|крич\\w*|крикну\\w*|ссор\\w*|спор\\w*|преда\\w*|обман\\w*|хватит|резко\\s+ответи\\w*|резко\\s+обвин\\w*|обвини\\w*|обвиня\\w*|угрож\\w*|возмут\\w*|сердит\\w*')] },
  { id: 'emo_anxious_tense', intensity: 0.78, patterns: [ruWords('тревог\\w*|тревожн\\w*|встревож\\w*|страшн\\w*|страх\\w*|боя\\w*|испуг\\w*|волнова\\w*|взволнован\\w*|напряжен\\w*|опасн\\w*|тишин\\w*|темнот\\w*|нервн\\w*|срочн\\w*|подозр\\w*|сердце\\s+забилось')] },
  { id: 'emo_sad_grief', intensity: 0.74, patterns: [ruWords('груст\\w*|печал\\w*|слез\\w*|плак\\w*|тоск\\w*|потер\\w*|проща\\w*|одинок\\w*|тяжел\\w*|устал\\w*|жаль|боль|опустил\\w*\\s+глаза|опуска\\w*\\s+глаза|ушел\\s+навсегда')] },
  { id: 'emo_warm_joy', intensity: 0.8, patterns: [ruWords('улыб\\w*|радост\\w*|счаст\\w*|сме[хя]\\w*|смеет\\w*|тепл\\w*|облегчени\\w*|облегчен\\w*|удалось|побед\\w*|спас\\w*|любов\\w*|спасибо|благодар\\w*|помирил\\w*|обнял\\w*|обнима\\w*')] },
  { id: 'emo_determined', intensity: 0.72, patterns: [ruWords('решил\\w*|решительн\\w*|тверд\\w*|несмотря|доказ\\w*|выдерж\\w*|обеща\\w*|приказ\\w*|не\\s+сдамся|нужно\\s+успеть|уверенн\\w*')] },
  { id: 'emo_curious_intrigued', intensity: 0.65, patterns: [ruWords('странн\\w*|тайн\\w*|загадк\\w*|почему|секрет\\w*|улик\\w*|интерес\\w*|любопытств\\w*|внимательн\\w*|разгад\\w*|откуда')] },
];

/**
 * Explicit out-of-library / physically unsupported actions & objects.
 * Never silently replaced with random animations!
 */
const UNSUPPORTED_PATTERNS = [
  {
    code: 'UNSUPPORTED_AERIAL_STUNT',
    category: 'action',
    concept: 'полёт / прыжок с парашютом / воздушный трюк',
    regex: ruWords('парашют\\w*|прыг\\w*\\s+с\\s+(?:крыш|самолет|дирижабл|скал)\\w*|летел\\w*\\s+по\\s+небу|взлетел\\w*\\s+в\\s+небо|космическ\\w*\\s+корабл\\w*|невесомост\\w*|дирижабл\\w*'),
    alternativeStrategy: 'offscreen_reaction_closeup',
    stagingNote: 'В библиотеке движений нет воздушных трюков/полёта. Используется честная постановка: реакция персонажа крупным планом, взгляд вверх за кадр и динамическое освещение.',
  },
  {
    code: 'UNSUPPORTED_VEHICLE_PHYSICS',
    category: 'interaction',
    concept: 'вождение автомобиля / авария / погоня на транспорте',
    regex: ruWords('сел\\w*\\s+за\\s+руль|вел\\w*\\s+машину|автомобильн\\w*\\s+авар\\w*|врезал\\w*сь\\s+в\\s+машин\\w*|погоня\\s+на\\s+машин\\w*|мотоцикл\\w*\\s+мчался|таран\\w*'),
    alternativeStrategy: 'offscreen_reaction_closeup',
    stagingNote: 'В каталоге нет физики транспортных средств и аварий. Используется альтернативная постановка: напряжённая реакция героя на улице/обочине и смена ракурса без случайной подмены.',
  },
  {
    code: 'UNSUPPORTED_ANIMAL_ACTOR',
    category: 'character',
    concept: 'животное / всадник / фантастическое существо',
    regex: ruWords('верхом\\s+на\\s+лошад\\w*|скакал\\w*\\s+на\\s+коне|дракон\\w*|волк\\w*\\s+бросил\\w*|медве[дж]\\w*\\s+напал|собак\\w*\\s+прыгнул\\w*'),
    alternativeStrategy: 'offscreen_gaze_and_cutaway',
    stagingNote: 'В каталоге Human V2 отсутствуют риги животных и фантастических существ. Показан взгляд героя в сторону угрозы/объекта за кадром с явным отчётом об ограничении.',
  },
  {
    code: 'UNSUPPORTED_COMBAT_WEAPON',
    category: 'action',
    concept: 'бой на мечах / перестрелка / взрыв',
    regex: ruWords('фехтова\\w*|сража\\w*\\s+на\\s+меч\\w*|перестрелк\\w*|выстрели\\w*\\s+из|взорвал\\w*|взрыв\\s+разнос\\w*|взрыв\\s+разнес\\w*|стрелял\\w*\\s+в'),
    alternativeStrategy: 'dramatic_silhouette_reaction',
    stagingNote: 'Боевые анимации с оружием и пиротехнические взрывы отсутствуют в коммерческой базовой библиотеке. Применена драматическая световая вспышка и реакция отшатывания (act_react_shock) с явным уведомлением.',
  },
  {
    code: 'UNSUPPORTED_UNDERWATER',
    category: 'environment',
    concept: 'подводное плавание / погружение под воду',
    regex: ruWords('под\\s+водой|нырнул\\w*\\s+на\\s+глубин\\w*|акваланг\\w*|подводн\\w*\\s+лодк\\w*|плыл\\w*\\s+в\\s+океан\\w*'),
    alternativeStrategy: 'explicit_limitation_shore',
    stagingNote: 'Подводное окружение и физика плавания отсутствуют в каталоге. Зафиксировано явное ограничение; используется наземная сцена у берега/наблюдение без ложной анимации.',
  },
  {
    code: 'UNSUPPORTED_MASS_CROWD',
    category: 'crowd',
    concept: 'массовка из десятков/сотен людей',
    regex: ruWords('толп\\w*\\s+из\\s+сотен|тысяч\\w*\\s+людей|огромн\\w*\\s+толп\\w*|арми\\w*\\s+солдат|стадион\\s+зрител\\w*'),
    alternativeStrategy: 'focused_principal_staging',
    stagingNote: 'Движок поддерживает до 4 детализированных персонажей Human V2 в кадре. Сцена перекомпонована на ключевых героев крупным/средним планом вместо симуляции толпы.',
  },
];

const APPEARANCE_HINTS = [
  { key: 'glasses', regex: ruWords('в\\s+очках|очки|поправил\\w*\\s+очки') },
  { key: 'beard', regex: ruWords('с\\s+бородой|борода\\w*|седой\\s+бород\\w*') },
  { key: 'gray_hair', regex: ruWords('сед\\w*|седин\\w*') },
  { key: 'coat', regex: ruWords('в\\s+пальто|шинел\\w*|плащ\\w*') },
  { key: 'hat', regex: ruWords('в\\s+шляп\\w*|в\\s+кепк\\w*|в\\s+фуражк\\w*|в\\s+шапк\\w*') },
  { key: 'scarf', regex: ruWords('в\\s+шарф\\w*|шарф\\w*') },
  { key: 'uniform', regex: ruWords('в\\s+форм\\w*|мундир\\w*|халат\\w*|комбинезон\\w*') },
];

export class SemanticAnalyzer {
  constructor({ plugins = [] } = {}) {
    this.plugins = [];
    for (const p of plugins) this.registerPlugin(p);
  }

  registerPlugin(plugin) {
    if (!plugin || typeof plugin.name !== 'string') {
      throw new Error('SemanticAnalyzer plugin must have a string `name`');
    }
    this.plugins.push(plugin);
    return this;
  }

  /**
   * Analyzes a Russian script into a structured narrative IR.
   * Synchronous by default; supports async plugins via `analyzeAsync`.
   */
  analyze(scriptText, options = {}) {
    let input = { scriptText: String(scriptText || '').trim(), options: { ...options } };
    for (const p of this.plugins) {
      if (typeof p.beforeAnalyze === 'function') {
        input = p.beforeAnalyze(input) || input;
      }
    }

    const result = this._analyzeCore(input.scriptText, input.options);

    for (const p of this.plugins) {
      if (typeof p.afterAnalyze === 'function') {
        const updated = p.afterAnalyze(result, input);
        if (updated) Object.assign(result, updated);
      }
    }
    return result;
  }

  async analyzeAsync(scriptText, options = {}) {
    let input = { scriptText: String(scriptText || '').trim(), options: { ...options } };
    for (const p of this.plugins) {
      if (typeof p.beforeAnalyze === 'function') {
        input = (await p.beforeAnalyze(input)) || input;
      }
    }

    const result = this._analyzeCore(input.scriptText, input.options);

    for (const p of this.plugins) {
      if (typeof p.afterAnalyze === 'function') {
        const updated = await p.afterAnalyze(result, input);
        if (updated) Object.assign(result, updated);
      }
    }
    return result;
  }

  _analyzeCore(rawScript, options) {
    const cleanScript = rawScript.replace(/\r\n/g, '\n').trim();
    if (!cleanScript) {
      throw new Error('Script text must not be empty');
    }

    const normFull = normalizeRu(cleanScript);
    const era = this._detectEra(cleanScript, normFull);
    const globalEnv = this._detectEnvironment(normFull) || this._defaultEnvForEra(era.id);
    const globalTime = this._detectTimeOfDay(normFull) || { id: 'dusk', label: 'Вечер', inferred: true };
    const globalWeather = this._detectWeather(normFull);
    const genre = this._detectGenre(normFull, era.id, cleanScript);

    const sentences = this._segmentIntoBeats(cleanScript, options);
    const characterRegistry = new Map();
    const characterOrder = [];
    const globalProps = new Map();
    const allUnsupported = [];

    const ensureCharacter = (spec) => {
      if (characterRegistry.has(spec.key)) {
        const existing = characterRegistry.get(spec.key);
        existing.mentions += 1;
        if (spec.ageGroup && existing.ageGroup === 'adult' && spec.ageGroup !== 'adult') {
          existing.ageGroup = spec.ageGroup;
        }
        if (spec.role && existing.role === 'civilian' && spec.role !== 'civilian') {
          existing.role = spec.role;
        }
        if (spec.appearance) {
          for (const a of spec.appearance) existing.appearance.add(a);
        }
        return existing;
      }
      const id = `char_${String(characterOrder.length + 1).padStart(2, '0')}`;
      const record = {
        id,
        key: spec.key,
        name: spec.name,
        gender: spec.gender || 'male',
        ageGroup: spec.ageGroup || 'adult',
        role: spec.role || 'civilian',
        appearance: new Set(spec.appearance || []),
        wardrobeStyle: this._wardrobeFor(spec.role || 'civilian', era.id, spec.appearance || []),
        mentions: 1,
        firstBeatIndex: spec.beatIndex ?? 0,
      };
      characterRegistry.set(spec.key, record);
      characterOrder.push(record);
      return record;
    };

    // First pass: extract named & role characters across full script to avoid duplicates
    const extractedGlobal = this._extractCharactersFromText(cleanScript, 0, era.id);
    for (const c of extractedGlobal) ensureCharacter(c);

    // If narrator / first-person or unnamed script, create a consistent protagonist
    if (characterOrder.length === 0) {
      const femaleVerb = /\b(я\s+\w+ла|она\s+\w+ла)\b/i.test(normFull);
      ensureCharacter({
        key: 'protagonist_narrator',
        name: femaleVerb ? 'Героиня' : 'Рассказчик',
        gender: femaleVerb ? 'female' : 'male',
        ageGroup: 'adult',
        role: era.id === 'imperial_19c' || era.id === 'soviet_mid20c' ? 'formal' : 'civilian',
        appearance: this._extractAppearance(normFull),
        beatIndex: 0,
      });
    }

    // Build beat-level semantic events
    let currentEnv = globalEnv;
    let currentTime = globalTime;
    let currentWeather = globalWeather;
    let lastMale = characterOrder.find((c) => c.gender === 'male') || characterOrder[0];
    let lastFemale = characterOrder.find((c) => c.gender === 'female') || null;
    let lastSpeaker = characterOrder[0];
    const beats = [];

    for (let i = 0; i < sentences.length; i++) {
      const rawBeat = sentences[i];
      const normBeat = normalizeRu(rawBeat);

      // Environment / time changes per beat
      const beatEnv = this._detectEnvironment(normBeat);
      const locationChanged = Boolean(beatEnv && beatEnv.id !== currentEnv.id);
      if (beatEnv) currentEnv = beatEnv;

      const beatTime = this._detectTimeOfDay(normBeat);
      const timeChanged = Boolean(beatTime && beatTime.id !== currentTime.id);
      if (beatTime) currentTime = beatTime;

      const beatWeather = this._detectWeather(normBeat);
      if (beatWeather) currentWeather = beatWeather;

      // Characters active in this beat
      const localChars = this._extractCharactersFromText(rawBeat, i, era.id).map((spec) => ensureCharacter(spec));
      const activeIds = new Set(localChars.map((c) => c.id));

      // Coreference resolution for Russian pronouns & dialogue lines
      const isDialogueLine = /^[—–-]\s*/.test(rawBeat) || /[«"].+[»"]/.test(rawBeat);
      if (activeIds.size === 0) {
        if (ruWords('они|вдвоем|вместе|оба|обе').test(normBeat) && characterOrder.length >= 2) {
          activeIds.add(characterOrder[0].id);
          activeIds.add(characterOrder[1].id);
        } else if (ruWords('она|ей|ее|нею').test(normBeat) && lastFemale) {
          activeIds.add(lastFemale.id);
        } else if (ruWords('он|ему|его|ним').test(normBeat) && lastMale) {
          activeIds.add(lastMale.id);
        } else if (isDialogueLine && characterOrder.length >= 2) {
          // Alternate speaker in dialogue!
          const other = characterOrder.find((c) => c.id !== lastSpeaker.id) || characterOrder[0];
          activeIds.add(other.id);
          activeIds.add(lastSpeaker.id);
          lastSpeaker = other;
        } else {
          activeIds.add(lastSpeaker.id);
        }
      } else {
        const first = localChars[0];
        if (first.gender === 'male') lastMale = first;
        if (first.gender === 'female') lastFemale = first;
        lastSpeaker = first;
      }

      // If dialogue line has 1 explicit char and another char exists in script, include partner as listener
      if ((isDialogueLine || ruWords('сказа\\w*|спроси\\w*|спрашива\\w*|ответи\\w*|отвеча\\w*|спори\\w*|переда\\w*|обнял\\w*|обнима\\w*|обвини\\w*').test(normBeat)) && activeIds.size === 1 && characterOrder.length >= 2) {
        const partner = characterOrder.find((c) => !activeIds.has(c.id));
        if (partner) activeIds.add(partner.id);
      }

      const activeCharacterIds = Array.from(activeIds).slice(0, 4);

      // Props
      const beatProps = this._detectProps(normBeat, era.id);
      for (const p of beatProps) {
        if (!globalProps.has(p.id)) {
          globalProps.set(p.id, {
            id: p.id,
            matchedKeyword: p.keyword,
            firstBeatIndex: i,
            ownerCharacterId: activeCharacterIds[0] || null,
          });
        }
      }

      // Actions, Emotions, Gaze, Interactions
      const actions = this._detectActions(normBeat, isDialogueLine, beatProps);
      const emotion = this._detectEmotion(normBeat, i, sentences.length);
      const interaction = this._detectInteraction(normBeat, activeCharacterIds, actions, beatProps, currentEnv.id, isDialogueLine);
      const gaze = this._detectGaze(normBeat, activeCharacterIds, beatProps, interaction, emotion);

      // Unsupported / out-of-library check
      const unsupported = this._detectUnsupported(rawBeat, normBeat, i);
      for (const u of unsupported) allUnsupported.push(u);

      // Event dependencies
      const dependsOn = i > 0 ? [`beat_${String(i).padStart(2, '0')}`] : [];
      const transitionReason = i === 0
        ? 'opening_hook'
        : locationChanged
          ? 'location_change'
          : timeChanged
            ? 'time_skip'
            : isDialogueLine
              ? 'dialogue_turn'
              : emotion.id === 'emo_shock_disbelief' || emotion.id === 'emo_angry_conflict'
                ? 'dramatic_turn'
                : 'causal_sequence';

      let beat = {
        id: `beat_${String(i + 1).padStart(2, '0')}`,
        index: i,
        text: rawBeat,
        wordCount: (rawBeat.match(/[А-Яа-яЁёA-Za-z0-9-]+/g) || []).length,
        isDialogue: isDialogueLine,
        speakerId: activeCharacterIds[0] || null,
        characterIds: activeCharacterIds,
        environmentId: currentEnv.id,
        locationChanged,
        timeOfDay: currentTime.id,
        timeOfDayLabel: currentTime.label,
        timeChanged,
        weather: currentWeather || 'clear',
        propIds: beatProps.map((p) => p.id),
        baseActionId: actions.baseActionId,
        upperActionId: actions.upperActionId,
        emotionId: emotion.id,
        emotionIntensity: emotion.intensity,
        interactionId: interaction,
        gazeTarget: gaze,
        dependsOn,
        transitionReason,
        unsupportedRequests: unsupported,
      };

      for (const p of this.plugins) {
        if (typeof p.enrichBeat === 'function') {
          beat = p.enrichBeat(beat, { era, characters: characterOrder }) || beat;
        }
      }
      beats.push(beat);
    }

    const characters = characterOrder.map((c) => ({
      id: c.id,
      name: c.name,
      gender: c.gender,
      ageGroup: c.ageGroup,
      role: c.role,
      appearance: Array.from(c.appearance),
      wardrobeStyle: c.wardrobeStyle,
      mentions: c.mentions,
      firstBeatIndex: c.firstBeatIndex,
    }));

    return {
      analyzerVersion: '1.0.0',
      pluginsUsed: this.plugins.map((p) => p.name),
      language: 'ru',
      rawScript: cleanScript,
      wordCount: (cleanScript.match(/[А-Яа-яЁёA-Za-z0-9-]+/g) || []).length,
      genre,
      era,
      defaultEnvironmentId: globalEnv.id,
      defaultTimeOfDay: globalTime.id,
      weather: globalWeather || 'clear',
      characters,
      props: Array.from(globalProps.values()),
      beats,
      unsupportedRequests: allUnsupported,
    };
  }

  _segmentIntoBeats(text, options) {
    // Split on newlines first (preserves dialogue lines), then split long paragraphs into sentences
    const rawLines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const rawSentences = [];
    for (const line of rawLines) {
      if (/^[—–-]\s*/.test(line)) {
        rawSentences.push(line);
      } else {
        const parts = line.split(/(?<=[.!?…])\s+(?=[А-ЯЁA-Z«"—–-])/u).map((s) => s.trim()).filter(Boolean);
        rawSentences.push(...parts);
      }
    }

    // Group overly short fragments (< 5 words) unless they are dialogue turns, and cap beat count cleanly
    const maxBeats = Number(options.maxScenes) || 14;
    const minBeats = Number(options.minScenes) || 3;
    const beats = [];
    for (const s of rawSentences) {
      const words = (s.match(/[А-Яа-яЁёA-Za-z0-9-]+/g) || []).length;
      const isDialogue = /^[—–-]\s*/.test(s);
      if (beats.length > 0 && words < 4 && !isDialogue && !/^[—–-]\s*/.test(beats[beats.length - 1])) {
        beats[beats.length - 1] = `${beats[beats.length - 1]} ${s}`;
      } else {
        beats.push(s);
      }
    }

    // Merge a very short opening date/setting header (<= 4 words, e.g. "Ноябрь 1943 года.") into beat #2
    if (beats.length >= 2) {
      const firstWords = (beats[0].match(/[А-Яа-яЁёA-Za-z0-9-]+/g) || []).length;
      if (firstWords <= 4 && !/^[—–-]\s*/.test(beats[0]) && !/^[—–-]\s*/.test(beats[1])) {
        beats.splice(0, 2, `${beats[0]} ${beats[1]}`);
      }
    }

    // If single very long sentence, split on semicolons or commas into readable beats
    if (beats.length === 1 && beats[0].split(/\s+/).length > 26) {
      const clauses = beats[0].split(/(?<=[;,—])\s+/).filter(Boolean);
      if (clauses.length >= 2) {
        beats.length = 0;
        let acc = '';
        for (const c of clauses) {
          acc = acc ? `${acc} ${c}` : c;
          if (acc.split(/\s+/).length >= 9) {
            beats.push(acc.trim());
            acc = '';
          }
        }
        if (acc.trim()) beats.push(acc.trim());
      }
    }

    // Merge excess beats if > maxBeats
    while (beats.length > maxBeats) {
      let shortestIdx = 0;
      let shortestLen = Infinity;
      for (let i = 0; i < beats.length - 1; i++) {
        const combined = beats[i].length + beats[i + 1].length;
        if (combined < shortestLen) {
          shortestLen = combined;
          shortestIdx = i;
        }
      }
      beats.splice(shortestIdx, 2, `${beats[shortestIdx]} ${beats[shortestIdx + 1]}`);
    }

    // Ensure at least minBeats if script has enough words (e.g. for 30-60s pacing)
    if (beats.length < minBeats && beats.length === 1 && beats[0].split(/\s+/).length >= 14) {
      const words = beats[0].split(/\s+/);
      const chunk = Math.ceil(words.length / minBeats);
      const split = [];
      for (let i = 0; i < words.length; i += chunk) {
        split.push(words.slice(i, i + chunk).join(' '));
      }
      return split;
    }

    return beats;
  }

  _detectEra(raw, norm) {
    // Check explicit 4-digit years first
    const yearMatch = raw.match(/\b(1[0-9]{3}|20[0-9]{2}|21[0-9]{2})\b/);
    if (yearMatch) {
      const year = Number(yearMatch[1]);
      for (const rule of ERA_RULES) {
        if (year >= rule.yearRange[0] && year <= rule.yearRange[1]) {
          return { id: rule.era, label: rule.label, detectedYear: year, confidence: 0.96 };
        }
      }
    }
    let bestRule = null;
    let bestHits = 0;
    for (const rule of ERA_RULES) {
      let hits = 0;
      for (const p of rule.patterns) {
        const m = norm.match(new RegExp(p.source, 'gi'));
        if (m) hits += m.length;
      }
      if (hits > bestHits) {
        bestHits = hits;
        bestRule = rule;
      }
    }
    if (bestRule) {
      return { id: bestRule.era, label: bestRule.label, detectedYear: null, confidence: Math.min(0.95, 0.8 + bestHits * 0.05) };
    }
    return { id: 'contemporary', label: 'Современность (2005–2034)', detectedYear: null, confidence: 0.65 };
  }

  _detectEnvironment(norm) {
    let best = null;
    let bestScore = 0;
    for (const rule of ENVIRONMENT_RULES) {
      let hits = 0;
      for (const p of rule.patterns) {
        const m = norm.match(new RegExp(p.source, 'gi'));
        if (m) hits += m.length;
      }
      if (hits > 0) {
        const total = hits * rule.score;
        if (total > bestScore) {
          bestScore = total;
          best = { id: rule.id, score: total };
        }
      }
    }
    return best;
  }

  _defaultEnvForEra(eraId) {
    if (eraId === 'ancient' || eraId === 'imperial_19c') return { id: 'env_historic_hall', score: 1 };
    if (eraId === 'early_20c' || eraId === 'soviet_mid20c') return { id: 'env_historic_street', score: 1 };
    return { id: 'env_domestic_living', score: 1 };
  }

  _detectTimeOfDay(norm) {
    for (const rule of TIME_OF_DAY_RULES) {
      if (rule.patterns.some((p) => p.test(norm))) {
        return { id: rule.id, label: rule.label, inferred: false };
      }
    }
    return null;
  }

  _detectWeather(norm) {
    for (const rule of WEATHER_RULES) {
      if (rule.patterns.some((p) => p.test(norm))) return rule.id;
    }
    return null;
  }

  _detectGenre(norm, eraId, raw) {
    const dialogueCount = (raw.match(/(^|\n)\s*[—–-]\s+/g) || []).length;
    if (dialogueCount >= 2 || (ruWords('сказал\\w*|ответил\\w*|спросил\\w*|диалог\\w*').test(norm) && dialogueCount >= 1)) {
      return 'dialogue';
    }
    if (['ancient', 'imperial_19c', 'early_20c', 'soviet_mid20c'].includes(eraId)) {
      return 'historical';
    }
    if (ruWords('пожар\\w*|исчез\\w*|тайн\\w*|катастроф\\w*|предательств\\w*|шок\\w*|опасн\\w*|авар\\w*|пропал\\w*|кричал\\w*|спасти|выжить|тревог\\w*').test(norm)) {
      return 'dramatic';
    }
    return 'everyday';
  }

  _extractAppearance(norm) {
    const found = [];
    for (const hint of APPEARANCE_HINTS) {
      if (hint.regex.test(norm)) found.push(hint.key);
    }
    return found;
  }

  _wardrobeFor(role, eraId, appearance) {
    if (appearance.includes('uniform')) return 'uniform';
    if (role === 'medical') return 'medical_coat';
    if (role === 'worker') return eraId === 'soviet_mid20c' || eraId === 'early_20c' ? 'period_worker' : 'worker_uniform';
    if (eraId === 'ancient') return 'ancient_cloak';
    if (eraId === 'imperial_19c') return 'imperial_19c_formal';
    if (eraId === 'early_20c' || eraId === 'soviet_mid20c') return 'mid20c_coat';
    if (role === 'formal') return 'modern_formal';
    if (role === 'elder') return 'elder_cardigan';
    if (role === 'child') return 'child_casual';
    return appearance.includes('coat') ? 'street_coat' : 'modern_casual';
  }

  _extractCharactersFromText(text, beatIndex, eraId) {
    const found = [];
    const seenKeys = new Set();
    const norm = normalizeRu(text);
    const appearance = this._extractAppearance(norm);

    // 1. Named Russian characters (exact & inflected stems)
    const tokens = text.match(/[А-ЯЁа-яё-]+/g) || [];
    for (const token of tokens) {
      const low = normalizeRu(token);
      if (low.length < 3) continue;

      if (MALE_NAMES.has(low)) {
        const canonical = token[0].toUpperCase() + token.slice(1).toLowerCase();
        const key = `name_${low}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          found.push({ key, name: canonical, gender: 'male', ageGroup: this._inferAgeNear(norm, low), role: this._inferRoleNear(norm, low, eraId), appearance, beatIndex });
        }
        continue;
      }
      if (FEMALE_NAMES.has(low)) {
        const canonical = token[0].toUpperCase() + token.slice(1).toLowerCase();
        const key = `name_${low}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          found.push({ key, name: canonical, gender: 'female', ageGroup: this._inferAgeNear(norm, low), role: this._inferRoleNear(norm, low, eraId), appearance, beatIndex });
        }
        continue;
      }

      // Capitalized inflected names (e.g. "Анне", "Ивана", "Сергеем")
      if (/^[А-ЯЁ]/.test(token)) {
        let matched = false;
        for (const [stem, canonical] of NAME_STEMS_FEMALE) {
          if (low.startsWith(stem) && low.length <= stem.length + 3) {
            const key = `name_${normalizeRu(canonical)}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              found.push({ key, name: canonical, gender: 'female', ageGroup: this._inferAgeNear(norm, low), role: this._inferRoleNear(norm, low, eraId), appearance, beatIndex });
            }
            matched = true;
            break;
          }
        }
        if (matched) continue;
        for (const [stem, canonical] of NAME_STEMS_MALE) {
          if (low.startsWith(stem) && low.length <= stem.length + 3) {
            const key = `name_${normalizeRu(canonical)}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              found.push({ key, name: canonical, gender: 'male', ageGroup: this._inferAgeNear(norm, low), role: this._inferRoleNear(norm, low, eraId), appearance, beatIndex });
            }
            break;
          }
        }
      }
    }

    // 2. Role-based characters: skip titles directly attached to a named character or off-stage references
    for (const rp of ROLE_PATTERNS) {
      rp.regex.lastIndex = 0;
      const match = rp.regex.exec(norm);
      rp.regex.lastIndex = 0;
      if (!match) continue;

      const idx = match.index;
      const before = norm.slice(Math.max(0, idx - 22), idx);
      const after = norm.slice(idx + match[0].length, idx + match[0].length + 24);

      // Skip off-stage possessive/prepositional mentions like "от мамы", "о моем отце", "вашего деда", "моего дедушки"
      if (/(?:от|про|о|об|моего|моей|вашего|вашей|его|ее|своего|своей)\s+$/.test(before)) {
        continue;
      }

      // Skip if this role noun is immediately modifying a named character (e.g. "инженер Алексей", "княгиня Ольга")
      const adjacentName = found.some((c) => {
        const nLow = normalizeRu(c.name);
        return after.trim().startsWith(nLow.slice(0, Math.min(4, nLow.length)))
          || before.trim().endsWith(nLow.slice(0, Math.min(4, nLow.length)));
      });
      if (adjacentName) continue;

      // Also skip generic role if a named character of the same role & gender is already extracted in this clause
      const alreadySameRole = found.some((c) => c.gender === rp.gender && (c.role === rp.role || rp.key === 'role_man' || rp.key === 'role_woman'));
      if (alreadySameRole) continue;

      if (!seenKeys.has(rp.key)) {
        seenKeys.add(rp.key);
        found.push({
          key: rp.key,
          name: rp.label,
          gender: rp.gender,
          ageGroup: rp.ageGroup,
          role: rp.role,
          appearance,
          beatIndex,
        });
      }
    }

    return found;
  }

  _inferAgeNear(norm, nameLow) {
    const pos = nameLow ? norm.indexOf(nameLow.slice(0, Math.min(4, nameLow.length))) : -1;
    const win = pos >= 0 ? norm.slice(Math.max(0, pos - 42), Math.min(norm.length, pos + 42)) : norm;
    if (ruWords('пожил\\w*|старик\\w*|старушк\\w*|дедушк\\w*|бабушк\\w*|седой\\s+бород\\w*|7\\d\\s*лет|8\\d\\s*лет').test(win)) return 'elder';
    if (ruWords('мальчик\\w*|девочк\\w*|ребен\\w*|школьник\\w*|сын\\w*|дочк\\w*|внук\\w*|[5-9]\\s*лет|1[0-2]\\s*лет').test(win)) return 'child';
    if (ruWords('подрост\\w*|студент\\w*|молод\\w*|девушк\\w*|парен\\w*|1[5-9]\\s*лет|2[0-4]\\s*лет').test(win)) return 'young_adult';
    if (ruWords('профессор\\w*|начальник\\w*|полковник\\w*|5\\d\\s*лет').test(win)) return 'middle_aged';
    return 'adult';
  }

  _inferRoleNear(norm, nameLow, eraId) {
    const pos = nameLow ? norm.indexOf(nameLow.slice(0, Math.min(4, nameLow.length))) : -1;
    const win = pos >= 0 ? norm.slice(Math.max(0, pos - 42), Math.min(norm.length, pos + 42)) : norm;
    if (ruWords('врач\\w*|доктор\\w*|хирург\\w*|медсестр\\w*').test(win)) return 'medical';
    if (ruWords('следовател\\w*|детектив\\w*|профессор\\w*|директор\\w*|архивариус\\w*|историк\\w*|чиновник\\w*|журналист\\w*|учител\\w*').test(win)) return 'formal';
    if (ruWords('машинист\\w*|механик\\w*|инженер\\w*|офицер\\w*|рабоч\\w*|смотрител\\w*|курьер\\w*').test(win)) return 'worker';
    if (eraId === 'imperial_19c' || eraId === 'ancient') return 'formal';
    return 'civilian';
  }

  _detectProps(norm, eraId) {
    const props = [];
    for (const rule of PROP_RULES) {
      for (const p of rule.patterns) {
        const m = norm.match(p);
        if (m) {
          let id = rule.id;
          // Era-appropriate phone selection right at semantic level
          if (id === 'prop_smartphone' && ['early_20c', 'soviet_mid20c'].includes(eraId)) {
            id = 'prop_vintage_phone';
          }
          if (!props.some((x) => x.id === id)) {
            props.push({ id, keyword: m[0] });
          }
          break;
        }
      }
    }
    return props;
  }

  _detectActions(norm, isDialogueLine, beatProps) {
    let baseActionId = 'act_idle_stand';
    let upperActionId = null;

    for (const rule of ACTION_RULES) {
      if (rule.patterns.some((p) => p.test(norm))) {
        if (rule.layer === 'base' && baseActionId === 'act_idle_stand') {
          baseActionId = rule.id;
        } else if (rule.layer === 'full') {
          baseActionId = rule.id;
        } else if (rule.layer === 'upper' && !upperActionId) {
          upperActionId = rule.id;
        }
      }
    }

    if (!upperActionId) {
      if (isDialogueLine) upperActionId = 'act_speak_gesture';
      else if (beatProps.some((p) => p.id === 'prop_letter_document' || p.id === 'prop_book_ledger')) upperActionId = 'act_inspect_object';
      else if (beatProps.some((p) => p.id === 'prop_cup_mug')) upperActionId = 'act_drink_cup';
      else if (beatProps.some((p) => p.id === 'prop_smartphone' || p.id === 'prop_vintage_phone')) upperActionId = 'act_phone_call';
    }

    return { baseActionId, upperActionId };
  }

  _detectEmotion(norm, beatIndex, totalBeats) {
    for (const rule of EMOTION_RULES) {
      if (rule.patterns.some((p) => p.test(norm))) {
        return { id: rule.id, intensity: rule.intensity };
      }
    }
    if (beatIndex === 0 && totalBeats >= 3) {
      return { id: 'emo_curious_intrigued', intensity: 0.55 };
    }
    return { id: 'emo_calm_focused', intensity: 0.45 };
  }

  _detectInteraction(norm, activeIds, actions, beatProps, envId, isDialogueLine) {
    if (activeIds.length >= 2) {
      if (actions.upperActionId === 'act_give_receive') return 'int_prop_handover';
      if (actions.baseActionId === 'act_comfort_embrace') return 'int_comfort_reunion';
      if (ruWords('ссор\\w*|спор\\w*|крич\\w*|обвини\\w*|обвиня\\w*|угрож\\w*|преда\\w*').test(norm)) return 'int_dramatic_confrontation';
      if (actions.baseActionId === 'act_walk_steady') return 'int_walk_and_talk';
      if (actions.baseActionId === 'act_sit_chair' || envId === 'env_cafe_interior' || envId === 'env_domestic_kitchen') {
        return 'int_dialogue_across_table';
      }
      if (isDialogueLine || actions.upperActionId === 'act_speak_gesture') return 'int_dialogue_face_to_face';
      return 'int_dialogue_face_to_face';
    }
    if (actions.upperActionId === 'act_phone_call') return 'int_phone_crisis';
    if (actions.upperActionId === 'act_inspect_object' && beatProps.length > 0) return 'int_solo_inspect_discovery';
    return null;
  }

  _detectGaze(norm, activeIds, beatProps, interaction, emotion) {
    if (ruWords('в\\s+камеру|на\\s+зрителя|прямо\\s+перед\\s+собой').test(norm)) return 'camera';
    if (ruWords('вверх|на\\s+небо|в\\s+потолок').test(norm)) return 'offscreen_up';
    if (ruWords('вниз|в\\s+пол|опустил\\w*\\s+глаза|опуска\\w*\\s+глаза|под\\s+ноги').test(norm) || emotion.id === 'emo_sad_grief') return 'down';
    if (ruWords('в\\s+окно|вдаль|за\\s+дверь|в\\s+темноту|обернул\\w*|оборачива\\w*|оглянул\\w*|оглядыва\\w*').test(norm)) return 'offscreen';
    if (interaction === 'int_prop_handover' || interaction === 'int_solo_inspect_discovery' || interaction === 'int_phone_crisis') {
      return beatProps[0]?.id ? `prop:${beatProps[0].id}` : 'prop';
    }
    if (activeIds.length >= 2) return `character:${activeIds[1]}`;
    return 'offscreen_forward';
  }

  _detectUnsupported(rawBeat, normBeat, beatIndex) {
    const issues = [];
    for (const rule of UNSUPPORTED_PATTERNS) {
      const m = normBeat.match(rule.regex);
      if (m) {
        issues.push({
          beatIndex,
          code: rule.code,
          category: rule.category,
          requestedConcept: rule.concept,
          matchedPhrase: m[0],
          excerpt: rawBeat.slice(0, 120),
          alternativeStrategy: rule.alternativeStrategy,
          stagingNote: rule.stagingNote,
        });
      }
    }
    return issues;
  }
}
