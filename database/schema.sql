-- ============================================================================
-- GOD'S TALES — Master Relational Database Schema (PostgreSQL 16+)
-- Aligned with Master Product Specification V2.0 (Section 19 & OD-01..OD-10)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PLATFORM CONFIGURATION (Open Decisions OD-01 through OD-10)
CREATE TABLE platform_setting (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value JSONB NOT NULL,
    description TEXT NOT NULL,
    updated_by UUID NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. GOD IDENTITY & AUTHENTICATION
CREATE TABLE god (
    god_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    godname VARCHAR(64) NOT NULL UNIQUE,
    weakness_hash TEXT NOT NULL, -- Secure bcrypt/argon2 hash; "Weakness" is UI presentation only
    domain_name VARCHAR(100) NOT NULL UNIQUE,
    domain_rename_count INT NOT NULL DEFAULT 0,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    admin_aspect VARCHAR(32) NULL CHECK (admin_aspect IN ('CREATION', 'DESTRUCTION', 'MODIFICATION', 'SUPREME')),
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DELETED')),
    email_verified BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE god_profile (
    god_id UUID PRIMARY KEY REFERENCES god(god_id) ON DELETE CASCADE,
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    cover_url TEXT NOT NULL DEFAULT '',
    aura_theme VARCHAR(40) NOT NULL DEFAULT 'CELESTIAL_GOLD',
    profile_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC' CHECK (profile_visibility IN ('PUBLIC', 'NEIGHBORS', 'PRIVATE')),
    concept_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC' CHECK (concept_visibility IN ('PUBLIC', 'NEIGHBORS', 'PRIVATE')),
    world_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC' CHECK (world_visibility IN ('PUBLIC', 'NEIGHBORS', 'PRIVATE')),
    follower_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC' CHECK (follower_visibility IN ('PUBLIC', 'PRIVATE')),
    allow_pm_from VARCHAR(20) NOT NULL DEFAULT 'EVERYONE' CHECK (allow_pm_from IN ('EVERYONE', 'NEIGHBORS', 'NONE')),
    live_status VARCHAR(20) NOT NULL DEFAULT 'OFFLINE',
    active_stream_id UUID NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE god_domain_history (
    history_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    old_domain_name VARCHAR(100) NOT NULL,
    new_domain_name VARCHAR(100) NOT NULL,
    dp_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. CONTROLLED CONCEPT DICTIONARY & LINEAGE
CREATE TABLE concept (
    concept_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(80) NOT NULL UNIQUE,
    slug VARCHAR(80) NOT NULL UNIQUE,
    category VARCHAR(40) NOT NULL DEFAULT 'FUNDAMENTAL',
    description TEXT NOT NULL DEFAULT '',
    concept_type VARCHAR(24) NOT NULL DEFAULT 'BASE' CHECK (concept_type IN ('BASE', 'SUB', 'EVOLVED', 'COMBINED', 'ADMIN')),
    status VARCHAR(24) NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('APPROVED', 'PENDING', 'RETIRED', 'REJECTED')),
    is_admin_only BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE concept_relation (
    relation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_concept_id UUID NOT NULL REFERENCES concept(concept_id) ON DELETE CASCADE,
    target_concept_id UUID NOT NULL REFERENCES concept(concept_id) ON DELETE CASCADE,
    relation_type VARCHAR(24) NOT NULL CHECK (relation_type IN ('PARENT_OF', 'RELATED_TO', 'EVOLVES_INTO', 'COMBINES_INTO')),
    secondary_input_id UUID NULL REFERENCES concept(concept_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT no_self_concept_relation CHECK (source_concept_id <> target_concept_id)
);

CREATE TABLE god_concept (
    god_concept_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    concept_id UUID NOT NULL REFERENCES concept(concept_id) ON DELETE CASCADE,
    association_role VARCHAR(24) NOT NULL CHECK (association_role IN ('PRIMARY', 'SECONDARY', 'EVOLVED', 'COMBINED')),
    acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (god_id, concept_id, association_role)
);

-- 4. SOCIAL RELATIONSHIPS: NEIGHBORS & ANGELS
CREATE TABLE neighbor (
    neighbor_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    addressee_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'BLOCKED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT no_self_neighbor CHECK (requester_god_id <> addressee_god_id),
    UNIQUE (requester_god_id, addressee_god_id)
);

CREATE TABLE angel_follow (
    follow_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    angel_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    followed_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    dp_paid NUMERIC(14, 2) NOT NULL DEFAULT 50.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    unfollowed_at TIMESTAMPTZ NULL,
    CONSTRAINT no_self_follow CHECK (angel_god_id <> followed_god_id),
    UNIQUE (angel_god_id, followed_god_id)
);

-- Automatic Angel Concept Contribution (Ownership remains with angel_god_id)
CREATE TABLE angel_concept (
    angel_concept_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    follow_id UUID NOT NULL REFERENCES angel_follow(follow_id) ON DELETE CASCADE,
    angel_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    followed_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    concept_id UUID NOT NULL REFERENCES concept(concept_id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    contributed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deactivated_at TIMESTAMPTZ NULL
);

-- Angel Task Delegation
CREATE TABLE angel_task (
    task_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assigner_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    angel_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    world_id UUID NULL,
    title VARCHAR(160) NOT NULL,
    description TEXT NOT NULL,
    dp_reward NUMERIC(14, 2) NOT NULL DEFAULT 10.00 CHECK (dp_reward >= 0),
    status VARCHAR(24) NOT NULL DEFAULT 'ASSIGNED' CHECK (status IN ('ASSIGNED', 'SUBMITTED', 'APPROVED', 'REJECTED')),
    submission_note TEXT NULL,
    due_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ NULL
);

-- 5. DIVINE POWER (DP) ECONOMY & IMMUTABLE LEDGER
CREATE TABLE dp_account (
    god_id UUID PRIMARY KEY REFERENCES god(god_id) ON DELETE CASCADE,
    balance NUMERIC(16, 2) NOT NULL DEFAULT 100.00 CHECK (balance >= 0),
    total_earned NUMERIC(16, 2) NOT NULL DEFAULT 100.00,
    total_spent NUMERIC(16, 2) NOT NULL DEFAULT 0.00,
    total_gifted_sent NUMERIC(16, 2) NOT NULL DEFAULT 0.00,
    total_gifted_received NUMERIC(16, 2) NOT NULL DEFAULT 0.00,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE dp_transaction (
    tx_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(120) UNIQUE NULL,
    tx_type VARCHAR(32) NOT NULL CHECK (tx_type IN (
        'GENESIS_GRANT',
        'POST_REWARD',
        'LIKE_REWARD',
        'DELEGATION_REWARD',
        'GAME_WIN_REWARD',
        'DAILY_CHECKIN',
        'ANGEL_FOLLOW_SPEND',
        'ANGEL_FOLLOW_RECEIVE',
        'WORLD_CREATE_SPEND',
        'DOMAIN_RENAME_SPEND',
        'GIFT_10X',
        'ADMIN_ADJUSTMENT'
    )),
    sender_god_id UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    recipient_god_id UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    sender_debit NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (sender_debit >= 0),
    recipient_credit NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (recipient_credit >= 0),
    newly_issued_amount NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (newly_issued_amount >= 0),
    reference_type VARCHAR(40) NULL,
    reference_id UUID NULL,
    note TEXT NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'REVERSED', 'FAILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. WORLDS, RULES, ROLES & MEMBERSHIP
CREATE TABLE world (
    world_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL UNIQUE,
    slug VARCHAR(120) NOT NULL UNIQUE,
    tagline VARCHAR(220) NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    main_scenario TEXT NOT NULL DEFAULT '',
    cover_url TEXT NOT NULL DEFAULT '',
    template_type VARCHAR(40) NOT NULL DEFAULT 'CUSTOM',
    visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC' CHECK (visibility IN ('PUBLIC', 'RESTRICTED', 'HIDDEN')),
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ACTIVE', 'PAUSED', 'ARCHIVED', 'DELETED')),
    primary_concept_id UUID NULL REFERENCES concept(concept_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE world_rule (
    rule_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    rule_order INT NOT NULL DEFAULT 1,
    category VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
    title VARCHAR(140) NOT NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE world_role (
    role_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    name VARCHAR(64) NOT NULL,
    rank_order INT NOT NULL DEFAULT 1,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_moderator BOOLEAN NOT NULL DEFAULT FALSE,
    can_read BOOLEAN NOT NULL DEFAULT TRUE,
    can_post_convo BOOLEAN NOT NULL DEFAULT TRUE,
    can_upload_media BOOLEAN NOT NULL DEFAULT TRUE,
    can_submit_tales BOOLEAN NOT NULL DEFAULT TRUE,
    can_publish_canon BOOLEAN NOT NULL DEFAULT FALSE,
    can_review_entry BOOLEAN NOT NULL DEFAULT FALSE,
    can_promote_roles BOOLEAN NOT NULL DEFAULT FALSE,
    can_remove_members BOOLEAN NOT NULL DEFAULT FALSE,
    can_edit_rules BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (world_id, name)
);

-- 7. AVATARS (WORLD-SPECIFIC & ANONYMOUS BY DEFAULT)
CREATE TABLE avatar (
    avatar_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    avatar_name VARCHAR(80) NOT NULL,
    avatar_url TEXT NOT NULL DEFAULT '',
    character_bio TEXT NOT NULL DEFAULT '',
    self_status TEXT NOT NULL DEFAULT '',
    assigned_concept_id UUID NULL REFERENCES concept(concept_id) ON DELETE SET NULL,
    is_identity_revealed BOOLEAN NOT NULL DEFAULT FALSE,
    revealed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (world_id, avatar_name),
    UNIQUE (god_id, world_id) -- Confirmed Decision #2: distinct Avatar per World
);

CREATE TABLE world_entry_request (
    request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    avatar_id UUID NOT NULL REFERENCES avatar(avatar_id) ON DELETE CASCADE,
    application_message TEXT NOT NULL DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
    reviewer_god_id UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    decision_note TEXT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ NULL
);

CREATE TABLE world_member (
    member_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    avatar_id UUID NOT NULL REFERENCES avatar(avatar_id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES world_role(role_id) ON DELETE RESTRICT,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'REMOVED', 'LEFT')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (world_id, avatar_id)
);

CREATE TABLE avatar_history (
    history_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    avatar_id UUID NOT NULL REFERENCES avatar(avatar_id) ON DELETE CASCADE,
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    event_type VARCHAR(40) NOT NULL,
    summary TEXT NOT NULL,
    actor_label VARCHAR(80) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. TALES (STORYTELLING SYSTEM)
CREATE TABLE tale (
    tale_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    author_avatar_id UUID NULL REFERENCES avatar(avatar_id) ON DELETE SET NULL,
    author_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    author_is_creator BOOLEAN NOT NULL DEFAULT FALSE,
    title VARCHAR(180) NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    canon_status VARCHAR(24) NOT NULL DEFAULT 'CANON' CHECK (canon_status IN ('CANON', 'NON_CANON', 'SIDE_STORY', 'CONTRIBUTION', 'ALTERNATE_TIMELINE')),
    likes_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tale_chapter (
    chapter_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tale_id UUID NOT NULL REFERENCES tale(tale_id) ON DELETE CASCADE,
    chapter_number INT NOT NULL DEFAULT 1,
    title VARCHAR(180) NOT NULL,
    content TEXT NOT NULL,
    canon_status VARCHAR(24) NOT NULL DEFAULT 'CANON' CHECK (canon_status IN ('CANON', 'NON_CANON', 'SIDE_STORY', 'CONTRIBUTION', 'ALTERNATE_TIMELINE')),
    version_number INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tale_version (
    version_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chapter_id UUID NOT NULL REFERENCES tale_chapter(chapter_id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    title VARCHAR(180) NOT NULL,
    content TEXT NOT NULL,
    canon_status VARCHAR(24) NOT NULL,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tale_comment (
    comment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tale_id UUID NOT NULL REFERENCES tale(tale_id) ON DELETE CASCADE,
    author_label VARCHAR(80) NOT NULL,
    author_avatar_id UUID NULL REFERENCES avatar(avatar_id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. MEDIA LIBRARY
CREATE TABLE media (
    media_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    uploader_avatar_id UUID NULL REFERENCES avatar(avatar_id) ON DELETE SET NULL,
    uploader_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    uploader_label VARCHAR(80) NOT NULL,
    title VARCHAR(160) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category VARCHAR(40) NOT NULL DEFAULT 'ILLUSTRATION',
    media_type VARCHAR(20) NOT NULL DEFAULT 'IMAGE' CHECK (media_type IN ('IMAGE', 'VIDEO', 'DOCUMENT')),
    file_url TEXT NOT NULL,
    allow_download BOOLEAN NOT NULL DEFAULT TRUE,
    likes_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE media_attachment (
    attachment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_id UUID NOT NULL REFERENCES media(media_id) ON DELETE CASCADE,
    tale_id UUID NOT NULL REFERENCES tale(tale_id) ON DELETE CASCADE,
    UNIQUE (media_id, tale_id)
);

CREATE TABLE tale_reaction (
    reaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tale_id UUID NOT NULL REFERENCES tale(tale_id) ON DELETE CASCADE,
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    reaction_type VARCHAR(20) NOT NULL DEFAULT 'LIKE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tale_id, god_id)
);

CREATE TABLE media_reaction (
    reaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_id UUID NOT NULL REFERENCES media(media_id) ON DELETE CASCADE,
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (media_id, god_id)
);

CREATE TABLE media_comment (
    comment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_id UUID NOT NULL REFERENCES media(media_id) ON DELETE CASCADE,
    author_label VARCHAR(80) NOT NULL,
    author_avatar_id UUID NULL REFERENCES avatar(avatar_id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE god_block (
    blocker_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    blocked_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (blocker_god_id, blocked_god_id),
    CONSTRAINT no_self_block CHECK (blocker_god_id <> blocked_god_id)
);

CREATE TABLE god_mute (
    muter_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    muted_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (muter_god_id, muted_god_id),
    CONSTRAINT no_self_mute CHECK (muter_god_id <> muted_god_id)
);

CREATE TABLE world_invitation (
    invitation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    inviter_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    invitee_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    message TEXT NOT NULL DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS dp_purchase_order (
    order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    dp_amount NUMERIC(16, 2) NOT NULL,
    php_amount NUMERIC(10, 2) NOT NULL,
    payment_provider VARCHAR(40) NOT NULL DEFAULT 'PAYMONGO',
    provider_tx_id VARCHAR(120) NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED')),
    idempotency_key VARCHAR(120) UNIQUE NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS user_push_subscription (
    subscription_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    keys_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    platform VARCHAR(16) NOT NULL DEFAULT 'WEB',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (god_id, endpoint)
);

CREATE TABLE IF NOT EXISTS user_notification_setting (
    setting_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    category VARCHAR(40) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (god_id, category)
);

-- 10. CONVO (WORLD COMMUNICATION & IDEA SUBMISSIONS)
CREATE TABLE convo_channel (
    channel_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
    description TEXT NOT NULL DEFAULT '',
    UNIQUE (world_id, name)
);

CREATE TABLE convo_message (
    message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES convo_channel(channel_id) ON DELETE CASCADE,
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    sender_avatar_id UUID NULL REFERENCES avatar(avatar_id) ON DELETE SET NULL,
    sender_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    sender_display_name VARCHAR(80) NOT NULL,
    sender_role_badge VARCHAR(64) NOT NULL DEFAULT 'Participant',
    is_idea_proposal BOOLEAN NOT NULL DEFAULT FALSE,
    idea_status VARCHAR(24) NULL CHECK (idea_status IN ('PROPOSED', 'APPROVED', 'REJECTED', 'REVISION_REQUESTED', 'CONVERTED_TO_TALE')),
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. HEAVENLY REALM PRIVATE MESSAGING, NOTIFICATIONS & GOVERNANCE
CREATE TABLE private_message (
    pm_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    recipient_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notification (
    notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    category VARCHAR(32) NOT NULL,
    title VARCHAR(160) NOT NULL,
    body TEXT NOT NULL,
    target_tab VARCHAR(32) NOT NULL DEFAULT '',
    target_id UUID NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE content_report (
    report_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    target_type VARCHAR(32) NOT NULL,
    target_id UUID NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED', 'DISMISSED')),
    resolved_by UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    resolution_note TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_log (
    audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_god_id UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    action_type VARCHAR(64) NOT NULL,
    target_type VARCHAR(40) NOT NULL,
    target_id VARCHAR(80) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- PERFORMANCE INDEXES
CREATE INDEX idx_god_concept_god ON god_concept(god_id);
CREATE INDEX idx_angel_follow_followed ON angel_follow(followed_god_id) WHERE is_active = TRUE;
CREATE INDEX idx_angel_concept_followed ON angel_concept(followed_god_id) WHERE is_active = TRUE;
CREATE INDEX idx_dp_tx_sender ON dp_transaction(sender_god_id, created_at DESC);
CREATE INDEX idx_dp_tx_recipient ON dp_transaction(recipient_god_id, created_at DESC);
CREATE INDEX idx_world_member_world ON world_member(world_id, status);
CREATE INDEX idx_tale_world ON tale(world_id, created_at DESC);
CREATE INDEX idx_convo_channel ON convo_message(channel_id, created_at ASC);
CREATE INDEX idx_notification_god ON notification(god_id, is_read, created_at DESC);

-- 12. DIRECT HEAVENLY REALM POSTS (NO WORLD REQUIRED)
CREATE TABLE heavenly_post (
    post_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    concept_id UUID NULL REFERENCES concept(concept_id) ON DELETE SET NULL,
    title VARCHAR(180) NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    post_type VARCHAR(20) NOT NULL DEFAULT 'TEXT' CHECK (post_type IN ('TEXT', 'VIDEO', 'IMAGE', 'DOCUMENT')),
    media_url TEXT NOT NULL DEFAULT '',
    visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC' CHECK (visibility IN ('PUBLIC', 'NEIGHBORS')),
    echo_target_type VARCHAR(24) NULL CHECK (echo_target_type IN ('HEAVENLY_POST', 'TALE', 'MEDIA')),
    echo_target_id UUID NULL,
    likes_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE heavenly_post_reaction (
    reaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES heavenly_post(post_id) ON DELETE CASCADE,
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    reaction_type VARCHAR(20) NOT NULL DEFAULT 'LIKE' CHECK (reaction_type IN ('LIKE', 'FIRE', 'COSMIC', 'CROWN')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (post_id, god_id)
);

CREATE TABLE heavenly_post_comment (
    comment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES heavenly_post(post_id) ON DELETE CASCADE,
    author_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. CELESTIAL GAME PaaS (MINI-APP FORGE, GOD APPROVAL & DP WIN REWARDS)
CREATE TABLE paas_game (
    game_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    title VARCHAR(120) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    concept_id UUID NULL REFERENCES concept(concept_id) ON DELETE SET NULL,
    runtime_type VARCHAR(24) NOT NULL DEFAULT 'SANDBOX_HTML' CHECK (runtime_type IN ('SANDBOX_HTML', 'EXTERNAL_URL', 'UPLOADED_HTML', 'WASM_WEB', 'UNITY_WEBGL', 'GODOT_HTML5')),
    app_url TEXT NOT NULL DEFAULT '',
    html_bundle TEXT NOT NULL DEFAULT '',
    dp_reward_per_win NUMERIC(10, 2) NOT NULL DEFAULT 5.00 CHECK (dp_reward_per_win >= 0),
    daily_win_cap INT NOT NULL DEFAULT 5 CHECK (daily_win_cap >= 1),
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED')),
    approved_by UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    review_note TEXT NOT NULL DEFAULT '',
    play_count INT NOT NULL DEFAULT 0,
    win_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE paas_game_play (
    play_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id UUID NOT NULL REFERENCES paas_game(game_id) ON DELETE CASCADE,
    player_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    outcome VARCHAR(20) NOT NULL DEFAULT 'WON' CHECK (outcome IN ('PLAYED', 'WON')),
    score INT NOT NULL DEFAULT 0,
    dp_awarded NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. COSMIC BOOKMARKS VAULT & DAILY CHECK-IN STREAK
CREATE TABLE god_bookmark (
    bookmark_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    target_type VARCHAR(24) NOT NULL CHECK (target_type IN ('TALE', 'MEDIA', 'HEAVENLY_POST', 'GAME')),
    target_id UUID NOT NULL,
    title VARCHAR(180) NOT NULL,
    subtitle VARCHAR(180) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (god_id, target_type, target_id)
);

CREATE TABLE god_checkin (
    god_id UUID PRIMARY KEY REFERENCES god(god_id) ON DELETE CASCADE,
    streak_count INT NOT NULL DEFAULT 0,
    last_checkin_date DATE NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_heavenly_post_created ON heavenly_post(created_at DESC);
CREATE INDEX idx_paas_game_status ON paas_game(status, created_at DESC);

-- 21. CELESTIAL LIVE STREAMS
CREATE TABLE IF NOT EXISTS live_stream (
    stream_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    host_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'LIVE' CHECK (status IN ('LIVE', 'ENDED')),
    viewer_count INT NOT NULL DEFAULT 1,
    likes_count INT NOT NULL DEFAULT 0,
    stream_key VARCHAR(64) NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS live_stream_comment (
    comment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stream_id UUID NOT NULL REFERENCES live_stream(stream_id) ON DELETE CASCADE,
    author_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS live_stream_participant (
    participant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stream_id UUID NOT NULL REFERENCES live_stream(stream_id) ON DELETE CASCADE,
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (stream_id, god_id)
);

CREATE INDEX IF NOT EXISTS idx_live_stream_active ON live_stream(status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_comment_stream ON live_stream_comment(stream_id, created_at ASC);

ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS carousel_urls JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE live_stream ADD COLUMN IF NOT EXISTS playback_mode VARCHAR(24) NOT NULL DEFAULT 'WEBRTC_WS';
ALTER TABLE live_stream ADD COLUMN IF NOT EXISTS thumbnail_url TEXT NOT NULL DEFAULT '';

-- 22. INSTAGRAM-STYLE 24H STORIES
CREATE TABLE IF NOT EXISTS god_story (
    story_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    media_type VARCHAR(16) NOT NULL DEFAULT 'IMAGE' CHECK (media_type IN ('IMAGE', 'VIDEO', 'TEXT')),
    media_url TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL DEFAULT '',
    concept_id UUID NULL REFERENCES concept(concept_id) ON DELETE SET NULL,
    bg_gradient VARCHAR(64) NOT NULL DEFAULT 'CELESTIAL_GOLD',
    view_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

CREATE TABLE IF NOT EXISTS god_story_view (
    story_id UUID NOT NULL REFERENCES god_story(story_id) ON DELETE CASCADE,
    viewer_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (story_id, viewer_god_id)
);

CREATE INDEX IF NOT EXISTS idx_god_story_active ON god_story(expires_at DESC, created_at DESC);

-- 23. SOCIAL PLATFORM EXPANSION: PRIVACY, ACTIVITY HISTORY, LIVE ANALYTICS & ARCADE SESSIONS
ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS video_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS liked_visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE';
ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS echo_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS following_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS comment_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS activity_visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE';

CREATE TABLE IF NOT EXISTS user_activity (
    activity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    category VARCHAR(32) NOT NULL,
    action_type VARCHAR(48) NOT NULL,
    target_type VARCHAR(32) NOT NULL DEFAULT '',
    target_id VARCHAR(80) NOT NULL DEFAULT '',
    target_owner_god_id UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_actor ON user_activity(actor_god_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_cat ON user_activity(actor_god_id, category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_target ON user_activity(target_type, target_id);

CREATE TABLE IF NOT EXISTS live_interaction_log (
    interaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stream_id UUID NOT NULL REFERENCES live_stream(stream_id) ON DELETE CASCADE,
    host_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    actor_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    interaction_type VARCHAR(24) NOT NULL,
    gift_type VARCHAR(40) NULL,
    dp_spent NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    body TEXT NOT NULL DEFAULT '',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_log_stream ON live_interaction_log(stream_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_log_host ON live_interaction_log(host_god_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_log_actor ON live_interaction_log(actor_god_id, created_at DESC);

ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS category VARCHAR(32) NOT NULL DEFAULT 'CASUAL';
ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS orientation VARCHAR(20) NOT NULL DEFAULT 'RESPONSIVE';
ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS controls_hint TEXT NOT NULL DEFAULT '';
ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS version VARCHAR(24) NOT NULL DEFAULT '1.0.0';
ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS thumbnail_url TEXT NOT NULL DEFAULT '';
ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS manifest JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS paas_game_session (
    session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id UUID NOT NULL REFERENCES paas_game(game_id) ON DELETE CASCADE,
    player_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    nonce VARCHAR(64) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'EXPIRED')),
    score INT NOT NULL DEFAULT 0,
    dp_awarded NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_game_session_player ON paas_game_session(player_god_id, created_at DESC);

-- 24. MESSENGER ENHANCEMENTS (REPLIES, EDITS, SOFT-DELETE, READ RECEIPTS, REACTIONS)
ALTER TABLE private_message ADD COLUMN IF NOT EXISTS reply_to_pm_id UUID NULL REFERENCES private_message(pm_id) ON DELETE SET NULL;
ALTER TABLE private_message ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ NULL;
ALTER TABLE private_message ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ NULL;
ALTER TABLE private_message ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE private_message ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_private_message_pair ON private_message(sender_god_id, recipient_god_id, created_at DESC);

-- 25. LIVE STREAM HEARTBEAT & LIFECYCLE STATES
ALTER TABLE live_stream ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE live_stream DROP CONSTRAINT IF EXISTS live_stream_status_check;
ALTER TABLE live_stream ADD CONSTRAINT live_stream_status_check CHECK (status IN ('LIVE', 'CONNECTING', 'RECONNECTING', 'ENDED', 'FAILED'));

-- 26. WHISPER 1-TO-1 VIDEO & AUDIO CALL SESSIONS (METADATA ONLY — NO MEDIA STORED)
CREATE TABLE IF NOT EXISTS whisper_call (
    call_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caller_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    recipient_god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    call_type VARCHAR(16) NOT NULL DEFAULT 'VIDEO' CHECK (call_type IN ('VIDEO', 'AUDIO')),
    status VARCHAR(24) NOT NULL DEFAULT 'RINGING' CHECK (status IN ('RINGING', 'CONNECTING', 'ACTIVE', 'RECONNECTING', 'ENDED', 'MISSED', 'DECLINED', 'BUSY', 'FAILED')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    answered_at TIMESTAMPTZ NULL,
    ended_at TIMESTAMPTZ NULL,
    duration_sec INT NOT NULL DEFAULT 0,
    end_reason VARCHAR(40) NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_whisper_call_caller ON whisper_call(caller_god_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_whisper_call_recipient ON whisper_call(recipient_god_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_whisper_call_status ON whisper_call(status, started_at DESC);

-- 27. REVOCABLE USER SESSIONS (FOR WEB HTTPONLY COOKIES & ANDROID KEYSTORE RESTORE)
CREATE TABLE IF NOT EXISTS user_session (
    session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    platform VARCHAR(16) NOT NULL DEFAULT 'WEB' CHECK (platform IN ('WEB', 'ANDROID', 'API')),
    device_label VARCHAR(120) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_user_session_god ON user_session(god_id, revoked_at);

-- 28. WORLDS FACEBOOK-GROUPS ENHANCEMENTS (CATEGORIES, ENTRY QUESTIONS, PINNED POSTS, BANS)
ALTER TABLE world ADD COLUMN IF NOT EXISTS category VARCHAR(48) NOT NULL DEFAULT 'GENERAL';
ALTER TABLE world ADD COLUMN IF NOT EXISTS entry_questions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS is_announcement BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS media_url TEXT NOT NULL DEFAULT '';
ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS media_type VARCHAR(16) NOT NULL DEFAULT '';
ALTER TABLE tale ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS world_ban (
    ban_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    world_id UUID NOT NULL REFERENCES world(world_id) ON DELETE CASCADE,
    god_id UUID NOT NULL REFERENCES god(god_id) ON DELETE CASCADE,
    banned_by_god_id UUID NULL REFERENCES god(god_id) ON DELETE SET NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (world_id, god_id)
);


