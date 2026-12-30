package com.godstales.app.model

import com.google.gson.annotations.SerializedName

data class GodAccount(
    @SerializedName("god_id") val id: String = "",
    val godname: String = "",
    @SerializedName("domain_name") val domainName: String = "",
    @SerializedName("primary_concept") val primaryConcept: String = "",
    @SerializedName("primary_concept_name") val primaryConceptName: String = "",
    val bio: String = "",
    @SerializedName("avatar_url") val avatarUrl: String = "",
    @SerializedName("cover_url") val coverUrl: String = "",
    @SerializedName("aura_theme") val auraTheme: String = "CELESTIAL_GOLD",
    @SerializedName("dp_balance") val dpBalance: Double = 0.0,
    @SerializedName("earned_dp") val earnedDp: Double = 0.0,
    @SerializedName("angel_count") val angelCount: Int = 0,
    @SerializedName("neighbor_count") val neighborCount: Int = 0,
    @SerializedName("domain_rename_count") val domainRenameCount: Int = 0,
    @SerializedName("is_admin") val isAdmin: Boolean = false,
    val status: String = "ACTIVE",
    @SerializedName("allow_pm_from") val allowPmFrom: String = "EVERYONE",
    @SerializedName("profile_visibility") val profileVisibility: String = "PUBLIC",
    @SerializedName("concept_visibility") val conceptVisibility: String = "PUBLIC",
    @SerializedName("world_visibility") val worldVisibility: String = "PUBLIC",
    @SerializedName("follower_visibility") val followerVisibility: String = "PUBLIC",
    @SerializedName("video_visibility") val videoVisibility: String = "PUBLIC",
    @SerializedName("liked_visibility") val likedVisibility: String = "PRIVATE",
    @SerializedName("echo_visibility") val echoVisibility: String = "PUBLIC",
    @SerializedName("following_visibility") val followingVisibility: String = "PUBLIC",
    @SerializedName("comment_visibility") val commentVisibility: String = "PUBLIC",
    @SerializedName("activity_visibility") val activityVisibility: String = "PRIVATE",
    @SerializedName("recommendation_reason") val recommendationReason: String = "",
    @SerializedName("is_online") val isOnline: Boolean = false,
    @SerializedName("last_seen_at") val lastSeenAt: String? = null
) {
    val resolvedConcept: String get() = primaryConceptName.ifBlank { primaryConcept }
}

data class ConceptItem(
    @SerializedName("concept_id") val id: String = "",
    val name: String = "",
    val category: String = "",
    val description: String = "",
    @SerializedName("concept_type") val conceptType: String = "BASE",
    @SerializedName("association_role") val associationRole: String = "",
    @SerializedName("is_admin_only") val isAdminOnly: Boolean = false,
    @SerializedName("god_holders") val godHolders: Int = 0
)

data class ConceptRelationItem(
    @SerializedName("relation_id") val relationId: String = "",
    @SerializedName("source_name") val sourceName: String = "",
    @SerializedName("secondary_input_name") val secondaryInputName: String? = null,
    @SerializedName("target_name") val targetName: String = "",
    @SerializedName("relation_type") val relationType: String = ""
)

data class DomainRenameHistoryItem(
    @SerializedName("history_id") val historyId: String = "",
    @SerializedName("old_domain_name") val oldDomainName: String = "",
    @SerializedName("new_domain_name") val newDomainName: String = "",
    @SerializedName("dp_cost") val dpCost: Double = 0.0,
    @SerializedName("changed_at") val changedAt: String = ""
)

data class WorldInvitationItem(
    @SerializedName("invitation_id") val invitationId: String = "",
    @SerializedName("world_id") val worldId: String = "",
    @SerializedName("world_name") val worldName: String = "",
    @SerializedName("inviter_godname") val inviterGodname: String = "",
    val status: String = "PENDING"
)

data class BlockedGodItem(
    @SerializedName("god_id") val godId: String = "",
    val godname: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class DpPackageItem(
    @SerializedName("package_id") val packageId: String = "",
    val title: String = "",
    val description: String = "",
    @SerializedName("dp_amount") val dpAmount: Double = 0.0,
    @SerializedName("php_amount") val phpAmount: Double = 0.0
)

data class DpPackagesResponse(
    val packages: List<DpPackageItem> = emptyList(),
    @SerializedName("payment_provider") val paymentProvider: String = "PAYMONGO",
    @SerializedName("payment_mode") val paymentMode: String = "TEST",
    @SerializedName("provider_configured") val providerConfigured: Boolean = false,
    @SerializedName("live_key_blocked") val liveKeyBlocked: Boolean = false,
    @SerializedName("webhook_configured") val webhookConfigured: Boolean = false
)

data class DpOrderItem(
    @SerializedName("order_id") val orderId: String = "",
    @SerializedName("god_id") val godId: String = "",
    val godname: String? = null,
    @SerializedName("dp_amount") val dpAmount: Double = 0.0,
    @SerializedName("php_amount") val phpAmount: Double = 0.0,
    @SerializedName("payment_provider") val paymentProvider: String = "PAYMONGO",
    @SerializedName("provider_tx_id") val providerTxId: String? = null,
    val status: String = "PENDING",
    @SerializedName("created_at") val createdAt: String = ""
)

data class DpOrdersResponse(
    val orders: List<DpOrderItem> = emptyList()
)

data class WorldItem(
    @SerializedName("world_id") val id: String = "",
    @SerializedName("creator_god_id") val creatorGodId: String = "",
    @SerializedName("creator_godname") val creatorGodname: String = "",
    val name: String = "",
    val tagline: String = "",
    @SerializedName("main_scenario") val mainScenario: String = "",
    @SerializedName("primary_concept_name") val primaryConcept: String = "",
    val status: String = "ACTIVE",
    val visibility: String = "PUBLIC",
    val category: String = "GENERAL",
    @SerializedName("template_type") val templateType: String = "CUSTOM",
    @SerializedName("cover_url") val coverImageUrl: String = "",
    @SerializedName("member_count") val memberCount: Int = 0,
    @SerializedName("recommendation_reason") val recommendationReason: String = "",
    val roles: List<String> = emptyList(),
    val members: List<AvatarMember> = emptyList(),
    val pendingRequests: List<EntryRequest> = emptyList(),
    val tales: List<TaleItem> = emptyList(),
    val convo: List<ConvoItem> = emptyList()
)

data class RevealedGodRef(
    @SerializedName("god_id") val godId: String = "",
    val godname: String = ""
)

data class AvatarMember(
    @SerializedName("avatar_id") val avatarId: String = "",
    @SerializedName("avatar_name") val avatarName: String = "",
    @SerializedName("role_name") val roleName: String = "Villager",
    @SerializedName("assigned_concept_name") val conceptName: String = "",
    @SerializedName("revealed_god") val revealedGod: RevealedGodRef? = null,
    @SerializedName("is_identity_revealed") val isIdentityRevealed: Boolean = false,
    @SerializedName("is_mine") val isMine: Boolean = false,
    @SerializedName("character_bio") val bio: String = ""
)

data class MyAvatarSummary(
    @SerializedName("avatar_id") val avatarId: String = "",
    @SerializedName("world_id") val worldId: String = "",
    @SerializedName("world_name") val worldName: String = "",
    @SerializedName("avatar_name") val avatarName: String = "",
    @SerializedName("role_name") val roleName: String? = null,
    @SerializedName("is_identity_revealed") val isIdentityRevealed: Boolean = false
)

data class EntryRequest(
    @SerializedName("request_id") val requestId: String = "",
    @SerializedName("avatar_name") val avatarName: String = "",
    @SerializedName("concept_name") val conceptName: String = "",
    @SerializedName("application_message") val message: String = "",
    @SerializedName("character_bio") val bio: String = ""
)

data class TaleChapterItem(
    @SerializedName("chapter_id") val chapterId: String = "",
    @SerializedName("chapter_number") val chapterNumber: Int = 1,
    val title: String = "",
    val content: String = "",
    @SerializedName("version_number") val version: Int = 1,
    @SerializedName("updated_at") val updatedAt: String = ""
)

data class TaleItem(
    @SerializedName("tale_id") val taleId: String = "",
    @SerializedName("world_id") val worldId: String = "",
    val title: String = "",
    val summary: String = "",
    @SerializedName("author_display_name") val authorLabel: String = "",
    @SerializedName("canon_status") val canonStatus: String = "CONTRIBUTION",
    @SerializedName("likes_count") val likesCount: Int = 0,
    @SerializedName("comments_count") val commentsCount: Int = 0,
    @SerializedName("is_pinned") val isPinned: Boolean = false,
    @SerializedName("is_mine") val isMine: Boolean = false,
    val chapters: List<TaleChapterItem> = emptyList(),
    val chapterTitle: String = "",
    val content: String = ""
)

data class WorldMediaItem(
    @SerializedName("media_id") val mediaId: String = "",
    @SerializedName("world_id") val worldId: String = "",
    val title: String = "",
    val description: String = "",
    val category: String = "ILLUSTRATION",
    @SerializedName("media_type") val mediaType: String = "IMAGE",
    @SerializedName("file_url") val fileUrl: String = "",
    @SerializedName("uploader_label") val uploaderLabel: String = "",
    @SerializedName("likes_count") val likesCount: Int = 0,
    @SerializedName("comments_count") val commentsCount: Int = 0,
    @SerializedName("allow_download") val allowDownload: Boolean = true,
    @SerializedName("created_at") val createdAt: String = ""
)

data class ConvoChannelItem(
    @SerializedName("channel_id") val channelId: String = "",
    val name: String = ""
)

data class ConvoItem(
    @SerializedName("message_id") val id: String = "",
    @SerializedName("channel_id") val channelId: String = "",
    @SerializedName("sender_display_name") val senderName: String = "",
    @SerializedName("sender_role_badge") val roleBadge: String = "",
    @SerializedName("is_idea_proposal") val isIdea: Boolean = false,
    @SerializedName("idea_status") val ideaStatus: String? = null,
    val body: String = ""
)

data class DpTransactionItem(
    @SerializedName("tx_id") val id: String = "",
    @SerializedName("tx_type") val type: String = "",
    val note: String = "",
    @SerializedName("sender_debit") val senderDebit: Double = 0.0,
    @SerializedName("recipient_credit") val recipientCredit: Double = 0.0,
    @SerializedName("newly_issued_amount") val newlyIssued: Double = 0.0
)

data class NotificationItem(
    @SerializedName("notification_id") val id: String = "",
    val category: String = "",
    val title: String = "",
    val body: String = "",
    @SerializedName("target_tab") val targetTab: String = "",
    @SerializedName("target_id") val targetId: String? = null,
    @SerializedName("is_read") val isRead: Boolean = false,
    @SerializedName("created_at") val createdAt: String = ""
)

data class EchoPreviewItem(
    @SerializedName("target_type") val targetType: String = "",
    @SerializedName("target_id") val targetId: String = "",
    @SerializedName("world_id") val worldId: String? = null,
    @SerializedName("world_name") val worldName: String? = null,
    val title: String = "",
    val excerpt: String = "",
    @SerializedName("author_label") val authorLabel: String = "",
    @SerializedName("media_type") val mediaType: String = "TEXT",
    @SerializedName("media_url") val mediaUrl: String = ""
)

data class HeavenlyPostItem(
    @SerializedName("post_id") val postId: String = "",
    @SerializedName("author_god_id") val authorGodId: String = "",
    @SerializedName("author_godname") val authorGodname: String = "",
    @SerializedName("author_avatar_url") val authorAvatarUrl: String = "",
    @SerializedName("concept_id") val conceptId: String? = null,
    @SerializedName("primary_concept_name") val primaryConceptName: String? = null,
    val title: String = "",
    val body: String = "",
    @SerializedName("post_type") val postType: String = "TEXT",
    @SerializedName("media_url") val mediaUrl: String = "",
    val visibility: String = "PUBLIC",
    @SerializedName("likes_count") val likesCount: Int = 0,
    @SerializedName("comments_count") val commentsCount: Int = 0,
    @SerializedName("my_reaction") val myReaction: String? = null,
    @SerializedName("reaction_counts") val reactionCounts: Map<String, Int> = emptyMap(),
    @SerializedName("echo_preview") val echoPreview: EchoPreviewItem? = null,
    @SerializedName("recommendation_reason") val recommendationReason: String = "",
    @SerializedName("created_at") val createdAt: String = "",
    @SerializedName("carousel_urls") val carouselUrls: List<String> = emptyList()
)

data class FypTaleItem(
    @SerializedName("tale_id") val taleId: String = "",
    @SerializedName("world_id") val worldId: String = "",
    @SerializedName("world_name") val worldName: String = "",
    val title: String = "",
    val summary: String = "",
    @SerializedName("chapter_title") val chapterTitle: String? = null,
    val excerpt: String? = null,
    @SerializedName("canon_status") val canonStatus: String = "CONTRIBUTION",
    @SerializedName("primary_concept_name") val primaryConceptName: String? = null,
    @SerializedName("author_display_name") val authorDisplayName: String = "",
    @SerializedName("revealed_author_god_id") val revealedAuthorGodId: String? = null,
    @SerializedName("likes_count") val likesCount: Int = 0,
    @SerializedName("comments_count") val commentsCount: Int = 0,
    @SerializedName("is_liked") val isLiked: Boolean = false,
    @SerializedName("recommendation_reason") val recommendationReason: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class RecentMediaItem(
    @SerializedName("media_id") val mediaId: String = "",
    @SerializedName("world_id") val worldId: String = "",
    @SerializedName("world_name") val worldName: String = "",
    val title: String = "",
    val description: String = "",
    @SerializedName("media_type") val mediaType: String = "IMAGE",
    @SerializedName("file_url") val fileUrl: String = "",
    @SerializedName("primary_concept_name") val primaryConceptName: String? = null,
    @SerializedName("uploader_label") val uploaderLabel: String = "",
    @SerializedName("revealed_uploader_god_id") val revealedUploaderGodId: String? = null,
    @SerializedName("likes_count") val likesCount: Int = 0,
    @SerializedName("comments_count") val commentsCount: Int = 0,
    @SerializedName("is_liked") val isLiked: Boolean = false,
    @SerializedName("recommendation_reason") val recommendationReason: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class TrendingTagItem(
    val tag: String = "",
    val count: Int = 0
)

data class PostCommentItem(
    @SerializedName("comment_id") val commentId: String = "",
    @SerializedName("author_label") val authorLabel: String = "",
    val body: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class PrivateMessageItem(
    @SerializedName("pm_id") val pmId: String = "",
    @SerializedName("sender_god_id") val senderGodId: String = "",
    @SerializedName("recipient_god_id") val recipientGodId: String = "",
    @SerializedName("sender_godname") val senderGodname: String = "",
    @SerializedName("recipient_godname") val recipientGodname: String = "",
    @SerializedName("sender_avatar_url") val senderAvatarUrl: String = "",
    @SerializedName("recipient_avatar_url") val recipientAvatarUrl: String = "",
    val body: String = "",
    @SerializedName("is_read") val isRead: Boolean = false,
    @SerializedName("edited_at") val editedAt: String? = null,
    @SerializedName("is_deleted") val isDeleted: Boolean = false,
    @SerializedName("reply_to_pm_id") val replyToPmId: String? = null,
    @SerializedName("reply_to_body") val replyToBody: String? = null,
    @SerializedName("reply_to_sender_godname") val replyToSenderGodname: String? = null,
    val reactions: Map<String, String> = emptyMap(),
    @SerializedName("attachment_url") val attachmentUrl: String = "",
    @SerializedName("attachment_name") val attachmentName: String = "",
    @SerializedName("attachment_mime") val attachmentMime: String = "",
    @SerializedName("attachment_type") val attachmentType: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class LeaderboardEntry(
    @SerializedName("god_id") val godId: String = "",
    val godname: String = "",
    @SerializedName("domain_name") val domainName: String = "",
    @SerializedName("primary_concept") val primaryConcept: String? = null,
    @SerializedName("angel_count") val angelCount: Int = 0,
    @SerializedName("earned_dp") val earnedDp: Double = 0.0,
    @SerializedName("neighbor_count") val neighborCount: Int = 0,
    @SerializedName("world_count") val worldCount: Int = 0
)

data class PaasGameItem(
    @SerializedName("game_id") val gameId: String = "",
    @SerializedName("creator_god_id") val creatorGodId: String = "",
    @SerializedName("creator_godname") val creatorGodname: String = "",
    val title: String = "",
    val description: String = "",
    @SerializedName("concept_name") val conceptName: String? = null,
    @SerializedName("runtime_type") val runtimeType: String = "SANDBOX_HTML",
    @SerializedName("app_url") val appUrl: String = "",
    @SerializedName("html_bundle") val htmlBundle: String = "",
    @SerializedName("dp_reward_per_win") val dpRewardPerWin: Double = 5.0,
    @SerializedName("daily_win_cap") val dailyWinCap: Int = 5,
    val status: String = "PENDING_APPROVAL",
    @SerializedName("play_count") val playCount: Int = 0,
    @SerializedName("win_count") val winCount: Int = 0,
    @SerializedName("my_rewarded_wins_today") val myRewardedWinsToday: Int = 0,
    val category: String = "CASUAL",
    val orientation: String = "RESPONSIVE",
    @SerializedName("controls_hint") val controlsHint: String = "",
    val version: String = "1.0.0"
)

data class GameHighScoreItem(
    @SerializedName("game_id") val gameId: String = "",
    @SerializedName("player_godname") val playerGodname: String = "",
    @SerializedName("top_score") val topScore: Int = 0,
    val wins: Int = 0
)

data class BookmarkItem(
    @SerializedName("bookmark_id") val bookmarkId: String = "",
    @SerializedName("target_type") val targetType: String = "",
    @SerializedName("target_id") val targetId: String = "",
    val title: String = "",
    val subtitle: String = "",
    @SerializedName("media_type") val mediaType: String = "",
    @SerializedName("media_url") val mediaUrl: String = "",
    val body: String = "",
    @SerializedName("author_god_id") val authorGodId: String? = null,
    @SerializedName("author_godname") val authorGodname: String = "",
    @SerializedName("author_avatar_url") val authorAvatarUrl: String = "",
    @SerializedName("world_id") val worldId: String? = null,
    @SerializedName("world_name") val worldName: String = "",
    @SerializedName("likes_count") val likesCount: Int = 0,
    @SerializedName("comments_count") val commentsCount: Int = 0,
    @SerializedName("is_liked") val isLiked: Boolean = false,
    @SerializedName("is_unavailable") val isUnavailable: Boolean = false,
    @SerializedName("unavailable_reason") val unavailableReason: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class CheckinStatus(
    @SerializedName("streak_count") val streakCount: Int = 0,
    @SerializedName("claimed_today") val claimedToday: Boolean = false
)

data class CheckinClaimResponse(
    val message: String = "",
    @SerializedName("streak_count") val streakCount: Int = 0,
    @SerializedName("dp_awarded") val dpAwarded: Double = 0.0,
    @SerializedName("already_claimed") val alreadyClaimed: Boolean = false
)

data class MediaUploadResponse(
    @SerializedName("file_url") val fileUrl: String = "",
    val filename: String = "",
    @SerializedName("media_type") val mediaType: String = "IMAGE",
    @SerializedName("file_size_bytes") val fileSizeBytes: Long = 0
)

data class NeighborItem(
    @SerializedName("neighbor_id") val neighborId: String = "",
    @SerializedName("god_id") val godId: String = "",
    @SerializedName("requester_god_id") val requesterGodId: String = "",
    @SerializedName("addressee_god_id") val addresseeGodId: String = "",
    val godname: String = "",
    @SerializedName("domain_name") val domainName: String = "",
    @SerializedName("primary_concept") val primaryConcept: String? = null,
    val status: String = "PENDING"
)

data class AngelItem(
    @SerializedName("follow_id") val followId: String = "",
    @SerializedName("god_id") val godId: String = "",
    val godname: String = "",
    @SerializedName("primary_concept") val primaryConcept: String? = null,
    @SerializedName("contributed_concept") val contributedConcept: String? = null
)

data class DelegatedTaskItem(
    @SerializedName("task_id") val taskId: String = "",
    @SerializedName("assigner_god_id") val assignerGodId: String = "",
    @SerializedName("angel_god_id") val angelGodId: String = "",
    @SerializedName("assigner_godname") val assignerGodname: String = "",
    @SerializedName("angel_godname") val angelGodname: String = "",
    val title: String = "",
    val description: String = "",
    @SerializedName("dp_reward") val dpReward: Double = 0.0,
    val status: String = "ASSIGNED",
    @SerializedName("submission_note") val submissionNote: String? = null
)

data class GodProfileRelationship(
    @SerializedName("is_self") val isSelf: Boolean = false,
    @SerializedName("is_neighbor") val isNeighbor: Boolean = false,
    @SerializedName("is_following") val isFollowing: Boolean = false,
    @SerializedName("is_blocked") val isBlocked: Boolean = false
)

data class ActiveLiveStreamInfo(
    @SerializedName("stream_id") val streamId: String = "",
    val title: String = "",
    val status: String = "LIVE",
    @SerializedName("viewer_count") val viewerCount: Int = 0,
    @SerializedName("likes_count") val likesCount: Int = 0,
    @SerializedName("started_at") val startedAt: String = "",
    @SerializedName("host_god_id") val hostGodId: String = "",
    @SerializedName("host_godname") val hostGodname: String = ""
)

data class GodProfileResponse(
    val god: GodAccount,
    @SerializedName("active_live_stream") val activeLiveStream: ActiveLiveStreamInfo? = null,
    val concepts: List<ConceptItem> = emptyList(),
    @SerializedName("angel_contributed_concepts") val angelContributedConcepts: List<Map<String, Any>> = emptyList(),
    val worlds: List<WorldItem> = emptyList(),
    @SerializedName("heavenly_posts") val heavenlyPosts: List<HeavenlyPostItem> = emptyList(),
    val videos: List<HeavenlyPostItem> = emptyList(),
    val echoes: List<HeavenlyPostItem> = emptyList(),
    @SerializedName("liked_posts") val likedPosts: List<HeavenlyPostItem> = emptyList(),
    @SerializedName("public_comments") val publicComments: List<PostCommentItem> = emptyList(),
    val games: List<PaasGameItem> = emptyList(),
    val privacy: Map<String, String> = emptyMap(),
    val relationship: GodProfileRelationship = GodProfileRelationship()
)

data class AdminMetrics(
    @SerializedName("total_gods") val totalGods: Int = 0,
    @SerializedName("total_worlds") val totalWorlds: Int = 0,
    @SerializedName("total_avatars") val totalAvatars: Int = 0,
    @SerializedName("total_issued_dp") val totalIssuedDp: Double = 0.0,
    @SerializedName("active_lives") val activeLives: Int = 0,
    @SerializedName("open_reports") val openReports: Int = 0
)

data class AdminReportItem(
    @SerializedName("report_id") val reportId: String = "",
    @SerializedName("target_type") val targetType: String = "",
    val reason: String = "",
    val status: String = "OPEN",
    @SerializedName("reporter_godname") val reporterGodname: String = ""
)

data class AdminAuditItem(
    @SerializedName("audit_id") val auditId: String = "",
    @SerializedName("action_type") val actionType: String = "",
    @SerializedName("target_type") val targetType: String = "",
    @SerializedName("target_id") val targetId: String = "",
    @SerializedName("actor_godname") val actorGodname: String? = null,
    @SerializedName("created_at") val createdAt: String = ""
)

data class AdminOverviewResponse(
    @SerializedName("pending_concepts") val pendingConcepts: List<ConceptItem> = emptyList(),
    val reports: List<AdminReportItem> = emptyList(),
    val gods: List<GodAccount> = emptyList(),
    @SerializedName("audit_logs") val auditLogs: List<AdminAuditItem> = emptyList(),
    val games: List<PaasGameItem> = emptyList(),
    @SerializedName("dp_orders") val dpOrders: List<DpOrderItem> = emptyList(),
    @SerializedName("live_streams") val liveStreams: List<Map<String, Any>> = emptyList(),
    val policies: Map<String, Any> = emptyMap(),
    @SerializedName("system_status") val systemStatus: Map<String, Any> = emptyMap(),
    val metrics: AdminMetrics = AdminMetrics()
)

data class AdminStorageResponse(
    val storage: AdminStorageInfo = AdminStorageInfo(),
    val verification: AdminBackupVerification? = null,
    val message: String = ""
)

data class AdminStorageInfo(
    @SerializedName("active_relative_path") val activeRelativePath: String = "",
    @SerializedName("backup_relative_path") val backupRelativePath: String = "",
    @SerializedName("last_backup_relative_path") val lastBackupRelativePath: String = "",
    @SerializedName("last_backup_at") val lastBackupAt: String? = null,
    @SerializedName("root_ready") val rootReady: Boolean = false
)

data class AdminBackupVerification(
    @SerializedName("file_count") val fileCount: Int = 0,
    @SerializedName("total_bytes") val totalBytes: Long = 0L,
    @SerializedName("skipped_symlinks") val skippedSymlinks: Int = 0,
    @SerializedName("created_at") val createdAt: String? = null
)

data class AuthResponse(
    val message: String? = null,
    val token: String = "",
    val god: GodAccount
)

data class ConceptsResponse(
    val concepts: List<ConceptItem> = emptyList(),
    val relations: List<ConceptRelationItem> = emptyList()
)

data class DashboardResponse(
    val god: GodAccount,
    val concepts: List<ConceptItem> = emptyList(),
    @SerializedName("angel_contributed_concepts") val angelContributedConcepts: List<Map<String, Any>> = emptyList(),
    val stats: Map<String, Int> = emptyMap(),
    @SerializedName("my_worlds") val myWorlds: List<WorldItem> = emptyList(),
    @SerializedName("my_avatars") val myAvatars: List<MyAvatarSummary> = emptyList(),
    @SerializedName("delegated_tasks") val delegatedTasks: List<DelegatedTaskItem> = emptyList(),
    @SerializedName("domain_history") val domainHistory: List<DomainRenameHistoryItem> = emptyList(),
    @SerializedName("pending_invitations") val pendingInvitations: List<WorldInvitationItem> = emptyList(),
    val policies: Map<String, Map<String, Any>> = emptyMap()
)

data class WorldsListResponse(
    val worlds: List<WorldItem> = emptyList()
)

data class WorldRuleItem(
    @SerializedName("rule_id") val ruleId: String = "",
    val title: String = "",
    @SerializedName("body") val description: String = ""
)

data class WorldRoleDefItem(
    @SerializedName("role_id") val roleId: String = "",
    val name: String = "",
    @SerializedName("rank_order") val rankOrder: Int = 1,
    @SerializedName("is_moderator") val isModerator: Boolean = false,
    @SerializedName("can_publish_canon") val canPublishCanon: Boolean = false,
    @SerializedName("can_review_entry") val canReviewEntry: Boolean = false,
    @SerializedName("can_promote_roles") val canPromoteRoles: Boolean = false,
    @SerializedName("can_edit_rules") val canEditRules: Boolean = false
)

data class MyEntryRequestInfo(
    @SerializedName("request_id") val requestId: String = "",
    @SerializedName("avatar_name") val avatarName: String = "",
    val status: String = "PENDING"
)

data class WorldDetailResponse(
    val world: WorldItem,
    val rules: List<WorldRuleItem> = emptyList(),
    val roles: List<WorldRoleDefItem> = emptyList(),
    val members: List<AvatarMember> = emptyList(),
    @SerializedName("pending_requests") val pendingRequests: List<EntryRequest> = emptyList(),
    @SerializedName("my_permissions") val myPermissions: Map<String, Boolean> = emptyMap(),
    @SerializedName("my_entry_request") val myEntryRequest: MyEntryRequestInfo? = null,
    @SerializedName("is_creator") val isCreator: Boolean = false
)

data class TalesResponse(val tales: List<TaleItem> = emptyList())
data class MediaListResponse(val media: List<WorldMediaItem> = emptyList())
data class ConvoResponse(val channels: List<ConvoChannelItem> = emptyList(), val messages: List<ConvoItem> = emptyList())

data class FypResponse(
    @SerializedName("recommended_gods") val recommendedGods: List<GodAccount> = emptyList(),
    @SerializedName("recommended_worlds") val recommendedWorlds: List<WorldItem> = emptyList(),
    @SerializedName("recent_tales") val recentTales: List<FypTaleItem> = emptyList(),
    @SerializedName("recent_media") val recentMedia: List<RecentMediaItem> = emptyList(),
    @SerializedName("heavenly_posts") val heavenlyPosts: List<HeavenlyPostItem> = emptyList(),
    @SerializedName("trending_tags") val trendingTags: List<TrendingTagItem> = emptyList()
)

data class CommentsResponse(val comments: List<PostCommentItem> = emptyList())
data class MessagesResponse(val messages: List<PrivateMessageItem> = emptyList())
data class LeaderboardResponse(val leaderboard: List<LeaderboardEntry> = emptyList())
data class GamesListResponse(val games: List<PaasGameItem> = emptyList(), @SerializedName("high_scores") val highScores: List<GameHighScoreItem> = emptyList())
data class GameWinResponse(val message: String = "", @SerializedName("dp_awarded") val dpAwarded: Double = 0.0)
data class BookmarksResponse(val bookmarks: List<BookmarkItem> = emptyList())
data class SearchResponse(
    val gods: List<GodAccount> = emptyList(),
    val worlds: List<WorldItem> = emptyList(),
    val concepts: List<ConceptItem> = emptyList(),
    val tales: List<FypTaleItem> = emptyList(),
    @SerializedName("heavenly_posts") val heavenlyPosts: List<HeavenlyPostItem> = emptyList()
)
data class SocialOverviewResponse(
    val neighbors: List<NeighborItem> = emptyList(),
    val angels: List<AngelItem> = emptyList(),
    val following: List<AngelItem> = emptyList(),
    val blocked: List<BlockedGodItem> = emptyList()
)
data class LedgerResponse(
    val transactions: List<DpTransactionItem> = emptyList(),
    @SerializedName("gift_policy") val giftPolicy: Map<String, Any> = emptyMap()
)
data class NotificationsResponse(
    val notifications: List<NotificationItem> = emptyList()
)

data class ActivityItem(
    @SerializedName("activity_id") val activityId: String = "",
    @SerializedName("actor_god_id") val actorGodId: String = "",
    val category: String = "",
    @SerializedName("action_type") val actionType: String = "",
    @SerializedName("target_type") val targetType: String = "",
    @SerializedName("target_id") val targetId: String = "",
    @SerializedName("target_owner_god_id") val targetOwnerGodId: String? = null,
    val title: String = "",
    val summary: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class ActivityResponse(
    val items: List<ActivityItem> = emptyList(),
    val page: Int = 1,
    val limit: Int = 30,
    val total: Int = 0,
    @SerializedName("has_more") val hasMore: Boolean = false
)

data class LiveInteractionItem(
    @SerializedName("interaction_id") val interactionId: String = "",
    @SerializedName("stream_id") val streamId: String = "",
    @SerializedName("host_god_id") val hostGodId: String = "",
    @SerializedName("actor_god_id") val actorGodId: String = "",
    @SerializedName("actor_godname") val actorGodname: String? = null,
    @SerializedName("host_godname") val hostGodname: String? = null,
    @SerializedName("stream_title") val streamTitle: String? = null,
    @SerializedName("interaction_type") val interactionType: String = "",
    @SerializedName("gift_type") val giftType: String? = null,
    @SerializedName("dp_spent") val dpSpent: Double = 0.0,
    val body: String = "",
    @SerializedName("created_at") val createdAt: String = ""
)

data class LiveInteractionsResponse(
    val items: List<LiveInteractionItem> = emptyList(),
    val summary: Map<String, Any> = emptyMap(),
    val page: Int = 1,
    val limit: Int = 30,
    val total: Int = 0,
    @SerializedName("has_more") val hasMore: Boolean = false
)

data class GameSessionItem(
    @SerializedName("session_id") val sessionId: String = "",
    @SerializedName("game_id") val gameId: String = "",
    val nonce: String = "",
    val status: String = "ACTIVE"
)

data class GameSessionResponse(
    val session: GameSessionItem? = null
)

data class GameHistoryItem(
    @SerializedName("play_id") val playId: String = "",
    @SerializedName("game_id") val gameId: String = "",
    @SerializedName("game_title") val gameTitle: String = "",
    val outcome: String = "WON",
    val score: Int = 0,
    @SerializedName("dp_awarded") val dpAwarded: Double = 0.0,
    @SerializedName("created_at") val createdAt: String = ""
)

data class GameHistoryResponse(
    val history: List<GameHistoryItem> = emptyList()
)

data class GameLeaderboardEntry(
    @SerializedName("game_id") val gameId: String = "",
    @SerializedName("game_title") val gameTitle: String = "",
    @SerializedName("player_god_id") val playerGodId: String = "",
    @SerializedName("player_godname") val playerGodname: String = "",
    @SerializedName("top_score") val topScore: Int = 0,
    val wins: Int = 0,
    @SerializedName("total_dp_earned") val totalDpEarned: Double = 0.0
)

data class GameLeaderboardsResponse(
    val period: String = "all",
    val leaderboard: List<GameLeaderboardEntry> = emptyList()
)

data class ContentStorySummary(
    @SerializedName("story_id") val storyId: String = "",
    @SerializedName("media_type") val mediaType: String = "IMAGE",
    val caption: String = "",
    @SerializedName("view_count") val viewCount: Int = 0,
    @SerializedName("created_at") val createdAt: String = ""
)

data class ContentActivityResponse(
    val posts: List<HeavenlyPostItem> = emptyList(),
    val videos: List<HeavenlyPostItem> = emptyList(),
    val echoes: List<HeavenlyPostItem> = emptyList(),
    val stories: List<ContentStorySummary> = emptyList(),
    val games: List<PaasGameItem> = emptyList(),
    val comments: List<PostCommentItem> = emptyList()
)

data class SinglePostResponse(
    val post: HeavenlyPostItem? = null,
    val comments: List<PostCommentItem> = emptyList()
)
