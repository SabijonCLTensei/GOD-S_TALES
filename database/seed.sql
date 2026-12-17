-- ============================================================================
-- GOD'S TALES — Initial Universe Seed Data
-- ============================================================================

-- 1. Open Configuration Decisions (OD-01 to OD-10)
INSERT INTO platform_setting (setting_key, setting_value, description) VALUES
('OD-01_WORLD_CREATE_THRESHOLDS', '{"min_angels": 500, "min_dp": 5000, "free_first_world": true}', 'Threshold for creating 2nd and subsequent Worlds'),
('OD-02_WORLD_CREATE_LOGIC', '{"operator": "OR"}', 'Logical operator between Angels and DP requirements (OR | AND)'),
('OD-03_ANGEL_FOLLOW_COST', '{"dp_cost": 50}', 'DP spent to follow a God as an Angel'),
('OD-04_POST_REWARD', '{"text_dp": 0.1, "media_dp": 0.1, "daily_cap_dp": 25}', 'DP earned for publishing qualifying posts'),
('OD-05_DOMAIN_RENAME', '{"free_edits": 1, "dp_cost": 500, "alt_angel_threshold": 50}', 'Cost for Domain name edits after the free edit'),
('OD-06_GIFT_10X_LIMITS', '{"multiplier": 10, "min_spend": 1, "max_per_tx": 100, "daily_spend_cap": 500}', 'Confirmed 10:100 DP gifting rule & anti-inflation caps'),
('OD-07_UNFOLLOW_CONCEPT_BEHAVIOR', '{"deactivate_active_link": true, "retain_history": true}', 'Deactivate active Angel concept link on unfollow while preserving history'),
('OD-08_CONCEPT_COMBINATION_AUTH', '{"require_approved_inputs": true, "admin_approval_for_new": true}', 'Controlled concept evolution and combination governance'),
('OD-09_WORLD_SUCCESSION_DAYS', '{"inactivity_days": 180}', 'Creator absence policy before stewardship succession review'),
('OD-10_MEDIA_LIMITS', '{"max_mb": 100, "allowed_types": ["IMAGE", "VIDEO", "DOCUMENT"]}', 'Supported media formats and upload limits')
ON CONFLICT (setting_key) DO NOTHING;

-- 2. Controlled Concept Dictionary (From Handwritten Sketches + Evolutions/Combinations)
INSERT INTO concept (concept_id, name, slug, category, description, concept_type, status, is_admin_only) VALUES
('11111111-1111-1111-1111-111111111101', 'Time', 'time', 'COSMIC', 'Dominion over chronology, temporal dilation, memory echoes, and foresight.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111102', 'Fire', 'fire', 'ELEMENTAL', 'Primordial flame, forge-craft, transformation, and consuming radiance.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111103', 'Water', 'water', 'ELEMENTAL', 'Tides, deep memory, adaptation, storms, and life-giving currents.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111104', 'Space', 'space', 'COSMIC', 'Distance, gravity wells, portals, celestial architecture, and starlight.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111105', 'Speed', 'speed', 'KINETIC', 'Velocity, momentum, lightning reflexes, and swiftness across realms.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111106', 'Light', 'light', 'CELESTIAL', 'Illumination, truth, purity, and radiant revelation.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111107', 'Shadow', 'shadow', 'UMBRAL', 'Concealment, mystery, anonymity, and quiet vigilance.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111108', 'Steam', 'steam', 'COMBINED', 'Controlled combination of Fire and Water: pressure, mist, and engines.', 'COMBINED', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111109', 'Chrono-Warp', 'chrono-warp', 'EVOLVED', 'Evolved fusion of Time and Space bending distance and era.', 'COMBINED', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111110', 'Time Dilation', 'time-dilation', 'TEMPORAL', 'Specialized evolution of Time allowing localized acceleration or stasis.', 'EVOLVED', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111111', 'Creation', 'creation', 'ADMIN_ASPECT', 'Platform administrator aspect: genesis and system instantiation.', 'ADMIN', 'APPROVED', TRUE),
('11111111-1111-1111-1111-111111111112', 'Destruction', 'destruction', 'ADMIN_ASPECT', 'Platform administrator aspect: moderation enforcement and removal.', 'ADMIN', 'APPROVED', TRUE),
('11111111-1111-1111-1111-111111111113', 'Modification', 'modification', 'ADMIN_ASPECT', 'Platform administrator aspect: configuration and rule governance.', 'ADMIN', 'APPROVED', TRUE),
('11111111-1111-1111-1111-111111111114', 'Quantum', 'quantum', 'COSMIC', 'Subatomic entanglement, probability waves, and reality warping.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111115', 'Void', 'void', 'UMBRAL', 'Infinite emptiness, dark matter absorption, and silent abyss.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111116', 'Ether', 'ether', 'CELESTIAL', 'Quintessence, mystical energy, and spiritual resonance.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111117', 'Plasma', 'plasma', 'ELEMENTAL', 'Supercharged ions, solar winds, and lightning discharges.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111118', 'Eclipse', 'eclipse', 'CELESTIAL', 'Alignment of sun and shadow, mystic portals, and cosmic shifts.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111119', 'Nebula', 'nebula', 'COSMIC', 'Stellar nurseries, cosmic dust, and colorful gaseous clouds.', 'BASE', 'APPROVED', FALSE),
('11111111-1111-1111-1111-111111111120', 'Zenith', 'zenith', 'CELESTIAL', 'Peak power, meridian alignment, and absolute ascendance.', 'BASE', 'APPROVED', FALSE)
ON CONFLICT (slug) DO NOTHING;

-- Concept Lineage & Combination Recipes
INSERT INTO concept_relation (source_concept_id, target_concept_id, relation_type, secondary_input_id) VALUES
('11111111-1111-1111-1111-111111111101', '11111111-1111-1111-1111-111111111110', 'EVOLVES_INTO', NULL),
('11111111-1111-1111-1111-111111111102', '11111111-1111-1111-1111-111111111108', 'COMBINES_INTO', '11111111-1111-1111-1111-111111111103'),
('11111111-1111-1111-1111-111111111101', '11111111-1111-1111-1111-111111111109', 'COMBINES_INTO', '11111111-1111-1111-1111-111111111104'),
('11111111-1111-1111-1111-111111111101', '11111111-1111-1111-1111-111111111105', 'RELATED_TO', NULL);

-- 3. Sample Gods (Password for all seeded demo accounts: "dev1234" -> bcrypt hashed in app or via demo login)
INSERT INTO god (god_id, email, godname, weakness_hash, domain_name, is_admin, admin_aspect) VALUES
('22222222-2222-2222-2222-222222222201', 'god@godstales.universe', 'GOD', '$2a$10$DNFx8.Se88KqD570x4e9i.b5wlhtf0aOUscmWBVpmFlCRnotkwa6C', 'Origin Sanctum', TRUE, 'SUPREME'),
('22222222-2222-2222-2222-222222222202', 'chronos@godstales.universe', 'Chronos Prime', '$2a$10$DNFx8.Se88KqD570x4e9i.b5wlhtf0aOUscmWBVpmFlCRnotkwa6C', 'Hourglass Citadel', FALSE, NULL),
('22222222-2222-2222-2222-222222222203', 'ignis@godstales.universe', 'Ignis Sol', '$2a$10$DNFx8.Se88KqD570x4e9i.b5wlhtf0aOUscmWBVpmFlCRnotkwa6C', 'Cinder Spire', FALSE, NULL),
('22222222-2222-2222-2222-222222222204', 'nerissa@godstales.universe', 'Nerissa Tide', '$2a$10$DNFx8.Se88KqD570x4e9i.b5wlhtf0aOUscmWBVpmFlCRnotkwa6C', 'Abyssal Mirror', FALSE, NULL)
ON CONFLICT (godname) DO NOTHING;

INSERT INTO god_profile (god_id, bio, aura_theme) VALUES
('22222222-2222-2222-2222-222222222201', 'Architect of the Heavenly Realm and keeper of Creation, Destruction, and Modification.', 'SUPREME_GOLD'),
('22222222-2222-2222-2222-222222222202', 'Weaver of timelines and chronicler of the Kingdom of Eternal Winter.', 'ASTRAL_INDIGO'),
('22222222-2222-2222-2222-222222222203', 'Forger of stars and sovereign of the Ashen Expanse.', 'SOLAR_EMBER'),
('22222222-2222-2222-2222-222222222204', 'Keeper of tidal memory and wandering Avatar across distant Worlds.', 'ABYSSAL_CYAN')
ON CONFLICT (god_id) DO NOTHING;

INSERT INTO god_concept (god_id, concept_id, association_role) VALUES
('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111111', 'PRIMARY'),
('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111112', 'SECONDARY'),
('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111113', 'SECONDARY'),
('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', 'PRIMARY'),
('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111102', 'PRIMARY'),
('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111103', 'PRIMARY')
ON CONFLICT DO NOTHING;

INSERT INTO dp_account (god_id, balance, total_earned) VALUES
('22222222-2222-2222-2222-222222222201', 99999.00, 99999.00),
('22222222-2222-2222-2222-222222222202', 5400.00, 5400.00),
('22222222-2222-2222-2222-222222222203', 850.00, 900.00),
('22222222-2222-2222-2222-222222222204', 620.00, 670.00)
ON CONFLICT (god_id) DO NOTHING;

-- 4. Seeded World: The Kingdom of Eternal Winter
INSERT INTO world (world_id, creator_god_id, name, slug, tagline, description, main_scenario, template_type, visibility, status, primary_concept_id) VALUES
('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222202',
 'The Kingdom of Eternal Winter', 'kingdom-of-eternal-winter',
 'Five frostbound thrones compete around a dying sun-forge.',
 'An ancient civilization lives in a world where winter never ends. Five kingdoms compete for control of an ancient source of power while anonymous Avatars alter the fate of the realm.',
 'Prologue: When the Solstice Bell froze mid-stroke, five royal houses claimed fragments of the Sun-Hearth. Now travelers from beyond the firmament arrive bearing mortal faces and hidden divine intent.',
 'KINGDOM', 'PUBLIC', 'ACTIVE', '11111111-1111-1111-1111-111111111101')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO world_rule (world_id, rule_order, category, title, body) VALUES
('33333333-3333-3333-3333-333333333301', 1, 'IDENTITY', 'Sacred Anonymity', 'Never pressure another Avatar to reveal their true Godname unless they choose an official Rite of Disclosure.'),
('33333333-3333-3333-3333-333333333301', 2, 'CANON', 'Canon & Alternate Timelines', 'All player story proposals begin as Contributions or Side Stories until ratified into Canon by the Creator or Bishop-tier Moderators.');

INSERT INTO world_role (role_id, world_id, name, rank_order, is_default, is_moderator, can_read, can_post_convo, can_upload_media, can_submit_tales, can_publish_canon, can_review_entry, can_promote_roles, can_remove_members, can_edit_rules) VALUES
('44444444-4444-4444-4444-444444444401', '33333333-3333-3333-3333-333333333301', 'Villager', 1, TRUE, FALSE, TRUE, TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE),
('44444444-4444-4444-4444-444444444402', '33333333-3333-3333-3333-333333333301', 'Noble', 2, FALSE, FALSE, TRUE, TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE),
('44444444-4444-4444-4444-444444444403', '33333333-3333-3333-3333-333333333301', 'King / Archon', 3, FALSE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, FALSE)
ON CONFLICT DO NOTHING;

INSERT INTO convo_channel (channel_id, world_id, name, category, description) VALUES
('55555555-5555-5555-5555-555555555501', '33333333-3333-3333-3333-333333333301', 'general-hearth', 'GENERAL', 'Everyday discussions among Avatars in the frostbound realm.'),
('55555555-5555-5555-5555-555555555502', '33333333-3333-3333-3333-333333333301', 'story-ideas', 'STORY_IDEAS', 'Propose future scenarios and plot twists for Tales.')
ON CONFLICT DO NOTHING;

INSERT INTO tale (tale_id, world_id, author_god_id, author_is_creator, title, summary, canon_status, likes_count) VALUES
('66666666-6666-6666-6666-666666666601', '33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222202', TRUE,
 'Chronicle I: The Shattered Solstice', 'The founding canon chronicle of the five winter thrones.', 'CANON', 42)
ON CONFLICT DO NOTHING;

INSERT INTO tale_chapter (chapter_id, tale_id, chapter_number, title, content, canon_status, version_number) VALUES
('77777777-7777-7777-7777-777777777701', '66666666-6666-6666-6666-666666666601', 1,
 'Chapter 1: Ashen Snow at Boreal Gate',
 'Beneath the pale aurora, the watchmen of Boreal Gate spotted a lone traveler wearing no house crest. In a world where every mortal lineage was bound to ice, the stranger carried warmth in a lantern of blackened glass...',
 'CANON', 1)
ON CONFLICT DO NOTHING;

INSERT INTO tale_version (version_id, chapter_id, version_number, title, content, canon_status) VALUES
('88888888-8888-8888-8888-888888888801', '77777777-7777-7777-7777-777777777701', 1,
 'Chapter 1: Ashen Snow at Boreal Gate',
 'Beneath the pale aurora, the watchmen of Boreal Gate spotted a lone traveler wearing no house crest. In a world where every mortal lineage was bound to ice, the stranger carried warmth in a lantern of blackened glass...',
 'CANON')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 5. LIVELY UNIVERSE ACTIVITY SEED (10+ Posts, Media, Convo, Social & Whispers)
-- ============================================================================

-- Extra Gods (Weakness: "dev1234")
INSERT INTO god (god_id, email, godname, weakness_hash, domain_name, is_admin, admin_aspect) VALUES
('22222222-2222-2222-2222-222222222205', 'lyra@godstales.universe', 'Lyra Astra', '$2a$10$DNFx8.Se88KqD570x4e9i.b5wlhtf0aOUscmWBVpmFlCRnotkwa6C', 'Starlight Observatory', FALSE, NULL),
('22222222-2222-2222-2222-222222222206', 'vaelen@godstales.universe', 'Vaelen Shade', '$2a$10$DNFx8.Se88KqD570x4e9i.b5wlhtf0aOUscmWBVpmFlCRnotkwa6C', 'Umbral Veil', FALSE, NULL)
ON CONFLICT (godname) DO NOTHING;

INSERT INTO god_profile (god_id, bio, aura_theme) VALUES
('22222222-2222-2222-2222-222222222205', 'Cartographer of drifting constellations and curator of The Astral Observatory.', 'ASTRAL_INDIGO'),
('22222222-2222-2222-2222-222222222206', 'Whisperer in the spaces between starlight; walks incognito across mortal Worlds.', 'CELESTIAL_GOLD')
ON CONFLICT (god_id) DO NOTHING;

INSERT INTO god_concept (god_id, concept_id, association_role) VALUES
('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111104', 'PRIMARY'),
('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111107', 'PRIMARY')
ON CONFLICT DO NOTHING;

INSERT INTO dp_account (god_id, balance, total_earned) VALUES
('22222222-2222-2222-2222-222222222205', 1450.00, 1500.00),
('22222222-2222-2222-2222-222222222206', 980.00, 1030.00)
ON CONFLICT (god_id) DO NOTHING;

-- 2nd Public World: The Astral Observatory (by Lyra Astra)
INSERT INTO world (world_id, creator_god_id, name, slug, tagline, description, main_scenario, template_type, visibility, status, primary_concept_id) VALUES
('33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222205',
 'The Astral Observatory', 'the-astral-observatory',
 'A glass spire suspended between colliding galaxies and living constellations.',
 'Scholars, wanderers, and disguised Avatars gather atop floating astrolabes to chart forgotten star-paths and debate celestial prophecies.',
 'Prologue: Three comets struck the Meridian Ring at once, shattering the Star-Clock into twelve drifting shards.',
 'SCIFI', 'PUBLIC', 'ACTIVE', '11111111-1111-1111-1111-111111111104')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO world_rule (rule_id, world_id, rule_order, category, title, body) VALUES
('44444444-1111-1111-1111-111111111101', '33333333-3333-3333-3333-333333333302', 1, 'LORE', 'Star-Chart Citations', 'Cite the constellation sector when proposing new cosmic anomalies in Canon.'),
('44444444-1111-1111-1111-111111111102', '33333333-3333-3333-3333-333333333302', 2, 'IDENTITY', 'Veil Etiquette', 'Avatars may wear masks in the Observatory until choosing a Rite of Disclosure.')
ON CONFLICT DO NOTHING;

INSERT INTO world_role (role_id, world_id, name, rank_order, is_default, is_moderator, can_read, can_post_convo, can_upload_media, can_submit_tales, can_publish_canon, can_review_entry, can_promote_roles, can_remove_members, can_edit_rules) VALUES
('44444444-4444-4444-4444-444444444404', '33333333-3333-3333-3333-333333333302', 'Watcher', 1, TRUE, FALSE, TRUE, TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE),
('44444444-4444-4444-4444-444444444405', '33333333-3333-3333-3333-333333333302', 'Astronomer', 2, FALSE, FALSE, TRUE, TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE),
('44444444-4444-4444-4444-444444444406', '33333333-3333-3333-3333-333333333302', 'Star-Archon', 3, FALSE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, FALSE)
ON CONFLICT DO NOTHING;

INSERT INTO convo_channel (channel_id, world_id, name, category, description) VALUES
('55555555-5555-5555-5555-555555555503', '33333333-3333-3333-3333-333333333302', 'starlight-council', 'GENERAL', 'Dispatches from the upper astrolabe deck.'),
('55555555-5555-5555-5555-555555555504', '33333333-3333-3333-3333-333333333302', 'story-ideas', 'STORY_IDEAS', 'Cosmic theories, comet prophecies, and story hooks.')
ON CONFLICT DO NOTHING;

-- Approved Avatars (mix of anonymous and revealed)
INSERT INTO avatar (avatar_id, god_id, world_id, avatar_name, character_bio, self_status, assigned_concept_id, is_identity_revealed, revealed_at) VALUES
('99999999-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222203', '33333333-3333-3333-3333-333333333301',
 'Cinder Monk', 'Carries an undying coal beneath the frostbound cloisters.', 'Tending the hidden hearth', '11111111-1111-1111-1111-111111111102', FALSE, NULL),
('99999999-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222206', '33333333-3333-3333-3333-333333333302',
 'Veil Keeper', 'Records eclipses from the dark side of the Meridian Ring.', 'Charting the eclipse', '11111111-1111-1111-1111-111111111107', FALSE, NULL),
('99999999-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222204', '33333333-3333-3333-3333-333333333302',
 'Tide Oracle', 'Reads gravitational ripples across nebula oceans.', 'Openly aligned with Nerissa Tide', '11111111-1111-1111-1111-111111111103', TRUE, NOW() - INTERVAL '2 days')
ON CONFLICT DO NOTHING;

INSERT INTO world_entry_request (request_id, world_id, god_id, avatar_id, application_message, status, reviewer_god_id, reviewed_at) VALUES
('99999999-2222-2222-2222-111111111101', '33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222203', '99999999-1111-1111-1111-111111111101', 'Bringing warmth to the frozen north.', 'APPROVED', '22222222-2222-2222-2222-222222222202', NOW() - INTERVAL '3 days'),
('99999999-2222-2222-2222-111111111102', '33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222206', '99999999-1111-1111-1111-111111111102', 'Seeking a quiet perch by the dark telescope.', 'APPROVED', '22222222-2222-2222-2222-222222222205', NOW() - INTERVAL '2 days'),
('99999999-2222-2222-2222-111111111103', '33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222204', '99999999-1111-1111-1111-111111111103', 'Mapping stellar tides alongside Lyra.', 'APPROVED', '22222222-2222-2222-2222-222222222205', NOW() - INTERVAL '2 days')
ON CONFLICT DO NOTHING;

INSERT INTO world_member (member_id, world_id, avatar_id, role_id, status) VALUES
('99999999-3333-3333-3333-111111111101', '33333333-3333-3333-3333-333333333301', '99999999-1111-1111-1111-111111111101', '44444444-4444-4444-4444-444444444402', 'ACTIVE'),
('99999999-3333-3333-3333-111111111102', '33333333-3333-3333-3333-333333333302', '99999999-1111-1111-1111-111111111102', '44444444-4444-4444-4444-444444444405', 'ACTIVE'),
('99999999-3333-3333-3333-111111111103', '33333333-3333-3333-3333-333333333302', '99999999-1111-1111-1111-111111111103', '44444444-4444-4444-4444-444444444405', 'ACTIVE')
ON CONFLICT DO NOTHING;

-- 4 Additional Tales across both Worlds
INSERT INTO tale (tale_id, world_id, author_avatar_id, author_god_id, author_is_creator, title, summary, canon_status, likes_count, created_at) VALUES
('66666666-6666-6666-6666-666666666602', '33333333-3333-3333-3333-333333333301', '99999999-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222203', FALSE,
 'The Ember Beneath the Glacier', 'A nameless monk kindles an illicit forge three leagues below the Frost Crown.', 'CONTRIBUTION', 19, NOW() - INTERVAL '18 hours'),
('66666666-6666-6666-6666-666666666603', '33333333-3333-3333-3333-333333333302', NULL, '22222222-2222-2222-2222-222222222205', TRUE,
 'Cartography of Broken Constellations', 'How the twelve Star-Clock shards scattered into living orbits.', 'CANON', 31, NOW() - INTERVAL '14 hours'),
('66666666-6666-6666-6666-666666666604', '33333333-3333-3333-3333-333333333302', '99999999-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222206', FALSE,
 'Echoes in the Shadow Meridian', 'Something answers whenever the eclipse mirror turns away from the sun.', 'SIDE_STORY', 14, NOW() - INTERVAL '9 hours'),
('66666666-6666-6666-6666-666666666605', '33333333-3333-3333-3333-333333333302', '99999999-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222204', FALSE,
 'Songs of the Deep Current', 'Even vacuum carries a tide when two galaxies brush past one another.', 'CONTRIBUTION', 27, NOW() - INTERVAL '4 hours')
ON CONFLICT DO NOTHING;

INSERT INTO tale_chapter (chapter_id, tale_id, chapter_number, title, content, canon_status, version_number) VALUES
('77777777-7777-7777-7777-777777777702', '66666666-6666-6666-6666-666666666602', 1,
 'Chapter 1: Steam in the Salt Caverns',
 'Where meltwater met the monk''s buried brazier, pale steam rose through fissures in the permafrost. The northern guards mistook the mist for ghosts—never guessing that fire itself had entered the Kingdom of Eternal Winter.', 'CONTRIBUTION', 1),
('77777777-7777-7777-7777-777777777703', '66666666-6666-6666-6666-666666666603', 1,
 'Prologue: The Twelfth Astrolabe',
 'When the Meridian Ring fractured, each brass lens captured a different century. Whoever aligns three shards hears the future speaking in starlight.', 'CANON', 1),
('77777777-7777-7777-7777-777777777704', '66666666-6666-6666-6666-666666666604', 1,
 'Entry IV: Unseen Parallax',
 'I tuned the dark prism at midnight. For seven heartbeats, the constellations rearranged into a silhouette wearing a crown of smoke.', 'SIDE_STORY', 1),
('77777777-7777-7777-7777-777777777705', '66666666-6666-6666-6666-666666666605', 1,
 'Stanza I: Celestial High Tide',
 'Along the nebula reef, ships sail not on wind but on gravity swells. My astrolabe still hums with the rhythm of distant oceans.', 'CONTRIBUTION', 1)
ON CONFLICT DO NOTHING;

INSERT INTO tale_version (version_id, chapter_id, version_number, title, content, canon_status) VALUES
('88888888-8888-8888-8888-888888888802', '77777777-7777-7777-7777-777777777702', 1, 'Chapter 1: Steam in the Salt Caverns', 'Where meltwater met the monk''s buried brazier, pale steam rose through fissures in the permafrost. The northern guards mistook the mist for ghosts—never guessing that fire itself had entered the Kingdom of Eternal Winter.', 'CONTRIBUTION'),
('88888888-8888-8888-8888-888888888803', '77777777-7777-7777-7777-777777777703', 1, 'Prologue: The Twelfth Astrolabe', 'When the Meridian Ring fractured, each brass lens captured a different century. Whoever aligns three shards hears the future speaking in starlight.', 'CANON'),
('88888888-8888-8888-8888-888888888804', '77777777-7777-7777-7777-777777777704', 1, 'Entry IV: Unseen Parallax', 'I tuned the dark prism at midnight. For seven heartbeats, the constellations rearranged into a silhouette wearing a crown of smoke.', 'SIDE_STORY'),
('88888888-8888-8888-8888-888888888805', '77777777-7777-7777-7777-777777777705', 1, 'Stanza I: Celestial High Tide', 'Along the nebula reef, ships sail not on wind but on gravity swells. My astrolabe still hums with the rhythm of distant oceans.', 'CONTRIBUTION')
ON CONFLICT DO NOTHING;

-- 4 Rich Offline-Safe Media Items (SVG Maps/Art + Lore Document + Video Showcase)
INSERT INTO media (media_id, world_id, uploader_avatar_id, uploader_god_id, uploader_label, title, description, category, media_type, file_url, allow_download, likes_count, created_at) VALUES
('aaaaaaaa-1111-1111-1111-111111111101', '33333333-3333-3333-3333-333333333301', NULL, '22222222-2222-2222-2222-222222222202', 'Chronos Prime (Creator)',
 'Atlas of the Five Winter Thrones', 'Cartographic seal showing Boreal Gate, the Sun-Hearth Basin, and the five frostbound bastions.', 'MAP', 'IMAGE',
 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%25" stop-color="%230b132b"/><stop offset="50%25" stop-color="%231c2541"/><stop offset="100%25" stop-color="%23090b14"/></linearGradient></defs><rect width="800" height="450" fill="url(%23g)"/><circle cx="400" cy="225" r="145" fill="none" stroke="%2338bdf8" stroke-width="2" stroke-dasharray="6 6"/><circle cx="400" cy="225" r="78" fill="none" stroke="%23f5c451" stroke-width="2.5"/><circle cx="400" cy="225" r="10" fill="%23f5c451"/><circle cx="280" cy="150" r="8" fill="%2338bdf8"/><circle cx="530" cy="145" r="8" fill="%2338bdf8"/><circle cx="265" cy="300" r="8" fill="%2338bdf8"/><circle cx="545" cy="295" r="8" fill="%2338bdf8"/><text x="400" y="54" text-anchor="middle" fill="%23f5c451" font-family="Georgia,serif" font-size="24" letter-spacing="4">FIVE WINTER THRONES</text><text x="400" y="410" text-anchor="middle" fill="%2394a3b8" font-family="sans-serif" font-size="14">BOREAL GATE • SOLSTICE HEARTH • MERIDIAN ICE</text></svg>',
 TRUE, 24, NOW() - INTERVAL '16 hours'),

('aaaaaaaa-1111-1111-1111-111111111102', '33333333-3333-3333-3333-333333333302', NULL, '22222222-2222-2222-2222-222222222205', 'Lyra Astra (Creator)',
 'Meridian Star-Chart IX', 'Orbital trajectories of the twelve shattered Star-Clock shards.', 'ILLUSTRATION', 'IMAGE',
 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><radialGradient id="s" cx="50%25" cy="50%25" r="65%25"><stop offset="0%25" stop-color="%23312e81"/><stop offset="65%25" stop-color="%230f172a"/><stop offset="100%25" stop-color="%23050814"/></radialGradient></defs><rect width="800" height="450" fill="url(%23s)"/><ellipse cx="400" cy="225" rx="260" ry="110" fill="none" stroke="%237c8cff" stroke-width="1.8" transform="rotate(-14 400 225)"/><ellipse cx="400" cy="225" rx="220" ry="90" fill="none" stroke="%23f5c451" stroke-width="1.4" transform="rotate(18 400 225)"/><circle cx="400" cy="225" r="24" fill="%23f5c451" opacity="0.85"/><circle cx="215" cy="195" r="6" fill="%23ffffff"/><circle cx="585" cy="245" r="6" fill="%2338bdf8"/><circle cx="470" cy="120" r="5" fill="%23fb7185"/><text x="400" y="56" text-anchor="middle" fill="%23e2e8f0" font-family="Georgia,serif" font-size="22" letter-spacing="4">ASTRAL OBSERVATORY • SECTOR IX</text></svg>',
 TRUE, 33, NOW() - INTERVAL '12 hours'),

('aaaaaaaa-1111-1111-1111-111111111103', '33333333-3333-3333-3333-333333333301', '99999999-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222203', 'Cinder Monk',
 'Treatise of the Frozen Solstice', 'Recovered parchment detailing the oath sworn when the Sun-Hearth first dimmed: "Five crowns shall share the ember, lest winter consume the sky."', 'LORE_DOCUMENT', 'DOCUMENT',
 'lore://eternal-winter/solstice-treatise', TRUE, 15, NOW() - INTERVAL '8 hours'),

('aaaaaaaa-1111-1111-1111-111111111104', '33333333-3333-3333-3333-333333333302', '99999999-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222206', 'Veil Keeper',
 'Eclipse Resonance — Cosmic Reel', 'Recorded light-curve of the Shadow Meridian as the dark prism rotates across the Observatory spire.', 'CHARACTER_ART', 'VIDEO',
 'cosmic-reel://shadow-meridian-eclipse', TRUE, 21, NOW() - INTERVAL '3 hours')
ON CONFLICT DO NOTHING;

-- Comments & Reactions across Tales and Media
INSERT INTO tale_comment (comment_id, tale_id, author_label, author_avatar_id, body, created_at) VALUES
('bbbbbbbb-1111-1111-1111-111111111101', '66666666-6666-6666-6666-666666666601', 'Cinder Monk', '99999999-1111-1111-1111-111111111101', 'The lantern of blackened glass echoes an old forge legend!', NOW() - INTERVAL '11 hours'),
('bbbbbbbb-1111-1111-1111-111111111102', '66666666-6666-6666-6666-666666666602', 'Chronos Prime (Creator)', NULL, 'Steam rising under Boreal Gate is brilliant—considering ratifying this into Canon.', NOW() - INTERVAL '7 hours'),
('bbbbbbbb-1111-1111-1111-111111111103', '66666666-6666-6666-6666-666666666603', 'Tide Oracle (Nerissa Tide)', '99999999-1111-1111-1111-111111111103', 'Shard VII aligns directly with our tidal charts!', NOW() - INTERVAL '5 hours')
ON CONFLICT DO NOTHING;

INSERT INTO media_comment (comment_id, media_id, author_label, author_avatar_id, body, created_at) VALUES
('bbbbbbbb-2222-2222-2222-111111111101', 'aaaaaaaa-1111-1111-1111-111111111101', 'Cinder Monk', '99999999-1111-1111-1111-111111111101', 'Notice how close the eastern bastion sits to the steam vents.', NOW() - INTERVAL '6 hours'),
('bbbbbbbb-2222-2222-2222-111111111102', 'aaaaaaaa-1111-1111-1111-111111111102', 'Veil Keeper', '99999999-1111-1111-1111-111111111102', 'That crimson node marks the exact blind spot of the Sun-Clock.', NOW() - INTERVAL '2 hours')
ON CONFLICT DO NOTHING;

INSERT INTO tale_reaction (reaction_id, tale_id, god_id, reaction_type) VALUES
('cccccccc-1111-1111-1111-111111111101', '66666666-6666-6666-6666-666666666602', '22222222-2222-2222-2222-222222222202', 'LIKE'),
('cccccccc-1111-1111-1111-111111111102', '66666666-6666-6666-6666-666666666603', '22222222-2222-2222-2222-222222222202', 'LIKE'),
('cccccccc-1111-1111-1111-111111111103', '66666666-6666-6666-6666-666666666605', '22222222-2222-2222-2222-222222222205', 'LIKE')
ON CONFLICT DO NOTHING;

-- Convo Messages & Open Story Idea Proposal
INSERT INTO convo_message (message_id, channel_id, world_id, sender_avatar_id, sender_god_id, sender_display_name, sender_role_badge, is_idea_proposal, idea_status, body, created_at) VALUES
('dddddddd-1111-1111-1111-111111111101', '55555555-5555-5555-5555-555555555501', '33333333-3333-3333-3333-333333333301', NULL, '22222222-2222-2222-2222-222222222202', 'Chronos Prime (Creator)', 'World Creator', FALSE, NULL, 'Welcome to Boreal Gate, travelers. Share your chronicles or propose twists in #story-ideas!', NOW() - INTERVAL '15 hours'),
('dddddddd-1111-1111-1111-111111111102', '55555555-5555-5555-5555-555555555501', '33333333-3333-3333-3333-333333333301', '99999999-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222203', 'Cinder Monk', 'Noble', FALSE, NULL, 'The eastern glaciers began humming before dawn—something beneath the ice is waking.', NOW() - INTERVAL '10 hours'),
('dddddddd-1111-1111-1111-111111111103', '55555555-5555-5555-5555-555555555502', '33333333-3333-3333-3333-333333333301', '99999999-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222203', 'Cinder Monk', 'Noble', TRUE, 'PROPOSED', 'What if the five royal crowns are actually keys to restart the Sun-Hearth engine using Steam?', NOW() - INTERVAL '6 hours'),
('dddddddd-1111-1111-1111-111111111104', '55555555-5555-5555-5555-555555555503', '33333333-3333-3333-3333-333333333302', '99999999-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222204', 'Tide Oracle (Nerissa Tide)', 'Astronomer', FALSE, NULL, 'Gravitational tides peak in Sector IX tonight—all Astronomers check the brass lenses.', NOW() - INTERVAL '2 hours')
ON CONFLICT DO NOTHING;

-- Social Connections, Delegation, Whispers, Notifications & DP Ledger (Test-safe)
INSERT INTO neighbor (neighbor_id, requester_god_id, addressee_god_id, status) VALUES
('eeeeeeee-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222202', '22222222-2222-2222-2222-222222222205', 'ACCEPTED')
ON CONFLICT DO NOTHING;

INSERT INTO angel_follow (follow_id, angel_god_id, followed_god_id, dp_paid, is_active) VALUES
('eeeeeeee-2222-2222-2222-111111111101', '22222222-2222-2222-2222-222222222206', '22222222-2222-2222-2222-222222222202', 50.00, TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO angel_concept (angel_concept_id, follow_id, angel_god_id, followed_god_id, concept_id, is_active) VALUES
('eeeeeeee-3333-3333-3333-111111111101', 'eeeeeeee-2222-2222-2222-111111111101', '22222222-2222-2222-2222-222222222206', '22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111107', TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO angel_task (task_id, assigner_god_id, angel_god_id, world_id, title, description, dp_reward, status) VALUES
('eeeeeeee-4444-4444-4444-111111111101', '22222222-2222-2222-2222-222222222202', '22222222-2222-2222-2222-222222222206', '33333333-3333-3333-3333-333333333301',
 'Scout the Shadow Border', 'Observe rumors at Boreal Gate and chronicle any anomalies.', 25.00, 'ASSIGNED')
ON CONFLICT DO NOTHING;

INSERT INTO private_message (pm_id, sender_god_id, recipient_god_id, body, created_at) VALUES
('ffffffff-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222205', '22222222-2222-2222-2222-222222222202', 'Chronos, your Time-dilation equations stabilized our Observatory ring!', NOW() - INTERVAL '5 hours'),
('ffffffff-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222202', '22222222-2222-2222-2222-222222222205', 'Gladly, Lyra. Let our Worlds trade Tales under the next eclipse.', NOW() - INTERVAL '4 hours'),
('ffffffff-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222203', '22222222-2222-2222-2222-222222222202', 'Someone in Eternal Winter lit a subterranean forge... I wonder who it could be.', NOW() - INTERVAL '2 hours')
ON CONFLICT DO NOTHING;

INSERT INTO notification (notification_id, god_id, category, title, body, is_read, created_at) VALUES
('ffffffff-2222-2222-2222-111111111101', '22222222-2222-2222-2222-222222222202', 'ANGEL', 'New Angel Follower', 'Vaelen Shade pledged as an Angel, linking the Concept of Shadow.', FALSE, NOW() - INTERVAL '12 hours'),
('ffffffff-2222-2222-2222-111111111102', '22222222-2222-2222-2222-222222222202', 'STORY_IDEA', 'New Story Idea in Eternal Winter', 'Cinder Monk proposed a Steam-engine twist in #story-ideas.', FALSE, NOW() - INTERVAL '6 hours'),
('ffffffff-2222-2222-2222-111111111103', '22222222-2222-2222-2222-222222222202', 'PRIVATE_MESSAGE', 'Whisper from Ignis Sol', 'Ignis Sol sent you a private whisper.', FALSE, NOW() - INTERVAL '2 hours')
ON CONFLICT DO NOTHING;

INSERT INTO dp_transaction (tx_id, idempotency_key, tx_type, sender_god_id, recipient_god_id, sender_debit, recipient_credit, newly_issued_amount, note, created_at) VALUES
('ffffffff-3333-3333-3333-111111111101', 'seed-genesis-chronos', 'GENESIS_GRANT', NULL, '22222222-2222-2222-2222-222222222202', 0.00, 200.00, 200.00, 'Genesis awakening grant for Chronos Prime', NOW() - INTERVAL '3 days'),
('ffffffff-3333-3333-3333-111111111102', 'seed-gift-chronos-lyra', 'GIFT_10X', '22222222-2222-2222-2222-222222222202', '22222222-2222-2222-2222-222222222205', 10.00, 100.00, 90.00, '10:100 DP Blessing for Starlight Observatory', NOW() - INTERVAL '1 day'),
('ffffffff-3333-3333-3333-111111111103', 'seed-post-cinder', 'POST_REWARD', NULL, '22222222-2222-2222-2222-222222222203', 0.00, 0.10, 0.10, 'Tale contribution reward in Eternal Winter', NOW() - INTERVAL '18 hours'),
('ffffffff-3333-3333-3333-111111111104', 'seed-like-chronos', 'LIKE_REWARD', NULL, '22222222-2222-2222-2222-222222222205', 0.00, 0.10, 0.10, 'Appreciation reward for Observatory Star-Chart', NOW() - INTERVAL '12 hours')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 6. DIRECT HEAVENLY POSTS & CELESTIAL GAME PaaS SEED
-- ============================================================================

INSERT INTO heavenly_post (post_id, author_god_id, concept_id, title, body, post_type, media_url, visibility, likes_count, created_at) VALUES
('10101010-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111104',
 'Starlight Alignment Tonight', 'Opening the Observatory domes to all Gods—drop your favorite cosmic myths or upload your newest realm videos right here in Heavenly Realm!', 'TEXT', '', 'PUBLIC', 12, NOW() - INTERVAL '5 hours'),
('10101010-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111102',
 'Forge Spark Across the Void', 'Tested combining Fire + Water into Steam earlier—anyone building a Steam-powered World yet?', 'IMAGE',
 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><radialGradient id="f" cx="50%25" cy="50%25" r="60%25"><stop offset="0%25" stop-color="%23fb7185"/><stop offset="50%25" stop-color="%237c2d12"/><stop offset="100%25" stop-color="%23090b14"/></radialGradient></defs><rect width="800" height="450" fill="url(%23f)"/><circle cx="400" cy="225" r="110" fill="none" stroke="%23f5c451" stroke-width="3"/><text x="400" y="232" text-anchor="middle" fill="%23fef08a" font-family="Georgia,serif" font-size="26">SOLAR EMBER FORGE</text></svg>',
 'PUBLIC', 18, NOW() - INTERVAL '3 hours'),
('10101010-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101',
 'Chronos Arcade Challenge', 'Try catching 8 Chrono-Shards in the new Game PaaS Arcade to earn +5 DP!', 'TEXT', '', 'PUBLIC', 9, NOW() - INTERVAL '1 hour')
ON CONFLICT DO NOTHING;

INSERT INTO heavenly_post_comment (comment_id, post_id, author_god_id, body, created_at) VALUES
('10101010-2222-2222-2222-111111111101', '10101010-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222202', 'Count me in, Lyra! Bringing fresh timelines.', NOW() - INTERVAL '4 hours')
ON CONFLICT DO NOTHING;

-- Pre-approved & Pending Mini-Games for Celestial Game PaaS
INSERT INTO paas_game (game_id, creator_god_id, title, slug, description, concept_id, runtime_type, html_bundle, dp_reward_per_win, daily_win_cap, status, approved_by, review_note, play_count, win_count) VALUES
('20202020-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222202',
 'Chrono-Shard Catcher', 'chrono-shard-catcher',
 'Click 8 falling golden Chrono-Shards before the 20-second hourglass runs out to win +5 DP!',
 '11111111-1111-1111-1111-111111111101', 'SANDBOX_HTML',
 '<!DOCTYPE html><html><head><style>body{margin:0;background:radial-gradient(circle at top,#1e1b4b,#070913);color:#f8fafc;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;overflow:hidden}#hud{display:flex;gap:18px;font-weight:700;margin-bottom:8px;font-size:15px}canvas{border:1px solid rgba(245,196,81,0.45);border-radius:12px;background:rgba(9,13,26,0.85);cursor:crosshair}button{margin-top:10px;padding:8px 18px;border:none;border-radius:999px;background:#f5c451;color:#090b14;font-weight:800;cursor:pointer}</style></head><body><div id="hud"><span>Score: <b id="sc">0</b>/8</span><span>Time: <b id="tm">20</b>s</span></div><canvas id="c" width="460" height="270"></canvas><button id="btn">Start Trial</button><script>const c=document.getElementById("c"),ctx=c.getContext("2d"),sc=document.getElementById("sc"),tm=document.getElementById("tm"),btn=document.getElementById("btn");let shards=[],score=0,timeLeft=20,running=false,won=false,loopId,timerId;function spawn(){shards.push({x:25+Math.random()*(c.width-50),y:-15,r:13+Math.random()*6,vy:1.6+Math.random()*2.1,col:Math.random()>0.25?"#f5c451":"#38bdf8"})}function draw(){ctx.clearRect(0,0,c.width,c.height);for(const s of shards){s.y+=s.vy;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fillStyle=s.col;ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=1.5;ctx.stroke()}shards=shards.filter(s=>s.y<c.height+20);if(running&&Math.random()<0.08)spawn();if(running)loopId=requestAnimationFrame(draw)}c.addEventListener("click",e=>{if(!running)return;const rect=c.getBoundingClientRect(),mx=(e.clientX-rect.left)*(c.width/rect.width),my=(e.clientY-rect.top)*(c.height/rect.height);for(let i=shards.length-1;i>=0;i--){const s=shards[i];if(Math.hypot(mx-s.x,my-s.y)<=s.r+6){shards.splice(i,1);score++;sc.textContent=score;if(score>=8&&!won){won=true;running=false;clearInterval(timerId);cancelAnimationFrame(loopId);window.parent.postMessage({type:"GODS_TALES_GAME_WIN",score},"*");ctx.fillStyle="#34d399";ctx.font="bold 22px sans-serif";ctx.fillText("VICTORY! Claiming DP...",115,140)}break}}});btn.onclick=()=>{cancelAnimationFrame(loopId);clearInterval(timerId);shards=[];score=0;timeLeft=20;won=false;running=true;sc.textContent=0;tm.textContent=20;spawn();draw();timerId=setInterval(()=>{timeLeft--;tm.textContent=timeLeft;if(timeLeft<=0){running=false;clearInterval(timerId);cancelAnimationFrame(loopId);if(!won){ctx.fillStyle="#fb7185";ctx.font="bold 20px sans-serif";ctx.fillText("Time Up! Try Again",140,140)}}},1000)};</script></body></html>',
 5.00, 5, 'APPROVED', '22222222-2222-2222-2222-222222222201', 'Approved by GOD Creation Aspect.', 14, 6),

('20202020-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222203',
 'Elemental Rune Clash', 'elemental-rune-clash',
 'Match the glowing elemental rune 5 times in a row in this swift reflex duel to earn +5 DP!',
 '11111111-1111-1111-1111-111111111102', 'SANDBOX_HTML',
 '<!DOCTYPE html><html><head><style>body{margin:0;background:radial-gradient(circle at top,#450a0a,#070913);color:#f8fafc;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh}h3{margin:0 0 8px;color:#f5c451}.row{display:flex;gap:12px;margin:14px 0}.rune{width:84px;height:84px;border-radius:16px;border:2px solid rgba(255,255,255,0.2);background:#121728;color:#fff;font-size:15px;font-weight:800;cursor:pointer}.rune.target{border-color:#f5c451;box-shadow:0 0 18px rgba(245,196,81,0.55);background:rgba(245,196,81,0.18)}#msg{font-size:14px;color:#34d399;min-height:20px}</style></head><body><h3>Elemental Rune Clash (<span id="st">0</span>/5)</h3><div id="hint">Click the glowing golden rune!</div><div class="row" id="grid"></div><div id="msg"></div><script>const runes=["FIRE","WATER","TIME","SPACE"],grid=document.getElementById("grid"),st=document.getElementById("st"),msg=document.getElementById("msg");let streak=0,target=0,done=false;function render(){grid.innerHTML="";target=Math.floor(Math.random()*4);runes.forEach((r,i)=>{const b=document.createElement("button");b.className="rune"+(i===target?" target":"");b.textContent=r;b.onclick=()=>{if(done)return;if(i===target){streak++;st.textContent=streak;if(streak>=5){done=true;msg.textContent="VICTORY! Awarding DP...";window.parent.postMessage({type:"GODS_TALES_GAME_WIN",score:streak*100},"*")}else render()}else{streak=0;st.textContent=0;msg.textContent="Missed! Streak reset.";render()}};grid.appendChild(b)})}render();</script></body></html>',
 5.00, 5, 'APPROVED', '22222222-2222-2222-2222-222222222201', 'Approved by GOD Creation Aspect.', 9, 4),

('20202020-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222205',
 'Starlight Orbit Defender', 'starlight-orbit-defender',
 'Awaiting GOD approval: defend the Observatory astrolabe by clicking incoming meteors.',
 '11111111-1111-1111-1111-111111111104', 'SANDBOX_HTML',
 '<!DOCTYPE html><html><body style="margin:0;background:#090b14;color:#f5c451;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif"><button onclick="window.parent.postMessage({type:''GODS_TALES_GAME_WIN'',score:120},''*'')" style="padding:14px 24px;border-radius:12px;border:none;background:#f5c451;font-weight:800;cursor:pointer">Defend Starlight Ring (Win)</button></body></html>',
 5.00, 5, 'PENDING_APPROVAL', NULL, '', 0, 0)
ON CONFLICT DO NOTHING;
