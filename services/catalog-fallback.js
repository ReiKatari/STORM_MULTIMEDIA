import * as dbModule from "../db.js";
import { normalizeAnimeFranchiseTitle, extractSeasonNumberFromTitle, isTrailerMedia } from "./canonical-media-intel.js";
import { normalizeCanonicalMediaType } from "./quality-intel.js";

export const VERIFIED_CATALOG_FALLBACK = {
  "popular": [
    {
      "id": "tmdb_project_hail_mary",
      "title": "Проект «Конец света»",
      "original_title": "Project Hail Mary",
      "poster": "https://image.tmdb.org/t/p/w500/jucD9FzLjVsFfBiFcSdoLa6rPOl.jpg",
      "year": "2026",
      "rating": 8.6,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Приключения",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Астронавт Райленд Грейс приходит в себя на космическом корабле вдали от Земли и шаг за шагом вспоминает миссию по спасению человечества.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_dune2",
      "title": "Дюна: Часть вторая",
      "original_title": "Dune: Part Two",
      "poster": "https://image.tmdb.org/t/p/w500/8b8R8l88Qje9dn9OE8PY05Nxl1X.jpg",
      "year": "2024",
      "rating": 8.7,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Приключения",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Пол Атрейдес объединяется с Чани и фременами, чтобы отомстить заговорщикам, уничтожившим его семью.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_penguin",
      "title": "Пингвин",
      "original_title": "The Penguin",
      "poster": "https://image.tmdb.org/t/p/w500/25dj85s5VtirRWF6rmO8TpZXHJV.jpg",
      "year": "2024",
      "rating": 8.8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Драма"
      ],
      "source": "lostfilm",
      "description": "Освальд Кобблпот стремится захватить власть в криминальном мире Готэма после событий фильма «Бэтмен».",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_deadpool_wolverine",
      "title": "Дэдпул и Росомаха",
      "original_title": "Deadpool and Wolverine",
      "poster": "https://image.tmdb.org/t/p/w500/4Li3gy8Ga6q0bAz2odg7ZFoRqLy.jpg",
      "year": "2024",
      "rating": 8.1,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Комедия",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Уэйд Уилсон объединяется с угрюмым Росомахой из альтернативной вселенной для спасения мультивселенной.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_shogun",
      "title": "Сёгун",
      "original_title": "Shogun",
      "poster": "https://image.tmdb.org/t/p/w500/cOKLRblbdBtcuf4TkAzsyJpZr23.jpg",
      "year": "2024",
      "rating": 8.9,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "История",
        "Военный"
      ],
      "source": "lostfilm",
      "description": "В Японии начала XVII века английский штурман Джон Блэкторн оказывается втянут в смертельную борьбу феодальных кланов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "rhs_arcane2",
      "title": "Аркейн",
      "original_title": "Arcane",
      "poster": "https://image.tmdb.org/t/p/w500/kVioUjk1SXGWblJNaKsIJcBqUcY.jpg",
      "year": "2021",
      "rating": 9.1,
      "season": 2,
      "seasons_count": 2,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фантастика",
        "Боевик",
        "Драма"
      ],
      "source": "redheadsound",
      "description": "История противостояния городов-близнецов Пилтовера и Зауна и судьбы сестер Вай и Джинкс.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_fallout",
      "title": "Фоллаут",
      "original_title": "Fallout",
      "poster": "https://image.tmdb.org/t/p/w500/7o3XRf31lEtAaRNtgupOGTDD3sP.jpg",
      "year": "2024",
      "rating": 8.5,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фантастика",
        "Приключения",
        "Боевик"
      ],
      "source": "lostfilm",
      "description": "Выходцы из безопасных подземных Убежищ сталкиваются с жестоким и причудливым миром постапокалиптической Пустоши.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_wild_robot",
      "title": "Дикий робот",
      "original_title": "The Wild Robot",
      "poster": "https://image.tmdb.org/t/p/w500/sDTumQBxhIyYbZ9acsTtoLfb5ZG.jpg",
      "year": "2024",
      "rating": 8.5,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Фантастика",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Робот ROZZUM 7134 терпит крушение на необитаемом острове и учится дружить с дикими животными.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_solo_leveling2",
      "title": "Поднятие уровня в одиночку",
      "original_title": "Solo Leveling",
      "poster": "https://image.tmdb.org/t/p/w500/8u56LKz0An8xa9YaFtkxsDKc5N5.jpg",
      "year": "2024",
      "rating": 8.6,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Фэнтези"
      ],
      "source": "anilibria",
      "description": "Путь слабейшего охотника человечества к вершине могущества.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_gladiator2",
      "title": "Гладиатор 2",
      "original_title": "Gladiator II",
      "poster": "https://image.tmdb.org/t/p/w500/6N7F1Ga9m0CTHziA2Fs7BQczaKZ.jpg",
      "year": "2024",
      "rating": 7.9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Приключения",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Спустя годы после гибели Максимуса повзрослевший Луций вынужден выйти на арену Колизея во имя свободы Рима.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_oppenheimer",
      "title": "Оппенгеймер",
      "original_title": "Oppenheimer",
      "poster": "https://image.tmdb.org/t/p/w500/8OQzw8keE6sDNH25sOqPRTxhFTO.jpg",
      "year": "2023",
      "rating": 8.9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Драма",
        "История",
        "Биография"
      ],
      "source": "tmdb",
      "description": "История жизни американского физика Роберта Оппенгеймера и создания первой атомной бомбы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_gentlemen",
      "title": "Джентльмены",
      "original_title": "The Gentlemen",
      "poster": "https://image.tmdb.org/t/p/w500/bpy9uaV0oOlKnEoPzodwrSSUFXg.jpg",
      "year": "2024",
      "rating": 8.2,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Комедия",
        "Боевик"
      ],
      "source": "lostfilm",
      "description": "Эдди Холстед наследует крупное поместье отца и неожиданно узнает, что оно является частью масштабной каннабис-империи.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_interstellar",
      "title": "Интерстеллар",
      "original_title": "Interstellar",
      "poster": "https://image.tmdb.org/t/p/w500/vReLRjDV9XPhiOSEW7QWow4DXwf.jpg",
      "year": "2014",
      "rating": 8.7,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Драма",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Команда исследователей отправляется сквозь червоточину в поисках нового дома для человечества.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_the_boys",
      "title": "Пацаны",
      "original_title": "The Boys",
      "poster": "https://image.tmdb.org/t/p/w500/3NqlBDpWI83TgQ9nmeFwTVxEmtZ.jpg",
      "year": "2019",
      "rating": 8.7,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Боевик",
        "Фантастика",
        "Комедия"
      ],
      "source": "lostfilm",
      "description": "Отряд мстителей противостоит зарвавшимся корпоративным супергероям с сомнительной моралью.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_inside_out_2",
      "title": "Головоломка 2",
      "original_title": "Inside Out 2",
      "poster": "https://image.tmdb.org/t/p/w500/5fXrqBIvatwSuph7nTuSETBQYxm.jpg",
      "year": "2024",
      "rating": 8,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "В голове взрослеющей Райли появляются новые эмоции - Тревожность, Зависть, Стыд и Хандра.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_demon_slayer",
      "title": "Клинок, рассекающий демонов",
      "original_title": "Kimetsu no Yaiba",
      "poster": "https://image.tmdb.org/t/p/w500/zg3GrU3jAoTGxmlGGhkfNYMOHlb.jpg",
      "year": "2019",
      "rating": 8.8,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Сёнэн"
      ],
      "source": "anilibria",
      "description": "Танджиро Камадо сражается с высшими демонами ради исцеления своей сестры.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_substance",
      "title": "Субстанция",
      "original_title": "The Substance",
      "poster": "https://image.tmdb.org/t/p/w500/x3yhBGbTqlAjxM450BANUNCHpOO.jpg",
      "year": "2024",
      "rating": 8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Ужасы",
        "Драма",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Угасающая голливудская звезда принимает экспериментальный препарат, порождающий ее молодую и совершенную версию.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_breaking_bad",
      "title": "Во все тяжкие",
      "original_title": "Breaking Bad",
      "poster": "https://image.tmdb.org/t/p/w500/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg",
      "year": "2008",
      "rating": 9.5,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Криминал",
        "Триллер"
      ],
      "source": "lostfilm",
      "description": "Смертельно больной школьный учитель химии Уолтер Уайт начинает варить кристаллический метамфетамин.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_attack_on_titan",
      "title": "Атака титанов",
      "original_title": "Shingeki no Kyojin",
      "poster": "https://image.tmdb.org/t/p/w500/9whSxgqSW7dPIIMJyM4WG3BYVo7.jpg",
      "year": "2013",
      "rating": 9.2,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Боевик"
      ],
      "source": "anixart",
      "description": "Эпическая борьба остатков человечества за свободу против гигантских титанов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "fanfilm_rick_morty",
      "title": "Рик и Морти",
      "original_title": "Rick and Morty",
      "poster": "https://image.tmdb.org/t/p/w500/6D1NA4IMUFI8lBNuCBUlp7eLYDP.jpg",
      "year": "2013",
      "rating": 8.9,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Комедия",
        "Фантастика",
        "Приключения"
      ],
      "source": "fanfilm4k",
      "description": "Безумные межгалактические приключения дедушки-гения и его неуверенного внука.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_dark_knight",
      "title": "Тёмный рыцарь",
      "original_title": "The Dark Knight",
      "poster": "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
      "year": "2008",
      "rating": 9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Криминал",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Бэтмен поднимает ставки в войне с криминалом Готэма, когда на арену выходит гений хаоса - Джокер.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_spider_verse",
      "title": "Человек-паук: Паутина вселенных",
      "original_title": "Spider-Man: Across the Spider-Verse",
      "poster": "https://image.tmdb.org/t/p/w500/wH0kbTvbrvtlCygso7Ye2ZfGfM1.jpg",
      "year": "2023",
      "rating": 8.8,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Боевик",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Майлз Моралес отправляется в путешествие по мультивселенной, где сталкивается с Обществом пауков.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_boy_heron",
      "title": "Мальчик и птица",
      "original_title": "Kimitachi wa Dou Ikiru ka",
      "poster": "https://image.tmdb.org/t/p/w500/oTmSnrE9MuQMhZkosZRE5bYvstK.jpg",
      "year": "2023",
      "rating": 8.5,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Приключения",
        "Фэнтези"
      ],
      "source": "shikimori",
      "description": "Оскароносная анимационная картина Хаяо Миядзаки о путешествии в волшебный мир.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_your_name",
      "title": "Твоё имя",
      "original_title": "Kimi no Na wa.",
      "poster": "https://image.tmdb.org/t/p/w500/iH2WDCYLIUjc7oPWRT7Kxgxza6k.jpg",
      "year": "2016",
      "rating": 8.9,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Романтика",
        "Драма"
      ],
      "source": "shikimori",
      "description": "Шедевр Макото Синкая о связи двух душ сквозь время и пространство.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "new": [
    {
      "id": "tmdb_project_hail_mary",
      "title": "Проект «Конец света»",
      "original_title": "Project Hail Mary",
      "poster": "https://image.tmdb.org/t/p/w500/jucD9FzLjVsFfBiFcSdoLa6rPOl.jpg",
      "year": "2026",
      "rating": 8.6,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Приключения",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Астронавт Райленд Грейс приходит в себя на космическом корабле вдали от Земли и шаг за шагом вспоминает миссию по спасению человечества.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_avatar_fire_ash",
      "title": "Аватар: Пламя и Пепел",
      "original_title": "Avatar: Fire and Ash",
      "poster": "https://image.tmdb.org/t/p/w500/4Em1KBxw9pWhgQqGREJLdTvseJO.jpg",
      "year": "2025",
      "rating": 7.6,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Приключения",
        "Фэнтези"
      ],
      "source": "tmdb",
      "description": "Джейк Салли и Нейтири сталкиваются с новым враждебным кланом Пандоры на фоне обострившейся борьбы с корпорацией RDA.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_f1_2025",
      "title": "F1",
      "original_title": "F1",
      "poster": "https://image.tmdb.org/t/p/w500/XDDweAK5vyUwCoX1NYbu9HlwFK.jpg",
      "year": "2025",
      "rating": 7.8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Драма",
        "Спорт"
      ],
      "source": "tmdb",
      "description": "Легенда автоспорта Сонни Хейс возвращается в «Формулу-1», чтобы возглавить отстающую команду и наставить молодого пилота.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_sinners",
      "title": "Грешники",
      "original_title": "Sinners",
      "poster": "https://image.tmdb.org/t/p/w500/ZpqkD0DOd6bpLpcV9oBY8YGcRj.jpg",
      "year": "2025",
      "rating": 7.5,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Ужасы",
        "Боевик",
        "Триллер"
      ],
      "source": "tmdb",
      "description": "В 1932 году братья-близнецы Смок и Стэк возвращаются в родной городок в дельте Миссисипи, где сталкиваются с древним злом.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_mickey_17",
      "title": "Микки 17",
      "original_title": "Mickey 17",
      "poster": "https://image.tmdb.org/t/p/w500/884NNRoCyADkpk7pzxpCaSZCzor.jpg",
      "year": "2025",
      "rating": 6.8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Комедия",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Участник экспедиции на ледяную планету Нифльхейм работает «расходником», чье тело после каждой гибели печатают заново.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_superman_2025",
      "title": "Супермен",
      "original_title": "Superman",
      "poster": "https://image.tmdb.org/t/p/w500/nDwJ13v8UugeOfFFJllSup6T7iy.jpg",
      "year": "2025",
      "rating": 7.3,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Приключения",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Кларк Кент ищет баланс между криптонским наследием и человеческим воспитанием, защищая Землю от новых угроз.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_fantastic_four_2025",
      "title": "Фантастическая четвёрка: Первые шаги",
      "original_title": "The Fantastic 4: First Steps",
      "poster": "https://image.tmdb.org/t/p/w500/mFZ01wUqG8ROR9Y9xLreanLqis4.jpg",
      "year": "2025",
      "rating": 6.9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Приключения",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Первая семья супергероев объединяется, чтобы защитить планету от космического пожирателя миров Галактуса.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_thunderbolts_2025",
      "title": "Громовержцы*",
      "original_title": "Thunderbolts*",
      "poster": "https://image.tmdb.org/t/p/w500/aTmfXAF8tkFXU9udPPtfooX4GJr.jpg",
      "year": "2025",
      "rating": 7.3,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Фантастика",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Команда антигероев с непростым прошлым вынуждена работать сообща ради выполнения опасной секретной миссии.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_28_years_later",
      "title": "28 лет спустя",
      "original_title": "28 Years Later",
      "poster": "https://image.tmdb.org/t/p/w500/1GPXjQNumrQp5TSfdWxGvIhxYL9.jpg",
      "year": "2025",
      "rating": 6.6,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Ужасы",
        "Триллер",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Спустя почти три десятилетия после вспышки вируса ярости выжившие на изолированном острове сталкиваются с новым ужасом.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_housemaid_2025",
      "title": "Горничная",
      "original_title": "The Housemaid",
      "poster": "https://image.tmdb.org/t/p/w500/l9G0cHotnQRYJNJSBNdMjfwb5Fd.jpg",
      "year": "2025",
      "rating": 7.2,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Детектив",
        "Триллер"
      ],
      "source": "tmdb",
      "description": "Милли устраивается горничной в роскошный особняк состоятельной семьи и постепенно раскрывает мрачные тайны хозяев.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_mobland_2025",
      "title": "Гангстерленд",
      "original_title": "MobLand",
      "poster": "https://image.tmdb.org/t/p/w500/vuKwmIVw6lClfzOtGzakhl47mjA.jpg",
      "year": "2025",
      "rating": 8.7,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Две враждующие лондонские криминальные семьи вступают в беспощадную войну за влияние, способную разрушить их империи.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_the_pitt_2025",
      "title": "Больница Питт",
      "original_title": "The Pitt",
      "poster": "https://image.tmdb.org/t/p/w500/qNABFhduyxg5gvzFuuSPFRh2uls.jpg",
      "year": "2025",
      "rating": 8.7,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма"
      ],
      "source": "tmdb",
      "description": "Напряженная смена врачей отделения неотложной помощи в Питтсбурге, где каждая минута решает судьбы пациентов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_dexter_resurrection_2025",
      "title": "Декстер: Воскрешение",
      "original_title": "Dexter: Resurrection",
      "poster": "https://image.tmdb.org/t/p/w500/7J05yDafVgtM9G4GQcWH0zi4exW.jpg",
      "year": "2025",
      "rating": 8.6,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Драма",
        "Детектив"
      ],
      "source": "tmdb",
      "description": "Выйдя из комы, Декстер Морган отправляется в Нью-Йорк на поиски пропавшего сына Гаррисона.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_knight_seven_kingdoms_2026",
      "title": "Рыцарь Семи Королевств",
      "original_title": "A Knight of the Seven Kingdoms",
      "poster": "https://image.tmdb.org/t/p/w500/2b8iO1xalT46apE20IGS3gt0qjC.jpg",
      "year": "2026",
      "rating": 8.4,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Фэнтези",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "За сто лет до событий «Игры престолов» благородный межевой рыцарь сир Дункан Высокий и его оруженосец Эгг странствуют по Вестеросу.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_daredevil_born_again_2025",
      "title": "Сорвиголова: Рождённый заново",
      "original_title": "Daredevil: Born Again",
      "poster": "https://image.tmdb.org/t/p/w500/8WriKzjD9mx2CSuhUVhu1GW9yy6.jpg",
      "year": "2025",
      "rating": 8.1,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Боевик",
        "Криминал",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Адвокат Мэтт Мёрдок вновь надевает костюм Сорвиголовы, когда Уилсон Фиск начинает борьбу за кресло мэра Нью-Йорка.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_yellowstone_marshals_2026",
      "title": "Йеллоустоун: Маршалы",
      "original_title": "Marshals",
      "poster": "https://image.tmdb.org/t/p/w500/faJYIqgKoMDqDhdlvKYkbthkN5B.jpg",
      "year": "2026",
      "rating": 8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Криминал",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Кейси Даттон покидает ранчо Йеллоустоун и поступает на службу в ряды федеральных маршалов США.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_terminal_list_dark_wolf_2025",
      "title": "Список смертников: Тёмный волк",
      "original_title": "The Terminal List: Dark Wolf",
      "poster": "https://image.tmdb.org/t/p/w500/lKUJ5nhURs6Gj1cCFTa5As7FuJV.jpg",
      "year": "2025",
      "rating": 7.7,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Боевик",
        "Драма",
        "Триллер"
      ],
      "source": "tmdb",
      "description": "Спецназовец ВМС США Бен Эдвардс оказывается втянут в опасные тайные операции разведки.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_zootopia_2",
      "title": "Зверополис 2",
      "original_title": "Zootopia 2",
      "poster": "https://image.tmdb.org/t/p/w500/j29hoRvpGshWDaOBVIogkRpi6JS.jpg",
      "year": "2025",
      "rating": 7.6,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Детектив",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Джуди Хоппс и Ник Уайлд расследуют дело таинственной рептилии, перевернувшей жизнь мегаполиса.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_hoppers_2026",
      "title": "Прыгуны",
      "original_title": "Hoppers",
      "poster": "https://image.tmdb.org/t/p/w500/4eqr5LZH122BiU9hboXHZxX8bBl.jpg",
      "year": "2026",
      "rating": 8.1,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Фантастика",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Мейбл переносит свое сознание в роботизированного бобра, чтобы раскрыть секреты дикого мира животных.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_super_mario_galaxy_2026",
      "title": "Супер Марио: Галактическое кино",
      "original_title": "The Super Mario Galaxy Movie",
      "poster": "https://image.tmdb.org/t/p/w500/qKKstbeafWIjmZqTwAqt3brDNs1.jpg",
      "year": "2026",
      "rating": 8.1,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Приключения",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Марио вместе с друзьями и Йоши отправляется в космическое путешествие, чтобы остановить новый союз злодеев.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_demon_slayer_infinity_castle_2025",
      "title": "Истребитель демонов: Бесконечный замок",
      "original_title": "Kimetsu no Yaiba: Mugenjou-hen",
      "poster": "https://image.tmdb.org/t/p/w500/rz1jMKpu4rq2wiKMyILF06aiSwP.jpg",
      "year": "2025",
      "rating": 8.8,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Фэнтези"
      ],
      "source": "tmdb",
      "description": "Столпы и бойцы Корпуса истребителей демонов попадают в Бесконечный замок для решающей битвы с Музаном Кибуцудзи.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_sakamoto_days_2025",
      "title": "Дни Сакамото",
      "original_title": "Sakamoto Days",
      "poster": "https://image.tmdb.org/t/p/w500/n4rnqHvQS7kalbTmodV2DQ6agaM.jpg",
      "year": "2025",
      "rating": 8,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Комедия",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Легендарный киллер Таро Сакамото ушел на покой ради семьи, но прошлое настигает его в собственном магазине.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_gachiakuta_2025",
      "title": "Гачиакута",
      "original_title": "Gachiakuta",
      "poster": "https://image.tmdb.org/t/p/w500/qU5hJXaY6IjDqBrlDaAhlbPvXVU.jpg",
      "year": "2025",
      "rating": 8.5,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Фэнтези"
      ],
      "source": "tmdb",
      "description": "Ложно обвиненный юноша Рудо сброшен в Бездну, где пробуждает особую силу и вступает в ряды Уборщиков.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_medalist_2025",
      "title": "Медалистка",
      "original_title": "Medalist",
      "poster": "https://image.tmdb.org/t/p/w500/7I4EUUTrnfclYIfuaEuSftaXWJx.jpg",
      "year": "2025",
      "rating": 8.2,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Спорт"
      ],
      "source": "tmdb",
      "description": "Бывший фигурист Цукаса берется тренировать упорную школьницу Инори на пути к олимпийскому золоту.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "movies": [
    {
      "id": "tmdb_sinners",
      "title": "Грешники",
      "original_title": "Sinners",
      "poster": "https://image.tmdb.org/t/p/w500/ZpqkD0DOd6bpLpcV9oBY8YGcRj.jpg",
      "year": "2025",
      "rating": 7.5,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Ужасы",
        "Боевик",
        "Триллер"
      ],
      "source": "tmdb",
      "description": "В 1932 году братья-близнецы Смок и Стэк возвращаются в родной городок в дельте Миссисипи, где сталкиваются с древним злом.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_dune2",
      "title": "Дюна: Часть вторая",
      "original_title": "Dune: Part Two",
      "poster": "https://image.tmdb.org/t/p/w500/8b8R8l88Qje9dn9OE8PY05Nxl1X.jpg",
      "year": "2024",
      "rating": 8.7,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Приключения",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Пол Атрейдес объединяется с Чани и фременами, чтобы отомстить заговорщикам, уничтожившим его семью.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_oppenheimer",
      "title": "Оппенгеймер",
      "original_title": "Oppenheimer",
      "poster": "https://image.tmdb.org/t/p/w500/8OQzw8keE6sDNH25sOqPRTxhFTO.jpg",
      "year": "2023",
      "rating": 8.9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Драма",
        "История",
        "Биография"
      ],
      "source": "tmdb",
      "description": "История жизни американского физика Роберта Оппенгеймера и создания первой атомной бомбы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_deadpool_wolverine",
      "title": "Дэдпул и Росомаха",
      "original_title": "Deadpool and Wolverine",
      "poster": "https://image.tmdb.org/t/p/w500/4Li3gy8Ga6q0bAz2odg7ZFoRqLy.jpg",
      "year": "2024",
      "rating": 8.1,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Комедия",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Уэйд Уилсон объединяется с угрюмым Росомахой из альтернативной вселенной для спасения мультивселенной.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_gladiator2",
      "title": "Гладиатор 2",
      "original_title": "Gladiator II",
      "poster": "https://image.tmdb.org/t/p/w500/6N7F1Ga9m0CTHziA2Fs7BQczaKZ.jpg",
      "year": "2024",
      "rating": 7.9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Приключения",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Спустя годы после гибели Максимуса повзрослевший Луций вынужден выйти на арену Колизея во имя свободы Рима.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_interstellar",
      "title": "Интерстеллар",
      "original_title": "Interstellar",
      "poster": "https://image.tmdb.org/t/p/w500/vReLRjDV9XPhiOSEW7QWow4DXwf.jpg",
      "year": "2014",
      "rating": 8.7,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Драма",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Команда исследователей отправляется сквозь червоточину в поисках нового дома для человечества.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_substance",
      "title": "Субстанция",
      "original_title": "The Substance",
      "poster": "https://image.tmdb.org/t/p/w500/x3yhBGbTqlAjxM450BANUNCHpOO.jpg",
      "year": "2024",
      "rating": 8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Ужасы",
        "Драма",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Угасающая голливудская звезда принимает экспериментальный препарат, порождающий ее молодую и совершенную версию.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_alien_romulus",
      "title": "Чужой: Ромул",
      "original_title": "Alien: Romulus",
      "poster": "https://image.tmdb.org/t/p/w500/A2CU4WbCZlkYbz9gEFIpchlIGpq.jpg",
      "year": "2024",
      "rating": 7.8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Ужасы",
        "Фантастика",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Группа молодых колонистов исследует заброшенную космическую станцию и сталкивается с самой смертоносной формой жизни.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_furiosa",
      "title": "Фуриоса: Хроники Безумного Макса",
      "original_title": "Furiosa: A Mad Max Saga",
      "poster": "https://image.tmdb.org/t/p/w500/23oJFM6z4sGPgyIfPyJjcIGMsCz.jpg",
      "year": "2024",
      "rating": 7.9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Приключения",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "История юной воительницы Фуриосы, похищенной ордой байкеров Дементуса в постапокалиптической Пустоши.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_civil_war",
      "title": "Падение империи",
      "original_title": "Civil War",
      "poster": "https://image.tmdb.org/t/p/w500/sh7Rg8Er3tFcN9BpKIPOMvALgZd.jpg",
      "year": "2024",
      "rating": 7.6,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Драма",
        "Триллер"
      ],
      "source": "tmdb",
      "description": "Группа военных журналистов пробирается через охваченные гражданской войной США к Вашингтону.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_dark_knight",
      "title": "Тёмный рыцарь",
      "original_title": "The Dark Knight",
      "poster": "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
      "year": "2008",
      "rating": 9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Криминал",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Бэтмен поднимает ставки в войне с криминалом Готэма, когда на арену выходит гений хаоса - Джокер.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_inception",
      "title": "Начало",
      "original_title": "Inception",
      "poster": "https://image.tmdb.org/t/p/w500/edv5CZvWj09upOsy2Y6IwDhK8bt.jpg",
      "year": "2010",
      "rating": 8.8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Фантастика",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Мастер проникновения в сны получает сложнейшее задание: не украсть мысль, а внедрить новую.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_matrix",
      "title": "Матрица",
      "original_title": "The Matrix",
      "poster": "https://image.tmdb.org/t/p/w500/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg",
      "year": "1999",
      "rating": 8.7,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Хакер Нео узнает, что весь окружающий его мир - иллюзия, созданная разумными машинами.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_fight_club",
      "title": "Бойцовский клуб",
      "original_title": "Fight Club",
      "poster": "https://image.tmdb.org/t/p/w500/66RvLrRJTm4J8l3uHXWF09AICol.jpg",
      "year": "1999",
      "rating": 8.8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Драма",
        "Триллер"
      ],
      "source": "tmdb",
      "description": "Страдающий бессонницей клерк и харизматичный торговец мылом создают подпольный бойцовский клуб.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_pulp_fiction",
      "title": "Криминальное чтиво",
      "original_title": "Pulp Fiction",
      "poster": "https://image.tmdb.org/t/p/w500/qvbfoyW2zaI15c0quUfF6CRGH4H.jpg",
      "year": "1994",
      "rating": 8.9,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Криминал",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Культовые философские диалоги и переплетенные криминальные истории Лос-Анджелеса от Квентина Тарантино.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_blade_runner_2049",
      "title": "Бегущий по лезвию 2049",
      "original_title": "Blade Runner 2049",
      "poster": "https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg",
      "year": "2017",
      "rating": 8.5,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Драма",
        "Детектив"
      ],
      "source": "tmdb",
      "description": "Офицер полиции К раскапывает давно погребенную тайну, способную повергнуть остатки общества в хаос.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_avatar_way_water",
      "title": "Аватар: Путь воды",
      "original_title": "Avatar: The Way of Water",
      "poster": "https://image.tmdb.org/t/p/w500/t6HIqrRAclMCA60NsSmeqe9RmNV.jpg",
      "year": "2022",
      "rating": 8,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Фантастика",
        "Боевик",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Джейк Салли и Нейтири защищают свою семью и океанские рифы Пандоры от вернувшихся людей.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_poor_things",
      "title": "Бедные-несчастные",
      "original_title": "Poor Things",
      "poster": "https://image.tmdb.org/t/p/w500/kCGlIMHnOm8JPXq3rXM6c5wMxcT.jpg",
      "year": "2023",
      "rating": 8.2,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Комедия",
        "Фэнтези",
        "Романтика"
      ],
      "source": "tmdb",
      "description": "Невероятная эволюция Беллы Бакстер, молодой женщины, возвращенной к жизни гениальным ученым.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_monkey_man",
      "title": "Манкимэн",
      "original_title": "Monkey Man",
      "poster": "https://image.tmdb.org/t/p/w500/Akljl9PvgSchO5p4ton4SDz0zzo.jpg",
      "year": "2024",
      "rating": 7.5,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Триллер"
      ],
      "source": "tmdb",
      "description": "Парень в маске обезьяны выходит на тропу беспощадной мести продажным лидерам индийского мегаполиса.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_batman_2022",
      "title": "Бэтмен",
      "original_title": "The Batman",
      "poster": "https://image.tmdb.org/t/p/w500/74xTEgt7R36Fpooo50r9T25onhq.jpg",
      "year": "2022",
      "rating": 8.1,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Криминал",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Брюс Уэйн во второй год своей борьбы с преступностью расследует серию убийств чиновников Готэма Загадочником.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_top_gun_maverick",
      "title": "Топ Ган: Мэверик",
      "original_title": "Top Gun: Maverick",
      "poster": "https://image.tmdb.org/t/p/w500/62HCnUTziyWcpDaBO2i1DX17ljH.jpg",
      "year": "2022",
      "rating": 8.3,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Пит Митчелл обучает выпускников элитной летной школы для выполнения смертельно опасной секретной миссии.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_spider_no_way_home",
      "title": "Человек-паук: Нет пути домой",
      "original_title": "Spider-Man: No Way Home",
      "poster": "https://image.tmdb.org/t/p/w500/uJYYizSuA9Y3DCs0qS4qWvHfZg4.jpg",
      "year": "2021",
      "rating": 8.2,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Приключения",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Личность Человека-паука раскрыта, и заклинание Доктора Стрэнджа открывает проход злодеям из других вселенных.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_godzilla_minus_one",
      "title": "Годзилла: Минус один",
      "original_title": "Gojira -1.0",
      "poster": "https://image.tmdb.org/t/p/w500/hkxxMIGaiCTmrEArK7J56JTKUlB.jpg",
      "year": "2023",
      "rating": 8.3,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Боевик",
        "Фантастика",
        "Драма"
      ],
      "source": "tmdb",
      "description": "В послевоенной разрушенной Японии внезапно появляется гигантский монстр Годзилла, повергая страну в минус.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_challengers",
      "title": "Претенденты",
      "original_title": "Challengers",
      "poster": "https://image.tmdb.org/t/p/w500/9ze8vGFNZVy5ZWxHMeil79KntqK.jpg",
      "year": "2024",
      "rating": 7.7,
      "media_type": "movie",
      "category": "Фильм",
      "genres": [
        "Драма",
        "Мелодрама",
        "Спорт"
      ],
      "source": "tmdb",
      "description": "Напряженный любовный треугольник и ожесточенное соперничество трех теннисистов на корте и в жизни.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "series": [
    {
      "id": "lostfilm_gentlemen",
      "title": "Джентльмены",
      "original_title": "The Gentlemen",
      "poster": "https://image.tmdb.org/t/p/w500/bpy9uaV0oOlKnEoPzodwrSSUFXg.jpg",
      "year": "2024",
      "rating": 8.2,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Комедия",
        "Боевик"
      ],
      "source": "lostfilm",
      "description": "Эдди Холстед наследует крупное поместье отца и неожиданно узнает, что оно является частью масштабной каннабис-империи.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_penguin",
      "title": "Пингвин",
      "original_title": "The Penguin",
      "poster": "https://image.tmdb.org/t/p/w500/25dj85s5VtirRWF6rmO8TpZXHJV.jpg",
      "year": "2024",
      "rating": 8.8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Драма"
      ],
      "source": "lostfilm",
      "description": "Освальд Кобблпот стремится захватить власть в криминальном мире Готэма после событий фильма «Бэтмен».",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_shogun",
      "title": "Сёгун",
      "original_title": "Shogun",
      "poster": "https://image.tmdb.org/t/p/w500/cOKLRblbdBtcuf4TkAzsyJpZr23.jpg",
      "year": "2024",
      "rating": 8.9,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "История",
        "Военный"
      ],
      "source": "lostfilm",
      "description": "В Японии начала XVII века английский штурман Джон Блэкторн оказывается втянут в смертельную борьбу феодальных кланов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_fallout",
      "title": "Фоллаут",
      "original_title": "Fallout",
      "poster": "https://image.tmdb.org/t/p/w500/7o3XRf31lEtAaRNtgupOGTDD3sP.jpg",
      "year": "2024",
      "rating": 8.5,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фантастика",
        "Приключения",
        "Боевик"
      ],
      "source": "lostfilm",
      "description": "Выходцы из безопасных подземных Убежищ сталкиваются с жестоким и причудливым миром постапокалиптической Пустоши.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_the_boys",
      "title": "Пацаны",
      "original_title": "The Boys",
      "poster": "https://image.tmdb.org/t/p/w500/3NqlBDpWI83TgQ9nmeFwTVxEmtZ.jpg",
      "year": "2019",
      "rating": 8.7,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Боевик",
        "Фантастика",
        "Комедия"
      ],
      "source": "lostfilm",
      "description": "Отряд мстителей противостоит зарвавшимся корпоративным супергероям с сомнительной моралью.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_house_dragon",
      "title": "Дом Дракона",
      "original_title": "House of the Dragon",
      "poster": "https://image.tmdb.org/t/p/w500/7QMsOTMUswlwxJP0rTTZfmz2tX2.jpg",
      "year": "2022",
      "rating": 8.4,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фэнтези",
        "Драма",
        "Боевик"
      ],
      "source": "lostfilm",
      "description": "Кровопролитная гражданская война «Танец драконов» за Железный трон между ветвями дома Таргариенов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_last_of_us",
      "title": "Одни из нас",
      "original_title": "The Last of Us",
      "poster": "https://image.tmdb.org/t/p/w500/69loIrm9JPpPRE3Akw4yRoitSYn.jpg",
      "year": "2023",
      "rating": 8.8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Ужасы",
        "Фантастика"
      ],
      "source": "lostfilm",
      "description": "Закаленный контрабандист Джоэл сопровождает 14-летнюю Элли через разрушенные США с надеждой спасти мир.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_breaking_bad",
      "title": "Во все тяжкие",
      "original_title": "Breaking Bad",
      "poster": "https://image.tmdb.org/t/p/w500/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg",
      "year": "2008",
      "rating": 9.5,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Криминал",
        "Триллер"
      ],
      "source": "lostfilm",
      "description": "Смертельно больной школьный учитель химии Уолтер Уайт начинает варить кристаллический метамфетамин.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_game_thrones",
      "title": "Игра престолов",
      "original_title": "Game of Thrones",
      "poster": "https://image.tmdb.org/t/p/w500/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg",
      "year": "2011",
      "rating": 9.2,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фэнтези",
        "Драма",
        "Приключения"
      ],
      "source": "lostfilm",
      "description": "Благородные семьи Вестероса ведут смертельную борьбу за контроль над Семью Королевствами.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_stranger_things",
      "title": "Очень странные дела",
      "original_title": "Stranger Things",
      "poster": "https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg",
      "year": "2016",
      "rating": 8.7,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фантастика",
        "Ужасы",
        "Драма"
      ],
      "source": "lostfilm",
      "description": "В тихом городке Хоукинс исчезает мальчик, а его друзья встречают девочку с невероятными способностями.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_dark",
      "title": "Тьма",
      "original_title": "Dark",
      "poster": "https://image.tmdb.org/t/p/w500/apbrbWs8M9lyOpJYU5WXrpFbk1Z.jpg",
      "year": "2017",
      "rating": 8.8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фантастика",
        "Драма",
        "Детектив"
      ],
      "source": "lostfilm",
      "description": "Исчезновение двух детей в немецком городке Винден обнажает запутанные связи и тайну путешествий во времени.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_true_detective",
      "title": "Настоящий детектив",
      "original_title": "True Detective",
      "poster": "https://image.tmdb.org/t/p/w500/1p60ehq2diow72QQC8pyppfexky.jpg",
      "year": "2014",
      "rating": 8.9,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Детектив",
        "Криминал"
      ],
      "source": "lostfilm",
      "description": "Антология глубоких психологических и философских расследований запутанных ритуальных преступлений.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_severance",
      "title": "Разделение",
      "original_title": "Severance",
      "poster": "https://image.tmdb.org/t/p/w500/Ag7gBPnh8Cpn5xvCdPPA4RJRN1L.jpg",
      "year": "2022",
      "rating": 8.7,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фантастика",
        "Триллер",
        "Детектив"
      ],
      "source": "lostfilm",
      "description": "Сотрудники корпорации соглашаются на операцию, разделяющую рабочие воспоминания и личную жизнь.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_silo2",
      "title": "Укрытие",
      "original_title": "Silo",
      "poster": "https://image.tmdb.org/t/p/w500/gRkvq6FgiGRdtCwhVIozaUqhoDL.jpg",
      "year": "2023",
      "rating": 8.3,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Фантастика",
        "Драма",
        "Триллер"
      ],
      "source": "lostfilm",
      "description": "Тысячи людей живут в 144-этажном подземном бункере, где никто не помнит, почему внешний мир смертельно опасен.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_slow_horses",
      "title": "Медленные лошади",
      "original_title": "Slow Horses",
      "poster": "https://image.tmdb.org/t/p/w500/2dz0K9L0vlktzOH8shi10C6tiHe.jpg",
      "year": "2022",
      "rating": 8.4,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Триллер",
        "Драма",
        "Комедия"
      ],
      "source": "lostfilm",
      "description": "Опальные агенты британской разведки MI5 под руководством невыносимого Джексона Лэма расследуют заговоры.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_fargo",
      "title": "Фарго",
      "original_title": "Fargo",
      "poster": "https://image.tmdb.org/t/p/w500/r8HpRhKl5q0kiNehdjVOmTC7K7p.jpg",
      "year": "2014",
      "rating": 8.8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Драма",
        "Комедия"
      ],
      "source": "lostfilm",
      "description": "Криминальная антология, полная черного юмора, эксцентричных персонажей и смертельных случайностей на Среднем Западе.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_chernobyl",
      "title": "Чернобыль",
      "original_title": "Chernobyl",
      "poster": "https://image.tmdb.org/t/p/w500/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg",
      "year": "2019",
      "rating": 9.4,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "История"
      ],
      "source": "lostfilm",
      "description": "Хроника катастрофы на Чернобыльской АЭС в 1986 году и подвиг людей, боровшихся за предотвращение худшего.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_sherlock",
      "title": "Шерлок",
      "original_title": "Sherlock",
      "poster": "https://image.tmdb.org/t/p/w500/j1OzoewUK3fA7bjMX8oB1mwyG1P.jpg",
      "year": "2010",
      "rating": 9.1,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Детектив",
        "Драма",
        "Криминал"
      ],
      "source": "lostfilm",
      "description": "Современная версия приключений легендарного сыщика Шерлока Холмса и доктора Джона Ватсона в Лондоне XXI века.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_peaky_blinders",
      "title": "Острые козырьки",
      "original_title": "Peaky Blinders",
      "poster": "https://image.tmdb.org/t/p/w500/vUUqzWa2LnHIVqkaKVlVGkVcZIW.jpg",
      "year": "2013",
      "rating": 8.8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Криминал",
        "Драма"
      ],
      "source": "lostfilm",
      "description": "Британская криминальная династия Шелби в Бирмингеме 1920-х годов стремится к вершинам власти.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_better_call_saul",
      "title": "Лучше звоните Солу",
      "original_title": "Better Call Saul",
      "poster": "https://image.tmdb.org/t/p/w500/o2jgxiP6PNaZQzlql8DgouwTBvz.jpg",
      "year": "2015",
      "rating": 9,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Криминал"
      ],
      "source": "lostfilm",
      "description": "Превращение мелкого адвоката Джимми Макгилла в беспринципного защитника криминального мира Сола Гудмана.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_succession",
      "title": "Наследники",
      "original_title": "Succession",
      "poster": "https://image.tmdb.org/t/p/w500/5vZjUwl2NxNJY2cH7e8tmXdIjBA.jpg",
      "year": "2018",
      "rating": 8.9,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма"
      ],
      "source": "lostfilm",
      "description": "Безжалостная борьба за власть и контроль над глобальным медиаконгломератом внутри влиятельной семьи Рой.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_vikings",
      "title": "Викинги",
      "original_title": "Vikings",
      "poster": "https://image.tmdb.org/t/p/w500/1de3R902B5EEMmohBQsExd5V87Y.jpg",
      "year": "2013",
      "rating": 8.6,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Боевик",
        "Драма",
        "История"
      ],
      "source": "lostfilm",
      "description": "Восхождение легендарного вождя викингов Рагнара Лодброка от простого фермера до короля.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_bear",
      "title": "Медведь",
      "original_title": "The Bear",
      "poster": "https://image.tmdb.org/t/p/w500/moFSxli4RPhKtCU26WyW6tJj0Vm.jpg",
      "year": "2022",
      "rating": 8.6,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Драма",
        "Комедия"
      ],
      "source": "lostfilm",
      "description": "Талантливый шеф-повар возвращается в Чикаго, чтобы спасти семейную забегаловку после трагедии.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "lostfilm_from",
      "title": "Извне",
      "original_title": "From",
      "poster": "https://image.tmdb.org/t/p/w500/dFJ8exnjJoEfTlHoR58L4OlTSEu.jpg",
      "year": "2022",
      "rating": 8,
      "media_type": "series",
      "category": "Сериал",
      "genres": [
        "Ужасы",
        "Фантастика",
        "Драма"
      ],
      "source": "lostfilm",
      "description": "Загадочный город-ловушка посреди леса, пленники которого каждую ночь спасаются от жутких ночных существ.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "cartoons": [
    {
      "id": "tmdb_wild_robot",
      "title": "Дикий робот",
      "original_title": "The Wild Robot",
      "poster": "https://image.tmdb.org/t/p/w500/sDTumQBxhIyYbZ9acsTtoLfb5ZG.jpg",
      "year": "2024",
      "rating": 8.5,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Фантастика",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Робот ROZZUM 7134 терпит крушение на необитаемом острове и учится дружить с дикими животными.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_inside_out_2",
      "title": "Головоломка 2",
      "original_title": "Inside Out 2",
      "poster": "https://image.tmdb.org/t/p/w500/5fXrqBIvatwSuph7nTuSETBQYxm.jpg",
      "year": "2024",
      "rating": 8,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "В голове взрослеющей Райли появляются новые эмоции - Тревожность, Зависть, Стыд и Хандра.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_spider_verse",
      "title": "Человек-паук: Паутина вселенных",
      "original_title": "Spider-Man: Across the Spider-Verse",
      "poster": "https://image.tmdb.org/t/p/w500/wH0kbTvbrvtlCygso7Ye2ZfGfM1.jpg",
      "year": "2023",
      "rating": 8.8,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Боевик",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Майлз Моралес отправляется в путешествие по мультивселенной, где сталкивается с Обществом пауков.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_despicable_me_4",
      "title": "Гадкий я 4",
      "original_title": "Despicable Me 4",
      "poster": "https://image.tmdb.org/t/p/w500/tHqeQqruCLFA0CO7gzyyHoZlZgo.jpg",
      "year": "2024",
      "rating": 7.4,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Грю и его семья сталкиваются с новым мстительным врагом Максимом Ле Малем и супер-миньонами.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_kung_fu_panda_4",
      "title": "Кунг-фу Панда 4",
      "original_title": "Kung Fu Panda 4",
      "poster": "https://image.tmdb.org/t/p/w500/kDp1vUBnMpe8ak4rjgl3cLELqjU.jpg",
      "year": "2024",
      "rating": 7.3,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Боевик",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "По готовится стать Духовным лидером Долины Мира и находит преемницу в лице хитрой лисицы Чжэнь.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_puss_in_boots_2",
      "title": "Кот в сапогах: Последнее желание",
      "original_title": "Puss in Boots: The Last Wish",
      "poster": "https://image.tmdb.org/t/p/w500/kuf6dutpsT0vSVehic3EZIqkOBt.jpg",
      "year": "2022",
      "rating": 8.4,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Приключения",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Потратив восемь из девяти жизней, легендарный Кот в сапогах отправляется на поиски Звезды Желаний.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_moana_2",
      "title": "Моана 2",
      "original_title": "Moana 2",
      "poster": "https://image.tmdb.org/t/p/w500/wrg0C7sw1T1ogXvS8P4kiawY9xv.jpg",
      "year": "2024",
      "rating": 7.5,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Приключения",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Моана получает зов от предков и вместе с Мауи отправляется в опасные дальние воды Океании.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_wall_e",
      "title": "ВАЛЛ-И",
      "original_title": "WALL-E",
      "poster": "https://image.tmdb.org/t/p/w500/uR79KoBwDMz1qbxwmuY0bpcDYtf.jpg",
      "year": "2008",
      "rating": 8.7,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Фантастика",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Трогательный робот-мусорщик ВАЛЛ-И отправляется в космос вслед за прекрасной Евой.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_up",
      "title": "Вверх",
      "original_title": "Up",
      "poster": "https://image.tmdb.org/t/p/w500/47DEnHvvLCOPLPG7QpM8mXLCJG5.jpg",
      "year": "2009",
      "rating": 8.6,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Приключения",
        "Драма"
      ],
      "source": "tmdb",
      "description": "78-летний Карл Фредриксен привязывает тысячи воздушных шаров к дому и улетает в Южную Америку.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_coco",
      "title": "Тайна Коко",
      "original_title": "Coco",
      "poster": "https://image.tmdb.org/t/p/w500/jvYsGaUqN8ymH696kRfVJjJ3GIl.jpg",
      "year": "2017",
      "rating": 8.7,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Семейный",
        "Фэнтези"
      ],
      "source": "tmdb",
      "description": "Юный музыкант Мигель случайно попадает в красочный Мир Мертвых, чтобы разгадать семейную тайну.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_ratatouille",
      "title": "Рататуй",
      "original_title": "Ratatouille",
      "poster": "https://image.tmdb.org/t/p/w500/ojJnDAWLy656Lx9ksj6nP7ubQjq.jpg",
      "year": "2007",
      "rating": 8.6,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Крыс Реми с утонченным вкусом мечтает стать великим шеф-поваром лучшего ресторана Парижа.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_lion_king",
      "title": "Король Лев",
      "original_title": "The Lion King",
      "poster": "https://image.tmdb.org/t/p/w500/4pnTGyQqccNYmjmr8aAS8lvDvBy.jpg",
      "year": "1994",
      "rating": 8.8,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Драма",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Львенок Симба проходит тернистый путь изгнания и взросления, чтобы вернуть трон Земель Прайда.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_how_to_train_dragon",
      "title": "Как приручить дракона",
      "original_title": "How to Train Your Dragon",
      "poster": "https://image.tmdb.org/t/p/w500/cMUmeDM2QRlSOAK9onB8PhXtdZJ.jpg",
      "year": "2010",
      "rating": 8.6,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Фэнтези",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Юный викинг Иккинг находит общий язык с самым грозным драконом - Ночной Фурией по имени Беззубик.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_zootopia",
      "title": "Зверополис",
      "original_title": "Zootopia",
      "poster": "https://image.tmdb.org/t/p/w500/5qcww3ZqlpCqPrUessuFkdwsDL2.jpg",
      "year": "2016",
      "rating": 8.3,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Детектив"
      ],
      "source": "tmdb",
      "description": "Крольчиха-полицейский Джуди Хоппс и хитрый лис Ник Уайлд расследуют заговор в мегаполисе животных.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_shrek",
      "title": "Шрэк",
      "original_title": "Shrek",
      "poster": "https://image.tmdb.org/t/p/w500/5OPCH713UIEeWuvRZpVkkzrZ3Hd.jpg",
      "year": "2001",
      "rating": 8.5,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Фэнтези"
      ],
      "source": "tmdb",
      "description": "Зеленый великан Шрэк и болтливый Осел отправляются спасать принцессу Фиону из башни дракона.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_soul",
      "title": "Душа",
      "original_title": "Soul",
      "poster": "https://image.tmdb.org/t/p/w500/jZkksyMZdTYw7fIVKyA95nFEPnt.jpg",
      "year": "2020",
      "rating": 8.5,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Фэнтези"
      ],
      "source": "tmdb",
      "description": "Школьный учитель музыки попадает в мир до-жизни и учит молодую душу Двадцать Два ценить земные радости.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_monsters_inc",
      "title": "Корпорация монстров",
      "original_title": "Monsters, Inc.",
      "poster": "https://image.tmdb.org/t/p/w500/pPKeBydksLVIyJSNYnVDLV23kSJ.jpg",
      "year": "2001",
      "rating": 8.4,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Монстры Салли и Майк Вазовски случайно впускают в свой город человеческую девочку Бу.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_finding_nemo",
      "title": "В поисках Немо",
      "original_title": "Finding Nemo",
      "poster": "https://image.tmdb.org/t/p/w500/wwUYKw29xtFLk5PIZV9iDAs6zlW.jpg",
      "year": "2003",
      "rating": 8.4,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Приключения",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Рыбка-клоун Марлин вместе с забывчивой Дори преодолевает океан ради спасения своего сына Немо.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_toy_story",
      "title": "История игрушек",
      "original_title": "Toy Story",
      "poster": "https://image.tmdb.org/t/p/w500/uXDfjJbdP4ijW5hWSBrPrlKpxab.jpg",
      "year": "1995",
      "rating": 8.5,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Игрушечный ковбой Вуди ревнует хозяина к новейшему астронавту Баззу Лайтеру.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_incredibles",
      "title": "Суперсемейка",
      "original_title": "The Incredibles",
      "poster": "https://image.tmdb.org/t/p/w500/2LqaLgk4Z226KkgPJuiOQ58wvrm.jpg",
      "year": "2004",
      "rating": 8.3,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Боевик",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Семья скрывающихся супергероев вынуждена вновь надеть костюмы для борьбы со зловещим Синдромом.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_cars",
      "title": "Тачки",
      "original_title": "Cars",
      "poster": "https://image.tmdb.org/t/p/w500/fnM322LJHBPFiwYLHe5KHSdYKfZ.jpg",
      "year": "2006",
      "rating": 8,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Самовлюбленный гоночный болид Молния Маккуин застревает в забытом городке Радиатор-Спрингс.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_aladdin",
      "title": "Аладдин",
      "original_title": "Aladdin",
      "poster": "https://image.tmdb.org/t/p/w500/92GjkHUHMn9HIZqihuradZNZNLb.jpg",
      "year": "1992",
      "rating": 8.5,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Семейный",
        "Фэнтези"
      ],
      "source": "tmdb",
      "description": "Бедный юноша Аладдин находит волшебную лампу с Джинном и борется за любовь принцессы Жасмин.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_spider_into_verse",
      "title": "Человек-паук: Через вселенные",
      "original_title": "Spider-Man: Into the Spider-Verse",
      "poster": "https://image.tmdb.org/t/p/w500/oCAi3NdfXNYLd8PROu5ycUhVety.jpg",
      "year": "2018",
      "rating": 8.4,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Боевик",
        "Приключения",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Подросток Майлз Моралес обретает способности Человека-паука и встречает героев из параллельных измерений.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_mulan",
      "title": "Мулан",
      "original_title": "Mulan",
      "poster": "https://image.tmdb.org/t/p/w500/wLB0VhC2FafMr6QEVH9ReX0Id3j.jpg",
      "year": "1998",
      "rating": 8.2,
      "media_type": "cartoon",
      "category": "Мультфильм",
      "genres": [
        "Мультфильм",
        "Приключения",
        "Семейный"
      ],
      "source": "tmdb",
      "description": "Храбрая китайская девушка маскируется под мужчину и отправляется на войну вместо пожилого отца.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "cartoon-series": [
    {
      "id": "rhs_arcane2",
      "title": "Аркейн",
      "original_title": "Arcane",
      "poster": "https://image.tmdb.org/t/p/w500/kVioUjk1SXGWblJNaKsIJcBqUcY.jpg",
      "year": "2021",
      "rating": 9.1,
      "season": 2,
      "seasons_count": 2,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фантастика",
        "Боевик",
        "Драма"
      ],
      "source": "redheadsound",
      "description": "История противостояния городов-близнецов Пилтовера и Зауна и судьбы сестер Вай и Джинкс.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "fanfilm_rick_morty",
      "title": "Рик и Морти",
      "original_title": "Rick and Morty",
      "poster": "https://image.tmdb.org/t/p/w500/6D1NA4IMUFI8lBNuCBUlp7eLYDP.jpg",
      "year": "2013",
      "rating": 8.9,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Комедия",
        "Фантастика",
        "Приключения"
      ],
      "source": "fanfilm4k",
      "description": "Безумные межгалактические приключения дедушки-гения и его неуверенного внука.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_gravity_falls",
      "title": "Гравити Фолз",
      "original_title": "Gravity Falls",
      "poster": "https://image.tmdb.org/t/p/w500/iHaIPGGPxMFUprrjLkNXFvjj0ky.jpg",
      "year": "2012",
      "rating": 9,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Мультфильм",
        "Комедия",
        "Детектив"
      ],
      "source": "tmdb",
      "description": "Близнецы Диппер и Мэйбл проводят каникулы у дяди Стэна и исследуют аномалии городка Гравити Фолз.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_invincible",
      "title": "Неуязвимый",
      "original_title": "Invincible",
      "poster": "https://image.tmdb.org/t/p/w500/ucqjLgnoA5n7GAXBCju6l0RwRcr.jpg",
      "year": "2021",
      "rating": 8.7,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Фантастика",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Марк Грейсон открывает свои суперспособности и узнает мрачную тайну своего отца Омни-мэна.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_avatar_airbender",
      "title": "Аватар: Легенда об Аанге",
      "original_title": "Avatar: The Last Airbender",
      "poster": "https://image.tmdb.org/t/p/w500/pbTLpt8c7YUT4Vr6DE2ai3HY6U7.jpg",
      "year": "2005",
      "rating": 9.3,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фэнтези",
        "Приключения",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Аанг, последний маг воздуха, должен овладеть четырьмя стихиями и остановить войну Народа Огня.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_xmen_97",
      "title": "Люди Икс '97",
      "original_title": "X-Men '97",
      "poster": "https://image.tmdb.org/t/p/w500/dboSanhToCuyjNHYvJLCRc39Koe.jpg",
      "year": "2024",
      "rating": 8.9,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Фантастика",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Команда мутантов профессора Ксавье продолжает защищать мир, который их боится и ненавидит.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_love_death_robots",
      "title": "Любовь, смерть и роботы",
      "original_title": "Love, Death and Robots",
      "poster": "https://image.tmdb.org/t/p/w500/iHpKDOHKpN0mjk73BhClMFubw0N.jpg",
      "year": "2019",
      "rating": 8.6,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фантастика",
        "Боевик",
        "Ужасы"
      ],
      "source": "tmdb",
      "description": "Антология смелых и визуально потрясающих короткометражных анимационных историй.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_legend_of_korra",
      "title": "Легенда о Корре",
      "original_title": "The Legend of Korra",
      "poster": "https://image.tmdb.org/t/p/w500/7d5AUrE6wbj03M2ZIsmqPoyCrcv.jpg",
      "year": "2012",
      "rating": 8.2,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фэнтези",
        "Приключения",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Спустя 70 лет после событий легенды об Аанге новый аватар Корра осваивает магию воздуха и защищает Республиканский город.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_batman_tas",
      "title": "Бэтмен (1992)",
      "original_title": "Batman: The Animated Series",
      "poster": "https://image.tmdb.org/t/p/w500/l1xXi5wrZkrEogTRqN7Gmlb4vUR.jpg",
      "year": "1992",
      "rating": 9,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Криминал",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Культовый нео-нуарный анимационный сериал о Тёмном рыцаре Готэма.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_star_wars_clone_wars",
      "title": "Звёздные войны: Войны клонов",
      "original_title": "Star Wars: The Clone Wars",
      "poster": "https://image.tmdb.org/t/p/w500/o9XEd15zRzef9SlOuJYPdS5HCdK.jpg",
      "year": "2008",
      "rating": 8.6,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фантастика",
        "Боевик",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Грандиозная галактическая война рыцарей-джедаев и Великой армии Республики против сепаратистов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_blue_eye_samurai",
      "title": "Голубоглазый самурай",
      "original_title": "Blue Eye Samurai",
      "poster": "https://image.tmdb.org/t/p/w500/lO3ZWFH7EKHadZayhwiYEgigL5.jpg",
      "year": "2023",
      "rating": 8.8,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Драма",
        "История"
      ],
      "source": "tmdb",
      "description": "В Японии эпохи Эдо мастер меча смешанной крови Мизу встает на путь беспощадной мести.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_spider_man_94",
      "title": "Человек-паук (1994)",
      "original_title": "Spider-Man",
      "poster": "https://image.tmdb.org/t/p/w500/xEJaSQaNqWUd0JQjKRhMFcc4TuA.jpg",
      "year": "1994",
      "rating": 8.8,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Фантастика",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Легендарный мультсериал о Питере Паркере и его непримиримой борьбе со злодеями.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_castlevania",
      "title": "Кастлвания",
      "original_title": "Castlevania",
      "poster": "https://image.tmdb.org/t/p/w500/1y74WH7RU7Rgdf8DGJNFLi7ebpU.jpg",
      "year": "2017",
      "rating": 8.5,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фэнтези",
        "Ужасы",
        "Боевик"
      ],
      "source": "tmdb",
      "description": "Охотник на чудовищ Тревор Бельмонт сражается за спасение Валахии от ярости Дракулы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_bojack_horseman",
      "title": "Конь БоДжек",
      "original_title": "BoJack Horseman",
      "poster": "https://image.tmdb.org/t/p/w500/t4on3Lm3thEIOHVBJdb6T637mbT.jpg",
      "year": "2014",
      "rating": 8.8,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Комедия",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Забытая звезда ситкома 90-х конь БоДжек пытается справиться с депрессией и кризисом среднего возраста.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_samurai_jack",
      "title": "Самурай Джек",
      "original_title": "Samurai Jack",
      "poster": "https://image.tmdb.org/t/p/w500/7VcdVqfUY3wObWGjM7aVQcdkJY4.jpg",
      "year": "2001",
      "rating": 8.7,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Фантастика",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Самурай из феодальной Японии заброшен в далекое дистопическое будущее коварным демоном Аку.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_futurama",
      "title": "Футурама",
      "original_title": "Futurama",
      "poster": "https://image.tmdb.org/t/p/w500/sbjCH9Ed1G97Z0ESawKbOamJi5y.jpg",
      "year": "1999",
      "rating": 8.6,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Комедия",
        "Фантастика"
      ],
      "source": "tmdb",
      "description": "Разносчик пиццы Фрай случайно замораживается на тысячу лет и просыпается в XXXI веке.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_adventure_time",
      "title": "Время приключений",
      "original_title": "Adventure Time",
      "poster": "https://image.tmdb.org/t/p/w500/wq2n0OLK4dL1eZBORliFMvIR6qf.jpg",
      "year": "2010",
      "rating": 8.7,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фэнтези",
        "Комедия",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Мальчик Финн и его волшебная собака Джейк исследуют постапокалиптические Земли Ууу.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_over_the_garden_wall",
      "title": "По ту сторону изгороди",
      "original_title": "Over the Garden Wall",
      "poster": "https://image.tmdb.org/t/p/w500/j1FIjPMuKjv3UdtnpX4MzChkPwW.jpg",
      "year": "2014",
      "rating": 8.9,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фэнтези",
        "Приключения",
        "Детектив"
      ],
      "source": "tmdb",
      "description": "Два брата Варт и Грегори блуждают по таинственному лесу Неизведанное в поисках дороги домой.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_harley_quinn",
      "title": "Харли Квинн",
      "original_title": "Harley Quinn",
      "poster": "https://image.tmdb.org/t/p/w500/4jNimEp4AJgPMDDKUWBZaE9CXkq.jpg",
      "year": "2019",
      "rating": 8.4,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Комедия",
        "Криминал"
      ],
      "source": "tmdb",
      "description": "Харли Квинн расстается с Джокером и пытается стать королевой преступного мира Готэма.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_scavengers_reign",
      "title": "Царство падальщиков",
      "original_title": "Scavengers Reign",
      "poster": "https://image.tmdb.org/t/p/w500/uHUjIul2J5HQQlPRgSczcNtJwdf.jpg",
      "year": "2023",
      "rating": 8.8,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Фантастика",
        "Драма",
        "Приключения"
      ],
      "source": "tmdb",
      "description": "Экипаж поврежденного космического корабля борется за выживание на прекрасной, но смертоносной планете.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_primal",
      "title": "Первобытный",
      "original_title": "Primal",
      "poster": "https://image.tmdb.org/t/p/w500/im9BS6yx0V7eNTTLg6oV02jl2S.jpg",
      "year": "2019",
      "rating": 8.8,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Боевик",
        "Приключения",
        "Драма"
      ],
      "source": "tmdb",
      "description": "Пещерный человек и тираннозавр объединяются ради выживания в жестоком доисторическом мире.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_south_park",
      "title": "Южный Парк",
      "original_title": "South Park",
      "poster": "https://image.tmdb.org/t/p/w500/69lJGPmFoUplHWoVnCbCcXKRqOl.jpg",
      "year": "1997",
      "rating": 8.7,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Острая социальная сатира на события современности через призму жизни четырех четвероклассников.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_simpsons",
      "title": "Симпсоны",
      "original_title": "The Simpsons",
      "poster": "https://image.tmdb.org/t/p/w500/171yRAHGCziNjtO53sEil1PH64v.jpg",
      "year": "1989",
      "rating": 8.5,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Культовая американская семейка Симпсонов из Спрингфилда в водовороте бесконечных приключений.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_family_guy",
      "title": "Гриффины",
      "original_title": "Family Guy",
      "poster": "https://image.tmdb.org/t/p/w500/9zdZeAxt7Xxu5omPufFu1TMl8BP.jpg",
      "year": "1999",
      "rating": 8.2,
      "media_type": "cartoon-series",
      "category": "Мультсериал",
      "genres": [
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Безумная жизнь эксцентричной семьи Питера Гриффина в городе Куахог.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "anime-movies": [
    {
      "id": "shiki_boy_heron",
      "title": "Мальчик и птица",
      "original_title": "Kimitachi wa Dou Ikiru ka",
      "poster": "https://image.tmdb.org/t/p/w500/oTmSnrE9MuQMhZkosZRE5bYvstK.jpg",
      "year": "2023",
      "rating": 8.5,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Приключения",
        "Фэнтези"
      ],
      "source": "shikimori",
      "description": "Оскароносная анимационная картина Хаяо Миядзаки о путешествии в волшебный мир.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_your_name",
      "title": "Твоё имя",
      "original_title": "Kimi no Na wa.",
      "poster": "https://image.tmdb.org/t/p/w500/iH2WDCYLIUjc7oPWRT7Kxgxza6k.jpg",
      "year": "2016",
      "rating": 8.9,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Романтика",
        "Драма"
      ],
      "source": "shikimori",
      "description": "Шедевр Макото Синкая о связи двух душ сквозь время и пространство.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_spirited_away",
      "title": "Унесённые призраками",
      "original_title": "Sen to Chihiro no Kamikakushi",
      "poster": "https://image.tmdb.org/t/p/w500/txaVo4whnSduKuczZiJexhLDVQC.jpg",
      "year": "2001",
      "rating": 9.1,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Приключения"
      ],
      "source": "shikimori",
      "description": "Легендарная сказка Хаяо Миядзаки о девочке Тихиро в таинственном царстве духов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_howls_castle",
      "title": "Ходячий замок",
      "original_title": "Howl no Ugoku Shiro",
      "poster": "https://image.tmdb.org/t/p/w500/oQvAlVSjYsJZPg9raiQRYE0aVrv.jpg",
      "year": "2004",
      "rating": 9,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Мелодрама"
      ],
      "source": "shikimori",
      "description": "История любви заколдованной шляпницы Софи и могущественного волшебника Хаула.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_silent_voice",
      "title": "Форма голоса",
      "original_title": "Koe no Katachi",
      "poster": "https://image.tmdb.org/t/p/w500/c0Gv8xTSEmIcQPxbhINKvkbJO8s.jpg",
      "year": "2016",
      "rating": 8.8,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Повседневность"
      ],
      "source": "shikimori",
      "description": "Трогательная история искупления, дружбы и взаимопонимания без слов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_suzume",
      "title": "Судзумэ, закрывающая двери",
      "original_title": "Suzume no Tojimari",
      "poster": "https://image.tmdb.org/t/p/w500/6YkQu9TRAsZhGGh0t7U7DP1BuhQ.jpg",
      "year": "2022",
      "rating": 8.4,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Приключения"
      ],
      "source": "shikimori",
      "description": "Путешествие юной Судзумэ по всей Японии для закрытия таинственных врат бедствий.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_demon_slayer_train",
      "title": "Клинок, рассекающий демонов: Бесконечный поезд",
      "original_title": "Kimetsu no Yaiba: Mugen Ressha-hen",
      "poster": "https://image.tmdb.org/t/p/w500/sFXMvI0I5GEiXRCJDIuzBBXpkiZ.jpg",
      "year": "2020",
      "rating": 8.7,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Сёнэн"
      ],
      "source": "anixart",
      "description": "Битва Пламенного столпа Кёдзюро Рэнгоку против высших демонов на борту ночного поезда.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_totoro",
      "title": "Мой сосед Тоторо",
      "original_title": "Tonari no Totoro",
      "poster": "https://image.tmdb.org/t/p/w500/hTiDmJh24P7sKVEmtTZQU46f1LB.jpg",
      "year": "1988",
      "rating": 8.8,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Семейный"
      ],
      "source": "shikimori",
      "description": "Знакомство сестёр Сацуки и Мэй с добрым лесным духом Тоторо.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_princess_mononoke",
      "title": "Принцесса Мононоке",
      "original_title": "Mononoke Hime",
      "poster": "https://image.tmdb.org/t/p/w500/8rQhVh5Dn3RQpCIuLC5Ee7Klzo5.jpg",
      "year": "1997",
      "rating": 8.9,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Приключения"
      ],
      "source": "shikimori",
      "description": "Юный принц Аситака оказывается в центре войны между духами древнего леса и людьми.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_weathering",
      "title": "Дитя погоды",
      "original_title": "Tenki no Ko",
      "poster": "https://image.tmdb.org/t/p/w500/1xJxXW8SoX5weacFcRU2PNMwNfi.jpg",
      "year": "2019",
      "rating": 8.3,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Романтика",
        "Фэнтези"
      ],
      "source": "shikimori",
      "description": "Сбежавший в дождливый Токио юноша встречает девушку, способную разгонять тучи силой мысли.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_grave_fireflies",
      "title": "Могила светлячков",
      "original_title": "Hotaru no Haka",
      "poster": "https://image.tmdb.org/t/p/w500/r25pROjJSaORRtyCkbbrEp9kMaL.jpg",
      "year": "1988",
      "rating": 9,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Военный"
      ],
      "source": "shikimori",
      "description": "Трагическая история брата и маленькой сестры в Японии конца Второй мировой войны.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_akira",
      "title": "Акира",
      "original_title": "Akira",
      "poster": "https://image.tmdb.org/t/p/w500/T37u3QdoPlVDzO9G91nzCwBfVs.jpg",
      "year": "1988",
      "rating": 8.5,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Боевик"
      ],
      "source": "shikimori",
      "description": "Культовый киберпанк-шедевр о байкере Тэцуо, обретающем разрушительные телекинетические силы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_ghost_shell",
      "title": "Призрак в доспехах",
      "original_title": "Koukaku Kidoutai",
      "poster": "https://image.tmdb.org/t/p/w500/q1rLN197K4faderh0YT5YLx13IQ.jpg",
      "year": "1995",
      "rating": 8.6,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Боевик"
      ],
      "source": "shikimori",
      "description": "Майор Мотоко Кусанаги охотится на таинственного хакера Кукловода в кибернетическом будущем.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_perfect_blue",
      "title": "Истинная грусть",
      "original_title": "Perfect Blue",
      "poster": "https://image.tmdb.org/t/p/w500/d2FkkyKzihw9UbS1bCZorpZ0YSg.jpg",
      "year": "1998",
      "rating": 8.7,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Триллер",
        "Детектив"
      ],
      "source": "shikimori",
      "description": "Психологический триллер Сатоси Кона о поп-идоле Миме, теряющей грань между реальностью и ролью.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_wind_rises",
      "title": "Ветер крепчает",
      "original_title": "Kaze Tachinu",
      "poster": "https://image.tmdb.org/t/p/w500/hHzIDZUnhgsmNgbZlrH92fe5mWG.jpg",
      "year": "2013",
      "rating": 8.4,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Биография"
      ],
      "source": "shikimori",
      "description": "История гениального авиаконструктора Дзиро Хорикоси и его мечты о прекрасных самолетах.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_nausicaa",
      "title": "Навсикая из Долины ветров",
      "original_title": "Kaze no Tani no Nausicaa",
      "poster": "https://image.tmdb.org/t/p/w500/tEPKp9uUEepiTvSsews2kcJQqsP.jpg",
      "year": "1984",
      "rating": 8.6,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Фантастика"
      ],
      "source": "shikimori",
      "description": "Принцесса Навсикая пытается примирить человечество и гигантских насекомых Ому в отравленном мире.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_i_want_eat_pancreas",
      "title": "Я хочу съесть твою поджелудочную",
      "original_title": "Kimi no Suizou wo Tabetai",
      "poster": "https://image.tmdb.org/t/p/w500/avj8X4mamOl9Co9rARHwivaP2Td.jpg",
      "year": "2018",
      "rating": 8.6,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Романтика"
      ],
      "source": "shikimori",
      "description": "Замкнутый старшеклассник узнает о смертельной болезни одноклассницы и проводит с ней ее последние дни.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_jujutsu_kaisen_0",
      "title": "Магическая битва 0",
      "original_title": "Jujutsu Kaisen 0",
      "poster": "https://image.tmdb.org/t/p/w500/rzi4VAYuT3bQDDUtomXQsxE71db.jpg",
      "year": "2021",
      "rating": 8.6,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Фэнтези"
      ],
      "source": "shikimori",
      "description": "Юта Оккоцу учится контролировать проклятого духа подруги детства в Токийском магическом колледже.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_castle_sky",
      "title": "Небесный замок Лапута",
      "original_title": "Tenkuu no Shiro Laputa",
      "poster": "https://image.tmdb.org/t/p/w500/hVcKHYcJv9nYjzkZOKcA7gCrpg1.jpg",
      "year": "1986",
      "rating": 8.7,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Приключения",
        "Фэнтези"
      ],
      "source": "shikimori",
      "description": "Мальчик Падзу и девочка Сита с летающим камнем ищут легендарный парящий остров Лапуту.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_kikis_delivery",
      "title": "Ведьмина служба доставки",
      "original_title": "Majo no Takkyuubin",
      "poster": "https://image.tmdb.org/t/p/w500/ufr0XB3QSLZCwrrIyQSVATp9jCU.jpg",
      "year": "1989",
      "rating": 8.5,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Семейный"
      ],
      "source": "shikimori",
      "description": "13-летняя ведьмочка Кики переезжает в приморский город и открывает службу доставки на метле.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_look_back",
      "title": "Оглянись",
      "original_title": "Look Back",
      "poster": "https://image.tmdb.org/t/p/w500/kFb41VTJQhIKU0JXCCyMF8nyq8e.jpg",
      "year": "2024",
      "rating": 8.8,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма"
      ],
      "source": "shikimori",
      "description": "История дружбы двух школьниц-мангак и их общего творческого пути от автора «Человека-бензопилы».",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_paprika",
      "title": "Паприка",
      "original_title": "Paprika",
      "poster": "https://image.tmdb.org/t/p/w500/hg3uIIlFyUxv5twSN0UpooL3Odl.jpg",
      "year": "2006",
      "rating": 8.4,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Детектив"
      ],
      "source": "shikimori",
      "description": "Психотерапевт Ацуко Тиба проникает в сны пациентов в образе альтер-эго Паприки, пока прибор не похищают.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_redline",
      "title": "Редлайн",
      "original_title": "Redline",
      "poster": "https://image.tmdb.org/t/p/w500/1OlvOUB4SOxqGf6lKrX79Nb2I23.jpg",
      "year": "2009",
      "rating": 8.4,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Фантастика"
      ],
      "source": "shikimori",
      "description": "Безумная гонка на выживание во вселенной, нарисованная вручную более чем за семь лет работы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "shiki_evangelion_3",
      "title": "Евангелион 3.0+1.0",
      "original_title": "Shin Evangelion Gekijouban: ||",
      "poster": "https://image.tmdb.org/t/p/w500/op8963o0zcm0L8VzEEdlnxaZXpf.jpg",
      "year": "2021",
      "rating": 8.6,
      "media_type": "anime-movie",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Драма"
      ],
      "source": "shikimori",
      "description": "Финал грандиозного ребилда культовой эпопеи Хидэаки Анно о Синдзи Икари и Евангелионах.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "anime-series": [
    {
      "id": "anilibria_solo_leveling2",
      "title": "Поднятие уровня в одиночку",
      "original_title": "Solo Leveling",
      "poster": "https://image.tmdb.org/t/p/w500/8u56LKz0An8xa9YaFtkxsDKc5N5.jpg",
      "year": "2024",
      "rating": 8.6,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Фэнтези"
      ],
      "source": "anilibria",
      "description": "Путь слабейшего охотника человечества к вершине могущества.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_demon_slayer",
      "title": "Клинок, рассекающий демонов",
      "original_title": "Kimetsu no Yaiba",
      "poster": "https://image.tmdb.org/t/p/w500/zg3GrU3jAoTGxmlGGhkfNYMOHlb.jpg",
      "year": "2019",
      "rating": 8.8,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Сёнэн"
      ],
      "source": "anilibria",
      "description": "Танджиро Камадо сражается с высшими демонами ради исцеления своей сестры.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_jujutsu_kaisen",
      "title": "Магическая битва",
      "original_title": "Jujutsu Kaisen",
      "poster": "https://image.tmdb.org/t/p/w500/6qQzMJG27XOJsyAEEIisoJB45j2.jpg",
      "year": "2020",
      "rating": 8.9,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Мистика",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Борьба магов Токийского колледжа против проклятий высшего ранга.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_attack_on_titan",
      "title": "Атака титанов",
      "original_title": "Shingeki no Kyojin",
      "poster": "https://image.tmdb.org/t/p/w500/9whSxgqSW7dPIIMJyM4WG3BYVo7.jpg",
      "year": "2013",
      "rating": 9.2,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Боевик"
      ],
      "source": "anixart",
      "description": "Эпическая борьба остатков человечества за свободу против гигантских титанов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_frieren",
      "title": "Провожающая в последний путь Фрирен",
      "original_title": "Sousou no Frieren",
      "poster": "https://image.tmdb.org/t/p/w500/bxWVzZ6oq5SdUBOcG74IavUlHGd.jpg",
      "year": "2023",
      "rating": 9.1,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Приключения"
      ],
      "source": "anilibria",
      "description": "Философское странствие эльфийки Фрирен после победы над Королём демонов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_chainsaw_man",
      "title": "Человек-бензопила",
      "original_title": "Chainsaw Man",
      "poster": "https://image.tmdb.org/t/p/w500/92Ds0hOHObvZBekqneimrGpxyXh.jpg",
      "year": "2022",
      "rating": 8.7,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Ужасы"
      ],
      "source": "anixart",
      "description": "Дэндзи заключает договор с демоном Почитой и вступает в ряды охотников общественной безопасности.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_death_note",
      "title": "Тетрадь смерти",
      "original_title": "Death Note",
      "poster": "https://image.tmdb.org/t/p/w500/yzTD7P7dmZRxAQjoNxC1GxOLRiH.jpg",
      "year": "2006",
      "rating": 9,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Детектив",
        "Триллер"
      ],
      "source": "anilibria",
      "description": "Противостояние школьника Лайта Ягами с тетрадью бога смерти и гениального детектива L.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_one_piece",
      "title": "Ван-Пис",
      "original_title": "One Piece",
      "poster": "https://image.tmdb.org/t/p/w500/osRT8GsND3PfhvevsS5DK9px0LI.jpg",
      "year": "1999",
      "rating": 9,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Приключения",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Манки Д. Луффи и пираты Соломенной Шляпы ищут легендарное сокровище Ван-Пис.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_naruto_shippuden",
      "title": "Наруто: Ураганные хроники",
      "original_title": "Naruto: Shippuuden",
      "poster": "https://image.tmdb.org/t/p/w500/d43i3GyHhEHmANAXoxkRcjAeK6f.jpg",
      "year": "2007",
      "rating": 8.8,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Сёнэн"
      ],
      "source": "anilibria",
      "description": "Повзрослевший Наруто Узумаки защищает Деревню Скрытого Листа от организации Акацуки.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_bleach_tybw",
      "title": "Блич: Тысячелетняя кровавая война",
      "original_title": "Bleach: Sennen Kessen-hen",
      "poster": "https://image.tmdb.org/t/p/w500/67es5yof4jfDUPYkOmUhcVd5ASl.jpg",
      "year": "2022",
      "rating": 9,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Сверхъестественное"
      ],
      "source": "anilibria",
      "description": "Куросаки Ичиго и Общество Душ сталкиваются с армией квинси под предводительством Яхве.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_fullmetal_alchemist",
      "title": "Стальной алхимик: Братство",
      "original_title": "Hagane no Renkinjutsushi: Fullmetal Alchemist",
      "poster": "https://image.tmdb.org/t/p/w500/n2M0BslYmciTcxHc0SpwSljujUG.jpg",
      "year": "2009",
      "rating": 9.3,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фэнтези",
        "Приключения"
      ],
      "source": "anilibria",
      "description": "Братья Элрики ищут философский камень, чтобы вернуть утраченные тела после неудачной трансмутации.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_hunter_hunter",
      "title": "Хантер х Хантер",
      "original_title": "Hunter x Hunter",
      "poster": "https://image.tmdb.org/t/p/w500/hAoNFUYu3tOrEDgwx7OcSVMLseP.jpg",
      "year": "2011",
      "rating": 9.1,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Приключения",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Гон Фрикс сдает смертельный экзамен на охотника, чтобы найти своего отца Джина.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_vinland_saga",
      "title": "Сага о Винланде",
      "original_title": "Vinland Saga",
      "poster": "https://image.tmdb.org/t/p/w500/aFJf2FeSFSGGBFUm4L97tUw1nQe.jpg",
      "year": "2019",
      "rating": 8.9,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "История",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Торфинн жаждет отомстить убийце своего отца и проходит путь от воина до искателя мира.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_oshi_no_ko",
      "title": "Звёздное дитя",
      "original_title": "Oshi no Ko",
      "poster": "https://image.tmdb.org/t/p/w500/nFR6uUdk6hDWhgTZ8bgFfOYeS6X.jpg",
      "year": "2023",
      "rating": 8.6,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Драма",
        "Детектив"
      ],
      "source": "anilibria",
      "description": "Реинкарнированный сын популярного айдола расследует темные тайны японского шоу-бизнеса.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_dandadan",
      "title": "Дандадан",
      "original_title": "Dandadan",
      "poster": "https://image.tmdb.org/t/p/w500/2uP4awFdmHbQaB2c3C2mUqczWwg.jpg",
      "year": "2024",
      "rating": 8.7,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Комедия",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Школьники Момо и Окарун сталкиваются с пришельцами и призраками в безумном водовороте битв.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_spy_family",
      "title": "Семья шпиона",
      "original_title": "SPY x FAMILY",
      "poster": "https://image.tmdb.org/t/p/w500/xMqGSPjjnc4awD4R8JrRTW0IGOt.jpg",
      "year": "2022",
      "rating": 8.6,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Комедия",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Шпион, наемная убийца и девочка-телепат создают фиктивную семью ради секретной миссии.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_steins_gate",
      "title": "Врата Штейна",
      "original_title": "Steins;Gate",
      "poster": "https://image.tmdb.org/t/p/w500/bWu6vWi3QPAvILVFKx8kG8ij3Kw.jpg",
      "year": "2011",
      "rating": 9.1,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Триллер"
      ],
      "source": "anilibria",
      "description": "Безумный ученый Окабэ Ринтаро изобретает способ отправлять текстовые сообщения в прошлое.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_code_geass",
      "title": "Код Гиас: Восставший Лелуш",
      "original_title": "Code Geass: Hangyaku no Lelouch",
      "poster": "https://image.tmdb.org/t/p/w500/gnFH0nFU1Sjab0v2KchJhs3rzCJ.jpg",
      "year": "2006",
      "rating": 8.9,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Опальный принц Лелуш получает силу абсолютного подчинения и начинает восстание против Британской Империи.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_mob_psycho",
      "title": "Моб Психо 100",
      "original_title": "Mob Psycho 100",
      "poster": "https://image.tmdb.org/t/p/w500/4HJKaviTLn1incPtSZKAJZ6NJrv.jpg",
      "year": "2016",
      "rating": 8.8,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Комедия",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Восьмиклассник Сигэо обладает сильнейшими экстрасенсорными способностями, но мечтает о нормальной жизни.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_evangelion_series",
      "title": "Евангелион",
      "original_title": "Shin Seiki Evangelion",
      "poster": "https://image.tmdb.org/t/p/w500/hqi15xMrQKWBOmYvEKcDIl59SgP.jpg",
      "year": "1995",
      "rating": 8.8,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Психология"
      ],
      "source": "anilibria",
      "description": "Подростки пилотируют биомеханических роботов «Евангелион» для защиты Токио-3 от Ангелов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_hells_paradise",
      "title": "Адский рай",
      "original_title": "Jigokuraku",
      "poster": "https://image.tmdb.org/t/p/w500/75OaIA4S8ZKFVNmKnTCgAcNqwlC.jpg",
      "year": "2023",
      "rating": 8.4,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Фэнтези"
      ],
      "source": "anilibria",
      "description": "Ниндзя Габимару отправляется на загадочный райский остров в поисках эликсира бессмертия.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_cyberpunk_anime",
      "title": "Киберпанк: Бегущие по краю",
      "original_title": "Cyberpunk: Edgerunners",
      "poster": "https://image.tmdb.org/t/p/w500/w15qxusZtam6ipBGEWBcwg9WQNN.jpg",
      "year": "2022",
      "rating": 8.8,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Фантастика",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Дэвид теряет всё в Найт-Сити и имплантирует себе военный экзоскелет, став эджраннером.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_bleach",
      "title": "Блич",
      "original_title": "Bleach",
      "poster": "https://image.tmdb.org/t/p/w500/ldLzOgDlAeoX3NgyhFQI1H3MXGk.jpg",
      "year": "2004",
      "rating": 8.7,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Боевик",
        "Сверхъестественное"
      ],
      "source": "anilibria",
      "description": "Куросаки Ичиго случайно получает силу проводника душ и защищает мир живых от Пустых.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "anilibria_berserk",
      "title": "Берсерк",
      "original_title": "Kenpuu Denki Berserk",
      "poster": "https://image.tmdb.org/t/p/w500/rKCYDYqbta7ubmRLWPEiZmx9bPh.jpg",
      "year": "1997",
      "rating": 9.1,
      "media_type": "anime-series",
      "category": "Аниме",
      "genres": [
        "Аниме",
        "Тёмное фэнтези",
        "Боевик"
      ],
      "source": "anilibria",
      "description": "Одинокий мечник Гатс вступает в отряд наемников «Банда Ястреба» под началом харизматичного Гриффита.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ],
  "shows": [
    {
      "id": "tmdb_show_top_gear",
      "title": "Топ Гир",
      "original_title": "Top Gear",
      "poster": "https://image.tmdb.org/t/p/w500/aqM6QnuhSXzjHlKbXyKUqxaGiWu.jpg",
      "year": "2002",
      "rating": 7.6,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу",
        "Ток-шоу"
      ],
      "source": "tmdb",
      "description": "Британское автомобильное телешоу с тест-драйвами, испытаниями суперкаров и фирменным ироничным юмором.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_grand_tour",
      "title": "Гранд тур",
      "original_title": "The Grand Tour",
      "poster": "https://image.tmdb.org/t/p/w500/uCDPDrAqKGoXMwTIWXjWKErddrG.jpg",
      "year": "2016",
      "rating": 8,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Джереми Кларксон, Ричард Хаммонд и Джеймс Мэй путешествуют по всему миру и испытывают самые необычные автомобили.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_clarksons_farm",
      "title": "Ферма Кларксона",
      "original_title": "Clarkson's Farm",
      "poster": "https://image.tmdb.org/t/p/w500/ivcJkXAr6wPZKThuDsFXIi54iN9.jpg",
      "year": "2021",
      "rating": 8.5,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Джереми Кларксон решает самостоятельно управлять фермой площадью 1000 акров в британской глубинке.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_mythbusters",
      "title": "Разрушители легенд",
      "original_title": "MythBusters",
      "poster": "https://image.tmdb.org/t/p/w500/lvRnMu00NLGiTPijGZg9CRF3nuY.jpg",
      "year": "2003",
      "rating": 7.8,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Документальный"
      ],
      "source": "tmdb",
      "description": "Эксперты по спецэффектам Адам Сэвидж и Джейми Хайнеман экспериментально проверяют городские легенды и мифы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_taskmaster",
      "title": "Таскмастер",
      "original_title": "Taskmaster",
      "poster": "https://image.tmdb.org/t/p/w500/3dD3EdDy3Br06YU6j40ddVH7EVW.jpg",
      "year": "2015",
      "rating": 8.3,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Комедия",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Британское комедийное шоу, в котором пять комиков соревнуются в выполнении абсурдных заданий на смекалку.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_culinary_class_wars",
      "title": "Битва кулинарных классов",
      "original_title": "Culinary Class Wars",
      "poster": "https://image.tmdb.org/t/p/w500/tsEIrmV6SIbEVqPZimWqXGvbFcw.jpg",
      "year": "2024",
      "rating": 8.2,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Восемьдесят талантливых поваров бросают вызов двадцати элитным шефам в напряженном кулинарном турнире.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_devils_plan",
      "title": "План дьявола",
      "original_title": "The Devil's Plan",
      "poster": "https://image.tmdb.org/t/p/w500/vAlsSsWhmYU0NbzAqYfGBq2Q7Av.jpg",
      "year": "2023",
      "rating": 7.7,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Интеллектуальное реалити-шоу, где участники неделю сражаются в стратегических играх на логику и выдержку.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_running_man",
      "title": "Бегущий человек",
      "original_title": "Running Man",
      "poster": "https://image.tmdb.org/t/p/w500/15SMnscZqd7HZ0bzruatOcKUlOV.jpg",
      "year": "2010",
      "rating": 8.1,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Комедия",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Популярное корейское развлекательное шоу с динамичными городскими квестами, играми и звездными гостями.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_last_week_tonight",
      "title": "События прошедшей недели с Джоном Оливером",
      "original_title": "Last Week Tonight with John Oliver",
      "poster": "https://image.tmdb.org/t/p/w500/hRYYx5rCwwf7PcQKBGzxaISjM0Z.jpg",
      "year": "2014",
      "rating": 7.8,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Ток-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Еженедельное сатирическое ток-шоу с глубокими разборами мировых событий и острым британским юмором.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_graham_norton",
      "title": "Шоу Грэма Нортона",
      "original_title": "The Graham Norton Show",
      "poster": "https://image.tmdb.org/t/p/w500/vrbqaBXB8AALynQzpWz6JdCPEJS.jpg",
      "year": "2007",
      "rating": 7.2,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Ток-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Ирландский ведущий Грэм Нортон собирает звезд мирового кино и музыки за непринужденной беседой и шутками.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_hells_kitchen",
      "title": "Адская кухня",
      "original_title": "Hell's Kitchen",
      "poster": "https://image.tmdb.org/t/p/w500/zNdvSEs3ArYtXowqI3JQ0DQ48Qk.jpg",
      "year": "2005",
      "rating": 6.8,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Шеф-повар Гордон Рамзи проверяет амбициозных кулинаров в суровых испытаниях на право возглавить ресторан.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_masterchef",
      "title": "Лучший повар Америки",
      "original_title": "MasterChef",
      "poster": "https://image.tmdb.org/t/p/w500/42gO1qCC6GPtHKNXvOdhunhzyS3.jpg",
      "year": "2010",
      "rating": 7.1,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Кулинары-любители со всей страны борются за титул лучшего повара и главный денежный приз.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_survivor",
      "title": "Последний герой",
      "original_title": "Survivor",
      "poster": "https://image.tmdb.org/t/p/w500/Ap0qf8VxF9DW4NXLYvMmpg3WkdF.jpg",
      "year": "2000",
      "rating": 7.2,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Участники выживают на необитаемых островах, проходят испытания и заключают союзы ради победы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_knowing_bros",
      "title": "Всеведущие братья",
      "original_title": "Knowing Bros",
      "poster": "https://image.tmdb.org/t/p/w500/zak7mqMxJGnnWplSdbjDtV7bg2Y.jpg",
      "year": "2015",
      "rating": 7.1,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Комедийное шоу в формате школьного класса, куда приходят приглашенные артисты с вопросами и заданиями.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_jimmy_fallon",
      "title": "Ночное шоу с Джимми Фэллоном",
      "original_title": "The Tonight Show Starring Jimmy Fallon",
      "poster": "https://image.tmdb.org/t/p/w500/1N4o5PmmqhlVDrcdJ2RlCFWbLGX.jpg",
      "year": "2014",
      "rating": 5.8,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Ток-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Вечернее развлекательное шоу с монологами, скетчами, музыкальными играми и интервью со звездами.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_seth_meyers",
      "title": "Поздней ночью с Сетом Майерсом",
      "original_title": "Late Night with Seth Meyers",
      "poster": "https://image.tmdb.org/t/p/w500/f3N9I7pt4OOpQxwN3aq0yyYJVTT.jpg",
      "year": "2014",
      "rating": 5.1,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Ток-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Ночное комедийное ток-шоу с обзором актуальных новостей и беседами с актерами и сценаристами.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_conan",
      "title": "Конан",
      "original_title": "Conan",
      "poster": "https://image.tmdb.org/t/p/w500/oQxrvUhP3ycwnlxIrIMQ9Z3kleq.jpg",
      "year": "2010",
      "rating": 7.2,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Ток-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Авторское вечернее шоу Конана О Брайена с комедийными рубриками и выездными выпусками по всему миру.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_snl",
      "title": "Субботним вечером в прямом эфире",
      "original_title": "Saturday Night Live",
      "poster": "https://image.tmdb.org/t/p/w500/r9yFdsRSdAZD5pshDT6P2KsTq4P.jpg",
      "year": "1975",
      "rating": 6.9,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Легендарное американское комедийное скетч-шоу в прямом эфире с приглашенными ведущими и музыкантами.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_wwe_raw",
      "title": "WWE RAW",
      "original_title": "Raw",
      "poster": "https://image.tmdb.org/t/p/w500/fstEe6RsyNyPUnMwNcL20iNl0nE.jpg",
      "year": "1993",
      "rating": 6.7,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Зрелищное еженедельное шоу профессионального рестлинга с драматичными сюжетами и поединками.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_shark_tank",
      "title": "Shark Tank",
      "original_title": "Shark Tank",
      "poster": "https://image.tmdb.org/t/p/w500/wztqq3SWfdzcuxvl9oA2HwOXasO.jpg",
      "year": "2009",
      "rating": 6.8,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Предприниматели представляют свои стартапы и изобретения команде инвесторов в борьбе за финансирование.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_masked_singer",
      "title": "Певец в маске",
      "original_title": "The Masked Singer",
      "poster": "https://image.tmdb.org/t/p/w500/sT0TpxenCsghbRZ7NiEJg2ubzZx.jpg",
      "year": "2019",
      "rating": 7.5,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Музыкальное шоу-загадка, в котором знаменитости выступают в фантастических костюмах, скрывая личность.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_hot_ones",
      "title": "Hot Ones",
      "original_title": "Hot Ones",
      "poster": "https://image.tmdb.org/t/p/w500/4uudasFgKCVQFNGqfanD6wEGVS1.jpg",
      "year": "2015",
      "rating": 7.2,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Ток-шоу",
        "Комедия"
      ],
      "source": "tmdb",
      "description": "Шон Эванс берет откровенные интервью у знаменитостей, пока они пробуют все более острые соусы.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_queer_eye",
      "title": "Натурал глазами гея",
      "original_title": "Queer Eye",
      "poster": "https://image.tmdb.org/t/p/w500/zyuQwYNTkiPpyqiA9XAZuToZRhN.jpg",
      "year": "2018",
      "rating": 7.4,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Команда из пяти экспертов помогает героям выпусков преобразить стиль, интерьер и уверенность в себе.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    },
    {
      "id": "tmdb_show_americas_got_talent",
      "title": "Америка ищет таланты",
      "original_title": "America's Got Talent",
      "poster": "https://image.tmdb.org/t/p/w500/y9Lee4CQ7mAD8B5PAExU6D4oEp5.jpg",
      "year": "2006",
      "rating": 5.7,
      "media_type": "show",
      "category": "Шоу",
      "genres": [
        "Шоу",
        "Реалити-шоу"
      ],
      "source": "tmdb",
      "description": "Масштабное шоу талантов, где певцы, танцоры, акробаты и фокусники соревнуются за миллион долларов.",
      "quality": "1080p FHD",
      "is4K": false,
      "is_verified_4k": false,
      "quality_verified": false
    }
  ]
};

const NON_CATALOG_CATEGORIES = new Set(["bookmarks", "continue", "history", "offline"]);

const CATEGORY_TO_MEDIA_TYPE = {
  movies: "movie",
  series: "series",
  cartoons: "cartoon",
  "cartoon-series": "cartoon-series",
  "anime-movies": "anime-movie",
  "anime-series": "anime-series",
  shows: "show"
};

function normalizeFallbackFranchiseItem(item) {
  if (!item || typeof item !== "object") return item;
  const mt = normalizeCanonicalMediaType(item.media_type, "movie");
  const isSeriesType = mt === "series" || mt === "anime-series" || mt === "cartoon-series";
  if (!isSeriesType) return { ...item, media_type: mt };
  const rawTitle = String(item.title || "").trim();
  const rawOrig = String(item.original_title || "").trim();
  const cleanTitle = normalizeAnimeFranchiseTitle(rawTitle, true) || rawTitle;
  const cleanOrig = normalizeAnimeFranchiseTitle(rawOrig, true) || rawOrig;
  const detectedSeason = Number(item.season || item.detected_season) || extractSeasonNumberFromTitle(rawTitle, true, rawOrig);
  return {
    ...item,
    media_type: mt,
    title: cleanTitle,
    original_title: cleanOrig,
    ...(detectedSeason > 1 ? { season: detectedSeason, seasons_count: Math.max(Number(item.seasons_count || 0), detectedSeason) } : {})
  };
}

function hydrateDbCatalogRow(row) {
  if (!row || typeof row !== "object") return null;
  if (row.payload_json || row.data_json) {
    try {
      const parsed = JSON.parse(row.payload_json || row.data_json);
      if (parsed && typeof parsed === "object") {
        return { ...parsed, ...(row.id ? { id: String(row.id) } : {}), ...(row.source ? { source: row.source } : {}) };
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  let genres = [];
  if (Array.isArray(row.genres)) {
    genres = row.genres;
  } else if (typeof row.genres_json === "string" && row.genres_json.trim()) {
    try {
      const parsedG = JSON.parse(row.genres_json);
      if (Array.isArray(parsedG)) genres = parsedG;
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  return {
    id: String(row.media_id || row.id || ""),
    source: row.source || "catalog",
    title: row.title || "",
    original_title: row.original_title || "",
    poster: row.poster_url || row.poster || "",
    year: row.year ? String(row.year) : "",
    rating: Number(row.rating || 0),
    quality: row.quality || "",
    is4K: Boolean(row.is_4k || row.is4K),
    is_verified_4k: Boolean(row.is_verified_4k),
    media_type: row.media_type || "movie",
    category: row.category || "",
    genres,
    description: row.description || ""
  };
}

function queryMediaCatalogItemsFromDb(normCat) {
  try {
    if (typeof dbModule.queryCatalogItems === "function") {
      const res = dbModule.queryCatalogItems({ category: normCat, limit: 24, page: 1 });
      const list = Array.isArray(res) ? res : (res?.items || []);
      if (Array.isArray(list) && list.length > 0) return list;
    }
    if (typeof dbModule.getCatalogItems === "function") {
      const res = dbModule.getCatalogItems({ category: normCat, limit: 24, page: 1 });
      const list = Array.isArray(res) ? res : (res?.items || []);
      if (Array.isArray(list) && list.length > 0) return list;
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const db = dbModule.db;
  if (!db || typeof db.prepare !== "function") return [];

  try {
    const tableExists = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'media_catalog_items' LIMIT 1"
    ).get();
    if (!tableExists) return [];

    const expectedType = CATEGORY_TO_MEDIA_TYPE[normCat] || null;
    let rows = [];
    if (expectedType) {
      rows = db.prepare(
        "SELECT * FROM media_catalog_items WHERE media_type = ? ORDER BY rating DESC, updated_at DESC LIMIT 24"
      ).all(expectedType);
    } else if (normCat === "new") {
      const minYear = String(new Date().getFullYear() - 1);
      rows = db.prepare(
        "SELECT * FROM media_catalog_items WHERE CAST(year AS INTEGER) >= CAST(? AS INTEGER) ORDER BY CAST(year AS INTEGER) DESC, rating DESC, updated_at DESC LIMIT 24"
      ).all(minYear);
    } else {
      rows = db.prepare(
        "SELECT * FROM media_catalog_items ORDER BY rating DESC, updated_at DESC LIMIT 24"
      ).all();
    }

    if (Array.isArray(rows) && rows.length > 0) {
      return rows.map(hydrateDbCatalogRow).filter(it => it && it.title && !isTrailerMedia(it));
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  return [];
}

export function getCategoryFallback(category = "new") {
  const raw = String(category || "").toLowerCase().trim();
  if (!raw || NON_CATALOG_CATEGORIES.has(raw)) return [];
  const normCat = raw === "home" ? "popular" : (raw === "tvshows" ? "shows" : raw);
  if (!Object.prototype.hasOwnProperty.call(VERIFIED_CATALOG_FALLBACK, normCat)) {
    return [];
  }

  // 1. Приоритет: живая индексируемая БД каталога media_catalog_items
  const dbCatalogItems = queryMediaCatalogItemsFromDb(normCat);
  if (dbCatalogItems.length > 0) {
    return dbCatalogItems.map(normalizeFallbackFranchiseItem);
  }

  // 2. Вторичный резерв: последний кэшированный ответ каталога в SQLite media_cache
  try {
    const db = dbModule.db;
    if (db && typeof db.prepare === "function") {
      const row = db.prepare(
        "SELECT data_json FROM media_cache WHERE cache_key LIKE ? AND length(data_json) > 100 ORDER BY expires_at DESC LIMIT 1"
      ).get("catalog_" + normCat + "_%");

      if (row && row.data_json) {
        const parsed = JSON.parse(row.data_json);
        const items = Array.isArray(parsed) ? parsed : (parsed.items || []);
        const clean = Array.isArray(items) ? items.filter(it => it && !isTrailerMedia(it)) : [];
        if (clean.length > 0) {
          return clean.map(normalizeFallbackFranchiseItem);
        }
      }
    }
  } catch (err) {
    console.warn("[FallbackCatalog] Ошибка SQLite:", err.message);
  }

  // 3. Гарантированный проверенный базовый каталог строго для запрошенной категории
  const matched = VERIFIED_CATALOG_FALLBACK[normCat] || [];
  return matched.map(normalizeFallbackFranchiseItem);
}
