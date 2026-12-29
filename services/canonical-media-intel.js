import { normalizeCanonicalMediaType } from './quality-intel.js';

/**
 * STORM MULTIMEDIA - Модуль канонических метаданных (Intelligence Layer)
 * Обеспечивает 100% точность типов медиа, годов премьер и жанров
 */

// База канонических годов релиза (фильмы, сериалы, аниме)
export const KNOWN_RELEASE_YEARS = {
  // Аниме и новинки 2026
  'история о перекуре за супермаркетом': '2026',
  'super no ura de yani suu futari': '2026',
  'человек паук новый день': '2026',
  'человек-паук: новый день': '2026',
  'spider man brand new day': '2026',
  'spider-man: brand new day': '2026',
  'чужая мама': '2026',
  'other mommy': '2026',
  'кэрри 2026': '2026',
  'carrie 2026': '2026',
  'проект конец света': '2026',
  'закулисье реальности': '2026',
  'хитрый койот': '2026',
  'миньоны и монстры': '2026',
  'бэтмен падение рыцаря': '2026',
  'аватар аанг последний маг воздуха': '2026',
  'легенда об аанге': '2026',
  'прыгуны': '2026',
  'робоцып спецвыпуск adult swim': '2026',
  'goat мечтай по крупному': '2026',
  'история игрушек 5': '2026',
  'одиссея': '2026',
  'мандалорец и грогу': '2026',
  'мстители судный день': '2026',
  'бэтмен часть 2': '2026',
  'бэтмен 2': '2026',
  'тайный дневник верити': '2026',
  'verity': '2026',

  // Новинки 2025
  'аватар 3 пламя и пепел': '2025',
  'аватар 3: пламя и пепел': '2025',
  'аватар пламя и пепел': '2025',
  'аватар: пламя и пепел': '2025',
  'аватар 3': '2025',
  'хищник планета смерти': '2025',
  'хищник: планета смерти': '2025',
  'планета смерти': '2025',
  'дандадан 2': '2025',
  'dandadan 2': '2025',
  'dandadan season 2': '2025',
  'стюарт блум не смог спасти вселенную': '2025',
  'обитель зла мутация': '2025',
  'обитель зла: мутация': '2025',
  'обитель зла': '2026',
  'resident evil': '2026',
  'обитель зла 2026': '2026',
  'resident evil 2026': '2026',
  'обитель зла 2002': '2002',
  'обитель зла 2 апокалипсис': '2004',
  'обитель зла: апокалипсис': '2004',
  'обитель зла 3 вымирание': '2007',
  'обитель зла: вымирание': '2007',
  'обитель зла 4 жизнь после смерти': '2010',
  'обитель зла: жизнь после смерти': '2010',
  'обитель зла 5 возмездие': '2012',
  'обитель зла: возмездие': '2012',
  'обитель зла последняя глава': '2016',
  'обитель зла: последняя глава': '2016',
  'обитель зла 6 последняя глава': '2016',
  'обитель зла 6: последняя глава': '2016',
  'resident evil the final chapter': '2016',
  'обитель зла раккун сити': '2021',
  'обитель зла: раккун сити': '2021',
  'обитель зла бесконечная тьма': '2021',
  'обитель зла: бесконечная тьма': '2021',
  'обитель зла остров смерти': '2023',
  'обитель зла: остров смерти': '2023',
  'человек бензопила фильм история резе': '2025',
  'человек-бензопила. фильм: история резе': '2025',
  'человек бензопила история резе': '2025',
  'история резе': '2025',
  'зверополис 2': '2025',
  'мэйдэй': '2025',
  'mayday': '2025',
  'супермен': '2025',
  'микки 17': '2025',
  '28 лет спустя': '2025',
  'балерина': '2025',
  'иллюзия обмана 3': '2025',
  'франкенштейн': '2025',
  'дракула': '2025',
  'обезьяна': '2025',

  // Новинки 2024
  'темная материя': '2024',
  'тёмная материя': '2024',
  'dark matter': '2024',
  'падение империи': '2024',
  'civil war': '2024',
  'дюна часть вторая': '2024',
  'дюна: часть вторая': '2024',
  'dune part two': '2024',
  'dune: part two': '2024',
  'дэдпул и росомаха': '2024',
  'deadpool & wolverine': '2024',
  'гладиатор 2': '2024',
  'дикий робот': '2024',
  'головоломка 2': '2024',
  'кунг фу панда 4': '2024',
  'кунг-фу панда 4': '2024',
  'субстанция': '2024',
  'the substance': '2024',
  'ужасающий 3': '2024',
  'джокер безумие на двоих': '2024',
  'джокер: безумие на двоих': '2024',
  'тихое место день первый': '2024',
  'тихое место: день первый': '2024',
  'чужой ромул': '2024',
  'чужой: ромул': '2024',
  'alien romulus': '2024',
  'соник 3 в кино': '2024',
  'муфаса король лев': '2024',
  'муфаса: король лев': '2024',
  'носферату': '2024',
  'веном последний танец': '2024',
  'веном: последний танец': '2024',
  'битлджус битлджус': '2024',
  'фуриоса': '2024',
  'furiosa': '2024',
  'фуриоса хроники безумного макса': '2024',
  'фуриоса: хроники безумного макса': '2024',
  'гадкий я 4': '2024',
  'мастер и маргарита': '2024',
  'майор гром игра': '2024',
  'майор гром: игра': '2024',
  'сто лет тому вперед': '2024',
  'сто лет тому вперёд': '2024',
  'холоп 2': '2024',

  // 2023
  'я не киллер': '2023',
  'hit man': '2023',
  'пассажир': '2023',
  'the passenger': '2023',
  'мистер робот': '2015',
  'mr. robot': '2015',
  'ходячие мертвецы': '2010',
  'the walking dead': '2010',
  'остаться в живых': '2004',
  'lost': '2004',
  'спартак: кровь и песок': '2010',
  'спартак': '2010',
  'spartacus': '2010',
  'персонажи в клетке': '2024',
  'кафе из другого мира': '2017',
  'isekai shokudou': '2017',
  'дандадан': '2024',
  'дан да дан': '2024',
  'джек ричер': '2022',
  'ричер': '2022',
  'reacher': '2022',
  'укрытие': '2023',
  'бункер': '2023',
  'silo': '2023',
  'укрытие (2 сезон)': '2024',
  'разделение': '2022',
  'severance': '2022',
  'игра престолов': '2011',
  'дом дракона': '2022',
  'пацаны': '2019',
  'поколение «ви»': '2023',
  'очень странные дела': '2016',
  'властелин колец: кольца власти': '2022',
  'кольца власти': '2022',
  'сёгун': '2024',
  'сегун': '2024',
  'shogun': '2024',
  'shōgun': '2024',
  'фоллаут': '2024',
  'fallout': '2024',
  'пингвин': '2024',
  'the penguin': '2024',
  'джентльмены': '2024',
  'the gentlemen': '2024',
  'одни из нас': '2023',
  'the last of us': '2023',
  'мандалорец': '2019',
  'андор': '2022',
  'локи': '2021',
  'ведьмак': '2019',
  'чернобыль': '2019',
  'во все тяжкие': '2008',
  'лучше звоните солу': '2015',
  'медведь': '2022',
  'the bear': '2022',
  'неуязвимый': '2021',
  'invincible': '2021',
  'медленные лошади': '2022',
  'slow horses': '2022',
  'извне': '2022',
  'from': '2022',
  'настоящий детектив': '2014',
  'true detective': '2014',
  'фарго': '2014',
  'fargo': '2014',
  'наследники': '2018',
  'succession': '2018',
  'шерлок': '2010',
  'доктор хаус': '2004',
  'острые козырьки': '2013',
  'монстры': '2022',
  'монстр: история джеффри дамера': '2022',
  'монстр история джеффри дамера': '2022',
  'менталист': '2008',
  'the mentalist': '2008',
  'дневники вампира': '2009',
  'the vampire diaries': '2009',
  'одиссея': '2026',

  // Аниме-сериалы
  'аркейн': '2021',
  'аркейн (2 сезон)': '2024',
  'поднятие уровня в одиночку': '2024',
  'поднятие уровня в одиночку (2 сезон)': '2025',
  'поднятие уровня в одиночку 2': '2025',
  'соло левелинг': '2024',
  'клинок, рассекающий демонов': '2019',
  'клинок, рассекающий демонов: бесконечный поезд': '2020',
  'истребитель демонов: бесконечный замок': '2025',
  'магическая битва': '2020',
  'магическая битва 0': '2021',
  'человек-бензопила': '2022',
  'человек-бензопила. фильм: история резе': '2025',
  'кайдзю номер 8': '2024',
  'кайдзю номер 8 (2 сезон)': '2025',
  'семья шпиона': '2022',
  'провожающая в последний путь фрирен': '2023',
  'фрирен, провожающая в последний путь': '2023',
  'фрирен': '2023',
  'атака титанов': '2013',
  'ван-пис': '1999',
  'блич': '2004',
  'блич: тысячелетняя кровавая война': '2022',
  'киберпанк: бегущие по краю': '2022',
  'киберпанк бегущие по краю': '2022',
  'cyberpunk: edgerunners': '2022',
  'cyberpunk edgerunners': '2022',
  'звёздные войны: видения': '2021',
  'звездные войны: видения': '2021',
  'звёздные войны видения': '2021',
  'звездные войны видения': '2021',
  'звёздные войны: видение': '2021',
  'звездные войны: видение': '2021',
  'star wars: visions': '2021',
  'star wars visions': '2021',

  // Киношедевры и франшизы
  'изгой-один: звёздные войны. истории': '2016',
  'изгой-один': '2016',
  'rogue one': '2016',
  'интерстеллар': '2014',
  'interstellar': '2014',
  'начало': '2010',
  'inception': '2010',
  'тёмный рыцарь': '2008',
  'темный рыцарь': '2008',
  'тёмный рыцарь: возрождение легенды': '2012',
  'бэтмен: начало': '2005',
  'престиж': '2006',
  'дюнкерк': '2017',
  'довод': '2020',
  'оппенгеймер': '2023',
  'дюна': '2021',
  'дюна: часть вторая': '2024',
  'дэдпул и росомаха': '2024',
  'гладиатор 2': '2024',
  'гладиатор': '2000',
  'дикий робот': '2024',
  'головоломка 2': '2024',
  'головоломка': '2015',
  'моана 2': '2024',
  'моана': '2016',
  'кунг-фу панда 4': '2024',
  'гадкий я 4': '2024',
  'чужой: ромул': '2024',
  'чужой': '1979',
  'чужие': '1986',
  'чужой 3': '1992',
  'чужой: воскрешение': '1997',
  'прометей': '2012',
  'чужой: завет': '2017',
  'матрица': '1999',
  'матрица: перезагрузка': '2003',
  'матрица: революция': '2003',
  'матрица: воскрешение': '2021',
  'терминатор': '1984',
  'терминатор 2: судный день': '1991',
  'терминатор 3: восстание машин': '2003',
  'терминатор: да придёт спаситель': '2009',
  'терминатор: генезис': '2015',
  'терминатор: тёмные судьбы': '2019',
  'властелин колец: братство кольца': '2001',
  'властелин колец: две крепости': '2002',
  'властелин колец: возвращение короля': '2003',
  'властелин колец: война рохирримов': '2024',
  'война рохирримов': '2024',
  'хоббит: нежданное путешествие': '2012',
  'хоббит: пустошь смауга': '2013',
  'хоббит: битва пяти воинств': '2014',
  'гарри поттер и философский камень': '2001',
  'гарри поттер и тайная комната': '2002',
  'гарри поттер и узник азкабана': '2004',
  'гарри поттер и кубок огня': '2005',
  'гарри поттер и орден феникса': '2007',
  'гарри поттер и принц-полукровка': '2009',
  'гарри поттер и дары смерти: часть 1': '2010',
  'гарри поттер и дары смерти: часть 2': '2011',
  'гарри поттер': '2001',
  'пираты карибского моря: проклятие чёрной жемчужины': '2003',
  'пираты карибского моря: сундук мертвеца': '2006',
  'пираты карибского моря: на краю света': '2007',
  'пираты карибского моря: на странных берегах': '2011',
  'аватар 2 путь воды': '2022',
  'аватар 2: путь воды': '2022',
  'аватар 2': '2022',
  'аватар путь воды': '2022',
  'аватар: путь воды': '2022',
  'avatar the way of water': '2022',
  'avatar 2': '2022',
  'аватар': '2009',
  'бойцовский клуб': '1999',
  'криминальное чтиво': '1994',
  'побег из шоушенка': '1994',
  'зеленая миля': '1999',
  'зелёная миля': '1999',
  'леон': '1994',
  'пятый элемент': '1997',
  'бегущий по лезвию 2049': '2017',
  'бегущий по лезвию': '1982',
  '1917': '2019',
  '2012': '2009',
  '1984': '1984',
  'космическая одиссея 2001 года': '1968'
};

// Реестр известных сериалов (гарантирует тип 'series')
export const KNOWN_SERIES = [
  'мистер робот', 'mr. robot', 'mr robot',
  'ходячие мертвецы', 'the walking dead',
  'остаться в живых', 'lost',
  'спартак', 'спартак: кровь и песок', 'spartacus',
  'новичок', 'the rookie',
  'извне', 'from',
  'декстер', 'dexter', 'декстер: первородный грех', 'dexter: original sin', 'декстер: новая кровь', 'dexter: new blood',
  'медленные лошади', 'slow horses',
  'йеллоустоун', 'yellowstone',
  'мэр кингстауна', 'mayor of kingstown',
  'кобра кай', 'cobra kai',
  'сопрано', 'клан сопрано', 'the sopranos',
  'прослушка', 'the wire',
  'игра в кальмара', 'squid game',
  'секретные материалы', 'the x-files',
  'джек ричер', 'ричер', 'reacher',
  'стюарт блум не смог спасти вселенную',
  'укрытие', 'бункер', 'silo',
  'разделение', 'severance',
  'игра престолов', 'дом дракона', 'house of the dragon',
  'пацаны', 'the boys', 'поколение «ви»', 'поколение ви', 'gen v',
  'очень странные дела', 'stranger things', 'кольца власти',
  'сёгун', 'сегун', 'shogun', 'shōgun',
  'фоллаут', 'fallout',
  'пингвин', 'the penguin',
  'джентльмены', 'the gentlemen',
  'одни из нас', 'the last of us',
  'мандалорец', 'андор', 'локи',
  'ведьмак', 'the witcher', 'чернобыль', 'во все тяжкие', 'breaking bad', 'лучше звоните солу', 'better call saul',
  'медведь', 'the bear', 'шерлок', 'доктор хаус', 'острые козырьки', 'peaky blinders',
  'настоящий детектив', 'true detective', 'фарго', 'fargo', 'мир дикого запада', 'тьма', 'dark',
  'чёрное зеркало', 'черное зеркало', 'black mirror', 'сверхъестественное', 'supernatural', 'викинги', 'vikings',
  'слово пацана', 'вампиры средней полосы', 'триггер', 'метод', 'мажор',
  'кухня', 'интерны', 'эпидемия', 'фишер', 'корона', 'the crown', 'уэнсдэй', 'уэнсдей', 'wednesday', 'миротворец',
  'бумажный дом', 'money heist', 'озарк', 'ozark', 'академия амбрелла', 'the umbrella academy',
  'ганнибал', 'hannibal', 'гримм', 'grimm', 'бесстыжие', 'shameless', 'ривердейл', 'riverdale', 'эйфория', 'euphoria',
  'люцифер', 'lucifer', 'теория большого взрыва', 'the big bang theory', 'детство шелдона', 'young sheldon',
  'друзья', 'friends', 'офис', 'the office', 'клиника', 'scrubs', 'универ', 'реальные пацаны', 'след', 'глухарь', 'невский',
  'король талсы', 'tulsa king', 'основание', 'foundation',
  'целую, китти', 'целую китти', 'xo, kitty', 'xo kitty',
  'голяк', 'brassic',
  'рыцарь семи королевств', 'a knight of the seven kingdoms',
  'сорвиголова: рождённый заново', 'сорвиголова: рожденный заново', 'daredevil: born again',
  'гангстерленд', 'mobland',
  'белый лотос', 'the white lotus',
  'монстры', 'монстр', 'монстр: история джеффри дамера', 'монстры: история', 'монстры: история лайла и эрика менендес', 'monsters', 'monster: the jeffrey dahmer story', 'monsters: the lyle and erik menendez story',
  'менталист', 'the mentalist', 'mentalist',
  'дневники вампира', 'the vampire diaries', 'vampire diaries', 'первородные', 'the originals', 'наследие', 'legacies',
  'побег', 'побег из тюрьмы', 'prison break',
  'анатомия страсти', "grey's anatomy", 'greys anatomy',
  'форс-мажоры', 'suits', 'миллиарды', 'billions', 'наследники', 'succession',
  'черный список', 'чёрный список', 'the blacklist', 'карточный домик', 'house of cards',
  'вечность', 'forever', 'как я встретил вашу маму', 'how i met your mother',
  'американская история ужасов', 'american horror story', 'американская история преступлений', 'american crime story',
  'большая маленькая ложь', 'big little lies', 'молодой папа', 'the young pope', 'новый папа', 'the new pope',
  'сыны анархии', 'sons of anarchy', 'щит', 'the shield', 'блудливая калифорния', 'californication',
  'безумцы', 'mad men', 'родина', 'homeland', '24 часа', '24', 'герои', 'heroes', 'сотня', 'the 100',
  'стрела', 'arrow', 'флэш', 'the flash', 'готэм', 'gotham', 'тайны смолвиля', 'smallville',
  'доктор кто', 'doctor who', 'лютер', 'luther', 'мост', 'the bridge',
  'темная материя', 'тёмная материя', 'dark matter'
];

export const KNOWN_SERIES_SEASONS = {
  'темная материя': 2,
  'тёмная материя': 2,
  'dark matter': 2,
  'ландыши': 2,
  'бункер': 2,
  'укрытие': 2,
  'silo': 2,
  'разделение': 2,
  'severance': 2,
  'дом дракона': 2,
  'house of the dragon': 2,
  'игра в кальмара': 2,
  'squid game': 2,
  'ричер': 3,
  'reacher': 3,
  'звёздные войны: видения': 4,
  'звездные войны: видения': 4,
  'звёздные войны видения': 4,
  'звездные войны видения': 4,
  'star wars: visions': 4,
  'star wars visions': 4
};

// Реестр известных аниме (по умолчанию 'anime-series', если не фильм)
export const KNOWN_ANIME_SERIES = [
  'персонажи в клетке',
  'кафе из другого мира', 'isekai shokudou',
  'история о перекуре за супермаркетом', 'super no ura de yani suu futari',
  'дандадан', 'dandadan',
  'поднятие уровня в одиночку', 'соло левелинг', 'solo leveling',
  'клинок, рассекающий демонов', 'demon slayer',
  'атака титанов', 'attack on titan',
  'магическая битва', 'jujutsu kaisen',
  'человек-бензопила', 'chainsaw man',
  'кайдзю номер 8', 'kaiju no. 8',
  'семья шпиона', 'spy x family',
  'фрирен', 'frieren',
  'киберпанк: бегущие по краю', 'киберпанк бегущие по краю', 'cyberpunk: edgerunners', 'cyberpunk edgerunners',
  'звёздные войны: видения', 'звездные войны: видения', 'звездные войны видения', 'star wars: visions', 'star wars visions',
  'клеватесс', 'революция книжного червя', 'адский режим',
  'блич', 'наруто', 'ван-пис', 'тетрадь смерти', 'токийский гуль'
];

// Реестр известных полнометражных аниме-фильмов (строго 'anime-movie', никогда не 'anime-series')
export const KNOWN_ANIME_MOVIES = [
  'унесённые призраками', 'унесенные призраками', 'spirited away', 'sen to chihiro no kamikakushi',
  'ходячий замок', 'howl no ugoku shiro', "howl's moving castle",
  'твоё имя', 'твое имя', 'your name', 'kimi no na wa',
  'мальчик и птица', 'the boy and the heron', 'kimitachi wa dou ikiru ka',
  'форма голоса', 'a silent voice', 'koe no katachi',
  'судзумэ, закрывающая двери', 'судзумэ', 'suzume', 'suzume no tojimari',
  'клинок, рассекающий демонов: бесконечный поезд', 'kimetsu no yaiba: mugen ressha-hen', 'demon slayer: mugen train',
  'истребитель демонов: бесконечный замок', 'demon slayer: infinity castle',
  'мой сосед тоторо', 'my neighbor totoro', 'tonari no totoro',
  'принцесса мононоке', 'princess mononoke', 'mononoke hime',
  'дитя погоды', 'weathering with you', 'tenki no ko',
  'могила светлячков', 'grave of the fireflies', 'hotaru no haka',
  'акира', 'akira',
  'призрак в доспехах', 'ghost in the shell', 'koukaku kidoutai',
  'истинная грусть', 'perfect blue',
  'ветер крепчает', 'the wind rises', 'kaze tachinu',
  'навсикая из долины ветров', 'nausicaa of the valley of the wind', 'kaze no tani no nausicaa',
  'я хочу съесть твою поджелудочную', 'i want to eat your pancreas', 'kimi no suizou wo tabetai',
  'магическая битва 0', 'jujutsu kaisen 0',
  'небесный замок лапута', 'castle in the sky', 'tenkuu no shiro laputa',
  'ведьмина служба доставки', "kiki's delivery service", 'majo no takkyuubin',
  'оглянись', 'look back',
  'паприка', 'paprika',
  'редлайн', 'redline',
  'евангелион 3.0+1.0', 'evangelion: 3.0+1.0', 'shin evangelion gekijouban',
  'сад изящных слов', 'the garden of words', 'kotonoha no niwa',
  'властелин колец: война рохирримов', 'война рохирримов', 'war of the rohirrim'
];

// Реестр известных анимационных фильмов (строго 'cartoon', никогда не 'series')
export const KNOWN_ANIMATED_MOVIES = [
  'обитель зла: вендетта', 'обитель зла вендетта', 'resident evil: vendetta',
  'обитель зла: вырождение', 'обитель зла вырождение', 'resident evil: degeneration',
  'обитель зла: проклятие', 'обитель зла проклятие', 'resident evil: damnation',
  'обитель зла: остров смерти', 'обитель зла остров смерти', 'resident evil: death island',
  'человек-паук: через вселенные', 'spider-man: into the spider-verse',
  'человек-паук: паутина вселенных', 'spider-man: across the spider-verse',
  'кот в сапогах: последнее желание', 'кот в сапогах', 'puss in boots',
  'головоломка 2', 'головоломка', 'inside out',
  'зверополис', 'zootopia',
  'дикий робот', 'the wild robot',
  'тайна коко', 'coco',
  'кунг-фу панда', 'кунг-фу панда 4', 'kung fu panda',
  'как приручить дракона', 'how to train your dragon',
  'ледниковый период', 'ice age',
  'гадкий я 4', 'гадкий я', 'despicable me',
  'миньоны', 'minions',
  'шрек', 'shrek',
  'корпорация монстров', 'monsters inc',
  'рататуй', 'ratatouille',
  'валли', 'wall-e', 'валл-и',
  'вверх', 'up'
];

// Реестр известных мультсериалов (строго 'cartoon-series')
export const KNOWN_CARTOON_SERIES = [
  'рик и морти', 'rick and morty',
  'гриффины', 'family guy',
  'симпсоны', 'the simpsons',
  'южный парк', 'south park',
  'футурама', 'futurama',
  'гравити фолз', 'gravity falls',
  'время приключений', 'adventure time',
  'звёздные войны: войны клонов', 'войны клонов', 'the clone wars',
  'звёздные войны: бракованная партия', 'the bad batch',
  'batman the animated series',
  'аватар: легенда об аанге', 'легенда об аанге', 'avatar: the last airbender',
  'легенда о корре', 'the legend of korra',
  'неуязвимый', 'invincible',
  'любовь, смерть и роботы', 'любовь смерть и роботы', 'love, death & robots',
  'губка боб', 'губка боб квадратные штаны', 'spongebob',
  'первобытный', 'primal',
  'смешарики', 'фиксики', 'маша и медведь',
  'утиные истории', 'duck tales', 'ducktails',
  'чип и дейл', 'chip n dale',
  'трансформеры', 'transformers prime',
  'аркейн', 'arcane',
  'дом совы', 'the owl house',
  'амфибия', 'amphibia'
];

// Каноническая база жанров
export const KNOWN_MEDIA_GENRES = {
  'монстры': ['Сериал', 'Драма', 'Криминал', 'Биография'],
  'монстр': ['Сериал', 'Драма', 'Криминал', 'Биография'],
  'монстр: история джеффри дамера': ['Сериал', 'Драма', 'Криминал', 'Биография'],
  'монстры: история лайла и эрика менендес': ['Сериал', 'Драма', 'Криминал', 'Биография'],
  'менталист': ['Сериал', 'Детектив', 'Драма', 'Криминал'],
  'the mentalist': ['Сериал', 'Детектив', 'Драма', 'Криминал'],
  'дневники вампира': ['Сериал', 'Фэнтези', 'Драма', 'Мелодрама'],
  'the vampire diaries': ['Сериал', 'Фэнтези', 'Драма', 'Мелодрама'],
  'кэрри 2026': ['Сериал', 'Ужасы', 'Драма'],
  'carrie 2026': ['Сериал', 'Ужасы', 'Драма'],
  'одиссея': ['Фильм', 'Фантастика', 'Приключения', 'Боевик'],
  'корпорация монстров': ['Мультфильм', 'Комедия', 'Семейный', 'Фэнтези'],
  'монстры на каникулах': ['Мультфильм', 'Комедия', 'Семейный', 'Фэнтези'],
  'пассажир': ['Боевик', 'Триллер', 'Детектив'],
  'персонажи в клетке': ['Комедия', 'Аниме', 'Повседневность'],
  'кафе из другого мира': ['Аниме', 'Фэнтези', 'Повседневность'],
  'мистер робот': ['Драма', 'Триллер', 'Криминал'],
  'ходячие мертвецы': ['Ужасы', 'Триллер', 'Драма'],
  'остаться в живых': ['Фантастика', 'Детектив', 'Драма', 'Приключения'],
  'спартак: кровь и песок': ['Боевик', 'Драма', 'История', 'Приключения'],
  'спартак': ['Боевик', 'Драма', 'История', 'Приключения'],
  'джек ричер': ['Боевик', 'Триллер', 'Криминал', 'Детектив'],
  'ричер': ['Боевик', 'Триллер', 'Криминал', 'Детектив'],
  'reacher': ['Боевик', 'Триллер', 'Криминал', 'Детектив'],
  'история о перекуре за супермаркетом': ['Аниме', 'Романтика', 'Комедия', 'Повседневность'],
  'super no ura de yani suu futari': ['Аниме', 'Романтика', 'Комедия', 'Повседневность'],
  'дандадан': ['Аниме', 'Комедия', 'Фантастика', 'Боевик'],
  'стюарт блум не смог спасти вселенную': ['Комедия', 'Фантастика', 'Сериал'],
  'обитель зла: мутация': ['Ужасы', 'Боевик', 'Фантастика'],
  'обитель зла': ['Ужасы', 'Боевик', 'Фантастика'],
  'укрытие': ['Фантастика', 'Драма', 'Триллер'],
  'бункер': ['Фантастика', 'Драма', 'Триллер'],
  'silo': ['Фантастика', 'Драма', 'Триллер'],
  'человек-паук: новый день': ['Фантастика', 'Боевик', 'Приключения'],
  'человек-паук': ['Фантастика', 'Боевик', 'Приключения'],
  'джентльмены': ['Криминал', 'Комедия', 'Боевик'],
  'дюна': ['Фантастика', 'Приключения', 'Драма'],
  'дюна: часть вторая': ['Фантастика', 'Приключения', 'Драма'],
  'пингвин': ['Криминал', 'Драма'],
  'гладиатор': ['Боевик', 'Приключения', 'Драма'],
  'гладиатор 2': ['Боевик', 'Приключения', 'Драма'],
  'сёгун': ['Драма', 'История', 'Военный'],
  'сегун': ['Драма', 'История', 'Военный'],
  'аркейн': ['Мультсериал', 'Фантастика', 'Боевик'],
  'arcane': ['Мультсериал', 'Фантастика', 'Боевик'],
  'поднятие уровня в одиночку': ['Аниме', 'Фэнтези', 'Боевик'],
  'соло левелинг': ['Аниме', 'Фэнтези', 'Боевик'],
  'дэдпул и росомаха': ['Фантастика', 'Боевик', 'Комедия', 'Приключения'],
  'дэдпул': ['Фантастика', 'Боевик', 'Комедия', 'Приключения'],
  'з л о сборник': ['Ужасы', 'Триллер', 'Мистика'],
  'з л о': ['Ужасы', 'Триллер', 'Мистика'],
  'фоллаут': ['Фантастика', 'Боевик', 'Приключения'],
  'дикий робот': ['Мультфильм', 'Фантастика', 'Семейный'],
  'головоломка': ['Мультфильм', 'Семейный', 'Комедия'],
  'головоломка 2': ['Мультфильм', 'Семейный', 'Комедия'],
  'моана': ['Мультфильм', 'Семейный', 'Приключения'],
  'моана 2': ['Мультфильм', 'Семейный', 'Приключения'],
  'кунг-фу панда': ['Мультфильм', 'Боевик', 'Комедия'],
  'кунг-фу панда 4': ['Мультфильм', 'Боевик', 'Комедия'],
  'чужой': ['Ужасы', 'Фантастика', 'Триллер'],
  'чужой: ромул': ['Ужасы', 'Фантастика', 'Триллер'],
  'оппенгеймер': ['Драма', 'История', 'Биография'],
  'интерстеллар': ['Фантастика', 'Драма', 'Приключения'],
  'начало': ['Фантастика', 'Боевик', 'Триллер'],
  'тёмный рыцарь': ['Боевик', 'Криминал', 'Драма'],
  'темный рыцарь': ['Боевик', 'Криминал', 'Драма'],
  'пацаны': ['Фантастика', 'Боевик', 'Комедия'],
  'матрица': ['Фантастика', 'Боевик'],
  'терминатор': ['Фантастика', 'Боевик'],
  'властелин колец': ['Фэнтези', 'Приключения'],
  'хоббит': ['Фэнтези', 'Приключения'],
  'гарри поттер': ['Фэнтези', 'Приключения', 'Семейный'],
  'звёздные войны': ['Фантастика', 'Боевик', 'Приключения'],
  'изгой-один': ['Фантастика', 'Боевик', 'Приключения'],
  'игра престолов': ['Фэнтези', 'Драма', 'Боевик'],
  'дом дракона': ['Фэнтези', 'Драма', 'Боевик'],
  'разделение': ['Фантастика', 'Триллер', 'Драма'],
  'клинок, рассекающий демонов': ['Аниме', 'Фэнтези', 'Боевик'],
  'атака титанов': ['Аниме', 'Боевик', 'Драма', 'Фэнтези'],
  'магическая битва': ['Аниме', 'Фэнтези', 'Боевик'],
  'человек-бензопила': ['Аниме', 'Боевик', 'Ужасы'],
  'кайдзю номер 8': ['Аниме', 'Фантастика', 'Боевик'],
  'семья шпиона': ['Аниме', 'Комедия', 'Боевик'],
  'фрирен': ['Аниме', 'Фэнтези', 'Приключения'],
  'киберпанк: бегущие по краю': ['Аниме', 'Фантастика', 'Боевик'],
  'бегущий по лезвию': ['Фантастика', 'Триллер', 'Детектив'],
  'мэйдэй': ['Боевик', 'Приключения'],
  'клеватесс': ['Аниме', 'Фэнтези', 'Приключения'],
  'революция книжного червя': ['Аниме', 'Фэнтези', 'Повседневность'],
  'адский режим': ['Аниме', 'Фэнтези', 'Боевик']
};

/**
 * Очистка названия для поиска в базах знаний
 */
function normalizeTitle(title = '') {
  return String(title || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, '')
    .replace(/[:\u2014\u2013-]/g, ' ')
    .replace(/\s*[\(\[]?\s*(?:постер|4[kк]|uhd|fhd|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]?/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Интеллектуальное определение типа медиа
 * @returns {'series' | 'movie' | 'anime-series' | 'anime-movie' | 'cartoon-series' | 'cartoon' | 'show'}
 */

const GENERIC_TITLE_TAGS = new Set([
  'фильм', 'movie', 'сериал', 'series', 'сезон', 'season', 'тв', 'tv',
  '4k', 'uhd', 'fhd', 'hd', '1080p', '720p', 'дубляж', 'dub', 'версия',
  'edition', 'extended', 'cut', 'remastered', 'red', 'head', 'sound', 'rhs'
]);

function normalizeMatchTextForMismatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, '')
    .replace(/[:\u2014\u2013-]/g, ' ')
    .replace(/\s*[\(\[]?\s*(?:постер|4[kк]|uhd|fhd|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]?/gi, ' ')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Проверка расхождения базового названия франшизы и подзаголовка сиквела/спин-оффа
 * Гарантирует: "Обитель зла" НИКОГДА не сопоставляется с "Обитель зла: Последняя глава", "Обитель зла 6", "Синистер. Обитель зла" и т.д.
 * И наоборот: если в целевом запросе указан подзаголовок, он обязан совпасть.
 */
export function isSubtitledSequelMismatch(targetTitle = '', candTitle = '', targetOrig = '', candOrig = '') {
  const checkPair = (tRaw, cRaw) => {
    const t = normalizeMatchTextForMismatch(tRaw);
    const c = normalizeMatchTextForMismatch(cRaw);
    if (!t || !c) return false;
    if (t === c) return false;

    const tWords = t.split(' ').filter(w => !GENERIC_TITLE_TAGS.has(w));
    const cWords = c.split(' ').filter(w => !GENERIC_TITLE_TAGS.has(w));
    const tClean = tWords.join(' ');
    const cClean = cWords.join(' ');
    if (tClean === cClean) return false;

    // 1. Номерные сиквелы (2..9, ii..x, часть N, part N)
    const sequelPattern = /(?:^|\s)(?:[2-9]|ii|iii|iv|v|vi|vii|viii|ix|x|часть\s*[2-9]|part\s*[2-9])(?:\s|$)/i;
    const tHasSequel = sequelPattern.test(t);
    const cHasSequel = sequelPattern.test(c);
    if (!tHasSequel && cHasSequel) {
      const tNoSeq = tClean.replace(sequelPattern, ' ').replace(/\s+/g, ' ').trim();
      const cNoSeq = cClean.replace(sequelPattern, ' ').replace(/\s+/g, ' ').trim();
      if (tNoSeq !== cNoSeq) return true;
    } else if (tHasSequel && !cHasSequel) {
      const tNoSeq = tClean.replace(sequelPattern, ' ').replace(/\s+/g, ' ').trim();
      const cNoSeq = cClean.replace(sequelPattern, ' ').replace(/\s+/g, ' ').trim();
      if (tNoSeq !== cNoSeq) return true;
    }

    // 2. Кандидат начинается с целевого названия, но содержит дополнительные слова подзаголовка
    if (cClean.startsWith(tClean + ' ')) {
      const extra = cClean.slice(tClean.length).trim().split(' ').filter(w => !GENERIC_TITLE_TAGS.has(w));
      if (extra.length > 0) return true;
    }

    // 3. Целевое название начинается с кандидата, но целевое имеет подзаголовок, а кандидат - голый
    if (tClean.startsWith(cClean + ' ')) {
      const missing = tClean.slice(cClean.length).trim().split(' ').filter(w => !GENERIC_TITLE_TAGS.has(w));
      if (missing.length > 0) return true;
    }

    // 4. Кандидат содержит целевое название с посторонними словами в начале (Синистер. Обитель зла, Паранормальные явления: Обитель зла)
    if (cClean.includes(' ' + tClean) || cClean.endsWith(' ' + tClean)) {
      return true;
    }

    // 5. Разные подзаголовки при одинаковой франшизе (например: Обитель зла: Последняя глава vs Обитель зла: Возмездие)
    if (tWords.length >= 2 && cWords.length >= 2) {
      if (tWords[0] === cWords[0] && tWords[1] === cWords[1]) {
        const tSub = tWords.slice(2).filter(w => !sequelPattern.test(w) && !/^\d+$/.test(w)).join(' ');
        const cSub = cWords.slice(2).filter(w => !sequelPattern.test(w) && !/^\d+$/.test(w)).join(' ');
        if (tSub !== cSub) return true;
      }
    }

    return false;
  };

  const ruMismatch = checkPair(targetTitle, candTitle);
  if (ruMismatch) return true;
  if (targetOrig && candOrig) {
    const enMismatch = checkPair(targetOrig, candOrig);
    if (enMismatch) return true;
  }
  return false;
}

/**
 * Короткие и многозначные названия, которые НИКОГДА нельзя матчить по подстроке (строго norm === key).
 */
const EXACT_MATCH_ONLY_TITLES = new Set([
  'up', 'вверх', 'coco', 'тайна коко', 'primal', 'первобытный', 'cyberpunk',
  'побег', 'dark', 'тьма', 'lost', 'from', 'извне', '24', 'след', 'мост',
  'метод', 'друзья', 'friends', 'офис', 'the office', 'бункер', 'silo',
  'укрытие', 'герои', 'heroes', 'вечность', 'forever', 'родина', 'homeland',
  'стрела', 'arrow', 'флэш', 'the flash', 'кэрри', 'carrie',
  'монстр', 'монстры', 'monster', 'monsters', 'аркейн', 'arcane',
  'новичок', 'фарго', 'fargo', 'основание', 'foundation', 'щит', 'сотня',
  'корона', 'эпидемия', 'фишер', 'триггер', 'мажор', 'кухня', 'клиника',
  'универ', 'глухарь', 'невский', 'лютер', 'luther', 'готэм', 'gotham',
  'безумцы', 'миллиарды', 'наследники', 'наследие', 'медведь', 'пацаны',
  'ведьмак', 'ричер', 'сегун', 'shogun', 'фоллаут', 'fallout', 'пингвин',
  'джентльмены', 'локи', 'андор', 'шерлок', 'викинги', 'голяк', 'озарк',
  'гримм', 'люцифер', 'эйфория', 'ганнибал', 'миротворец', 'сопрано',
  'спартак', 'декстер', 'прослушка', 'бесстыжие', 'ривердейл', 'интерны',
  'разделение', 'severance', 'шрек', 'shrek', 'моана', 'moana',
  'валли', 'wall e', 'валл и', 'рататуй', 'ratatouille', 'миньоны', 'minions',
  'зверополис', 'zootopia', 'трансформеры', 'амфибия', 'amphibia',
  'блич', 'наруто', 'фрирен', 'frieren', 'дандадан', 'dandadan',
  'головоломка', 'inside out', 'suits', '24 часа',
  'человек паук', 'spider man', 'бэтмен', 'batman',
  'акира', 'akira', 'паприка', 'paprika', 'редлайн', 'redline',
  'оглянись', 'look back', 'судзумэ', 'suzume', 'твоё имя', 'твое имя'
]);

/**
 * Безопасное сопоставление названия с каноническим ключом без коллизий подстрок.
 * Однословные и неоднозначные ключи требуют строгого равенства norm === key.
 */
function matchesKnownTitle(normTitle, knownKey) {
  if (!normTitle || !knownKey) return false;
  const k = normalizeTitle(knownKey);
  if (!k) return false;
  if (normTitle === k) return true;
  if (EXACT_MATCH_ONLY_TITLES.has(k) || !k.includes(' ') || k.length < 7) {
    return false;
  }
  return normTitle.startsWith(k + ' ');
}

const SHOW_GENRE_REGEX =
  /ток[\s-]*шоу|реалити|телешоу|тв[\s-]*шоу|стендап|stand[\s-]*up|standup|talk\s*show|reality|game\s*show|\btvshows?\b/i;

const SHOW_PATH_REGEX = /\/(tvshows?|shows?)\//i;

const KNOWN_ANIME_ROMAJI_TITLES = [
  'tensei shitara slime', 'tensura nikki', 'kimetsu no yaiba', 'jujutsu kaisen',
  'chainsaw man', 'shingeki no kyojin', 'spy x family', 'boku no hero',
  'sword art online', 'blue lock', 'violet evergarden', 'kimi no na wa',
  'spirited away', 'howl\'s moving castle', 'princess mononoke',
  'kotonoha no niwa', 'koe no katachi', 'cyberpunk edgerunners', 'cyberpunk: edgerunners',
  'solo leveling', 'frieren', 'dandadan', 'kaiju no 8', 'kaiju no. 8',
  'shingeki no kyojin', 'fullmetal alchemist', 'steins gate', 'code geass',
  'mob psycho 100', 'neon genesis evangelion', 'shin seiki evangelion',
  'cowboy bebop', 'hunter x hunter', 'death note', 'tokyo ghoul',
  'my neighbor totoro', 'suzume', 'ghost in the shell'
];

function extractItemGenreIds(item) {
  if (!item || typeof item !== 'object') return [];
  const ids = [];
  if (Array.isArray(item.genre_ids)) {
    for (const id of item.genre_ids) {
      const n = Number(id);
      if (Number.isFinite(n) && n > 0) ids.push(n);
    }
  }
  if (Array.isArray(item.genres)) {
    for (const g of item.genres) {
      if (g && typeof g === 'object' && g.id) {
        const n = Number(g.id);
        if (Number.isFinite(n) && n > 0) ids.push(n);
      }
    }
  }
  return ids;
}

function isShowMediaSignals({ linkStr = '', catStr = '', genStr = '', item = {}, genreIds = [] }) {
  const mt = String(item?.media_type || '').toLowerCase().trim();
  const tmdbType = String(item?.tmdb_type || item?.type || '').toLowerCase().trim();
  if (mt === 'show' || mt === 'shows' || mt === 'tvshow' || mt === 'tvshows') return true;
  if (catStr === 'show' || catStr === 'shows' || catStr === 'tvshow' || catStr === 'tvshows') return true;
  if (SHOW_PATH_REGEX.test(linkStr)) return true;
  if (SHOW_GENRE_REGEX.test(genStr) || SHOW_GENRE_REGEX.test(catStr)) return true;
  if (genreIds.includes(10764) || genreIds.includes(10767) || genreIds.includes(10763)) return true;
  if (tmdbType === 'reality' || tmdbType === 'talk show' || tmdbType === 'news') return true;
  return false;
}

/**
 * Единый детектор аниме (экспортируется для server.js и сервисов).
 * Строго требует признак анимации (genre 16 / мульт / анимация / anime-источник)
 * ПЕРЕД проверкой японского/CJK происхождения: японские игровые фильмы и дорамы НИКОГДА не станут аниме.
 */
export function isAnimeMediaItem(item) {
  if (!item) return false;
  const obj = typeof item === 'string' ? { title: item } : item;
  const title = String(obj.title || obj.name || '').trim();
  const orig = String(obj.original_title || obj.original_name || '').trim();
  const norm = normalizeTitle(title);
  const origNorm = normalizeTitle(orig);

  // Аркейн (Arcane) канонически мультсериал (Западная анимация Fortiche/Riot), не аниме
  if (matchesKnownTitle(norm, 'аркейн') || matchesKnownTitle(norm, 'arcane') ||
      matchesKnownTitle(origNorm, 'arcane')) {
    return false;
  }

  const src = String(obj.source || obj.src || '').toLowerCase().trim();
  if (src === 'anilibria' || src === 'anixart' || src === 'shikimori') {
    return true;
  }

  const mt = String(obj.media_type || '').toLowerCase().trim();
  const catStr = String(obj.category || '').toLowerCase().trim();
  const linkStr = String(obj.link || obj.url || '').toLowerCase().trim();
  const genStr = (Array.isArray(obj.genres)
    ? obj.genres.map(g => (typeof g === 'object' ? (g?.name || '') : String(g || ''))).join(' ')
    : String(obj.genres || '')).toLowerCase();

  if (mt === 'anime-movie' || mt === 'anime-movies' || mt === 'anime-series' || mt === 'anime') {
    return true;
  }
  if (catStr.includes('anime') || catStr.includes('аниме') || linkStr.includes('/anime/') || linkStr.includes('-anime.html')) {
    return true;
  }
  if (genStr.includes('аниме') || /\banime\b/i.test(genStr)) {
    return true;
  }

  if (KNOWN_ANIME_SERIES.some(a => matchesKnownTitle(norm, a) || (origNorm && matchesKnownTitle(origNorm, a)))) {
    return true;
  }
  if (KNOWN_ANIME_MOVIES.some(a => matchesKnownTitle(norm, a) || (origNorm && matchesKnownTitle(origNorm, a)))) {
    return true;
  }
  if (origNorm && KNOWN_ANIME_ROMAJI_TITLES.some(r => matchesKnownTitle(origNorm, r))) {
    return true;
  }
  if (norm.includes('перерождении в слизь') || norm.includes('перерождение в слизь')) {
    return true;
  }

  // Японское/азиатское происхождение классифицируется как аниме ТОЛЬКО при наличии жанра анимации
  const genreIds = extractItemGenreIds(obj);
  const hasAnimationGenre =
    genreIds.includes(16) ||
    genStr.includes('мульт') ||
    genStr.includes('анимац') ||
    genStr.includes('animation') ||
    catStr.includes('cartoon') ||
    catStr.includes('mult');

  if (!hasAnimationGenre) {
    return false;
  }

  const origLang = String(obj.original_language || '').toLowerCase().trim();
  const originCountries = Array.isArray(obj.origin_country)
    ? obj.origin_country.map(c => String(c || '').toUpperCase())
    : [];
  const countriesStr = (Array.isArray(obj.countries) ? obj.countries.join(' ') : String(obj.countries || obj.country || '')).toLowerCase();
  const isJapanese =
    origLang === 'ja' ||
    originCountries.includes('JP') ||
    /japan|япони/i.test(countriesStr);

  return isJapanese;
}

/**
 * Проверяет, находится ли фильм в окне исключительно кинотеатрального проката (<= 45 дней после премьеры в кино
 * без вышедшего цифрового/физического релиза). Используется для блокировки ложных 4K-бейджей и проксирования в CAM/TS-контроль.
 */
export function isInTheatricalOnlyWindow(item, nowDate = new Date()) {
  if (!item || typeof item !== 'object') return false;

  const mt = normalizeCanonicalMediaType(item.media_type || (item.is_series ? 'series' : 'movie'), 'movie');
  if (mt === 'series' || mt === 'anime-series' || mt === 'cartoon-series' || mt === 'show' || item.is_series === true) {
    return false;
  }
  if ((Array.isArray(item.seasons) && item.seasons.length > 0) || Number(item.episodes_released || 0) > 1) {
    return false;
  }

  const nowMs = nowDate instanceof Date ? nowDate.getTime() : Date.now();
  const rw = (item.release_window && typeof item.release_window === 'object') ? item.release_window : null;

  if (item.has_digital_release === true || rw?.has_digital_release === true) {
    return false;
  }

  const digitalCandidate = item.digital_release_date || rw?.digital_release_date || item.digital_release || '';
  if (digitalCandidate) {
    const parsedDigital = parseDynamicReleaseDate(digitalCandidate, 0);
    if (parsedDigital && parsedDigital.getTime() <= nowMs) {
      return false;
    }
  }

  if (typeof item.in_theatrical_window === 'boolean') {
    return item.in_theatrical_window;
  }
  if (typeof rw?.in_theatrical_window === 'boolean') {
    return rw.in_theatrical_window;
  }

  const theatricalCandidate = item.theatrical_release_date || rw?.theatrical_release_date || item.release_date || item.premiere || '';
  if (theatricalCandidate) {
    const yr = parseInt(item.year, 10) || 0;
    const parsedTheatrical = parseDynamicReleaseDate(theatricalCandidate, yr);
    if (parsedTheatrical) {
      const daysSince = (nowMs - parsedTheatrical.getTime()) / 86400000;
      if (daysSince >= 0 && daysSince <= 45) {
        return true;
      }
    }
  }

  return false;
}

export function resolveCanonicalMediaType(title = '', link = '', category = '', genres = '', item = {}) {
  const safeItem = (item && typeof item === 'object') ? item : {};
  const norm = normalizeTitle(title || safeItem.title || '');
  const origNorm = normalizeTitle(safeItem.original_title || safeItem.original_name || '');
  const linkStr = String(link || safeItem.link || safeItem.url || '').toLowerCase();
  const catStr = String(category || safeItem.category || '').toLowerCase().trim();
  const genStr = (Array.isArray(genres)
    ? genres.map(g => (typeof g === 'object' ? (g?.name || '') : String(g || ''))).join(' ')
    : String(genres || (Array.isArray(safeItem.genres) ? safeItem.genres.join(' ') : safeItem.genres || ''))
  ).toLowerCase();
  const genreIds = extractItemGenreIds(safeItem);
  const itemYear = parseInt(safeItem.year, 10) || parseInt(String(title || '').match(/\b(19\d\d|20\d\d)\b/)?.[1] || '', 10) || 0;

  // Аркейн (Arcane) канонически мультсериал
  if (matchesKnownTitle(norm, 'аркейн') || matchesKnownTitle(norm, 'arcane') || matchesKnownTitle(origNorm, 'arcane')) {
    return 'cartoon-series';
  }

  // Полнометражные мультфильмы «Человек-паук: Через вселенные / Паутина вселенных» всегда 'cartoon', никогда не 'cartoon-series'
  if (
    norm.includes('паутина вселенных') ||
    origNorm.includes('across the spider verse') ||
    norm.includes('через вселенные') ||
    origNorm.includes('into the spider verse')
  ) {
    return 'cartoon';
  }

  // =========================================================================
  // ЭТАП 1: СТРУКТУРНЫЕ ДАННЫЕ (Lift type, TMDB type/genres, seasons/episodes)
  // Имеют приоритет над эвристиками по названиям
  // =========================================================================
  const liftNumericType = Number(safeItem.lift_type ?? (typeof safeItem.type === 'number' ? safeItem.type : 0));
  if (liftNumericType >= 1 && liftNumericType <= 7) {
    if (liftNumericType === 2) return 'cartoon';
    if (liftNumericType === 3) return 'series';
    if (liftNumericType === 4) return 'show';
    if (liftNumericType === 5) return 'cartoon-series';
    if (liftNumericType === 6) return 'anime-movie';
    if (liftNumericType === 7) return 'anime-series';
    return 'movie';
  }

  const ep = parseInt(safeItem.episode, 10) || 0;
  const totalEp = parseInt(safeItem.total_episodes, 10) || parseInt(safeItem.episodes_total, 10) || parseInt(safeItem.episodes_released, 10) || 0;
  const season = parseInt(safeItem.season, 10) || 0;
  const seasonsCount = parseInt(safeItem.seasons_count, 10) || 0;
  const epWatched = parseInt(safeItem.episodes_watched, 10) || 0;
  const hasRealSeasons = Array.isArray(safeItem.seasons) && safeItem.seasons.length > 0;
  const hasStructuralEpisodic = hasRealSeasons || ep > 1 || totalEp > 1 || season > 1 || seasonsCount > 1 || epWatched > 1;
  const tmdbRawType = String(safeItem.tmdb_media_type || '').toLowerCase().trim();
  const hasStructuralTv = hasStructuralEpisodic || tmdbRawType === 'tv' || safeItem.type === 'tv' || safeItem.type === 'serial';
  const hasMovieDuration = Number(safeItem.duration_seconds || safeItem.time_seconds || 0) >= 3600;
  const hasStructuralMovie = !hasStructuralEpisodic && !hasRealSeasons && (
    tmdbRawType === 'movie' ||
    safeItem.kind === 'movie' ||
    safeItem.is_movie === true ||
    safeItem.type === 'movie' ||
    (safeItem.media_type === 'movie' && !safeItem.is_series && !safeItem.isSeries) ||
    catStr === 'фильм' ||
    catStr === 'movie' ||
    hasMovieDuration
  );

  const isAnime = isAnimeMediaItem({
    ...safeItem,
    title: title || safeItem.title || '',
    link: linkStr,
    category: catStr,
    genres: genres || safeItem.genres
  });

  const isCartoon =
    genreIds.includes(16) ||
    catStr.includes('cartoon') ||
    catStr.includes('мульт') ||
    linkStr.includes('mult') ||
    genStr.includes('мульт') ||
    genStr.includes('анимац') ||
    genStr.includes('animation') ||
    norm.includes('мульт');

  // Проверка ТВ-шоу ДО обычных сериалов (Reality / Talk / News / Stand-up / path /shows/ or /tvshows/)
  if (!isAnime && !isCartoon && isShowMediaSignals({ linkStr, catStr, genStr, item: safeItem, genreIds })) {
    return 'show';
  }

  const isKnownAnimeMovie = KNOWN_ANIME_MOVIES.some(
    m => matchesKnownTitle(norm, m) || (origNorm && matchesKnownTitle(origNorm, m))
  );

  // Структурный TMDB Animation (genre_id 16)
  if (genreIds.includes(16)) {
    const episodicFlag = hasStructuralTv || Boolean(safeItem.is_series || safeItem.isSeries || safeItem.media_type === 'series' || safeItem.media_type === 'cartoon-series' || safeItem.media_type === 'anime-series');
    if (isAnime) {
      if (isKnownAnimeMovie || safeItem.media_type === 'cartoon' || safeItem.media_type === 'cartoons' || catStr === 'cartoons' || catStr === 'cartoon') {
        return 'anime-movie';
      }
      return episodicFlag ? 'anime-series' : 'anime-movie';
    }
    return episodicFlag ? 'cartoon-series' : 'cartoon';
  }

  // Аниме (подтверждённое единым детектором isAnimeMediaItem)
  if (isAnime) {
    const isPromoSpecial = /\bmovie\b.*\bspecials?\b/i.test(origNorm) || /спецвыпуск/i.test(norm);
    const isAnimeMovieTitle = !isPromoSpecial && (
      norm.includes('фильм') || /\bmovie\b/i.test(norm) || /\bmovie\b/i.test(origNorm) || origNorm.includes('gekijouban') ||
      norm.includes('резе') || norm.includes('reze') || norm.includes('алые узы') || norm.includes('слезы синего моря') ||
      origNorm.includes('guren no kizuna') || origNorm.includes('soukai no namida')
    );
    const explicitAnimeMovie =
      isAnimeMovieTitle ||
      isKnownAnimeMovie ||
      safeItem.media_type === 'cartoon' || safeItem.media_type === 'cartoons' ||
      catStr === 'cartoons' || catStr === 'cartoon' ||
      catStr === 'anime-movies' || catStr === 'anime-movie' || catStr === 'аниме-фильм' ||
      safeItem.media_type === 'anime-movie' || safeItem.media_type === 'anime-movies' ||
      safeItem.kind === 'movie' || safeItem.is_movie === true ||
      (safeItem.category && String(safeItem.category).includes('Фильм')) ||
      (!hasStructuralEpisodic && (safeItem.media_type === 'movie' || safeItem.type === 'movie' || tmdbRawType === 'movie'));
    return explicitAnimeMovie ? 'anime-movie' : 'anime-series';
  }

  // Мультфильмы и мультсериалы (включая жанр "анимация" / "animation")
  if (isCartoon) {
    if (KNOWN_ANIMATED_MOVIES.some(m => matchesKnownTitle(norm, m) || (origNorm && matchesKnownTitle(origNorm, m)))) {
      return 'cartoon';
    }
    const isCartoonSeries =
      hasStructuralTv ||
      Boolean(safeItem.is_series || safeItem.isSeries) ||
      safeItem.media_type === 'cartoon-series' ||
      linkStr.includes('serial') ||
      linkStr.includes('multserial') ||
      catStr.includes('series') ||
      catStr.includes('мультсериал') ||
      KNOWN_CARTOON_SERIES.some(s => matchesKnownTitle(norm, s) || (origNorm && matchesKnownTitle(origNorm, s)));
    return isCartoonSeries ? 'cartoon-series' : 'cartoon';
  }

  // Если есть прямые структурные признаки сериала (реальные сезоны / >1 серии / TMDB tv)
  if (hasStructuralTv) {
    if (KNOWN_CARTOON_SERIES.some(s => matchesKnownTitle(norm, s) || (origNorm && matchesKnownTitle(origNorm, s)))) {
      return 'cartoon-series';
    }
    return 'series';
  }

  // =========================================================================
  // ЭТАП 2: ЯВНЫЕ КАНОНИЧЕСКИЕ УТОЧНЕНИЯ И ЭВРИСТИКИ ПО НАЗВАНИЯМ
  // =========================================================================
  // Тёмная материя (Dark Matter) - сериал Apple TV+ (2 сезона)
  if (norm === 'темная материя' || norm.startsWith('темная материя ') || norm === 'dark matter' || norm.startsWith('dark matter ')) {
    if (!hasStructuralMovie || tmdbRawType !== 'movie') {
      return 'series';
    }
  }

  // Монстр Амазонки / Берегись Боюны (Beware Boiuna, 2026) - строго художественный фильм
  if (norm === 'монстр амазонки' || norm.startsWith('монстр амазонки ') ||
      norm === 'берегись боюны' || norm.startsWith('берегись боюны ') ||
      norm === 'beware boiuna' || norm.startsWith('beware boiuna ') ||
      norm === 'beware the boiuna' || norm.startsWith('beware the boiuna ')) {
    return 'movie';
  }

  // Обитель зла (художественные фильмы - строго movie/cartoon, не сериал без реальных серий)
  if (norm === 'обитель зла' || norm === 'resident evil' ||
      (norm.startsWith('обитель зла ') && !norm.includes('сериал') && !norm.includes('бесконечная тьма') && !norm.includes('сезон'))) {
    return KNOWN_ANIMATED_MOVIES.some(m => matchesKnownTitle(norm, m)) ? 'cartoon' : 'movie';
  }

  // Дюна и Уличный боец - строго художественные фильмы
  if (norm === 'дюна' || norm.startsWith('дюна ') ||
      norm === 'уличный боец' || norm.startsWith('уличный боец ') ||
      norm === 'street fighter' || norm.startsWith('street fighter ')) {
    return 'movie';
  }

  // Кэрри (Carrie): ТОЛЬКО 2026 адаптация является сериалом (фильмы 1976 / 2002 / 2013 остаются movie!)
  if (norm === 'кэрри' || norm === 'carrie') {
    if (itemYear === 2026 && !hasStructuralMovie) {
      return 'series';
    }
    return 'movie';
  }

  // Известные анимационные фильмы (безопасный точный/префиксный матч без подстрок)
  if (KNOWN_ANIMATED_MOVIES.some(m => matchesKnownTitle(norm, m) || (origNorm && matchesKnownTitle(origNorm, m)))) {
    return 'cartoon';
  }

  // Известные мультсериалы (безопасный точный/префиксный матч без подстрок)
  if (KNOWN_CARTOON_SERIES.some(s => matchesKnownTitle(norm, s) || (origNorm && matchesKnownTitle(origNorm, s)))) {
    return 'cartoon-series';
  }

  // Если структурные метаданные однозначно указывают на полнометражный фильм (TMDB movie, duration >= 60m, explicit movie)
  // НЕ позволяем словарям сериалов (напр. "Флэш", "Бункер", "Побег", "Друзья") перезаписать его на сериал
  if (hasStructuralMovie && !linkStr.includes('serial') && !norm.includes('сериал') && !norm.includes('сезон')) {
    return 'movie';
  }

  if (safeItem.isSeries || safeItem.is_series || safeItem.media_type === 'series' || safeItem.type === 'series') {
    return 'series';
  }

  // Защита от мультфильмов со словом монстр/монстры
  const isMonsterCartoonOrMovie = [
    'корпорация монстров', 'университет монстров', 'монстры на каникулах',
    'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
  ].some(m => matchesKnownTitle(norm, m));

  if (!isMonsterCartoonOrMovie) {
    if (norm === 'монстры' || norm === 'монстр' || norm === 'monsters' || norm === 'monster' ||
        linkStr.includes('monstr-istorija') || linkStr.includes('menendez') || linkStr.includes('dahmer')) {
      return 'series';
    }
  }

  if (matchesKnownTitle(norm, 'менталист') || matchesKnownTitle(norm, 'mentalist') || linkStr.includes('mentalist')) {
    return 'series';
  }
  if (matchesKnownTitle(norm, 'дневники вампира') || matchesKnownTitle(norm, 'vampire diaries') || linkStr.includes('dnevniki-vampira')) {
    return 'series';
  }

  // Известные сериалы (строгий безопасный матч - 0 взрывов подстрок)
  if (KNOWN_SERIES.some(s => matchesKnownTitle(norm, s) || (origNorm && matchesKnownTitle(origNorm, s)))) {
    return 'series';
  }

  // Признаки сериала из URL, категорий, жанров и явных слов в названии
  if (linkStr.includes('serial') || linkStr.includes('fan-serials') || linkStr.includes('season') ||
      catStr.includes('series') || catStr.includes('serial') ||
      genStr.includes('сериал') || genStr.includes('дорама') ||
      /\bсериал\b/i.test(norm) || /\bсезон\b/i.test(norm) || /сезон\s*\d+/i.test(String(title || ''))) {
    return 'series';
  }

  return normalizeCanonicalMediaType(safeItem.media_type, 'movie');
}

/**
 * Интеллектуальное определение точного года выпуска
 */
export function resolveCanonicalYear(title = '', link = '', poster = '', dateStr = '', existingYear = '') {
  const norm = normalizeTitle(title);

  // 0. Тёмная материя (Dark Matter) - официальный релиз 2024 года
  if (norm === 'темная материя' || norm.startsWith('темная материя') || norm === 'dark matter' || norm.startsWith('dark matter')) {
    return '2024';
  }

  const isMonsterCartoonOrMovie = [
    'корпорация монстров', 'университет монстров', 'монстры на каникулах', 
    'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
  ].some(m => norm === m || norm.startsWith(m + ' ') || norm.includes(m));

  // 1. Проверка реестра подтверждённых дат (сортировка по убыванию длины ключа для исключения коллизий подстрок)
  if (/зв[её]здные\s+войны\s*:\s*видени[яе]|star\s+wars\s*:\s*visions/i.test(String(title || ''))) {
    return '2021';
  }
  const exactOnlyRoots = new Set([
    'звёздные войны', 'звездные войны', 'star wars', 'гарри поттер', 'harry potter',
    'властелин колец', 'аватар', 'avatar', 'матрица', 'терминатор', 'чужой', 'хищник',
    'тачки', 'шрек', 'ледниковый период', 'гадкий я', 'кунг-фу панда', 'история игрушек',
    'суперсемейка', 'бэтмен', 'супермен', 'человек-паук', 'мстители', 'тор', 'железный человек',
    'дюна', 'одиссея', 'кэрри', 'carrie', 'леон', 'начало', 'престиж', 'довод', 'прометей',
    'дракула', 'франкенштейн', 'обезьяна', 'балерина', 'гладиатор', 'носферату', 'фоллаут', 'fallout',
    'клинок, рассекающий демонов', 'клинок рассекающий демонов', 'магическая битва',
    'атака титанов', 'ван-пис', 'ван пис', 'блич',
    'неуязвимый', 'invincible', 'извне', 'from', 'медведь', 'the bear',
    'фарго', 'fargo', 'наследники', 'succession'
  ]);
  const sortedEntries = Object.entries(KNOWN_RELEASE_YEARS).sort((a, b) => b[0].length - a[0].length);
  for (const [knownTitle, yr] of sortedEntries) {
    const cleanKnown = knownTitle.replace(/ё/g, 'е');
    const normKnown = normalizeTitle(knownTitle);
    if (cleanKnown === 'монстры' || cleanKnown === 'монстр') {
      if (isMonsterCartoonOrMovie) continue;
      if (norm === cleanKnown || norm.startsWith(cleanKnown + ' ') || norm.startsWith(cleanKnown + ':')) {
        return yr;
      }
      continue;
    }
    if (exactOnlyRoots.has(cleanKnown) || exactOnlyRoots.has(knownTitle) || exactOnlyRoots.has(normKnown)) {
      if (norm === cleanKnown || norm === normKnown) return yr;
      continue;
    }
    if (norm === cleanKnown || norm === normKnown || norm.startsWith(cleanKnown + ' ') || norm.startsWith(cleanKnown + ':') || (normKnown && norm.startsWith(normKnown + ' '))) {
      return yr;
    }
  }

  // 2. Если уже есть корректный год (в диапазоне 1920-2030), сохраняем его
  if (existingYear) {
    const ym = String(existingYear).match(/\b(19\d\d|20\d\d)\b/);
    if (ym) {
      const parsed = parseInt(ym[1], 10);
      if (parsed >= 1920 && parsed <= 2030) return ym[1];
    }
  }

  // 3. Проверка даты премьеры / release_date
  if (dateStr) {
    const ym = String(dateStr).match(/\b(19\d\d|20\d\d)\b/);
    if (ym) {
      const parsed = parseInt(ym[1], 10);
      if (parsed >= 1920 && parsed <= 2030) return ym[1];
    }
  }

  // 4. Поиск года в названии (в скобках)
  const fullTitle = String(title || '');
  const bracketYear = fullTitle.match(/[\(\[]\s*(\d{4})\s*[\)\]]/);
  if (bracketYear) {
    const parsed = parseInt(bracketYear[1], 10);
    if (parsed >= 1920 && parsed <= 2030) return bracketYear[1];
  }

  // 5. Поиск года в URL (например: /4026-dzhek-richer-2022.html)
  const linkStr = String(link || '');
  if (linkStr) {
    const linkMatch = linkStr.match(/(?:-|_|\/|\b)(19\d\d|20\d\d)(?:\.html|\/|$)/);
    if (linkMatch) {
      const parsed = parseInt(linkMatch[1], 10);
      if (parsed >= 1920 && parsed <= 2030) return linkMatch[1];
    }
  }

  // 6. Поиск года по границам слов в названии (с защитой от 2049, 1984, 2012, 1917, 2001)
  const wordYear = fullTitle.match(/\b(19\d\d|20\d\d)\b/);
  if (wordYear) {
    const parsed = parseInt(wordYear[1], 10);
    if (parsed >= 1920 && parsed <= 2030 &&
        parsed !== 2049 && parsed !== 1984 && parsed !== 2012 && parsed !== 1917 && parsed !== 2001) {
      return wordYear[1];
    }
  }

  // 7. Если год неизвестен, не подставляем фиктивный текущий год
  return '';
}

/**
 * Интеллектуальное обогащение жанров
 * @returns {string[]} Массив жанров с большой буквы
 */
export function resolveCanonicalGenres(title = '', category = '', description = '', existingGenres = null) {
  const norm = normalizeTitle(title);

  const isMonsterCartoonOrMovie = [
    'корпорация монстров', 'университет монстров', 'монстры на каникулах', 
    'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
  ].some(m => norm === m || norm.startsWith(m + ' ') || norm.includes(m));

  // 1. Проверка канонической базы подтверждённых жанров (наивысший приоритет, без ложных подстрок)
  for (const [knownTitle, genreList] of Object.entries(KNOWN_MEDIA_GENRES)) {
    if (knownTitle === 'монстры' || knownTitle === 'монстр') {
      if (isMonsterCartoonOrMovie) continue;
      if (norm === knownTitle) {
        return [...genreList];
      }
      continue;
    }
    if (matchesKnownTitle(norm, knownTitle)) {
      return [...genreList];
    }
  }

  const isExplicitMovie = category === 'movies' || category === 'movie' || category === 'Фильм' || category === 'фильм';

  const isExplicitSeries = !isMonsterCartoonOrMovie && !isExplicitMovie && (
    category === 'series' || category === 'serial' || category === 'Сериал' || category === 'сериал' ||
    norm === 'монстры' || norm === 'монстр' ||
    matchesKnownTitle(norm, 'менталист') || matchesKnownTitle(norm, 'mentalist') ||
    matchesKnownTitle(norm, 'дневники вампира') || matchesKnownTitle(norm, 'vampire diaries') ||
    KNOWN_SERIES.some(s => matchesKnownTitle(norm, s))
  );

  // 2. Если уже переданы структурированные жанры, нормализуем их
  let baseList = [];
  if (Array.isArray(existingGenres) && existingGenres.length > 0) {
    baseList = existingGenres.map(g => String(g).trim()).filter(Boolean);
  } else if (typeof existingGenres === 'string' && existingGenres.trim().length > 0) {
    baseList = existingGenres.split(/[,/|]/).map(g => g.trim()).filter(Boolean);
  }

  if (baseList.length > 0) {
    // Дедупликация и капитализация
    const set = new Set();
    baseList.forEach(g => {
      const clean = g.charAt(0).toUpperCase() + g.slice(1);
      if (clean && !clean.includes('undefined')) {
        if (isExplicitSeries && clean === 'Фильм') return;
        if (isExplicitMovie && clean === 'Сериал') return;
        set.add(clean);
      }
    });
    if (isExplicitSeries && !set.has('Сериал')) {
      set.add('Сериал');
    }
    const semanticGenres = Array.from(set).filter(g => g !== 'Сериал' && g !== 'Фильм');
    if (semanticGenres.length === 1) {
      const g0 = semanticGenres[0].toLowerCase();
      if (g0 === 'ужасы' || g0 === 'хоррор') {
        set.add('Триллер');
        set.add('Мистика');
      } else if (g0 === 'фантастика') {
        set.add('Боевик');
        set.add('Приключения');
      } else if (g0 === 'боевик') {
        set.add('Триллер');
        set.add('Приключения');
      } else if (g0 === 'триллер') {
        set.add('Детектив');
        set.add('Драма');
      } else if (g0 === 'комедия') {
        set.add('Приключения');
      } else if (g0 === 'драма') {
        set.add('Мелодрама');
      } else if (g0 === 'детектив' || g0 === 'криминал') {
        set.add('Триллер');
        set.add('Драма');
      } else if (g0 === 'фэнтези') {
        set.add('Приключения');
      }
    }
    if (set.size > 0) return Array.from(set);
  }

  // 3. Контекстный экстрактор по ключевым словам из описания, названия и категории
  const text = `${title} ${category} ${description}`.toLowerCase();
  const detected = new Set();

  const rules = [
    { tag: 'Аниме', patterns: [/аниме/i, /shikimori/i, /anilibria/i, /anixart/i, /манга/i] },
    { tag: 'Мультфильм', patterns: [/мультфильм/i, /мультсериал/i, /анимация/i, /pixar/i, /disney/i, /dreamworks/i] },
    { tag: 'Фантастика', patterns: [/фантастик/i, /sci-fi/i, /будуще/i, /космос/i, /планет/i, /инопланет/i, /киберпанк/i, /супероружи/i, /вселенн/i] },
    { tag: 'Боевик', patterns: [/боевик/i, /экшен/i, /стрельб/i, /спецназ/i, /агент/i, /битва/i, /сражен/i, /оружи/i] },
    { tag: 'Комедия', patterns: [/комеди/i, /юмор/i, /смеш/i, /забавн/i, /ситком/i] },
    { tag: 'Триллер', patterns: [/триллер/i, /напряжен/i, /маньяк/i, /преследован/i, /опасн/i, /заговор/i] },
    { tag: 'Драма', patterns: [/драма/i, /трагеди/i, /судьб/i, /чувств/i, /переживан/i] },
    { tag: 'Детектив', patterns: [/детектив/i, /расследован/i, /убийств/i, /сыщик/i, /полици/i, /тайн/i, /загадк/i] },
    { tag: 'Криминал', patterns: [/криминал/i, /мафи/i, /гангстер/i, /бандит/i, /преступн/i, /ограблен/i] },
    { tag: 'Ужасы', patterns: [/ужас/i, /хоррор/i, /кошмар/i, /монстр/i, /зомби/i, /призрак/i] },
    { tag: 'Фэнтези', patterns: [/фэнтези/i, /маги/i, /волшеб/i, /дракон/i, /эльф/i, /заклинани/i, /рыцар/i] },
    { tag: 'Приключения', patterns: [/приключен/i, /путешеств/i, /поход/i, /экспедици/i, /поиск/i] },
    { tag: 'Семейный', patterns: [/семейн/i, /детск/i, /детям/i, /родител/i] },
    { tag: 'Мелодрама', patterns: [/мелодрам/i, /любов/i, /романтик/i, /отношени/i] },
    { tag: 'История', patterns: [/историческ/i, /истори/i, /древн/i, /эпох/i, /импери/i, /век/i] },
    { tag: 'Военный', patterns: [/военн/i, /войн/i, /солдат/i, /арми/i, /фронт/i, /сражени/i] },
    { tag: 'Биография', patterns: [/биографи/i, /реальн.*событи/i, /основан.*на.*истори/i] },
    { tag: 'Документальный', patterns: [/документальн/i, /хроник/i] }
  ];

  for (const r of rules) {
    if (r.patterns.some(p => p.test(text))) {
      detected.add(r.tag);
    }
  }

  if (isExplicitSeries) {
    detected.delete('Фильм');
    detected.add('Сериал');
  }
  if (isExplicitMovie) {
    detected.delete('Сериал');
    detected.add('Фильм');
  }

  if (detected.size === 0) {
    if (category === 'cartoons' || category === 'cartoon-series') return ['Мультфильм', 'Семейный'];
    if (category === 'anime' || category === 'anime-series' || category === 'anime-movies') return ['Аниме', 'Приключения'];
    if (category === 'series' || isExplicitSeries) return ['Сериал', 'Драма'];
    return ['Фильм', 'Приключения'];
  }

  return Array.from(detected).slice(0, 4);
}

/**
 * Комплексная проверка медиа-объекта на принадлежность к трейлерам, тизерам, промо и фанатским концептам.
 * Гарантирует 100% исключение любого рекламного, промо и незавершенного фанатского контента во всех каталогах и поиске.
 */
export function isTrailerMedia(item) {
  if (!item) return false;
  if (typeof item === 'object') {
    if (item.is_trailer) return true;
    if (item.quality && /трейлер/i.test(String(item.quality))) return true;
    if (/клэйфейс|clayface/i.test(String(item.title || '') + ' ' + String(item.original_title || ''))) return true;
  }

  const title = typeof item === 'string' ? item : (item.title || item.name || '');
  const originalTitle = typeof item === 'string' ? '' : (item.original_title || item.original_name || '');
  const description = typeof item === 'string' ? '' : (item.description || item.overview || '');
  const category = typeof item === 'string' ? '' : (item.category || '');
  const genres = Array.isArray(item.genres) ? item.genres.join(' ') : String(item.genres || '');
  const durationSec = parseInt(item.duration_seconds || item.durationSec || item.duration || 0, 10);
  const source = item.source || '';

  const cleanTitle = title.trim();
  const cleanOriginalTitle = originalTitle.trim();
  const combinedText = `${cleanTitle} ${cleanOriginalTitle} ${category} ${genres}`.toLowerCase();

  // 1. Прямые маркеры трейлеров и промо в названии или категории
  const trailerWordsRegex = /\b(трейлер[а-я]*|тизер[а-я]*|тизер-трейлер[а-я]*|тизерная|trailer[s]?|teaser[s]?|промо[- ]ролик[а-я]*|отрывок|фрагмент[а-я]*|бэкстейдж|backstage|making[- ]of|создание\s+фильма|как\s+создавался|история\s+создания|фильм\s+о\s+фильме|съемки|съёмки|клип[а-я]*|музыкальный[- ]клип[а-я]*|саундтрек|sneak[- ]peek|first[- ]look|featurette|фан[- ]трейлер[а-я]*|fan[- ]trailer[s]?|концепт[- ]трейлер[а-я]*|concept[- ]trailer[s]?)\b/i;

  if (trailerWordsRegex.test(cleanTitle) || trailerWordsRegex.test(cleanOriginalTitle) || trailerWordsRegex.test(category)) {
    return true;
  }

  // Маркеры в скобках, дефисах или составных фразах
  const subPatterns = [
    'трейлер', 'тизер', 'trailer', 'teaser',
    'промо-ролик', 'промо ролик', 'официальный трейлер', 'русский трейлер',
    'дублированный трейлер', 'финальный трейлер', 'тизер-трейлер', 'концепт-трейлер',
    'concept trailer', 'fan trailer', 'фан-трейлер', 'фан трейлер',
    'создание фильма', 'как создавался', 'история создания', 'фильм о фильме', 'making of',
    'обзор сериала', 'обзор фильма', 'обзор премьеры', 'разбор сериала', 'разбор фильма',
    'разбор концовки', 'разбор сюжета', 'лекция для сна', 'для сна', 'дата выхода',
    'когда выйдет', 'что известно', 'расписание выхода', 'простыми словами',
    'семихатов', 'сурдин', 'горбунов', 'постнаука', 'научпоп', 'visual facts',
    'откуда мы знаем', 'до сих пор никто не понимает', 'которую мы не видим',
    'нерешенных проблем', 'нерешённых проблем', 'теория всего', 'теория струн',
    'дмитрий вибе', 'черные дыры и темная материя', 'темная эпоха вселенной',
    'темная материя пронзает нас', 'пронзает нас'
  ];
  for (const p of subPatterns) {
    if (combinedText.includes(p)) {
      return true;
    }
  }

  // Обзоры, разборы, лекции и вопросы в начале названия
  if (/^(?:создание фильма|как создавался|история создания|фильм о фильме|обзор|разбор|пересказ|рекап|сюжет|подробный разбор|честный обзор|лекция|доклад|что такое|почему|как устроена|как работает|в чем разница|95% вселенной)\b/i.test(cleanTitle)) {
    return true;
  }

  // 2. Фанатские концепт-трейлеры несуществующих фильмов (например фейковый Человек-паук: Новый день)
  const normTitle = cleanTitle.toLowerCase().replace(/[^a-zа-яё0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
  const normOriginal = cleanOriginalTitle.toLowerCase().replace(/[^a-zа-яё0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
  const hasSpiderman = normTitle.includes('человек паук') || normTitle.includes('spider man') || normOriginal.includes('spider man');
  const hasNewDay = normTitle.includes('новый день') || normTitle.includes('brand new day') || normTitle.includes('a new day') || normOriginal.includes('brand new day') || normOriginal.includes('a new day');
  if (hasSpiderman && hasNewDay) {
    return true;
  }
  if (
    normTitle.includes('человек паук новый день') ||
    normTitle.includes('человек паук 4 новый день') ||
    normTitle.includes('spider man brand new day') ||
    normTitle.includes('spider man a new day') ||
    normTitle.includes('spider man 4 new day') ||
    normOriginal.includes('brand new day') ||
    normOriginal.includes('a new day')
  ) {
    return true;
  }

  // 2.5 Игрофильмы, прохождения игр и геймплей-ролики
  const author = (typeof item.author === 'string' ? item.author : '').toLowerCase();
  const gameFootagePatterns = ['игрофильм', 'игро фильм', 'геймплей', 'gameplay', 'walkthrough', 'прохождение игры', 'прохождение без комментариев', 'летсплей', 'letsplay'];
  for (const gp of gameFootagePatterns) {
    if (combinedText.includes(gp) || author.includes(gp)) {
      return true;
    }
  }
  if ((source === 'rutube' || source === 'vkvideo') && genres.toLowerCase().includes('видеоигры')) {
    return true;
  }

  // 3. Проверка длительности для RuTube и VK Видео: видео короче 10 минут (600 сек), позиционируемое как фильм
  if ((source === 'rutube' || source === 'vkvideo') && durationSec > 0 && durationSec < 600) {
    const isEpisode = /сери|сезон|эпизод|выпуск/i.test(cleanTitle);
    if (!isEpisode) {
      return true;
    }
  }

  // 4. Описание, указывающее на промо-материал или трейлер
  if (description) {
    const descLower = description.toLowerCase();
    if (
      descLower.startsWith('трейлер') ||
      descLower.startsWith('тизер') ||
      descLower.startsWith('официальный трейлер') ||
      descLower.startsWith('русский трейлер') ||
      descLower.startsWith('дублированный трейлер') ||
      /\b(смотреть трейлер|смотрите трейлер|официальный дублированный трейлер|главный трейлер|тизер-трейлер)\b/i.test(descLower)
    ) {
      if (durationSec > 0 && durationSec < 900) return true;
      if (descLower.length < 220 && (descLower.includes('трейлер') || descLower.includes('тизер'))) return true;
    }
  }

  return false;
}

export function resolveCanonicalSeriesSeasonsCount(title = '') {
  const norm = normalizeTitle(title).replace(/ё/g, 'е');
  for (const [k, v] of Object.entries(KNOWN_SERIES_SEASONS)) {
    if (norm === k || norm.startsWith(k + ' ') || norm.includes(k)) return v;
  }
  return null;
}

// Тайтлы, где число в конце является частью канонического названия франшизы (не номером сезона)
const PROTECTED_NUMBER_TITLES = [
  'кайдзю номер 8', 'кайдзю №8', 'кайдзю № 8', 'kaiju no. 8', 'kaiju no 8',
  'моб психо 100', 'mob psycho 100',
  '86', 'восемьдесят шесть', 'eighty six', 'eighty-six',
  'зона 88', 'area 88',
  'токио 24-й район', 'tokyo 24th ward',
  'гандам 00', 'gundam 00',
  'вавилон 5', 'babylon 5',
  'ранма 1/2', 'ранма ½', 'ranma 1/2', 'ranma ½',
  '9-1-1', '1984', '2012', '1917', '9', '300', '24'
];

export function extractSeasonNumberFromTitle(rawTitle = '', isSeriesHint = true, rawOrigTitle = '') {
  const combined = `${rawTitle || ''} ${rawOrigTitle || ''}`.trim();
  if (!combined) return 1;
  if (/(?:зв[её]здные\s+войны\s*:\s*видени[яе]|star\s+wars\s*:\s*visions).*(?:девятый\s+джедай|ninth\s+jedi)/i.test(combined)) {
    return 4;
  }

  for (const src of [String(rawTitle || '').trim(), String(rawOrigTitle || '').trim()]) {
    if (!src) continue;
    const mExplicit = src.match(/(?:\[|\(|\b)(?:тв|tv)[\s-]*(\d{1,2})(?:\]|\)|\b)/i)
      || src.match(/(\d{1,2})\s*(?:-?[йяе]|ый|ой)?\s*сезон/i)
      || src.match(/сезон\s*(\d{1,2})/i)
      || src.match(/\bseason\s*(\d{1,2})\b/i)
      || src.match(/\bvolume\s*(\d{1,2})\b/i)
      || src.match(/\b(\d{1,2})(?:nd|rd|th)\s+season\b/i)
      || (/\bsecond\s+season\b/i.test(src) ? [null, '2'] : null)
      || (/\bthird\s+season\b/i.test(src) ? [null, '3'] : null)
      || (/\bfourth\s+season\b/i.test(src) ? [null, '4'] : null)
      || (/\bfifth\s+season\b/i.test(src) ? [null, '5'] : null);
    if (mExplicit && mExplicit[1]) {
      const n = parseInt(mExplicit[1], 10);
      if (n >= 1 && n <= 20) return n;
    }
  }

  if (isSeriesHint) {
    for (const src of [String(rawTitle || '').trim(), String(rawOrigTitle || '').trim()]) {
      if (!src) continue;
      const noYear = src
        .replace(/\s*[\(\[]\s*(?:19|20)\d{2}\s*[\)\]]/g, '')
        .replace(/(?:[:.\-\u2013\u2014/|•]|\s+)(?:часть|part|cour)\s*\d+\s*$/i, '')
        .trim();
      const lowerFull = noYear.toLowerCase().replace(/ё/g, 'е').replace(/\s{2,}/g, ' ').trim();
      if (PROTECTED_NUMBER_TITLES.includes(lowerFull)) continue;

      const mNumBeforeSub = noYear.match(/^(.{2,}?)\s+([2-9]|1[0-2])(?:\s*[:.\-\u2013\u2014]\s*.+)?$/i);
      if (mNumBeforeSub) {
        const baseCand = mNumBeforeSub[1].toLowerCase().replace(/ё/g, 'е').replace(/\s{2,}/g, ' ').trim();
        if (!PROTECTED_NUMBER_TITLES.includes(`${baseCand} ${mNumBeforeSub[2]}`)) {
          const n = parseInt(mNumBeforeSub[2], 10);
          if (n >= 2 && n <= 12) return n;
        }
      }

      const mPart = src.match(/(?:[:.\-\u2013\u2014/|•]|\s+)(?:часть|part|cour)\s*([2-9])\b/i);
      if (mPart) {
        return parseInt(mPart[1], 10) || 2;
      }
      if (/(?:[:.\-\u2013\u2014/|•]|\s+)(?:акт|act)\s*(?:ii|2)\b/i.test(src)) return 2;
      if (/(?:[:.\-\u2013\u2014/|•]|\s+)(?:акт|act)\s*(?:iii|3)\b/i.test(src)) return 3;
      if (/\s+iii$/i.test(noYear)) return 3;
      if (/\s+ii$/i.test(noYear)) return 2;
    }
  }
  return 1;
}

export function normalizeAnimeFranchiseTitle(rawTitle = '', isAnimeOrSeries = true) {
  if (!rawTitle) return '';
  let s = String(rawTitle).trim();

  // Удаляем пометки качества и постеров
  s = s.replace(/\s*постер\s*4[\u004B\u006B\u041A\u043A]/gi, '');
  s = s.replace(/\s*постер/gi, '');
  s = s.replace(/\s*[\(\[]\s*(?:4[\u004B\u006B\u041A\u043A]|Ultra\s*HD|UHD|2160p|1080p|720p|480p|HDR10\+?|HDR|Dolby\s*Vision|BDRip|WEB-DL|Remux).*?[\)\]]/gi, '');

  // Каноническое объединение франшизы «Звёздные Войны: Видения» (включая спин-офф/сезон «Девятый джедай»)
  if (/^зв[её]здные\s+войны\s*:\s*видени[яе]/i.test(s)) {
    return 'Звёздные Войны: Видения';
  }
  if (/^star\s+wars\s*:\s*visions/i.test(s)) {
    return 'Star Wars: Visions';
  }

  if (!isAnimeOrSeries) {
    return s.replace(/\s{2,}/g, ' ').trim();
  }

  // Удаляем год в скобках внутри аниме-сериала (например: «Ранма 1/2 (2024) 3»)
  s = s.replace(/\s*[\(\[]\s*(?:19|20)\d{2}\s*[\)\]]/g, '');

  // 1. Удаляем явные пометки сезона/части/акта/арки в скобках и без скобок (в 2 прохода для составных суффиксов вида «2nd Season Part 2»)
  for (let pass = 0; pass < 2; pass++) {
    s = s.replace(/\s*[\(\[]\s*(?:(?:тв|tv)[\s-]*\d+(?:\s*часть\s*\d+)?|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s*season|(?:second|third|fourth|fifth)\s*season|часть\s*\d+|part\s*\d+|cour\s*\d+|арка\s*[^\)\]]+)\s*[\)\]]/gi, '');
    s = s.replace(/(?:\s*[:.\-\u2013\u2014/|•]\s*|\s+)(?:(?:тв|tv)[\s-]*\d+|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s+season|(?:second|third|fourth|fifth)\s+season)(?:\s*[:.\-\u2013\u2014/|•].*)?$/gi, '');
    s = s.replace(/(?:\s*[:.\-\u2013\u2014/|•]\s*|\s+)(?:сезон|season|cour|часть|part)\s*\d+(?:\s*[:.\-\u2013\u2014/|•].*)?$/gi, '');
    s = s.replace(/(?:\s*[:.\-\u2013\u2014/|•]\s*|\s+)(?:акт|act)\s*(?:i{1,3}|iv|[1-5])(?:\s+\d+)?(?:\s*[:.\-\u2013\u2014/|•].*)?$/gi, '');
    s = s.replace(/\s*:\s*(?:арка\s+.+|финал|the\s+final\s+season|santen\s+sensou-hen|восстаньте\s+из\s+тени)$/gi, '');
    s = s.replace(/\s+x([2-5])$/gi, '');
  }

  // 2. Проверяем защищённые названия с числом, после которых идёт ещё одна цифра сезона
  const lowerClean = s.toLowerCase().replace(/ё/g, 'е').replace(/\s{2,}/g, ' ').trim();
  for (const prot of PROTECTED_NUMBER_TITLES) {
    if (lowerClean === prot) {
      return s.replace(/\s{2,}/g, ' ').trim();
    }
    const protRegex = new RegExp(`^(${prot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\s+(?:[2-9]|1[0-2]|ii|iii|iv)(?:\\s*[:.\\-\u2013\u2014].*)?$`, 'i');
    const mProt = s.match(protRegex);
    if (mProt) {
      return mProt[1].trim();
    }
  }

  // 3. Аниме-сериалы идут строго по сезонам, а не по частям: удаляем хвостовой номер сезона (2..12) в конце названия или перед подзаголовком
  const mSeasonWithSub = s.match(/^(.{2,}?)\s+([2-9]|1[0-2])(?:\s*[:.\-\u2013\u2014]\s*.+)?$/i);
  if (mSeasonWithSub) {
    const basePart = mSeasonWithSub[1].trim();
    const fullLower = s.toLowerCase().replace(/ё/g, 'е').replace(/\s{2,}/g, ' ').trim();
    if (!PROTECTED_NUMBER_TITLES.includes(fullLower) && basePart.length >= 2) {
      s = basePart;
    }
  }

  if (/^ао\s+аси$/i.test(s)) {
    return 'Аой Ашито';
  }

  s = s.replace(/[-\u2013\u2014/|•:]\s*$/, '').trim();
  return s.replace(/\s{2,}/g, ' ').trim();
}


// ==========================================
// 100% ДИНАМИЧЕСКИЙ ДЕТЕКТОР ОЖИДАЕМЫХ РЕЛИЗОВ (БЕЗ СТАТИЧЕСКИХ СПИСКОВ ID/НАЗВАНИЙ)
// ==========================================
function parseDynamicReleaseDate(rawD, yr = 0) {
  if (!rawD) return null;
  const s = String(rawD).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const iso = s.substring(0, 10);
    if (yr > 0 && iso === `${yr}-01-01`) return null;
    const d = new Date(`${iso}T23:59:59`);
    return isNaN(d.getTime()) ? null : d;
  }
  const mDot = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (mDot) {
    const d = new Date(`${mDot[3]}-${mDot[2]}-${mDot[1]}T23:59:59`);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function isMediaUpcomingOrUnreleased(item) {
  if (!item || typeof item !== 'object') return false;

  // 1. Пользовательская активность: если пользователь уже смотрел или отметил просмотр - релиз точно доступен
  const userSt = String(item.user_status || item.bookmark_status || '').toLowerCase().trim();
  if (['completed', 'watching', 'on_hold', 'dropped'].includes(userSt) || Number(item.progress_percent || 0) > 0) {
    return false;
  }

  const now = new Date();
  const currentYear = now.getFullYear();

  const hasReleasedContent = Boolean(
    Number(item.episodes_released || 0) > 0 ||
    (Array.isArray(item.seasons) && item.seasons.length > 0) ||
    (Array.isArray(item.episodes) && item.episodes.length > 0)
  );

  // 2. Будущий календарный год (строго > currentYear)
  const yr = parseInt(item.year, 10) || parseInt(resolveCanonicalYear(item.title || '', '', '', '', item.year), 10) || 0;
  if (yr > currentYear) {
    return true;
  }

  // 3. Проверка точной даты премьеры строго в будущем (> today)
  const dateCandidates = [item.release_date, item.first_air_date, item.premiere, item.digital_release, item.world_premier].filter(Boolean);
  for (const rawD of dateCandidates) {
    const d = parseDynamicReleaseDate(rawD, yr);
    if (d && d > now) {
      return true;
    }
  }

  // 4. Явный статус невышедшего релиза - только если у релиза нет уже вышедших серий/сезонов
  const statusLow = String(item.status || '').toLowerCase().trim();
  const unreleasedStatuses = new Set([
    'anons',
    'анонс',
    'planned',
    'announced',
    'in production',
    'post production',
    'rumored',
    'ожидается',
    'not yet aired',
    'unreleased',
    'upcoming'
  ]);
  if (statusLow && unreleasedStatuses.has(statusLow) && !hasReleasedContent) {
    return true;
  }

  return false;
}
