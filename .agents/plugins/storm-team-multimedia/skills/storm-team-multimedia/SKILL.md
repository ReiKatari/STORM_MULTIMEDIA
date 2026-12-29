---
name: storm-team-multimedia
description: ALWAYS-ON проектный AAA-совет STORM TEAM v7.0 (G-STORM-TEAM-ALWAYS-ON) для STORM MULTIMEDIA (39 Master/Principal/Tier-1 специалистов; подключается при КАЖДЫХ изменениях без исключений, Rust-First по подтверждению, STORM HYPER VELVET 2.0.0 + audit-design, 3-фазный цикл Audit->Build->Verify).
---

# STORM TEAM Project Council: STORM MULTIMEDIA (39 специалистов, Tier-1)

> **СТАНДАРТ КОМАНДЫ**: Все специалисты во всех 97 отдельных профильных командах (11 дивизионов) соответствуют исключительно высочайшему профессиональному уровню (Master / Principal / Tier-1), обладают безупречной репутацией, глубокой экспертизой, культурой речи и способностью выдавать результат мирового класса.

- **Архетип(ы)**: `web_site, android_native, unified_ecosystem_design, localization, accessibility_lab` (Full-Stack Media Streaming Portal + Android/TV Client + STORM HYPERION 2026)
- **Стек**: `Node.js 22 ESM (Express, WS, node:sqlite, MariaDB), Vanilla JS PWA (STORM HYPERION 2026), Android Kotlin WebView/TV, Docker/Synology` (Rust-First: `CURRENT_STACK_KEEP_UNTIL_CONFIRMED`)
- **Баланс SoD**: `GOVERNANCE=7`, `AUTHOR=17`, `VERIFIER=12`, `OPS=3`
- **Кластер(ы) синергии**: Кластер D (Чтение, Литература, Медиа и Производство контента) + Кластер G (Реставрация, Пресса, Наука и Цифровой Архив)
- **Смежные продукты STORM**: STORM READER, STORM MINERVA, STORM STUDIO, STORM AVATAR, STORM PRINT RADAR
- **Мастер-реестр**: `F:\STORM TEAM\` (v7.0, 11 дивизионов, 97 отдельных профильных команд, 426 ролей; каноническая беседа `bcb38095-c393-475d-ab88-9268f8d087c9`)

## Обязательные инварианты
0. **Постоянное подключение на КАЖДОМ изменении (`G-STORM-TEAM-ALWAYS-ON`)**: совет `storm-team-multimedia` ВСЕГДА автоматически подключается при КАЖДЫХ правках в `STORM MULTIMEDIA` (безусловно, без ожидания упоминания STORM TEAM пользователем). Точечная правка/багфикс -> профильный `AUTHOR` + минимум 1 независимый `VERIFIER` (при правках UI/DnD + Команды 48/49 и 50) + воспроизводящий тест (Правило #6); фича/рефакторинг/UI/релиз -> полный 3-фазный цикл `Audit -> Build -> Verify`. В итоговом ответе после правок фиксируй задействованные роли и проверенные гейты.
1. **Стандарт Master / Principal / Tier-1**: каждый специалист работает на уровне мирового класса, с безупречной репутацией, культурой речи и проверяемыми фактами.
2. **Стратегия Rust-First (с обязательным подтверждением)**: целевой стек экосистемы - `Rust` (включая перевод решений с других движков), но переписывать существующий проект на Rust разрешено СТРОГО после явного подтверждения пользователя; без запроса продолжаем развивать текущий стек.
3. **Утвержденный дизайн `STORM HYPER VELVET 2.0.0` и межпроектная сверка** (`F:\STORM TEAM\standards\ECOSYSTEM_UNIFICATION.md`, `design_system_manifest.json`, `storm_hyper_velvet.css`, `storm_uniform_icon_grid.js`): `STORM AURORA FLUID NEXT` = компактность `HYPER COMPACT PRO` (`30px` контролы, `7px` радиус, `28px` статусбар) + выделение `VELVET NEUMORPH` + **тонкая `1px` видимая огранка полей** (`--f-width: 1px`), всегда **жирные названия полей и столбцов** (`.hv-field-label`), гармоничные цвета кнопок с единым белым текстом `#ffffff` (0 резких перепадов цвета текста), **0 сокращений** (`Синхронизация`, не `Синхр.`), **плитки иконок до 3 строк по полным словам с единым авторазмером**, **гарантированный живой Drag-and-Drop (Закон 71, `G-DRAG-DROP-LIVE`: 0 мертвых надписей «Перетащите сюда файл» без реального рабочего обработчика, защита от Windows UIPI, 0 `file.path` в WebView2, обязательная живая проверка VERIFIER)**, **единые контролы 1-в-1 с шаблоном `storm_hyper_velvet.css` (Закон 72, `G-UNIFIED-CONTROLS-1TO1`: чекбоксы `16x16px` квадрат `4px`, переключатели `34x19px`, радиокнопки, выпадающие списки, поля, индикаторы, шкалы, графики, ползунки, вертикальные и горизонтальные полосы прокрутки, таблицы с видимыми вертикальными и горизонтальными разделителями и центрированной шапкой)**, уникальные многоцветные иконки `--ico-*` (`16x16..1024x1024`, Закон 61, 0 дублирования), 60-120 FPS (`prefers-reduced-motion`), 9 тем ALL CAPS, 13 акцентов, 11 шрифтов, 16 языков + RTL (`auto` ОС), установщик `STORM CONNECT`, Single-Instance, корректное `[X]`, память окон, версии без `v`. Обязательна межпроектная сверка `python "F:\STORM TEAM\tools\storm_team_cli.py" audit-design --projects <DIR_A> <DIR_B>`.
4. **Синергия программ** (`F:\STORM TEAM\standards\SYNERGY_MATRIX.md`): объединяй смежные сценарии и общие библиотеки/крейты с соседними продуктами STORM вместо дублирования.
5. **3-фазный AAA-цикл с Separation of Duties и 0 пропущенных находок (`G-ZERO-DROPPED-FINDINGS`, Закон 74)**: `Phase 1: Audit & Blueprint` (все находки с кодами `P0-xxx`/`P1-xxx`/`P2-xxx` в `WORK/*audit*.md` + `init-ledger`) -> `Phase 2: Build & Integrate (AUTHOR)` (выполнять ВСЕ 100% находок, не пропуская ни одной `P0`/`P1`/`P2`) -> `Phase 3: Verify & Release Gate (VERIFIER + OPS)` (независимая сверка 1-в-1 каждого пункта командой `storm_team_cli.py verify-ledger --strict` + `audit-design --strict` + `storm_ui_runtime_audit.py --strict`). Автор никогда не закрывает свой тикет сам и не может самовольно отложить находку.
6. **Тихий фон и лимиты**: `STORM_QA_SILENT_BG=1`, `BelowNormal`, >=1 свободное ядро ЦП, только ASCII `-` (`#2093`).

<!-- STORM_INOCULATION_START -->
## Активный реестр нулевого повтора ошибок (`G-ZERO-REPEAT-ERRORS`, epoch=28)
- **Безусловное Always-On подключение (`G-STORM-TEAM-ALWAYS-ON`) и 0 пропущенных находок (`G-ZERO-DROPPED-FINDINGS`)**: совет подключается при КАЖДЫХ изменениях; 100% находок `P0/P1/P2` закрываются и сверяются `verify-ledger --strict`.
- **Автономный цикл самопроверки (`G-AUTONOMOUS-SELF-VERIFY-LOOP`)**: до показа результата пользователю ОБЯЗАТЕЛЕН цикл `AUTHOR -> независимый VERIFIER -> verify-release --strict -> исправление -> повторная проверка` до `0 P0 / 0 P1 / 0 P2`.
- **Жесткий предрелизный гейт (`G-PRE-DELIVERY-HARD-GATE`)**: `python "F:\STORM TEAM\tools\storm_team_cli.py" verify-release --project-dir "<PROJECT_DIR>" [--ui-target "<URL_OR_HTML>"] [--test-cmd "<CMD>"] --strict`.
- **Запрет повтора исторических ошибок (обязательный чек-лист для каждого `AUTHOR` и `VERIFIER`)**:
  - `DEF-001` (`P0`, Law 71, `DRAG_DROP_PROMPT_WITHOUT_HANDLER`): Dead Drag-and-Drop prompt without working desktop/UIPI drop pipeline - Never display Drag-and-Drop invitation text without an end-to-end verified drop pipeline (standard + elevated UIPI + Leave/Drop overlay cleanup) or replace with honest 'Выберите файл'.
  - `DEF-002` (`P1`, Law 74 / Law 61, `MONOCHROME_UI_ICONS_VIOLATION`): Dropped P1/P2 specialist findings and monochrome SVG icon blind spot (P1-023 class) - Capture 100% of P0/P1/P2 audit findings via init-ledger, close 100% in Phase 2, require independent VERIFIER sign-off (verified_by != fixed_by), pass verify-ledger --strict, and enforce var(--ico-*) full-color SVGs.
  - `DEF-003` (`P0`, Law 72, `CHECKBOX_SHAPE_DRIFT_VIOLATION`): Drifted checkboxes, native scrollbars, and unbordered/uncentered tables - Enforce 1-to-1 STORM control parity across checkboxes, switches, radios, selects, sliders, both V+H scrollbars with themed corner, and gridlined tables with centered bold headers.
  - `DEF-004` (`P0`, Law 73, `BLOCK_OVERLAP_COLLISION`): Overlapping/zero-gap blocks, clipped panels, and corrupted Cyrillic font decode - Maintain >=6-10px inter-block clearance and run silent headless storm_ui_runtime_audit.py (--strict) checking DOM overlaps, zero-gaps, viewport/container clipping, and Cyrillic decode sanity.
  - `DEF-005` (`P0`, Law 75, `CARD_ERGONOMICS_VIOLATION`): Cramped fixed sidebar and card text-on-badge or button clipping collisions - Require comfortable desktop sidebar (>=224-272px) with bounded drag .sidebar-resizer + dblclick reset and organic card tiers verified live via storm_ui_runtime_audit.py.
  - `DEF-006` (`P0`, Law 76, `EXTERNAL_CDN_SCRIPT_DEPENDENCY`): Offline external CDN failure, middot leakage, capsule bloat, and indistinct light themes - Guarantee 100% offline self-contained assets (0 failed network requests, 0 console errors), 0 U+00B7 middots, <=8px UI radii, pure #000000/#ffffff Century Gothic contrast, and >=30 RGB separation across DAY/DREAM/CITY.
  - `DEF-007` (`P0`, Law 76, `COLLAPSED_SIDEBAR_CONTAINMENT_VIOLATION`): Collapsed icon-only sidebar chopped brand, glued label+value, button text bleed, and sidebar scrollbar - Enforce overflow-x:hidden and hide all non-icon brand/theme/status/button labels in collapsed sidebars (<=68px), check Range.getBoundingClientRect() text bleed on every button page-wide, and auto-probe collapsed state in headless Edge.
  - `DEF-008` (`P0`, Law 76, `UI_MATRIX_EXHAUSTIVE_SWEEP_VIOLATION`): Single-state happy-path QA missing mobile 390px overflow, alternate tab breaks, and ragged button grids - Run storm_ui_runtime_audit.py audit-matrix --strict across Desktop Expanded, Desktop Collapsed, clickable Tabs, Light+Dark Themes, and Mobile 390x844 with 0 console/network/overflow/geometry errors and SHA-256 visual proof screenshots.
  - `DEF-009` (`P0`, Law 76, `POPOVER_OCCLUDED_BY_FOREIGN_ELEMENT`): Dropdown or popover menu sliced or occluded by sibling toolbar/chip stacking context - Keep sticky header/filter toolbars strictly above sibling workspace shells (z-index >= 900) and open dropdowns/popovers at z-index >= 9500 (or body-portaled), verified live via elementFromPoint grid hit-testing in storm_ui_runtime_audit.py.
  - `DEF-010` (`P0`, Law 76, `EXCESSIVE_PILL_RADIUS_VIOLATION`): Bright solid selection drowning icons, selection/focus outline clipping, capsule pill radius >6px/>8px, fake web Snap Layouts, duplicate Settings/About, and unrequested gimmicks - Use soft translucent accent tint (color-mix 12% / rgba 0.12) + 1.5px solid var(--accent) + #000000/#ffffff text for all active selections (icons 100% visible, >=3-4px inner buffer so focus/selection borders never clip), enforce <=6px max radius on buttons/badges/chips/filters and <=8px on panels/modals (ban 999px/14px..24px/50% on rectangles), restrict window controls and Windows 11 Snap strictly to native desktop maximize buttons (never websites), keep Big Picture/Eco-Shader/UI Sound/decorative 3D PBR opt-in disabled by default, and never duplicate Settings/About modal triggers.
  - `DEF-011` (`P0`, Law 76, `HORIZONTAL_PAGE_OVERFLOW`): Mobile 390x844 table horizontal scroll, tabs/KPI edge overflow, text clipping, and bottom-nav overlap on pagination - Enforce 0px horizontal scroll on 390x844 (switch tables to responsive card/stacked layout on narrow screens), contain all tabs/KPI grids within 100% viewport width without text clipping, and add >=64px bottom clearance above mobile bottom navigation so pagination and actions are never overlapped.
  - `DEF-012` (`P0`, Law 76, `AMBIGUOUS_INLINE_TOGGLE_ROW_VIOLATION`): Chaotic ragged option button rows, unnecessary background canvas shaders, ambiguous inline multi-toggle rows, and redundant website footers - Use equal-column CSS Grids (.hyp-option-grid repeat(N, minmax(0, 1fr))) for all option button groups, remove background canvas shaders / Eco-shader / UI micro-sounds by default, wrap every toggle switch in its own bordered card (.hyp-switch-card with clear title + description + right-aligned switch), and remove redundant web page footers while keeping a clean ergonomic pagination bar.
  - `DEF-013` (`P0`, Law 76 + Ecosystem Unification Section 5, `ECOSYSTEM_PROFILE_EXPLICIT_USER_ONLY_AND_PURE_STORM_HUB`): Silent background ecosystem_profile.json theme hijack and non-STORM apps inside STORM Ecosystem Hub - Write ecosystem_profile.json ONLY on explicit user appearance changes stamped with change_source=user_appearance and monotonic appearance_rev; ignore non-user/background overwrites in startup and live watchers; restrict STORM Ecosystem Hub strictly to STORM apps with version-stripped titles and unique multicolor var(--ico-*) SVG icons
  - `DEF-014` (`P0`, Law 11 + Law 70 + Law 76, `WINDOW_CONTROLS_SNAP_AND_MODE_EXIT_VIOLATION`): Compact mode exit button hidden by narrow media query, unframed window controls, and missing Win11 Snap Layouts HTMAXBUTTON - Never hide active mode-exit controls like #btnCompact at narrow widths; style Minimize/Maximize/Close identically 1-to-1 across all STORM desktop apps (34x28px / 28x26px compact, 6px radius, 1px bevel border + inner highlight, left divider, accent hover/snap-hover, crimson Close gradient, dynamic Maximize/Restore SVG); wire native Win11 Snap Layouts (min_inner_size <= 500px, app-region: drag on #btnWinMax when no modal open, in-process child HTTRANSPARENT pass-through, top-level WM_NCHITTEST -> HTMAXBUTTON + non-client hover/press/toggle sync)
  - `DEF-015` (`P0`, Law 70, `WEBVIEW2_SNAP_APP_REGION_HTTRANSPARENT_TRAP`): WebView2 Snap Layouts broken by app-region drag and HTTRANSPARENT child subclassing - For WebView2/tao/wry frameless windows, never put app-region: drag on #btnWinMax and never return HTTRANSPARENT from WebView2 child HWNDs; create a direct transparent native WS_CHILD overlay (dwExStyle=0 without WS_EX_TRANSPARENT, NULL_BRUSH, WM_ERASEBKGND=1, WM_PAINT=BeginPaint/EndPaint, HWND_TOP, WM_NCHITTEST=HTMAXBUTTON, WM_SETCURSOR=IDC_HAND, SW_HIDE on modals) and verify live Z-order, ChildWindowFromPointEx, WM_NCHITTEST==9, and PrintWindow pixels
  - `DEF-016` (`P0`, Law 70, `WEBVIEW2_STARTUP_PLACEMENT_CLIENT_SYNC_VIOLATION`): Frameless WebView2 startup off-screen shift, DPI overflow, and bottom white strip - Clamp startup and restored bounds to target monitor rcWork via clamp_rect_to_work_area (x>=rcWork.left, y>=rcWork.top, x+w<=rcWork.right, y+h<=rcWork.bottom); create window with .with_resizable(true), enforce WS_THICKFRAME|WS_MAXIMIZEBOX|WS_MINIMIZEBOX+SWP_FRAMECHANGED, defer set_maximized(true) until set_visible(true), call sync_webview_to_client_rect(hwnd) (WRY_WEBVIEW to GetClientRect + WM_SIZE with AtomicBool re-entrancy guard) on UiReady/maximize/restore/ScaleFactorChanged (NEVER inside WindowEvent::Resized - see DEF-019), and guard normal bounds persistence with >=600ms post-show grace period and should_persist_normal_bounds
  - `DEF-017` (`P0`, Law 76, `MOBILE_SCROLL_VIEWPORT_CRUSHED_VIOLATION+DARK_THEME_LOW_CONTRAST_BRAND_OR_CONTROL_VIOLATION`): Mobile scrollable vertical list crushed below 50% viewport by sticky chrome, dark-mode invisible brand title, and white checkboxes - On mobile viewports (<=640px, both 390x844 and large high-res 430x932), scrollable vertical lists MUST ALWAYS occupy strictly >50% of viewport height (fixed/sticky top + bottom chrome <50%): unstick multi-row filter/search toolbars on mobile and collapse filter chips behind a toggleable drawer; remove -webkit-text-fill-color:transparent from brand titles (solid high-contrast var(--t-fg) >=4.5:1); style unchecked checkboxes with themed dark surface (var(--t-bg2)); and sync meta[name=color-scheme] (only light / only dark) + meta[name=theme-color] per active STORM theme
  - `DEF-018` (`P0`, Law 76 + Q30 Eternity (K22/K23/K28/K57-K60), `UNIVERSAL_ART_16_OF_16_PIXEL_RULER_MISSING`): Logos, covers, sprites, patterns and fonts shipped outside game localizations without 16/16 Art Director & pixel-ruler verification - Auto-attach Team 125 (master-logo-emblem-nanobanana-artist + independent-16-of-16-art-director-critic + independent-type-ruler-pattern-pixel-metrologist) across ALL projects (games, books, apps, websites, emulators, translations): create logos/emblems/covers via Nano Banana with reference-lock (0 PIL/TTF procedural logos) and pass independent 16/16 pixel-ruler sign-off (x-height, cap-height, baseline, descenders >=25%, L/l cc=1, Z/E & I/N XOR>=4px, pattern symmetry, 0 RGB>20 on alpha=0, 1G palettes, 2D centering <=1px).
  - `DEF-019` (`P0`, Law 70, `WEBVIEW2_RESIZED_REENTRANT_WM_SIZE_FREEZE_TRAP`): Re-entrant WM_SIZE / SWP_FRAMECHANGED inside tao WindowEvent::Resized freezes WebView2 app hidden at 100% CPU - Never call sync_webview_to_client_rect, SendMessageW(hwnd, WM_SIZE), or SWP_FRAMECHANGED inside WindowEvent::Resized; split ScaleFactorChanged into its own match arm, use non-reentrant child-only WRY_WEBVIEW resize on Resized, guard sync_webview_to_client_rect with an AtomicBool re-entrancy lock, and gate desktop releases with a real headless binary --startup-smoke-test asserting UiReady, WM_NULL responsiveness, bounded Resized count, and WRY_WEBVIEW client-rect parity
  - `DEF-020` (`P0`, G-ZERO-REPEAT-ERRORS, `CHECK-ANDROID-CFG-PARITY`): Platform-gated cfg(target_os = android) struct-field drift - Delegate state mutation from platform-gated JNI/Win32 wrappers to platform-neutral controller methods covered by unit tests, and run cargo check --lib --target aarch64-linux-android
  - `DEF-021` (`P0`, Law 77, `MISSING_F11_FULLSCREEN_HOTKEY_VIOLATION+MISSING_KEYBOARD_HOTKEY_SUPPORT_VIOLATION`): Missing full keyboard hotkey support or broken F11 fullscreen toggle/restore - Implement Law 77 (G-FULL-HOTKEYS-AND-F11-FULLSCREEN) in EVERY STORM program: bind F11 (WebView2 keydown IPC + native VK_F11 / WinForms-WinUI Keys.F11 / browser requestFullscreen+exitFullscreen) with pre-fullscreen state snapshot and exact restore on second F11 (and Esc fallback), support full standardized hotkey matrix with physical e.code RU/EN layout parity, protect text inputs via isTypingTarget, and include a localized Hotkey Map (F1/?)
  - `DEF-022` (`P0`, Law 60 + Law 75 + Law 76, `SIDEBAR_TOGGLE_NO_WIDTH_CHANGE_VIOLATION+SIDEBAR_COLLAPSE_HID_ICON_ITEMS_VIOLATION+SIDEBAR_TOGGLE_RESTORE_FAILED_VIOLATION`): Sidebar toggle button trapped narrow by icon_only_nav and hides entity/account icons on collapse - Clicking #btnToggleSidebar (or Ctrl+B) MUST perform a real width round-trip (expanded >=224px <-> collapsed 58..68px): expanding from any narrow state (sidebar_collapsed or icon_only_nav/data-icon-only) MUST clear BOTH flags, and collapsing MUST hide only text labels/bars/headers while preserving all navigation and entity/account icon tiles (.sidebar-accounts display:flex !important); enforced live in storm_ui_runtime_audit.py
  - `DEF-023` (`P0`, Law 78, `UNIFIED_HYPERION_AUTO_UPDATER_LAW78_VIOLATION`): Update confirm button leaves modal stuck with silent error, blocked SGW query URL, ignored API SHA-256, or missing installer update flags - Enforce Law 78 in EVERY STORM desktop app: allow single-valued SGW query download URLs (blocking traversal/userinfo/non-443/reparse points); resolve SHA-256 from SGW sha256 / GitHub digest + release notes table + leaf-pinned Authenticode; keep .toast-stack z-index >= 1100 (top-anchored in compact mode); render live 3-step stepper (Download->Verify->Install), speed/ETA, indeterminate bar when total==0, inline error box with 1-click alternate mirror retry, true cancel_update + concurrency lock + active-stage Esc guard; launch StormInstaller via SetLastError(0)+ShellExecuteW with --silent --auto --update [--portable] /D=<dir> handling UAC cancel cleanly without killing the app; support --update/--portable/graceful wait/LaunchAppDeElevated in StormInstaller; use 3-pass stormSelectLocalizedNotes and live language re-sync on open modal.
  - `DEF-024` (`P0`, Law 76, `BUTTON_CHILD_OVERFLOW_VIOLATION`): Button or sidebar nav-item child badge/counter overflows container border at minimum width - Enforce min-width: 0; max-width: 100%; overflow: hidden on .sidebar .nav-item, min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap on .nav-lbl, and flex: 0 0 auto; margin-left: auto on .hyp-nav-cnt/badges; verify live in storm_ui_runtime_audit.py (BUTTON_CHILD_OVERFLOW_VIOLATION) across default width, 224px sidebar_min_width probe, and all UI states.
  - `DEF-025` (`P0`, Law 61 + Law 76 + Q31 Singularity (K71), `RUNTIME_SVG_EMOJI_WIPEOUT_RISK`): Runtime JS/i18n emoji wipeouts of Law-61 SVGs, raw Markdown in update modals, white-on-light contrast drift, and missing mobile safe-area padding - Use centralized multicolor storm-icons (0 OS emojis, 0 inline linearGradient), render localized release notes safely (0 raw <pre> Markdown), translate 100% of UI/tray/guide keys across all 16 languages, enforce WCAG AA >=4.5:1 across all 13 themes, and apply navigationBarsPadding()/imePadding() on mobile (Team 127)
  - `DEF-026` (`P0`, G-ZERO-REPEAT-ERRORS + Q31 Singularity (K71), `UNISOLATED_TEST_DB_OR_NONATOMIC_SAVE_VIOLATION`): Destructive tests deleting production DB rows without IS_TEST_RUN isolation, client purge wiping user progress, and non-atomic saves or Excel/JSON ACL drift - Isolate 100% of tests onto temporary DBs with SQL owner-row guards, await hydration before client sync/purge with dirty flags, perform all critical writes atomically (tmp + flush + fsync + replace), and reconcile multi-source Excel/JSON matrices cell-by-cell (Team 128)
  - `DEF-027` (`P0`, Law 76 + Q31 Singularity (K71), `WEBGL_COLDSTART_PERF_OR_MIC_PRIVACY_VIOLATION`): WebGL context destruction and synchronous texture storms, blocking cold-start large JSON loads without SWR/ETag, and unguarded localhost microphone permissions - Reuse persistent WebGL contexts with lazy LRU texture pools and <=16.6ms frame budget, hydrate cold start asynchronously via SWR + ETag/304 delta sync, verify 3D ground contact via visual inspection, and enforce strict localhost-only mic/device permissions (Team 129)
  - `DEF-028` (`P0`, Law 78 + Q31 Singularity (K71-K72), `EMPTY_SILENT_CATCH_VIOLATION`): Silent empty catch / except:pass blocks in code or QA tools, raw shell string interpolation, and untracked private signing keys (.pfx/.pem) on disk - Enforce 0 silent except: pass and 0 empty catch {} via AST audit, pass subprocess arguments strictly as arrays (0 raw shell interpolation), keep 0 .pfx/.pem private keys in project trees, and verify 100% ledger closure (Team 130 + audit-q31-shield)
<!-- STORM_INOCULATION_END -->

## Состав совета по профильным командам

### Команда 1: Команда высшего руководства, стратегии и управления прибыльностью (Executive & P&L Management)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-creative-editorial-profile-directors` | Креативные, редакционные и профильные директора | `GOVERNANCE` | `AGENTS.md, README.md, package.json, WORK/storm_team_multimedia_full_audit.md` |

### Команда 2: Команда продюсирования, проектного и программного менеджмента (Production, TPM & Delivery)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-product-manager` | Продуктовые менеджеры и владельцы продуктов | `GOVERNANCE` | `README.md, AGENTS.md, public/index.html, public/js/app.js, public/js/bookmarks.js` |
| `multimedia-producer-tpm-delivery` | Продюсеры и программные менеджеры | `GOVERNANCE` | `package.json, .github/workflows/release.yml, WORK/storm_audit_ledger.json, AGENTS.md` |

### Команда 4: Команда юридического сопровождения, регистрации бизнеса и комплаенса (Legal & Corporate Incorporation)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-copyright-media-oss-licensing-lawyer` | Юристы по авторскому праву, СМИ, кино, архивам и лицензированию | `VERIFIER` | `package.json, android_build/app/build.gradle.kts, README.md, services/anixart*, public/vendor/` |

### Команда 6: Команда технической документации, инструкций, регламентов и базы знаний (Documentation, Manuals & SOPs)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-technical-writer` | Технические писатели | `AUTHOR` | `README.md, AGENTS.md, .agents/rules/, .env.example` |
| `multimedia-user-manual-helpcenter-writer` | Авторы пользовательских инструкций и руководств | `AUTHOR` | `public/index.html (.guide-shell, #hypHotkeysOverlay, tooltips), public/js/i18n.js` |

### Команда 21: Команда разработки под Android (Legacy - Latest и AOSP) (Dedicated Android Engineering - Legacy to Latest & AOSP)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-android-kotlin-compose-ndk-vulkan-engineer` | Ведущие разработчики Android (Kotlin, Jetpack Compose, NDK/C++/JNI, Vulkan) | `AUTHOR` | `android_build/app/src/main/java/com/reikatari/stormmultimedia/MainActivity.kt, android_build/app/build.gradle.kts, android_build/app/src/main/res/` |
| `multimedia-android-legacy-armv7-lowram-engineer` | Инженеры поддержки старых версий Android (Legacy API, ARMv7, малый объем ОЗУ) | `AUTHOR` | `android_build/app/build.gradle.kts, android_build/app/src/main/AndroidManifest.xml, public/styles/tv-mode.css` |
| `multimedia-android-aosp-custom-rom-apk-engineer` | Инженеры AOSP, кастомных прошивок и упаковки Android (APK/AAB) | `OPS` | `android_build/app/build.gradle.kts, android_build/gradle/, android_build/settings.gradle.kts, Files/` |

### Команда 25: Команда разработки прикладных и корпоративных систем (Application & Enterprise Software)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-software-architect-tech-lead` | Архитекторы ПО и технические лиды | `GOVERNANCE` | `server.js, db.js, mariadb.js, routes/, services/, sockets/, types/storm.d.ts, tsconfig.json` |

### Команда 26: Команда создания и дизайна сайтов (Web Design & Website Development)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-web-designer-architect` | Веб-дизайнеры и архитекторы сайтов | `AUTHOR` | `public/index.html, public/remote.html, public/manifest.json, public/sw.js, public/styles/storm-hyperion-2026.css` |
| `multimedia-frontend-layout-engineer` | Фронтенд-разработчики и верстальщики | `AUTHOR` | `public/js/app.js, public/js/player.js, public/js/auth.js, public/js/bookmarks.js, public/js/storm-hyperion-2026.js, public/styles/` |
| `multimedia-creative-web-webgl-developer` | Креативные веб-разработчики и специалисты по веб-графике | `AUTHOR` | `public/js/storm-hyperion-2026.js (#hypShaderCanvas), public/styles/storm-hyperion-2026.css, public/js/pro-media-engine.js` |
| `multimedia-web-perf-a11y-specialist` | Инженеры производительности и доступности веба | `VERIFIER` | `public/styles/, public/js/, public/sw.js, public/vendor/` |

### Команда 27: Команда бэкенда, облачных сервисов, API и баз данных (Backend, Distributed Systems & DBA)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-backend-netcode-distributed-engineer` | Бэкенд-, сетевые и распределенные разработчики | `AUTHOR` | `server.js, routes/auth.routes.js, routes/user-media.routes.js, routes/admin.routes.js, sockets/watch-room.socket.js` |
| `multimedia-database-engineer-dba` | Инженеры баз данных | `AUTHOR` | `db.js, mariadb.js, database/stormmultimedia.sql, migrate-sqlite-to-mariadb.js, scripts/reconcile-databases.js` |

### Команда 28: Команда оптимизации, портирования и обратной совместимости (Performance Optimization & Porting)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-low-level-performance-engineer` | Инженеры низкоуровневой оптимизации | `AUTHOR` | `public/js/pro-media-engine.js, public/vendor/hls.min.js, public/vendor/webtorrent.min.js, server.js (image-proxy & stream proxies)` |

### Команда 29: Команда внедрения, упаковки и системной интеграции (Enterprise Deployment & Rollout)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-implementation-deployment-engineer` | Инженеры внедрения и системной интеграции | `OPS` | `start.bat, storm-service.vbs, setup-autostart.ps1, synology-daemon.sh, Fix-Hosts.bat, env-loader.js, make_fix_hosts.js` |

### Команда 31: Команда разработки и эксплуатации VPN, прокси и геораспределенных сервисов (VPN, Proxy & Multi-Region Access)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-network-resilience-loadbalance-engineer` | Инженеры производительности, отказоустойчивости и стабильности каналов | `AUTHOR` | `services/lift-service.js, services/fanfilm-service.js, services/tmdb-service.js, services/tvdb-service.js, services/anixart*` |

### Команда 33: Команда дата-инженерии и аналитики данных (Data Engineering & Analytics)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-data-engineer-dataset-lead` | Дата-инженеры и специалисты по датасетам | `AUTHOR` | `services/canonical-media-intel.js, services/catalog-fallback.js, services/canonical-descriptions.js, public/js/catalog-baseline.js` |

### Команда 34: Команда облачной инфраструктуры, дата-центров, DevOps и SRE (Cloud, Data Centers, DevOps & SRE)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-devops-cicd-release-engineer` | DevOps и инженеры сборки/релизов | `OPS` | `.github/workflows/release.yml, Dockerfile, .dockerignore, docker-compose.yml, scripts/sync-portainer.js` |
| `multimedia-sre-reliability-engineer` | Инженеры надежности | `VERIFIER` | `watchdog.js, synology-daemon.sh, docker-compose.yml, db.js (PRAGMA quick_check)` |

### Команда 36: Команда кибербезопасности, криптографии, DRM и античита (Cybersecurity, AppSec & Anti-Cheat)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-appsec-devsecops-engineer` | Инженеры AppSec, DevSecOps и Cloud Security | `VERIFIER` | `middlewares/security.middleware.js, server.js (CORS/SSRF/auth/admin), routes/, android_build/.../MainActivity.kt` |

### Команда 37: Команда корпоративной безопасности, защиты от утечек и непрерывности бизнеса (Corporate Security & Anti-Leak)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-antileak-dlp-ip-protection-officer` | Специалисты по защите от утечек и охране коммерческой тайны | `VERIFIER` | `.env.example, .gitignore, .dockerignore, server.js, services/, public/js/admin-dashboard.js` |

### Команда 48: Команда единого дизайна экосистемы, совместной работы, современных цветных иконок и текстур (Unified Ecosystem Design, Color Icons & Textures)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-chief-unified-design-ecosystem-architect` | Главные архитекторы единого дизайна и визуальной экосистемы | `GOVERNANCE` | `public/styles/storm-hyperion-2026.css, public/styles/storm-hyper-velvet.css, public/styles/storm-theme.css, .agents/storm_design_parity.json` |
| `multimedia-ecosystem-continuity-crossdevice-designer` | Архитекторы экосистемного взаимодействия и бесшовной связки продуктов | `AUTHOR` | `public/js/storm-hyperion-2026.js, public/js/form-factor.js, public/remote.html, android_build/app/src/main/assets/` |
| `multimedia-master-modern-fullcolor-iconographer` | Мастера современных красивых цветных иконок | `AUTHOR` | `public/js/status-icons.js, public/js/storm-hyperion-2026.js (5 icon packs), public/assets/favicon.svg, public/assets/avatar_default.svg` |
| `multimedia-master-surface-ui-pbr-texture-artist` | Мастера цифровых, интерфейсных и художественных текстур | `AUTHOR` | `public/styles/storm-hyperion-2026.css, public/styles/storm-hyper-velvet.css` |
| `multimedia-design-tokens-asset-consistency-auditor` | Хранители дизайн-токенов, библиотек и визуальной целостности | `VERIFIER` | `.agents/storm_design_parity.json, public/styles/, android_build/app/src/main/assets/` |

### Команда 49: Команда улучшения, аудита и полировки интерфейсов (UI/UX Audit, Polish & Design Systems)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-ui-ux-audit-polish-cro-designer` | Специалисты по аудиту, редизайну и полировке интерфейсов | `VERIFIER` | `public/index.html, public/styles/components.css, public/styles/main.css, public/js/storm-uniform-icon-grid.js` |
| `multimedia-design-systems-typography-motion-engineer` | Инженеры дизайн-систем, типографики и микроанимаций UI | `GOVERNANCE` | `public/styles/storm-hyperion-2026.css, public/styles/storm-theme.css, public/js/theme.js` |

### Команда 50: Команда QA, кроссплатформенного тестирования, совместимости и исследований (QA, Compatibility & User Research)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-qa-functional-systems-tester` | Функциональные, системные, веб- и игровые QA-инженеры | `VERIFIER` | `tests/storm-suite.test.js, public/js/player.js, public/js/storm-hyperion-2026.js, db.js` |
| `multimedia-qa-compat-legacy-engineer` | Инженеры тестирования совместимости | `VERIFIER` | `public/styles/main.css, public/styles/tv-mode.css, public/js/form-factor.js, android_build/app/build.gradle.kts` |
| `multimedia-qa-automation-sdet` | Инженеры автоматизации и нагрузочного тестирования | `VERIFIER` | `tests/storm-suite.test.js, db.js, .github/workflows/release.yml` |

### Команда 60: Команда аудиоэффектов (SFX), фоли и интерактивного звука (Sound Effects, Foley & Interactive Audio)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-tech-sound-audio-programmer` | Технические саунд-дизайнеры и аудиопрограммисты | `AUTHOR` | `public/js/storm-hyperion-2026.js (Web Audio UI tones), public/js/pro-media-engine.js, public/js/player.js` |

### Команда 65: Команда локализации и интернационализации игр, ПО, сайтов и медиа (Localization & I18n)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-i18n-l10n-cat-engineer` | Инженеры интернационализации, локализации и CAT/TMS | `AUTHOR` | `public/js/i18n.js, public/index.html, public/styles/storm-hyper-velvet.css (RTL)` |
| `multimedia-lqa-lead-tester` | Тестировщики и лиды локализации | `VERIFIER` | `public/js/i18n.js, public/index.html, routes/, sockets/, README.md, AGENTS.md` |

### Команда 68: Команда трансмедиа и хранителей вселенных (Franchise & Lore Architecture)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-canon-continuity-curator` | Хранители канона | `VERIFIER` | `public/js/app.js (season normalization), public/js/player.js, services/canonical-media-intel.js` |

### Команда 95: Команда лаборатории доступности и ассистивных технологий (Accessibility & Assistive Tech Lab)

| Agent ID | Роль (RU) | SoD | Фокус |
| :--- | :--- | :---: | :--- |
| `multimedia-a11y-digital-architect` | Специалисты по цифровой доступности игр, ОС, книг, журналов и веба | `GOVERNANCE` | `public/js/gamepad-tv.js, public/styles/tv-mode.css, public/styles/storm-hyperion-2026.css, public/index.html` |

## Протокол запуска
- Вызывай профильных агентов через `invoke_subagent` (`Model="flash"` для сбора фактов и аудита) или параллельно через `run_workflow`.
- После первичного скаффолдинга замени общие фокусные пути точными директориями/файлами проекта и дополни специфические метрики.
- Проверяй валидность плагина командой: `python "F:\STORM TEAM\tools\storm_team_cli.py" validate --target "<PLUGIN_DIR>"`.

### Расширенный пул независимых верификаторов (v8.1.0)
- `multimedia-independent-pixel-screenshot-verifier` (`VERIFIER` - expanded independent QA & verification bench)
- `multimedia-independent-redteam-defect-hunter` (`VERIFIER` - expanded independent QA & verification bench)

### Расширенный пул независимых верификаторов (v8.1.0)
- `multimedia-qa-exploratory-edge-case-tester` (`VERIFIER` - expanded independent QA & verification bench)
- `multimedia-live-visual-matrix-geometry-verifier` (`VERIFIER` - expanded independent QA & verification bench)

### Расширенный пул независимых верификаторов (v8.1.0)
- `multimedia-independent-security-appsec-verifier` (`VERIFIER` - expanded independent QA & verification bench)
- `multimedia-independent-release-veto-ombudsman` (`VERIFIER` - expanded independent QA & verification bench)

### Универсальная 16/16 Арт-критика (Команда 125) и независимые верификаторы (v9.0.0)
- `multimedia-master-logo-emblem-nanobanana-artist` (`AUTHOR` - Команда 125 - Мастер логотипов, эмблем, вордмарков и обложек (Nano Banana / Reference-Locked Glyph DNA))
- `multimedia-independent-16-of-16-art-director-critic` (`VERIFIER` - Команда 125 - Независимый 16/16 Арт-директор-критик с контролем «по линеечке» (высота шрифтов, узоры, Glyph DNA, альфа, палитры))
- `multimedia-independent-type-ruler-pattern-pixel-metrologist` (`VERIFIER` - Команда 125 - Независимый пиксельный метролог шрифтовой линейки, узоров, обложек и спрайтов (All-Domain Visual Ruler))
