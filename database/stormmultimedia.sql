-- ========================================================
-- STORM MULTIMEDIA - Полная безопасная схема базы данных MySQL / MariaDB
-- Назначение: Неразрушающая инициализация и миграция через phpMyAdmin / CLI
-- Имя базы данных: stormmultimedia
-- Кодировка: utf8mb4 / utf8mb4_unicode_ci
-- Движок: InnoDB с поддержкой внешних ключей (Foreign Keys)
-- ВНИМАНИЕ: Схема НЕ содержит DROP TABLE и НЕ содержит хардкодных учетных записей.
-- ========================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- --------------------------------------------------------
-- Создание базы данных stormmultimedia
-- --------------------------------------------------------
CREATE DATABASE IF NOT EXISTS `stormmultimedia`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `stormmultimedia`;

-- --------------------------------------------------------
-- Таблица 1: users (Пользователи системы и администраторы)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(191) NOT NULL,
  `username_norm` VARCHAR(191) NULL COMMENT 'Unicode NFC lowercase логин для поиска без учета регистра',
  `email` VARCHAR(191) NOT NULL,
  `email_norm` VARCHAR(191) NULL COMMENT 'Unicode NFC lowercase email для поиска без учета регистра',
  `password_hash` VARCHAR(255) NOT NULL,
  `password_updated_at` BIGINT NOT NULL DEFAULT 0 COMMENT 'Временная метка последнего обновления пароля (Unix ms)',
  `avatar` LONGTEXT NULL COMMENT 'URL аватарки или Base64 Data URI',
  `role` VARCHAR(50) NOT NULL DEFAULT 'user' COMMENT 'Роль: admin, user, moderator',
  `settings_json` LONGTEXT NULL COMMENT 'Пользовательские настройки интерфейса в JSON',
  `created_at` BIGINT NOT NULL COMMENT 'Временная метка создания (Unix ms)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_username_norm` (`username_norm`),
  KEY `idx_users_email_norm` (`email_norm`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 2: sessions (Сессии авторизации пользователей)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sessions` (
  `token` VARCHAR(191) NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `expires_at` BIGINT NOT NULL,
  `ip_address` VARCHAR(64) NULL,
  `user_agent` VARCHAR(512) NULL,
  `device_name` VARCHAR(128) NULL,
  `last_active_at` BIGINT NULL,
  `created_at` BIGINT NULL,
  PRIMARY KEY (`token`),
  KEY `idx_sessions_user_id` (`user_id`),
  KEY `idx_sessions_expires` (`expires_at`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 3: bookmarks (Закладки, статусы просмотра и прогресс)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `bookmarks` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `media_id` VARCHAR(191) NOT NULL COMMENT 'Уникальный ID медиа (tmdb_*, kp_*, fanfilm_*, anix_*)',
  `source` VARCHAR(50) NOT NULL COMMENT 'Источник: fanfilm4k, tmdb, kinopoisk, anixart, anilibria, rutube, vkvideo',
  `title` VARCHAR(500) NOT NULL COMMENT 'Название релиза на русском',
  `original_title` VARCHAR(500) NULL COMMENT 'Оригинальное название',
  `poster_url` TEXT NULL COMMENT 'Ссылка на постер',
  `media_type` VARCHAR(50) NOT NULL DEFAULT 'movie' COMMENT 'Тип: movie, series, anime, video',
  `year` VARCHAR(20) NULL COMMENT 'Год выпуска',
  `status` VARCHAR(50) NOT NULL COMMENT 'Статус: watching, plan, completed, hold, dropped, favorite',
  `is_favorite` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Флаг избранного (1 - да, 0 - нет)',
  `episodes_watched` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Количество просмотренных серий',
  `total_episodes` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Всего серий',
  `progress_percent` DOUBLE NOT NULL DEFAULT 0.0 COMMENT 'Процент общего прогресса',
  `last_time_seconds` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Последняя позиция просмотра в секундах',
  `watched_episodes_json` LONGTEXT NULL COMMENT 'JSON карта просмотренных серий',
  `updated_at` BIGINT NOT NULL COMMENT 'Временная метка обновления (Unix ms)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bookmarks_user_media` (`user_id`, `media_id`, `source`),
  KEY `idx_bookmarks_user_status` (`user_id`, `status`),
  KEY `idx_bookmarks_updated` (`updated_at`),
  CONSTRAINT `fk_bookmarks_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 4: custom_lists (Пользовательские подборки и списки)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `custom_lists` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `color` VARCHAR(50) NOT NULL DEFAULT '#00d2ff',
  `is_public` TINYINT(1) NOT NULL DEFAULT 0,
  `share_uuid` VARCHAR(64) NULL COMMENT 'Публичный UUID для ссылки /list/:uuid',
  `cover_url` TEXT NULL COMMENT 'Обложка пользовательского списка',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT 'Порядок сортировки списка',
  `created_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_custom_lists_user` (`user_id`),
  KEY `idx_custom_lists_share_uuid` (`share_uuid`),
  CONSTRAINT `fk_custom_lists_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 5: custom_list_items (Элементы пользовательских подборок)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `custom_list_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `list_id` INT UNSIGNED NOT NULL,
  `media_id` VARCHAR(191) NOT NULL,
  `source` VARCHAR(50) NOT NULL,
  `title` VARCHAR(500) NOT NULL,
  `poster_url` TEXT NULL,
  `media_type` VARCHAR(50) NULL,
  `year` VARCHAR(20) NULL,
  `rating` DOUBLE NOT NULL DEFAULT 0.0,
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT 'Порядок сортировки элементов',
  `added_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_list_media` (`list_id`, `media_id`, `source`),
  KEY `idx_list_items_list` (`list_id`),
  CONSTRAINT `fk_list_items_list` FOREIGN KEY (`list_id`) REFERENCES `custom_lists` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 6: watch_history (История просмотров и продолжение воспроизведения)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `watch_history` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `media_id` VARCHAR(191) NOT NULL,
  `source` VARCHAR(50) NOT NULL,
  `title` VARCHAR(500) NOT NULL,
  `poster_url` TEXT NULL,
  `media_type` VARCHAR(50) NULL,
  `year` VARCHAR(20) NULL,
  `season` INT UNSIGNED NOT NULL DEFAULT 1,
  `episode` INT UNSIGNED NOT NULL DEFAULT 1,
  `time_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
  `real_watched_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
  `duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
  `progress_percent` DOUBLE NOT NULL DEFAULT 0.0,
  `device_name` VARCHAR(128) NULL,
  `updated_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_history_user_media` (`user_id`, `media_id`, `source`, `season`, `episode`),
  KEY `idx_history_user_updated` (`user_id`, `updated_at` DESC),
  CONSTRAINT `fk_history_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 7: media_cache (Кэш метаданных кинорелизов)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `media_cache` (
  `source` VARCHAR(100) NOT NULL,
  `cache_key` VARCHAR(191) NOT NULL,
  `data_json` LONGTEXT NOT NULL,
  `expires_at` BIGINT NOT NULL,
  PRIMARY KEY (`source`, `cache_key`),
  KEY `idx_media_cache_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 8: reviews (Рецензии и отзывы пользователей)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `reviews` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `media_id` VARCHAR(191) NOT NULL,
  `source` VARCHAR(50) NOT NULL,
  `title` VARCHAR(500) NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL DEFAULT 10,
  `content` TEXT NOT NULL,
  `tone` VARCHAR(50) NOT NULL DEFAULT 'positive',
  `created_at` BIGINT NOT NULL,
  `updated_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_reviews_media` (`media_id`, `source`),
  KEY `idx_reviews_user` (`user_id`),
  CONSTRAINT `fk_reviews_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 9: review_likes (Оценки полезности отзывов)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `review_likes` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `review_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `is_like` TINYINT(1) NOT NULL,
  `created_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_review_likes` (`review_id`, `user_id`),
  CONSTRAINT `fk_review_likes_review` FOREIGN KEY (`review_id`) REFERENCES `reviews` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_review_likes_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 10: user_achievements (Игровые достижения и прогресс)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_achievements` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `achievement_id` VARCHAR(100) NOT NULL,
  `progress` INT UNSIGNED NOT NULL DEFAULT 0,
  `target` INT UNSIGNED NOT NULL DEFAULT 1,
  `unlocked` TINYINT(1) NOT NULL DEFAULT 0,
  `unlocked_at` BIGINT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_achievements` (`user_id`, `achievement_id`),
  KEY `idx_achievements_user` (`user_id`, `unlocked`),
  CONSTRAINT `fk_achievements_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 11: watch_rooms (Комнаты синхронного совместного просмотра)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `watch_rooms` (
  `room_id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `host_id` INT UNSIGNED NULL,
  `host_name` VARCHAR(255) NOT NULL,
  `current_media_json` LONGTEXT NULL,
  `is_playing` TINYINT(1) NOT NULL DEFAULT 0,
  `current_time` DOUBLE NOT NULL DEFAULT 0.0,
  `is_private` TINYINT(1) NOT NULL DEFAULT 0,
  `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
  `control_mode` VARCHAR(32) NOT NULL DEFAULT 'host_only',
  `created_at` BIGINT NOT NULL,
  `updated_at` BIGINT NOT NULL,
  PRIMARY KEY (`room_id`),
  KEY `idx_watch_rooms_updated` (`updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 12: release_subscriptions (Подписки на релизы и новые серии)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `release_subscriptions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `media_id` VARCHAR(128) NOT NULL,
  `source` VARCHAR(64) NOT NULL DEFAULT 'tmdb',
  `title` VARCHAR(255) NOT NULL,
  `poster_url` TEXT NULL,
  `media_type` VARCHAR(32) NOT NULL DEFAULT 'movie',
  `notify_web` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_telegram` TINYINT(1) NOT NULL DEFAULT 1,
  `telegram_chat_id` VARCHAR(128) NULL,
  `last_notified_state` VARCHAR(64) NOT NULL DEFAULT 'pending',
  `notification_message` TEXT NULL,
  `created_at` BIGINT NOT NULL,
  `updated_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_user_media_sub` (`user_id`, `media_id`, `source`),
  KEY `idx_release_subs_user` (`user_id`),
  KEY `idx_release_subs_user_state` (`user_id`, `last_notified_state`),
  CONSTRAINT `fk_release_subs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 13: media_catalog_items (Встроенный персистентный каталог медиа)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `media_catalog_items` (
  `canonical_key` VARCHAR(191) NOT NULL,
  `media_type` VARCHAR(32) NOT NULL,
  `primary_id` VARCHAR(191) NOT NULL,
  `primary_source` VARCHAR(64) NOT NULL,
  `title` VARCHAR(500) NOT NULL,
  `title_norm` VARCHAR(191) NOT NULL,
  `original_title` VARCHAR(500) NOT NULL DEFAULT '',
  `original_title_norm` VARCHAR(191) NOT NULL DEFAULT '',
  `premiere_year` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `latest_season_year` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `release_date` VARCHAR(32) NOT NULL DEFAULT '',
  `poster_url` TEXT NULL,
  `backdrop_url` TEXT NULL,
  `poster_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `rating` DOUBLE NOT NULL DEFAULT 0.0,
  `rating_kp` DOUBLE NOT NULL DEFAULT 0.0,
  `rating_imdb` DOUBLE NOT NULL DEFAULT 0.0,
  `popularity` DOUBLE NOT NULL DEFAULT 0.0,
  `vote_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `genres_json` TEXT NULL,
  `countries_json` TEXT NULL,
  `source_ids_json` TEXT NULL,
  `tmdb_id` VARCHAR(64) NOT NULL DEFAULT '',
  `kp_id` VARCHAR(64) NOT NULL DEFAULT '',
  `lift_id` VARCHAR(64) NOT NULL DEFAULT '',
  `fanfilm_url` TEXT NULL,
  `anilibria_id` VARCHAR(64) NOT NULL DEFAULT '',
  `anixart_id` VARCHAR(64) NOT NULL DEFAULT '',
  `quality_tier` VARCHAR(32) NOT NULL DEFAULT 'unknown',
  `quality_badge` VARCHAR(64) NOT NULL DEFAULT '',
  `is_verified_4k` TINYINT(1) NOT NULL DEFAULT 0,
  `is_cam_or_ts` TINYINT(1) NOT NULL DEFAULT 0,
  `is_upcoming` TINYINT(1) NOT NULL DEFAULT 0,
  `seasons_count` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `description` TEXT NULL,
  `category_flags` INT UNSIGNED NOT NULL DEFAULT 0,
  `payload_json` LONGTEXT NULL,
  `synced_at` BIGINT NOT NULL,
  `updated_at` BIGINT NOT NULL,
  PRIMARY KEY (`canonical_key`, `media_type`),
  KEY `idx_mci_type_year_pop` (`media_type`, `is_upcoming`, `premiere_year`, `popularity`),
  KEY `idx_mci_new` (`is_upcoming`, `premiere_year`, `release_date`, `popularity`),
  KEY `idx_mci_title_norm` (`title_norm`),
  KEY `idx_mci_synced` (`synced_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Таблица 14: media_catalog_sync_state (Состояние фоновой синхронизации каталога)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `media_catalog_sync_state` (
  `sync_key` VARCHAR(191) NOT NULL,
  `last_page_synced` INT NOT NULL DEFAULT 0,
  `remote_total_pages` INT NOT NULL DEFAULT 0,
  `last_success_at` BIGINT NOT NULL DEFAULT 0,
  `last_error` TEXT NULL,
  `consecutive_errors` INT NOT NULL DEFAULT 0,
  `next_run_at` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`sync_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
COMMIT;
