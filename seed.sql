-- Demo seed data for local preview only. Safe to re-run (INSERT OR REPLACE).

INSERT OR REPLACE INTO apps
(id, slug, name, name_en, tagline, tagline_en, description, description_en,
 package_name, icon_key, accent_color, source_url, website_url,
 published, created_at, updated_at) VALUES
('demo-focusbox', 'focus-box', '专注盒',  'Focus Box',
 '一个极简的番茄钟，帮你进入心流。', 'A minimalist pomodoro that gets out of your way.',
 '## 功能\n- 可自定义时长的番茄钟\n- 每日专注时间统计\n- 简洁的 Material You 主题\n\n> 做减法，让专注自然发生。',
 '## Features\n- Customizable pomodoro intervals\n- Daily focus statistics\n- Clean Material You theme\n\n> Less UI, more focus.',
 'com.nonsc.focusbox', NULL, '#5f93fb',
 'https://github.com/nonsc/focusbox', NULL,
 1, 1740000000000, 1740500000000),

('demo-notedrop', 'note-drop', '速记',  'Note Drop',
 '所见即所得的快速笔记，支持 Markdown。', 'WYSIWYG quick notes with Markdown support.',
 '## 亮点\n- 本地优先，云端可选\n- 端到端加密备份\n- 全文搜索毫秒级',
 '## Highlights\n- Local-first, optional sync\n- End-to-end encrypted backup\n- Millisecond full-text search',
 'com.nonsc.notedrop', NULL, '#22c55e',
 NULL, 'https://notes.example.com',
 1, 1742000000000, 1743000000000),

('demo-lanbeam', 'lan-beam', '局域光',  'LAN Beam',
 '同一 Wi-Fi 秒传大文件，不走云。', 'Blazing-fast LAN transfers, no cloud.',
 '## 简介\n- 零配置局域网互传\n- 支持 WebRTC 穿透与 UDP 直传\n- 同步速度可达 90 MB/s',
 '## About\n- Zero-config LAN transfer\n- WebRTC + raw UDP paths\n- Sustained 90 MB/s',
 'com.nonsc.lanbeam', NULL, '#f59e0b',
 'https://github.com/nonsc/lanbeam', NULL,
 1, 1744000000000, 1745000000000);

INSERT OR REPLACE INTO versions
(id, app_id, version_name, version_code, min_sdk, target_sdk,
 size_bytes, sha256, apk_key, changelog, changelog_en, is_latest, created_at) VALUES
('v-focusbox-120', 'demo-focusbox', '1.2.0', 120, 24, 34,
 5242880, '0000000000000000000000000000000000000000000000000000000000000000',
 'apks/demo-focusbox/v-focusbox-120.apk',
 '- 新增白噪音播放\n- 优化小组件刷新', '- Added white noise\n- Widget refresh tuning',
 1, 1745000000000),
('v-focusbox-110', 'demo-focusbox', '1.1.0', 110, 24, 34,
 5000000, '1111111111111111111111111111111111111111111111111111111111111111',
 'apks/demo-focusbox/v-focusbox-110.apk',
 '- 引入每日目标', '- Daily goal introduced',
 0, 1743000000000),

('v-notedrop-200', 'demo-notedrop', '2.0.0', 200, 26, 34,
 8388608, '2222222222222222222222222222222222222222222222222222222222222222',
 'apks/demo-notedrop/v-notedrop-200.apk',
 '- 全新编辑器内核\n- 端到端加密同步', '- New editor core\n- E2E-encrypted sync',
 1, 1746000000000),

('v-lanbeam-042', 'demo-lanbeam', '0.4.2', 42, 24, 34,
 3145728, '3333333333333333333333333333333333333333333333333333333333333333',
 'apks/demo-lanbeam/v-lanbeam-042.apk',
 '- 修复 Wi-Fi Direct 偶发断开', '- Fixed Wi-Fi Direct random disconnects',
 1, 1747000000000);
