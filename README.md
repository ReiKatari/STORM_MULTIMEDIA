<p align="center">
  <img src="public/assets/favicon.svg" alt="STORM MULTIMEDIA" width="128" height="128"/>
</p>

<h1 align="center">STORM MULTIMEDIA</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows_%2F_Android_%2F_Web-8b5cf6?style=for-the-badge&logo=android&logoColor=white" alt="Platform Windows / Android / Web"/>
  <img src="https://img.shields.io/badge/Stack-JavaScript_%2F_Node.js-06b6d4?style=for-the-badge&logo=javascript&logoColor=white" alt="Stack JavaScript / Node.js"/>
  <img src="https://img.shields.io/badge/Quality-4K_Ultra_HD_%2F_HLS-10b981?style=for-the-badge" alt="Quality 4K Ultra HD / HLS"/>
  <img src="https://img.shields.io/badge/Sources-18%2B_Aggregators_%26_P2P-3b82f6?style=for-the-badge" alt="Sources 18+ Aggregators & P2P"/>
  <img src="https://img.shields.io/badge/Database-SQLite_%2F_MariaDB-f59e0b?style=for-the-badge" alt="Database SQLite / MariaDB"/>
  <img src="https://img.shields.io/badge/Deploy-Docker_Compose-6366f1?style=for-the-badge&logo=docker&logoColor=white" alt="Deploy Docker Compose"/>
  <img src="https://img.shields.io/badge/Design-STORM_AURORA_FLUID-a855f7?style=for-the-badge" alt="Design STORM AURORA FLUID"/>
  <img src="https://img.shields.io/badge/UI-Smart_TV_10--Foot_%26_Mobile-ec4899?style=for-the-badge" alt="UI Smart TV 10-Foot & Mobile"/>
</p>

## Описание

**STORM MULTIMEDIA** - кроссплатформенный мультимедийный портал, настольное приложение для Windows и нативный клиент для Android и Android TV, объединяющий более 18 источников кино, сериалов, аниме и мультфильмов в качестве вплоть до 4K Ultra HD. Платформа сочетает отказоустойчивый серверный мульти-балансер потоков и торрент-стриминг с интерактивными инструментами просмотра: студией двойных субтитров с живым словарем, рентгеном кадра STORM X-Ray, ИИ-дайджестами прошлых сезонов, совместным кинозалом Watch Together с приглушением звука речи, трансляцией на Smart TV, локальной медиатекой с Range-стримингом и фирменным оформлением STORM AURORA FLUID.

## Происхождение и форки

**STORM MULTIMEDIA** входит в единую экосистему **STORM SOFT** и развивается как универсальный медиакомбайн на базе Node.js, Express, SQLite/MariaDB и нативных оберток для Windows и Android. Архитектура сочетает серверный агрегатор балансеров с автоматическим шлюзом обхода блокировок, клиентскую библиотеку с офлайн-хранилищем IndexedDB и единую дизайн-систему **STORM AURORA FLUID** для десктопа, смартфонов и телевизионного интерфейса Smart TV.

## Описание технологического стека

- **Языки и рантаймы**: JavaScript (ES Modules, 104 файла), Node.js (LTS), HTML5, CSS3, TypeScript, Kotlin (`android_build`), PowerShell, Bash и пакетные сценарии Windows (`.bat`).
- **Бэкенд и сетевой стек**: Express, `ws` (WebSocket для синхронизации Watch Together и удаленного управления), `compression`, `cors`, а также серверные шлюзы к API провайдеров и торрент-стримингу (WebTorrent, TorrServer).
- **Парсинг, медиаобработка и БД**: Cheerio, `domhandler`, `domutils`, `parse5`, `anixapi`, Sharp (обработка графики и обложек с Linux-бинарниками), SQLite (`db.js`) и MariaDB (`mariadb.js`, `mysql2`) со скриптом миграции.
- **Клиентский стек и инфраструктура**: IndexedDB для офлайн-библиотеки, HTTP Range-стриминг локальных медиафайлов, встроенный QR-пульт, система тестирования `node --test` (`tests/storm-suite.test.js`), а также контейнеризация через `Dockerfile` и `docker-compose.yml`.

## Ключевые возможности

- **Агрегация 18+ источников и мульти-балансер без 404**: потоки Lift 4K и FHD Ad-Free (88 000+ тайтлов, СНГ-озвучки, `.vtt`-субтитры, превью таймлайна, пропуск интро и титров, скачивание `.m3u8`), каталог 4K UHD FanFilm4K с проверкой активности потока, базы TMDB и TheTVDB, AniLibria (HLS 1080p), AniXart, Shikimori, серверный шлюз Kinobox, Kodik, HDRezka, Collaps, Alloha, Bazon, VideoCDN, Vidsrc, VK Видео, RuTube и Wink, а также P2P-стриминг через WebTorrent, TorrServer, RuTracker, NNM-Club и Rutor.
- **Студия двойных субтитров и живой словарь**: одновременный вывод двух дорожек (например, русской и оригинальной английской или японской) с независимой задержкой и стилем, плюс мгновенный перевод слова или фразы по клику и наведению с автопаузой, транскрипцией, синонимами, озвучиванием произношения и сохранением в личный словарь.
- **ИИ-дайджест прошлых сезонов и STORM X-Ray**: сводка ключевых событий прошлых сезонов строго без спойлеров к текущей серии и интерактивный рентген сцены с отображением актеров, персонажей, фактов и звучащего саундтрека (OST).
- **Закладки моментов и студия 4K-стоп-кадров**: сохранение именных меток таймкодов для сцен, опенингов и диалогов с быстрым переходом и снятием чистых 4K-скриншотов в `.png` без элементов интерфейса.
- **Умный трекер выхода серий (My Airing Tracker) и календарь релизов**: мониторинг новых эпизодов и появления выбранных студий дубляжа для списка «Смотрю», а также расписание онгоингов из API AniLibria, TMDB и Shikimori с временем выхода по МСК, векторными постерами и каскадным восстановлением.
- **Кинозал Watch Together и Voice Audio Ducking**: синхронный совместный просмотр с друзьями, встроенный голосовой и текстовый чат с автоматическим приглушением громкости фильма во время речи участников и синхронным переключением серий, сезонов и озвучек хостом.
- **Smart TV Cast и пульт STORM REMOTE**: беспроводная трансляция `4K/1080p .m3u8` и `.mp4` на телевизоры Samsung, LG, Sony, Android TV и Apple TV через DLNA, Chromecast и AirPlay, а также управление ПК или ТВ со смартфона по QR-коду без установки сторонних утилит.
- **Локальная медиатека (ПК и NAS) с Range-стримингом**: сканирование локальных и сетевых папок (`.mkv`, `.mp4`, `.webm`, `.avi`), автоподключение внешних субтитров и воспроизведение в плеере STORM с аппаратными шейдерами и аудио-движком.
- **STORM NEURAL, STORM Rewind и импорт списков**: аналитический ИИ-подбор контента по истории, жанровым весам и настроению, персональные кино-итоги года и двусторонний обмен коллекциями с MyAnimeList / Shikimori (`.xml`), Кинопоиск / IMDb (`.csv`) и STORM Backup (`.json`).
- **Хронология франшиз, CleanView, семейные профили и персонализация**: граф киновселенных в плеере, защита от рекламы AdShield и пропуск заставок, раздельные профили с детским режимом 18+, 4 режима каталога (3D-сетка, компактная сетка, детальный список, таблица), 9 тем STORM AURORA FLUID, 13 акцентов, 10 шрифтов и полная локализация на 11 языков с автоопределением.

## Поддерживаемые платформы и форматы

- **Windows (настольное приложение и веб-портал)**: установщик, портативная сборка и локальный сервер Node.js с запуском через `start.bat` или `watchdog.js`.
- **Android и Android TV (APK)**: нативное приложение с Edge-to-Edge экраном, нижней панелью управления одной рукой, встроенным Direct IP и CDN Bridge шлюзом, офлайн-хранилищем IndexedDB, а также отдельной сборкой `LEGACY.apk` для старых версий Android и 10-Foot UI для ТВ-приставок с пультом и геймпадом.
- **Smart TV и внешние устройства вывода**: беспроводная трансляция прямых потоков на телевизоры Samsung, LG, Sony, Android TV и Apple TV по протоколам DLNA, Chromecast и AirPlay.
- **Docker и серверное окружение**: готовые конфигурации `Dockerfile` и `docker-compose.yml` с поддержкой SQLite и MariaDB (`migrate-sqlite-to-mariadb.js`) для автономного развертывания в домашней сети или на NAS.

## Установка и запуск

- **Настольное приложение для Windows**: скачайте установщик `*Setup.exe` или портативный архив `*Portable.zip` (или `*.zip`) из раздела релизов и запустите установку с созданием ярлыков либо распакуйте архив в удобную папку.
- **Мобильное приложение для Android и Android TV**: загрузите установочный файл `*.apk` (или `*LEGACY.apk` для устройств со старыми версиями Android) из раздела релизов, откройте его на смартфоне, планшете или ТВ-приставке и подтвердите установку.
- **Запуск веб-портала из исходного кода (Node.js LTS)**: установите зависимости командой `npm install`, настройте `.env` по образцу `.env.example` (при необходимости мигрируйте базу скриптом `migrate-sqlite-to-mariadb.js`) и запустите сервис через `start.bat` или `npm start` (перезапуск контролирует `watchdog.js`). После старта интерфейс доступен по адресу `http://localhost:3900`.
- **Контейнерное развертывание через Docker**: поднимите стек портала и базы данных с помощью `Dockerfile` и `docker-compose.yml` командой `docker compose up -d --build`.

## Благодарности

- **Программы и утилиты**: WebTorrent, TorrServer и нативная сборка Android (`android_build`) для потокового воспроизведения и мобильного доступа.
- **Технологии и библиотеки**: Node.js, Express, `ws` (WebSocket), Cheerio, Parse5, Sharp, `mysql2`, SQLite, `anixapi`, Compression, CORS и IndexedDB.
- **Форматы и сервисы**: FanFilm4K, TMDB, TheTVDB, AniLibria, AniXart, Shikimori, Lift, Kinobox, Kodik, HDRezka, Collaps, Alloha, Bazon, VideoCDN, Vidsrc, VK Видео, RuTube, Wink, RuTracker, NNM-Club, Rutor, студии дубляжа (LostFilm, Red Head Sound, TVShows, HDRezka Studio, Кубик в Кубе, Jaskier), а также стандарты `.m3u8`, `.vtt`, `.mkv`, `.mp4`, `.xml`, `.csv`, DLNA, Chromecast и AirPlay.
- **Дизайн-система и экосистема**: фирменная дизайн-система **STORM AURORA FLUID** с 9 эталонными темами, 13 неоновыми акцентами, 10 переключаемыми шрифтами и интеграцией в экосистему **STORM SOFT**.

## Локализация и описание на 16 языках

<details>
<summary><strong>Deutsch</strong></summary>

<div>

**Plattformuebergreifendes 4K-Ultra-HD-Medienportal und Heimkino mit ueber 18 Quellen, Dual-Untertiteln, STORM X-Ray, Watch Together und Smart-TV-Oberflaeche.**

- Aggregation von mehr als 18 Medienquellen mit ausfallsicherem Multi-Balancer bis 4K Ultra HD sowie P2P-Streaming ueber WebTorrent und TorrServer.
- Dual-Untertitel-Studio und Live-Woerterbuch mit automatischer Pause beim Klicken, Lautschrift, Sprachausgabe und persoenlichem Wortschatz.
- Spoilerfreier KI-Saisonrueckblick, STORM X-Ray Szenenradar fuer Darsteller und Soundtracks sowie verlustfreie 4K-PNG-Schnappschuesse ohne UI.
- Watch Together Kinosaal mit Sprachchat und Voice Audio Ducking sowie kabelloses Smart TV Casting via DLNA, Chromecast und AirPlay.
- Native Apps fuer Windows, Android und Android TV, lokale PC/NAS-Mediathek mit Range-Streaming, 9 STORM AURORA FLUID Designs und 11 Sprachen.

Installiere das Windows-Setup oder die Android-APK aus den Releases oder starte das Webportal per npm install und npm start bzw. docker compose up -d.

</div>

</details>

<details>
<summary><strong>English</strong></summary>

<div>

**Cross-platform 4K Ultra HD media portal and cinema hub combining 18+ sources, dual subtitles, STORM X-Ray, Watch Together, and Smart TV support.**

- 18+ aggregated video sources with a fault-tolerant multi-balancer up to 4K Ultra HD plus P2P torrent streaming via WebTorrent and TorrServer.
- Dual Subtitles studio and interactive Live Dictionary with click-to-translate auto-pause, phonetics, pronunciation audio, and personal vocabulary saving.
- Spoiler-free AI Season Recap, STORM X-Ray scene radar for cast and OST metadata, timestamp bookmarks, and UI-free 4K PNG frame captures.
- Watch Together cinema rooms with voice chat and automatic audio ducking, QR-based STORM REMOTE control, and DLNA, Chromecast, and AirPlay casting.
- Native Windows, Android, and Android TV clients, local PC/NAS Range streaming library, 9 STORM AURORA FLUID themes, and 11 interface languages.

Install the Windows Setup or Portable package or the Android APK from Releases, or launch from source with npm install and npm start or Docker Compose.

</div>

</details>

<details>
<summary><strong>Español</strong></summary>

<div>

**Portal multimedia multiplataforma y cine 4K Ultra HD con mas de 18 fuentes, subtitulos dobles, STORM X-Ray, Watch Together e interfaz Smart TV.**

- Agregacion de mas de 18 fuentes multimedia con balanceador sin errores 404 hasta 4K Ultra HD y streaming P2P mediante WebTorrent y TorrServer.
- Estudio de subtitulos dobles y diccionario en vivo con traduccion al hacer clic, pausa automatica, pronunciacion y vocabulario personal.
- Resumen de temporadas con IA sin spoilers, radar de escena STORM X-Ray con reparto y banda sonora, y capturas 4K en PNG sin interfaz.
- Sala compartida Watch Together con chat de voz y atenuacion automatica de audio, control remoto QR y transmision por DLNA, Chromecast y AirPlay.
- Aplicacion nativa para Windows, Android y Android TV, biblioteca local en PC y NAS con Range streaming, 9 temas STORM AURORA FLUID y 11 idiomas.

Descarga el instalador de Windows o el APK de Android desde los lanzamientos, o inicia el portal con npm install y npm start o Docker Compose.

</div>

</details>

<details>
<summary><strong>Français</strong></summary>

<div>

**Portail multimedia multiplateforme et cinema 4K Ultra HD reunissant plus de 18 sources, doubles sous-titres, STORM X-Ray, Watch Together et mode Smart TV.**

- Agregation de plus de 18 sources video avec multi-equilibreur sans erreur 404 jusqu'en 4K Ultra HD et streaming P2P via WebTorrent et TorrServer.
- Studio de doubles sous-titres et dictionnaire interactif avec traduction au clic, pause automatique, prononciation et lexique personnel.
- Resume IA des saisons passees sans spoilers, radar STORM X-Ray affichant acteurs et bande originale, signets et captures 4K PNG sans interface.
- Salle Watch Together avec chat vocal et attenuation audio automatique, telecommande QR et diffusion DLNA, Chromecast et AirPlay sur Smart TV.
- Clients natifs Windows, Android et Android TV, mediatheque locale PC/NAS en streaming Range, 9 themes STORM AURORA FLUID et 11 langues.

Installez le programme Windows ou l'APK Android depuis les releases, ou lancez le portail avec npm install puis npm start ou Docker Compose.

</div>

</details>

<details>
<summary><strong>Italiano</strong></summary>

<div>

**Portale multimediale multipiattaforma e cinema 4K Ultra HD con oltre 18 fonti, doppi sottotitoli, STORM X-Ray, Watch Together e supporto Smart TV.**

- Aggregazione di oltre 18 fonti video con multi-balancer senza errori 404 fino al 4K Ultra HD e streaming P2P tramite WebTorrent e TorrServer.
- Studio per doppi sottotitoli e dizionario live con traduzione al clic, pausa automatica, pronuncia audio e salvataggio nel lessico personale.
- Riepilogo AI delle stagioni precedenti senza spoiler, radar scena STORM X-Ray per cast e colonna sonora e istantanee 4K PNG senza interfaccia.
- Sala condivisa Watch Together con chat vocale e ducking automatico dell'audio, telecomando QR e trasmissione Smart TV via DLNA, Chromecast e AirPlay.
- Client nativi per Windows, Android e Android TV, libreria locale PC/NAS con Range streaming, 9 temi STORM AURORA FLUID e 11 lingue supportate.

Installa il pacchetto Windows o l'APK Android dalle release, oppure avvia il portale con npm install e npm start o Docker Compose.

</div>

</details>

<details>
<summary><strong>Português (Brasil)</strong></summary>

<div>

**Portal multimidia multiplataforma e cinema 4K Ultra HD com mais de 18 fontes, legendas duplas, STORM X-Ray, Watch Together e interface Smart TV.**

- Agregacao de mais de 18 fontes de video com multi-balanceador sem erros 404 ate 4K Ultra HD e streaming P2P via WebTorrent e TorrServer.
- Estudio de legendas duplas e dicionario ao vivo com traducao por clique, pausa automatica, pronuncia em audio e vocabulario pessoal.
- Resumo de temporadas por IA sem spoilers, radar de cena STORM X-Ray com elenco e trilha sonora e capturas 4K em PNG sem interface.
- Sala Watch Together com chat de voz e atenuacao automatica do filme, controle remoto por QR Code e transmissao DLNA, Chromecast e AirPlay.
- Clientes nativos para Windows, Android e Android TV, biblioteca local em PC/NAS com Range streaming, 9 temas STORM AURORA FLUID e 11 idiomas.

Baixe o instalador para Windows ou o APK para Android nos lancamentos, ou execute o portal via npm install e npm start ou Docker Compose.

</div>

</details>

<details>
<summary><strong>Tiếng Việt</strong></summary>

<div>

**Cong da phuong tien va rap phim 4K Ultra HD da nen tang ket hop hon 18 nguon, phu de kep, STORM X-Ray, Watch Together va giao dien Smart TV.**

- Tong hop hon 18 nguon video voi bo can bang da luong khong loi 404 len den 4K Ultra HD va phat P2P qua WebTorrent, TorrServer.
- Studio phu de kep va tu dien truc tiep voi tinh nang nhap de dich, tu tam dung, phat am chuan va luu tu vung ca nhan.
- Tom tat mua phim bang AI khong tiet lo noi dung, ra-da canh quay STORM X-Ray va chup khung hinh 4K PNG sach khong dinh giao dien.
- Phong xem chung Watch Together co thoai nhom va tu dong giam am thanh phim, dieu khien QR va chieu len Smart TV qua DLNA, Chromecast, AirPlay.
- Ung dung goc cho Windows, Android va Android TV, thu vien PC/NAS ho tro Range streaming, 9 giao dien STORM AURORA FLUID va 11 ngon ngu.

Tai bo cai Windows hoac file APK Android tu muc phat hanh, hoac chay tu ma nguon bang npm install va npm start hay Docker Compose.

</div>

</details>

<details>
<summary><strong>Беларуская</strong></summary>

<div>

**Кросплатформавы мультымедыйны партал і 4K-кінатэатр з 18+ крыніцамі, падвойнымі субтытрамі, STORM X-Ray, Watch Together і рэжымам Smart TV.**

- Агрэгацыя 18+ крыніц відэа і адмоваўстойлівы мульты-балансір без памылак 404 з падтрымкай 4K Ultra HD і P2P-стрымінгу праз WebTorrent і TorrServer.
- Студыя падвойных субтытраў і жывы слоўнік з аўтапаўзай, транскрыпцыяй, агучваннем вымаўлення і захаваннем слоў.
- ШІ-дайдэст мінулых сезонаў без спойлераў, радар сцэны STORM X-Ray, закладкі момантаў і захаванне 4K-стоп-кадраў у PNG.
- Сумесны кіназал Watch Together з галасавым чатам і прыглушэннем гуку фільма, а таксама Smart TV Cast праз DLNA, Chromecast і AirPlay.
- Натыўны кліент для Android і Android TV з паўнаэкранным рэжымам, лакальнай медыятэкай ПК і NAS, 9 тэмамі STORM AURORA FLUID і 11 мовамі.

Спампуйце ўсталёўшчык для Windows або APK для Android з рэлізаў, ці запусціце партал з зыходнікаў праз npm install і npm start.

</div>

</details>

<details>
<summary><strong>Русский</strong></summary>

<div>

**Кроссплатформенный 4K-кинотеатр и медиапортал с 18+ источниками, двойными субтитрами, STORM X-Ray, Watch Together и режимом Smart TV.**

- Агрегация 18+ источников видео, отказоустойчивый мульти-балансер без 404 до 4K Ultra HD и P2P-стриминг через WebTorrent и TorrServer.
- Студия двойных субтитров и живой словарь с переводом по клику, автопаузой, озвучиванием произношения и сохранением в словарь.
- ИИ-дайджест прошлых сезонов без спойлеров, рентген кадра STORM X-Ray с актерами и OST, закладки сцен и 4K-скриншоты в PNG.
- Кинозал Watch Together с голосовым чатом и Voice Audio Ducking, пульт по QR-коду и трансляция Smart TV через DLNA, Chromecast и AirPlay.
- Нативные клиенты Windows, Android и Android TV, локальная медиатека ПК/NAS с Range-стримингом, 9 тем STORM AURORA FLUID и 11 языков.

Скачайте установщик Windows или APK для Android из раздела релизов либо запустите веб-портал из исходников через npm install и npm start.

</div>

</details>

<details>
<summary><strong>Українська</strong></summary>

<div>

**Кросплатформний 4K-кінотеатр і медіапортал із 18+ джерелами, подвійними субтитрами, STORM X-Ray, Watch Together та режимом Smart TV.**

- Агрегація 18+ джерел відео, відмовостійкий мульти-балансер без 404 до 4K Ultra HD та P2P-стрімінг через WebTorrent і TorrServer.
- Студія подвійних субтитрів і живий словник з перекладом по кліку, автопаузою, озвучуванням вимови та збереженням у власний словник.
- ШІ-дайджест минулих сезонів без спойлерів, рентген кадру STORM X-Ray з акторами та саундтреком, закладки сцен і 4K-знімки у PNG.
- Кінозал Watch Together з голосовим чатом і Voice Audio Ducking, пульт за QR-кодом і трансляція на Smart TV через DLNA, Chromecast та AirPlay.
- Нативні клієнти Windows, Android і Android TV, локальна медіатека ПК/NAS з Range-стрімінгом, 9 тем STORM AURORA FLUID і 11 мов.

Завантажте інсталятор Windows або APK для Android із релізів, або запустіть портал із вихідного коду через npm install і npm start.

</div>

</details>

<details>
<summary><strong>اردو</strong></summary>

<div dir="rtl">

**18+ ذرائع، ڈوئل سبٹائٹلز، STORM X-Ray، Watch Together اور Smart TV سپورٹ کے ساتھ کراس پلیٹ فارم 4K Ultra HD میڈیا پورٹل اور سنیما ہب۔**

- 404 غلطیوں کے بغیر 18+ میڈیا ذرائع کی یکجائی، 4K Ultra HD ملٹی بیلنسر اور WebTorrent و TorrServer کے ذریعے P2P ٹورنٹ اسٹریمنگ۔
- کلک پر آٹو پاز ترجمے، تلفظ آڈیو اور ذاتی لغت میں محفوظ کرنے کی سہولت کے ساتھ ڈوئل سبٹائٹلز اسٹوڈیو اور لائیو ڈکشنری۔
- اسپوائلر کے بغیر AI سیزن خلاصہ، اداکاروں اور ساؤنڈ ٹریک کے لیے STORM X-Ray ریڈار اور بغیر UI کے 4K PNG فریم اسکرین شاٹس۔
- وائس آڈیو ڈکنگ کے ساتھ Watch Together سنیما ہال، QR کوڈ ریموٹ کنٹرول اور DLNA، Chromecast و AirPlay کے ذریعے Smart TV کاسٹنگ۔
- Windows، Android اور Android TV کے لیے نیٹو کلائنٹس، مقامی PC/NAS میڈیا لائبریری، 9 STORM AURORA FLUID تھیمز اور 11 زبانوں کی سپورٹ۔

ریلیزز سے Windows سیٹ اپ یا Android APK انسٹال کریں، یا npm install اور npm start یا Docker Compose کے ذریعے پورٹل چلائیں۔

</div>

</details>

<details>
<summary><strong>العربية</strong></summary>

<div dir="rtl">

**بوابة وسائط وتطبيق سينمائي متعدد المنصات بجودة 4K Ultra HD يجمع أكثر من 18 مصدراً مع ترجمة مزدوجة وبث جماعي وواجهة تلفاز ذكي.**

- تجميع أكثر من 18 مصدر فيديو مع موازن تحميل ذكي دون أخطاء 404 وبث تورنت P2P عبر WebTorrent وTorrServer بجودة تصل إلى 4K Ultra HD.
- استوديو ترجمة مزدوجة مع قاموس تفاعلي فوري عند النقر مع الإيقاف التلقائي والنطق وحفظ الكلمات.
- ملخص المواسم السابقة بالذكاء الاصطناعي دون حرق للأحداث مع ميزة STORM X-Ray للتعرف على الممثلين والموسيقى التصويرية.
- غرفة مشاهدة جماعية Watch Together مع دردشة صوتية وخفض تلقائي لصوت الفيلم، وبث مباشر عبر DLNA وChromecast وAirPlay.
- تطبيق أصلي لنظام Android وAndroid TV مع مكتبة محلية وبث Range وواجهة STORM AURORA FLUID بـ 9 سمات و11 لغة.

قم بتثبيت حزمة Windows أو ملف APK لنظام Android من الإصدارات، أو شغّل الخادم عبر npm install ثم npm start أو docker compose up -d.

</div>

</details>

<details>
<summary><strong>हिन्दी</strong></summary>

<div>

**18+ स्रोतों, डुअल सबटाइटल, STORM X-Ray, Watch Together और Smart TV सपोर्ट के साथ क्रॉस-प्लेटफॉर्म 4K Ultra HD मीडिया पोर्टल और सिनेमा हब।**

- 404 त्रुटि के बिना 18+ मीडिया स्रोतों का एकत्रीकरण, 4K Ultra HD मल्टी-बैलेंसर और WebTorrent व TorrServer के माध्यम से P2P टॉरेंट स्ट्रीमिंग।
- क्लिक पर ऑटो-पॉज अनुवाद, उच्चारण ऑडियो और व्यक्तिगत शब्दकोश सहेजने के साथ डुअल सबटाइटल स्टूडियो और लाइव डिक्शनरी।
- बिना स्पॉइलर के AI सीजन रिकैप, कलाकार व साउंडट्रैक दिखाने वाला STORM X-Ray रडार और बिना UI के 4K PNG फ्रेम कैप्चर।
- वॉइस ऑडियो डकिंग के साथ Watch Together सिनेमा रूम, QR कोड रिमोट कंट्रोल और DLNA, Chromecast व AirPlay द्वारा Smart TV कास्टिंग।
- Windows, Android और Android TV के लिए नेटिव क्लाइंट, लोकल PC/NAS मीडिया लाइब्रेरी, 9 STORM AURORA FLUID थीम और 11 भाषाओं का समर्थन।

रिलीज़ से Windows सेटअप या Android APK इंस्टॉल करें, या npm install और npm start अथवा Docker Compose से वेब पोर्टल चलाएं।

</div>

</details>

<details>
<summary><strong>বাংলা</strong></summary>

<div>

**18+ উৎস, ডুয়াল সাবটাইটেল, STORM X-Ray, Watch Together এবং Smart TV ইন্টারফেসসহ ক্রস-প্ল্যাটফর্ম 4K আল্ট্রা HD মিডিয়া পোর্টাল ও সিনেমা অ্যাপ।**

- 404 ত্রুটি ছাড়াই 18+ মিডিয়া উৎস ও মাল্টি-ব্যালেন্সার এবং WebTorrent ও TorrServer এর মাধ্যমে 4K Ultra HD পর্যন্ত P2P স্ট্রিমিং।
- ডুয়াল সাবটাইটেল স্টুডিও ও লাইভ ডিকশনারি, যেখানে শব্দে ক্লিক করলেই অটো-পজ, উচ্চারণ, সমার্থক শব্দ এবং ব্যক্তিগত শব্দভান্ডারে সংরক্ষণ সুবিধা রয়েছে।
- স্পয়লারমুক্ত AI সিজন রিক্যাপ, অভিনেতা ও সাউন্ডট্র্যাক দেখানোর জন্য STORM X-Ray এবং UI-ছাড়া 4K PNG ফ্রেম ক্যাপচার।
- ভয়েস অডিও ডাকিংসহ Watch Together সিনেমা হল, QR কোড রিমোট কন্ট্রোল এবং DLNA, Chromecast ও AirPlay এর মাধ্যমে Smart TV কাস্ট।
- Android ও Android TV-এর জন্য নেটিভ অ্যাপ, লোকাল PC/NAS মিডিয়া লাইব্রেরি, 9টি STORM AURORA FLUID থিম এবং 11টি ভাষার সমর্থন।

রিলিজ থেকে Windows সেটআপ বা Android APK ডাউনলোড করুন, অথবা npm install ও npm start কিংবা docker compose up -d দিয়ে পোর্টাল চালু করুন।

</div>

</details>

<details>
<summary><strong>日本語</strong></summary>

<div>

**18以上のソース、デュアル字幕、STORM X-Ray、Watch Together、Smart TV操作を統合したマルチプラットフォーム4K Ultra HDメディアポータル。**

- 18以上の動画ソースを統合する耐障害マルチバランサーにより4K Ultra HD配信およびWebTorrent・TorrServer経由のP2Pストリーミングに対応。
- 2言語同時表示のデュアル字幕スタジオと、クリック翻訳・自動一時停止・発音再生・単語保存を備えたライブ辞書機能を搭載。
- ネタバレなしのAIシーズン要約、出演者やOSTを表示するSTORM X-Ray、UIなしの4K PNG静止画キャプチャに対応。
- ボイスチャットと自動音声ダッキングを備えたWatch Together同時視聴ルーム、QRリモコン、DLNA・Chromecast・AirPlay送信に対応。
- Windows・Android・Android TV向けネイティブアプリ、PC/NASローカルライブラリ、9種のSTORM AURORA FLUIDテーマ、11言語に対応。

ReleasesからWindowsインストーラまたはAndroid APKを導入するか、npm install後にnpm startやDocker Composeで起動します。

</div>

</details>

<details>
<summary><strong>简体中文</strong></summary>

<div>

**集18+片源、双语字幕、STORM X-Ray、Watch Together协同观影与Smart TV大屏模式于一体的跨平台4K Ultra HD媒体中心。**

- 聚合超过18个影视与动漫来源，支持4K Ultra HD无404智能多线路调度以及基于WebTorrent和TorrServer的P2P种子串流。
- 双语字幕工作室与实时词典，支持点击或悬停查词、自动暂停、音标与发音朗读以及个人生词本收藏。
- 无剧透AI前情回顾、识别演员与配乐的STORM X-Ray场景透视，以及无界面元素的4K PNG原画截图。
- 支持语音聊天与人声自动闪避的Watch Together同步放映厅、二维码手机遥控，以及DLNA、Chromecast与AirPlay投屏。
- 提供Windows、Android与Android TV原生客户端、本地PC/NAS Range串流媒体库、9套STORM AURORA FLUID主题及11种语言界面。

从发布页下载Windows安装包或Android APK，或使用npm install与npm start以及Docker Compose从源码启动门户。

</div>

</details>
