---
name: storm-team-multimedia
description: STORM TEAM (14.0.0) Always-On council for STORM MULTIMEDIA (18 Tier-1 roles, G-STORM-TEAM-ALWAYS-ON, G-STORM-ARTIST-ALWAYS-ON, STORM PRISM).
---

# STORM TEAM Project Council: STORM MULTIMEDIA (18 специалистов, Tier-1)

> **СТАНДАРТ КОМАНДЫ**: STORM TEAM 14.0.0: 12 дивизионов, 146 выделенных команд (T01-T146), 667 ролей Master / Principal / Tier-1, 105 архетипов

- **Архетип(ы)**: `smart_tv_big_picture_streaming, android_native, webgl_coldstart_perf_audio_privacy, runtime_ui_svg_i18n_integrity`
- **Стек**: `Android / Kotlin, Docker, HTML/CSS Web UI, TypeScript/JavaScript`
- **Баланс SoD**: `GOVERNANCE=1`, `AUTHOR=8`, `VERIFIER=8`, `OPS=1`
- **Кластер(ы) синергии**: Кластер D: Чтение, Литература, Медиа, Творчество и Производство контента
- **Смежные продукты STORM**: STORM READER, STORM MINERVA, STORM STUDIO, STORM AVATAR, STORM PRINT RADAR
- **Мастер-реестр**: `F:\STORM TEAM\` (v14.0.0, 12 дивизионов, 146 отдельных профильных команд, 667 ролей; каноническая беседа `bcb38095-c393-475d-ab88-9268f8d087c9`)

## Обязательные инварианты
0. **Always-On (`G-STORM-TEAM-ALWAYS-ON`)**: `storm-team-multimedia` подключается при КАЖДЫХ правках в `STORM MULTIMEDIA` (точечная правка -> `AUTHOR` + `VERIFIER` + тест; фича/UI/релиз -> `Audit -> Build -> Verify`). В ответе перечисляй роли и гейты.
1. **Tier-1**: уровень Master/Principal/Tier-1, проверяемые факты `file:line`.
2. **Rust-First (по подтверждению)**: миграция существующего стека на Rust СТРОГО после подтверждения пользователя.
3. **Дизайн `STORM HYPERION 2026` (`3.0.0`, Законы 61, 71-76 / `G-STORM-HYPERION-2026`)**: 13 тем (`STORM MIDNIGHT` по умолч. для всех программ и установщиков), 13 акцентов, 5 структур, 8 иконок (`--ico-*`, 0 эмодзи), 4 вида, `#000000`/`#ffffff` `Century Gothic`, 0 `U+00B7`, радиусы `<= 8px`, 0 скролла 390px..4K, 100% офлайн, живой DnD (71), 1-в-1 контролы/таблицы (72), 0 наездов (73), ресайз-сайдбар (75), `audit-design --strict` (`F:\STORM TEAM\standards\ECOSYSTEM_UNIFICATION.md`).
4. **Синергия**: объединяй общие модули по `F:\STORM TEAM\standards\SYNERGY_MATRIX.md`.
5. **3-фазный SoD (`G-ZERO-DROPPED-FINDINGS`, Закон 74 + `G-LIVE-ALL-STATES-VISUAL-PROOF` + `G-COLLAPSED-SIDEBAR-CONTAINMENT`)**: 100% находок `P0/P1/P2` -> `WORK/storm_audit_ledger.json` -> `verify-ledger --strict` + `storm_ui_runtime_audit.py --strict` + просмотр PNG всех состояний (`AUTHOR != VERIFIER`).
6. **16/16 Арт-критика (G-STORM-ARTIST-ALWAYS-ON, T125)**: лого/обложки/спрайты через Nano Banana (0 PIL/TTF) + приемка по пиксельной линейке.
7. **Горячие клавиши и `F11` (Закон 77 / `G-FULL-HOTKEYS-AND-F11-FULLSCREEN`)**: `F11` fullscreen/restore, `Esc`, `Ctrl+K/F/B/S/Z/Y`, `e.code` RU+EN, `isTypingTarget`.
8. **Тихий фон**: `STORM_QA_SILENT_BG=1`, `BelowNormal`, >=1 свободное ядро ЦП, только ASCII `-` (`#2093`).

<!-- STORM_INOCULATION_START -->
## Активный реестр нулевого повтора ошибок (`G-ZERO-REPEAT-ERRORS`, epoch=51)
- **Безусловное Always-On подключение (`G-STORM-TEAM-ALWAYS-ON`) и 0 пропущенных находок (`G-ZERO-DROPPED-FINDINGS`)**: совет подключается при КАЖДЫХ изменениях; 100% находок `P0/P1/P2` закрываются и сверяются `verify-ledger --strict`.
- **Автономный цикл самопроверки (`G-AUTONOMOUS-SELF-VERIFY-LOOP`)**: до показа результата пользователю ОБЯЗАТЕЛЕН цикл `AUTHOR -> независимый VERIFIER -> verify-release --strict -> исправление -> повторная проверка` до `0 P0 / 0 P1 / 0 P2`.
- **Жесткий предрелизный гейт (`G-PRE-DELIVERY-HARD-GATE`)**: `python "F:\STORM TEAM\tools\storm_team_cli.py" verify-release --project-dir "<PROJECT_DIR>" [--ui-target "<URL_OR_HTML>"] [--test-cmd "<CMD>"] --strict`.
- **Запрет повтора исторических ошибок (обязательный чек-лист для каждого `AUTHOR` и `VERIFIER`)**:
  - `DEF-001` (`P0`, Law 71, `DRAG_DROP_PROMPT_WITHOUT_HANDLER`): Dead Drag-and-Drop prompt without working desktop/UIPI drop pipeline
  - `DEF-002` (`P1`, Law 74 / Law 61, `MONOCHROME_UI_ICONS_VIOLATION`): Dropped P1/P2 specialist findings and monochrome SVG icon blind spot (P1-023 class)
  - `DEF-003` (`P0`, Law 72, `CHECKBOX_SHAPE_DRIFT_VIOLATION`): Drifted checkboxes, native scrollbars, and unbordered/uncentered tables
  - `DEF-004` (`P0`, Law 73, `BLOCK_OVERLAP_COLLISION`): Overlapping/zero-gap blocks, clipped panels, and corrupted Cyrillic font decode
  - `DEF-005` (`P0`, Law 75, `CARD_ERGONOMICS_VIOLATION`): Cramped fixed sidebar and card text-on-badge or button clipping collisions
  - `DEF-006` (`P0`, Law 76, `EXTERNAL_CDN_SCRIPT_DEPENDENCY`): Offline external CDN failure, middot leakage, capsule bloat, and indistinct light themes
  - `DEF-007` (`P0`, Law 76, `COLLAPSED_SIDEBAR_CONTAINMENT_VIOLATION`): Collapsed icon-only sidebar chopped brand, glued label+value, button text bleed, and sidebar scrollbar
  - `DEF-008` (`P0`, Law 76, `UI_MATRIX_EXHAUSTIVE_SWEEP_VIOLATION`): Single-state happy-path QA missing mobile 390px overflow, alternate tab breaks, and ragged button grids
  - `DEF-009` (`P0`, Law 76, `POPOVER_OCCLUDED_BY_FOREIGN_ELEMENT`): Dropdown or popover menu sliced or occluded by sibling toolbar/chip stacking context
  - `DEF-010` (`P0`, Law 76, `EXCESSIVE_PILL_RADIUS_VIOLATION`): Bright solid selection drowning icons, selection/focus outline clipping, capsule pill radius >6px/>8px, fake web Snap Layouts, duplicate Settings/About, and unrequested gimmicks
  - `DEF-011` (`P0`, Law 76, `HORIZONTAL_PAGE_OVERFLOW`): Mobile 390x844 table horizontal scroll, tabs/KPI edge overflow, text clipping, and bottom-nav overlap on pagination
  - `DEF-012` (`P0`, Law 76, `AMBIGUOUS_INLINE_TOGGLE_ROW_VIOLATION`): Chaotic ragged option button rows, unnecessary background canvas shaders, ambiguous inline multi-toggle rows, and redundant website footers
  - `DEF-013` (`P0`, Law 76 + Ecosystem Unification Section 5, `ECOSYSTEM_PROFILE_EXPLICIT_USER_ONLY_AND_PURE_STORM_HUB`): Silent background ecosystem_profile.json theme hijack and non-STORM apps inside STORM Ecosystem Hub
  - `DEF-014` (`P0`, Law 11 + Law 70 + Law 76, `WINDOW_CONTROLS_SNAP_AND_MODE_EXIT_VIOLATION`): Compact mode exit button hidden by narrow media query, unframed window controls, and missing Win11 Snap Layouts HTMAXBUTTON
  - `DEF-015` (`P0`, Law 70, `WEBVIEW2_SNAP_APP_REGION_HTTRANSPARENT_TRAP`): WebView2 Snap Layouts broken by app-region drag and HTTRANSPARENT child subclassing
  - `DEF-016` (`P0`, Law 70, `WEBVIEW2_STARTUP_PLACEMENT_CLIENT_SYNC_VIOLATION`): Frameless WebView2 startup off-screen shift, DPI overflow, and bottom white strip
  - `DEF-017` (`P0`, Law 76, `MOBILE_SCROLL_VIEWPORT_CRUSHED_VIOLATION+DARK_THEME_LOW_CONTRAST_BRAND_OR_CONTROL_VIOLATION`): Mobile scrollable vertical list crushed below 50% viewport by sticky chrome, dark-mode invisible brand title, and white checkboxes
  - `DEF-018` (`P0`, Law 76 + Q30 Eternity (K22/K23/K28/K57-K60), `UNIVERSAL_ART_16_OF_16_PIXEL_RULER_MISSING`): Logos, covers, sprites, patterns and fonts shipped outside game localizations without 16/16 Art Director & pixel-ruler verification
  - `DEF-019` (`P0`, Law 70, `WEBVIEW2_RESIZED_REENTRANT_WM_SIZE_FREEZE_TRAP`): Re-entrant WM_SIZE / SWP_FRAMECHANGED inside tao WindowEvent::Resized freezes WebView2 app hidden at 100% CPU
  - `DEF-020` (`P0`, G-ZERO-REPEAT-ERRORS, `CHECK-ANDROID-CFG-PARITY`): Platform-gated cfg(target_os = android) struct-field drift
  - `DEF-021` (`P0`, Law 77, `MISSING_F11_FULLSCREEN_HOTKEY_VIOLATION+MISSING_KEYBOARD_HOTKEY_SUPPORT_VIOLATION`): Missing full keyboard hotkey support or broken F11 fullscreen toggle/restore
  - `DEF-022` (`P0`, Law 60 + Law 75 + Law 76, `SIDEBAR_TOGGLE_NO_WIDTH_CHANGE_VIOLATION+SIDEBAR_COLLAPSE_HID_ICON_ITEMS_VIOLATION+SIDEBAR_TOGGLE_RESTORE_FAILED_VIOLATION`): Sidebar toggle button trapped narrow by icon_only_nav and hides entity/account icons on collapse
  - `DEF-023` (`P0`, Law 78, `UNIFIED_HYPERION_AUTO_UPDATER_LAW78_VIOLATION`): Update confirm button leaves modal stuck with silent error, blocked SGW query URL, ignored API SHA-256, or missing installer update flags
  - `DEF-024` (`P0`, Law 76, `BUTTON_CHILD_OVERFLOW_VIOLATION`): Button or sidebar nav-item child badge/counter overflows container border at minimum width
  - `DEF-025` (`P0`, Law 61 + Law 76 + Q31 Singularity (K71), `RUNTIME_SVG_EMOJI_WIPEOUT_RISK`): Runtime JS/i18n emoji wipeouts of Law-61 SVGs, raw Markdown in update modals, white-on-light contrast drift, and missing mobile safe-area padding
  - `DEF-026` (`P0`, G-ZERO-REPEAT-ERRORS + Q31 Singularity (K71), `UNISOLATED_TEST_DB_OR_NONATOMIC_SAVE_VIOLATION`): Destructive tests deleting production DB rows without IS_TEST_RUN isolation, client purge wiping user progress, and non-atomic saves or Excel/JSON ACL drift
  - `DEF-027` (`P0`, Law 76 + Q31 Singularity (K71), `WEBGL_COLDSTART_PERF_OR_MIC_PRIVACY_VIOLATION`): WebGL context destruction and synchronous texture storms, blocking cold-start large JSON loads without SWR/ETag, and unguarded localhost microphone permissions
  - `DEF-028` (`P0`, Law 78 + Q31 Singularity (K71-K72), `EMPTY_SILENT_CATCH_VIOLATION`): Silent empty catch / except:pass blocks in code or QA tools, raw shell string interpolation, and untracked private signing keys (.pfx/.pem) on disk
  - `DEF-029` (`P1`, Law 79, `NATIVE_UNSTYLED_RANGE_SLIDER_VIOLATION`): Native unstyled white browser range sliders leaking into dark/light STORM MONOLITH themes
  - `DEF-030` (`P1`, Law 80, `PROPORTIONAL_MODAL_90PCT_OR_BLUR_VIOLATION`): Cramped fixed-size modal/settings dialogs or unblurred opaque backdrops failing to track 90% x 90% of main window
  - `DEF-031` (`P1`, Law 81, `TABLE_THEME_GRID_OR_ALIGNMENT_VIOLATION`): Theme-desynced white table headers in dark themes, invisible/missing V+H cell dividers, uncentered table data columns, and ALL-CAPS/uppercase table column headers
  - `DEF-032` (`P1`, Law 72 / Law 79, `SWITCH_VERTICAL_ALIGNMENT_VIOLATION`): Toggle switch thumb and housing vertical off-centering or border flush clip inside switch track and toggle card
  - `DEF-033` (`P1`, Law 72 / Law 79, `BUTTON_TO_BLOCK_ZERO_GAP_VIOLATION`): Zero vertical or horizontal clearance gap between buttons/action bars and adjacent cards or blocks
  - `DEF-034` (`P1`, Law 82, `CONTEXT_MENU_MISSING_OR_UNSTYLED_VIOLATION`): Missing or unstyled browser right-click context menus across app menus, tabs, settings, tables, and workspace
  - `DEF-035` (`P1`, Law 83, `PLATFORM_FLAG_OR_MONOLITH_BADGE_VIOLATION`): Generic placeholder platform icons, missing real SVG language flags, or missing visible STORM MONOLITH design indicator
  - `DEF-036` (`P1`, Law 73 / Law 76 / Law 79, `TEXT_OVERFLOW_OUTSIDE_BORDER_VIOLATION`): Text bleeding outside non-button badge/banner borders (white-space: nowrap) and oversized 7-16px button/card border-radii slipping past static/runtime guards
  - `DEF-037` (`P1`, Law 84, `VERSION_COOKIES_FOOTER_SHIELD_VIOLATION`): Missing visible clean-semver version badge, website Cookies/legal notices, compact STORM TEAM rights footer, or anti-copy site shield (or shield breaking file workflows)
  - `DEF-038` (`P1`, Law 65 / Law 76 / Law 79, `DEFAULT_THEME_NOT_MIDNIGHT_VIOLATION`): Default theme in programs or installers set to STORM DAY or non-midnight instead of STORM MIDNIGHT
  - `DEF-039` (`P1`, Law 85, `SOVEREIGN_LAWS85_89_VIOLATION`): Raw browser title/select/alert-confirm-prompt, missing Command Palette, Toast Undo, Skeleton, or specular rim
  - `DEF-040` (`P1`, Law 86, `SOVEREIGN_LAWS85_89_VIOLATION`): Missing 152-FZ/GDPR consent log, EULA/license/DMCA/ERID legal helpers, skip-link, context help, or WCAG AAA dual status
  - `DEF-041` (`P0`, Law 87, `SOVEREIGN_LAWS85_89_VIOLATION`): Unsanitized raw innerHTML without Trusted Types policy, missing DLP watermark, 30s clipboard wipe, session lock, or SHA-256 badge
  - `DEF-042` (`P1`, Law 88, `SOVEREIGN_LAWS85_89_VIOLATION`): Non-virtualized 100k+ tables, Eco-Perf dropping Law 80 modal blur below 10px, or missing CrashShield Safe Mode/watchdog
  - `DEF-043` (`P1`, Law 89, `INSTALLER_OPTICAL_DOTGRID_MISSING`): Flat/static generic program icons, removed prism/sovereign icon packs, or installers missing phase-aligned 22px Optical Dot-Field and STORM PRISM chrome
  - `DEF-044` (`P1`, Law 90, `PROMPT_TAX_OR_GUARDRAIL_HOOK_VIOLATION`): Bloated always-loaded rules wasting prompt tokens, unstable cache prefixes, or missing automatic PostToolUse code-first guardrail hook
  - `DEF-045` (`P1`, Law 83 / Law 84 / Law 89, `DESIGN_SYSTEM_BADGE_OUTSIDE_SETTINGS_OR_DETACHED_VERSION`): Version badge detached from app title or STORM PRISM design name exposed outside Settings
  - `DEF-046` (`P1`, Law 84, `COOKIE_CONSENT_PERSISTENCE_FAILURE`): Cookie consent banner keeps reappearing after accept or dismiss due to intercepted localStorage and missing cookie fallback
  - `DEF-047` (`P1`, Law 76 / Law 85 / Law 89, `MISSING_LIVE_PREVIEW_OR_LIFO_ESCAPE_VIOLATION`): Customization pickers lacked dynamic live previews and nested modals violated LIFO Escape closing
  - `DEF-048` (`P0`, Law 74, `CHECK-WINFORMS-FONT-POOL`): WinForms Control.Font value-equality dispose causes Parameter is not valid crash
  - `DEF-049` (`P1`, Law 84 / Law 89 / Law 90, `CLEAN_BRAND_ICON_OR_FOOTER_DRIFT`): Clean brand drift (STORM TEAM 13/14), pale/blurry icons, or missing universal legal footer
  - `DEF-050` (`P0`, Law 74, `CHK-8X-SHARPNESS-GUARD`): Desktop 8X downscale blurry from LowEndPassGuard and MMPX
- Полные правила профилактики: `F:\STORM TEAM\standards\defect_inoculation_registry.json`.
<!-- STORM_INOCULATION_END -->

## Состав совета по профильным командам

- **Фокус проекта**: `WORK/, android_build/, assets/, data/, database/, middlewares/`

### T15: Команда игровой и профессиональной периферии
- `multimedia-input-haptics-peripherals-engineer` (`AUTHOR`)
### T21: Команда разработки под Android (Legacy - Latest и AOSP)
- `multimedia-android-kotlin-compose-ndk-vulkan-engineer` (`AUTHOR`)
- `multimedia-android-legacy-armv7-lowram-engineer` (`AUTHOR`)
- `multimedia-android-aosp-custom-rom-apk-engineer` (`OPS`)
### T106: Команда независимой крипто-верификации улик, Live Visual Lab и флот-сентинела дефектов
- `multimedia-live-visual-matrix-geometry-verifier` (`VERIFIER`)
- `multimedia-independent-accessibility-i18n-verifier` (`VERIFIER`)
### T125: Команда художников логотипов, эмблем, обложек, пиксель-арта, шрифтовой линейки и 16/16 Арт-критики (Nano Banana / 1G)
- `multimedia-master-logo-emblem-nanobanana-artist` (`AUTHOR`)
- `multimedia-independent-16-of-16-art-director-critic` (`VERIFIER`)
- `multimedia-independent-type-ruler-pattern-pixel-metrologist` (`VERIFIER`)
### T127: Команда целостности рантайм-UI, Law-61 SVG-иконок и 16-языковой локализации ПО
- `multimedia-independent-hotkey-f11-accessibility-verifier` (`VERIFIER`)
### T129: Команда производительности 3D/WebGL/Canvas, холодного старта и приватности аудио-устройств
- `multimedia-local-audio-voice-and-mic-privacy-engineer` (`AUTHOR`)
- `multimedia-cold-start-swr-etag-delta-sync-engineer` (`AUTHOR`)
- `multimedia-independent-audio-privacy-and-provenance-verifier` (`VERIFIER`)
### T139: Команда Smart TV, 10-ft Big Picture, HLS/IPTV и DLNA/Cast медиасистем
- `multimedia-smart-tv-10ft-architect` (`GOVERNANCE`)
- `multimedia-hls-iptv-player-engineer` (`AUTHOR`)
- `multimedia-dlna-cast-discovery-engineer` (`AUTHOR`)
- `multimedia-independent-tv-focus-remote-verifier` (`VERIFIER`)
- `multimedia-independent-stream-latency-codec-verifier` (`VERIFIER`)

## Протокол запуска
- Вызывай профильных агентов через `invoke_subagent` (`Model="flash"` для сбора фактов и аудита) или параллельно через `run_workflow`.
- После первичного скаффолдинга замени общие фокусные пути точными директориями/файлами проекта и дополни специфические метрики.
- Проверяй валидность плагина командой: `python "F:\STORM TEAM\tools\storm_team_cli.py" validate --target "<PLUGIN_DIR>"`.
