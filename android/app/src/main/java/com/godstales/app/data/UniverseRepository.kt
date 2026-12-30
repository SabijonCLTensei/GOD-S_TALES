package com.godstales.app.data

import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import com.godstales.app.model.*
import com.godstales.app.network.ApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody

class UniverseRepository {
    init {
        if (!ApiClient.authToken.isNullOrBlank()) {
            CoroutineScope(Dispatchers.IO).launch {
                runCatching { refreshAllLive() }
            }
        }
        CoroutineScope(Dispatchers.IO).launch {
            while (true) {
                delay(30_000)
                if (ApiClient.authToken.isNullOrBlank() || !isLiveMode.value) continue
                runCatching {
                    val res = ApiClient.service.getActiveLiveStreams()
                    @Suppress("UNCHECKED_CAST")
                    val list = res["streams"] as? List<Map<String, Any>> ?: emptyList()
                    syncActiveLiveStreams(list)
                }
            }
        }
    }

    private fun syncActiveLiveStreams(list: List<Map<String, Any>>) {
        activeLiveStreams.clear()
        activeLiveStreams.addAll(list)
        liveGodMap.clear()
        list.forEach { s ->
            val hostId = s["host_god_id"]?.toString().orEmpty()
            if (hostId.isNotBlank()) liveGodMap[hostId] = s
        }
    }

    val isLiveMode = mutableStateOf(true)
    val isLoading = mutableStateOf(false)
    val errorMessage = mutableStateOf<String?>(null)

    // Advanced UI & UX Preferences (100+ fine-grained settings)
    val enableRandomYouTubeMusicPosts = mutableStateOf(true)
    val fontScale = mutableStateOf(ApiClient.getUiFloat("font_scale", 1.0f)) // 0.75f to 2.0f
    val uiDensity = mutableStateOf(1.0f) // 0.6f to 1.5f
    val animationsEnabled = mutableStateOf(true)
    val glowIntensity = mutableStateOf(1.0f)
    val glassOpacity = mutableStateOf(0.85f)
    val soundEffectsEnabled = mutableStateOf(true)
    val hapticFeedbackEnabled = mutableStateOf(true)
    val particleEffectsEnabled = mutableStateOf(true)
    val highContrastMode = mutableStateOf(ApiClient.getUiBool("high_contrast", false))
    val immersiveMode = mutableStateOf(false)
    val developerDiagnostics = mutableStateOf(false)
    val appMode = mutableStateOf(ApiClient.getUiPref("app_mode", "CLASSIC")) // CLASSIC | GRAM | PANTHEON
    val instagramMode = mutableStateOf(appMode.value == "GRAM")
    val isRestoringSession = mutableStateOf(false)

    fun setAppMode(mode: String) {
        val valid = if (mode in listOf("CLASSIC", "GRAM", "PANTHEON")) mode else "CLASSIC"
        appMode.value = valid
        instagramMode.value = (valid == "GRAM")
        ApiClient.saveUiPref("app_mode", valid)
    }

    fun setFontScale(scale: Float) {
        fontScale.value = scale
        ApiClient.saveUiFloat("font_scale", scale)
    }

    fun setHighContrast(enabled: Boolean) {
        highContrastMode.value = enabled
        ApiClient.saveUiBool("high_contrast", enabled)
    }
    val activeLiveStreams = mutableStateListOf<Map<String, Any>>()
    val liveGodMap = androidx.compose.runtime.mutableStateMapOf<String, Map<String, Any>>()
    val storyTrays = mutableStateListOf<Map<String, Any>>()

    val currentGod = mutableStateOf<GodAccount?>(null)
    val ownedConcepts = mutableStateListOf<String>()
    val allConcepts = mutableStateListOf<ConceptItem>()
    val angelLinkedConcepts = mutableStateListOf<String>()
    val followingGodIds = mutableStateListOf<String>()
    val myWorlds = mutableStateListOf<WorldItem>()
    val myAvatars = mutableStateListOf<MyAvatarSummary>()
    val delegatedTasks = mutableStateListOf<DelegatedTaskItem>()
    val domainHistory = mutableStateListOf<DomainRenameHistoryItem>()
    val pendingInvitations = mutableStateListOf<WorldInvitationItem>()
    val dashboardPolicies = mutableStateOf<Map<String, Map<String, Any>>>(emptyMap())
    val dpPackages = mutableStateListOf<DpPackageItem>()
    val dpProviderConfigured = mutableStateOf(false)
    val dpLiveKeyBlocked = mutableStateOf(false)
    val dpOrders = mutableStateListOf<DpOrderItem>()
    val giftPolicy = mutableStateOf<Map<String, Any>>(emptyMap())

    val fypGods = mutableStateListOf<GodAccount>()
    val fypWorlds = mutableStateListOf<WorldItem>()
    val fypTales = mutableStateListOf<FypTaleItem>()
    val fypMedia = mutableStateListOf<RecentMediaItem>()
    val heavenlyPosts = mutableStateListOf<HeavenlyPostItem>()
    val feedItems = mutableStateListOf<com.godstales.app.ui.screens.UnifiedFeedItem>()
    val trendingTags = mutableStateListOf<TrendingTagItem>()
    val leaderboard = mutableStateListOf<LeaderboardEntry>()
    val messages = mutableStateListOf<PrivateMessageItem>()

    val ledger = mutableStateListOf<DpTransactionItem>()
    val notifications = mutableStateListOf<NotificationItem>()
    val bookmarks = mutableStateListOf<BookmarkItem>()
    val checkinStatus = mutableStateOf(CheckinStatus())

    val worlds = mutableStateListOf<WorldItem>()
    val activeWorldDetail = mutableStateOf<WorldDetailResponse?>(null)
    val activeTales = mutableStateListOf<TaleItem>()
    val activeWorldMedia = mutableStateListOf<WorldMediaItem>()
    val activeConvo = mutableStateListOf<ConvoItem>()
    val activeConvoChannels = mutableStateListOf<ConvoChannelItem>()

    val games = mutableStateListOf<PaasGameItem>()
    val gameHighScores = mutableStateListOf<GameHighScoreItem>()
    val socialOverview = mutableStateOf(SocialOverviewResponse())
    val adminOverview = mutableStateOf<AdminOverviewResponse?>(null)

    private val sandboxGods = mutableStateListOf(
        GodAccount(id = "g-chronos", godname = "Chronos Prime", domainName = "Hourglass Citadel", primaryConcept = "Time", bio = "Weaver of timelines.", dpBalance = 5400.0, angelCount = 512, neighborCount = 24),
        GodAccount(id = "g-ignis", godname = "Ignis Sol", domainName = "Cinder Spire", primaryConcept = "Fire", bio = "Forger of stars.", dpBalance = 850.0, angelCount = 68, neighborCount = 14),
        GodAccount(id = "g-nerissa", godname = "Nerissa Tide", domainName = "Abyssal Mirror", primaryConcept = "Water", bio = "Keeper of tidal memory.", dpBalance = 620.0, angelCount = 41, neighborCount = 19)
    )

    suspend fun loginLive(godname: String, weakness: String): Boolean {
        isLoading.value = true
        errorMessage.value = null
        return try {
            val res = ApiClient.service.login(
                mapOf("godname" to godname.trim(), "weakness" to weakness, "platform" to "ANDROID")
            )
            ApiClient.saveAuthToken(res.token)
            isLiveMode.value = true
            refreshAllLive()
            currentGod.value?.let { g ->
                SecureAuthStore.saveAccountSession(g.id, g.godname, g.domainName, g.avatarUrl, res.token)
            }
            true
        } catch (e: Exception) {
            errorMessage.value = e.message ?: "Login failed"
            false
        } finally {
            isLoading.value = false
        }
    }

    suspend fun restoreSavedAccount(godId: String): Boolean {
        val token = SecureAuthStore.getTokenForAccount(godId) ?: return false
        isRestoringSession.value = true
        errorMessage.value = null
        return try {
            ApiClient.saveAuthToken(token)
            isLiveMode.value = true
            refreshAllLive()
            true
        } catch (e: Exception) {
            SecureAuthStore.clearTokenForAccount(godId)
            ApiClient.saveAuthToken(null)
            currentGod.value = null
            errorMessage.value = "Saved session expired or revoked — enter your Weakness to sign in."
            false
        } finally {
            isRestoringSession.value = false
        }
    }

    suspend fun registerLive(
        email: String,
        godname: String,
        weakness: String,
        domainName: String,
        conceptName: String,
        ageConfirmed: Boolean = false,
        privacyConsent: Boolean = false,
        termsConsent: Boolean = false,
        conceptId: String = ""
    ): Boolean {
        isLoading.value = true
        errorMessage.value = null
        return try {
            val payload = mutableMapOf<String, Any>(
                "email" to email.trim(),
                "godname" to godname.trim(),
                "weakness" to weakness,
                "domain_name" to domainName.trim(),
                "platform" to "ANDROID",
                "age_confirmed" to ageConfirmed,
                "privacy_consent" to privacyConsent,
                "terms_consent" to termsConsent
            )
            if (conceptId.isNotBlank()) {
                payload["concept_id"] = conceptId
            } else {
                payload["concept_name"] = conceptName.trim()
            }
            val res = ApiClient.service.register(payload)
            ApiClient.saveAuthToken(res.token)
            isLiveMode.value = true
            refreshAllLive()
            currentGod.value?.let { g ->
                SecureAuthStore.saveAccountSession(g.id, g.godname, g.domainName, g.avatarUrl, res.token)
            }
            true
        } catch (e: Exception) {
            errorMessage.value = e.message ?: "Registration failed"
            false
        } finally {
            isLoading.value = false
        }
    }

    suspend fun refreshAllLive() {
        val dash = ApiClient.service.getDashboard()
        val primary = dash.concepts.firstOrNull()?.name ?: ""
        currentGod.value = dash.god.copy(
            primaryConcept = primary,
            angelCount = dash.stats["angel_count"] ?: 0,
            neighborCount = dash.stats["neighbor_count"] ?: 0
        )

        ownedConcepts.clear()
        ownedConcepts.addAll(dash.concepts.map { it.name })
        myWorlds.clear()
        myWorlds.addAll(dash.myWorlds)
        myAvatars.clear()
        myAvatars.addAll(dash.myAvatars)
        delegatedTasks.clear()
        delegatedTasks.addAll(dash.delegatedTasks)
        domainHistory.clear()
        domainHistory.addAll(dash.domainHistory)
        pendingInvitations.clear()
        pendingInvitations.addAll(dash.pendingInvitations)
        dashboardPolicies.value = dash.policies

        angelLinkedConcepts.clear()
        angelLinkedConcepts.addAll(
            dash.angelContributedConcepts.map {
                "${it["concept_name"]} (via Angel ${it["angel_godname"]})"
            }
        )

        runCatching { ApiClient.service.getConcepts() }.onSuccess {
            allConcepts.clear()
            allConcepts.addAll(it.concepts.filter { c -> !c.isAdminOnly })
        }

        refreshFypLive()

        runCatching { ApiClient.service.getLedger() }.onSuccess {
            ledger.clear()
            ledger.addAll(it.transactions)
            giftPolicy.value = it.giftPolicy
        }
        runCatching { ApiClient.service.getDpPackages() }.onSuccess {
            dpPackages.clear()
            dpPackages.addAll(it.packages)
            dpProviderConfigured.value = it.providerConfigured
            dpLiveKeyBlocked.value = it.liveKeyBlocked
        }
        runCatching { ApiClient.service.getDpOrders() }.onSuccess {
            dpOrders.clear()
            dpOrders.addAll(it.orders)
        }

        runCatching { ApiClient.service.getNotifications() }.onSuccess {
            notifications.clear()
            notifications.addAll(it.notifications)
        }

        runCatching { ApiClient.service.getBookmarks() }.onSuccess {
            bookmarks.clear()
            bookmarks.addAll(it.bookmarks)
        }

        runCatching { ApiClient.service.getCheckinStatus() }.onSuccess {
            checkinStatus.value = it
        }

        runCatching { ApiClient.service.listGames() }.onSuccess {
            games.clear()
            games.addAll(it.games)
            gameHighScores.clear()
            gameHighScores.addAll(it.highScores)
        }

        runCatching { ApiClient.service.getSocialOverview() }.onSuccess {
            socialOverview.value = it
            followingGodIds.clear()
            followingGodIds.addAll(it.following.map { f -> f.godId })
        }

        val wList = ApiClient.service.listWorlds()
        worlds.clear()
        worlds.addAll(wList.worlds)

        val currentWorldId = activeWorldDetail.value?.world?.id
        val targetWorldId = if (currentWorldId != null && wList.worlds.any { it.id == currentWorldId }) {
            currentWorldId
        } else {
            wList.worlds.firstOrNull()?.id
        }
        targetWorldId?.let { loadWorldLive(it) }
    }

    suspend fun refreshFeedLive() {
        runCatching {
            val res = ApiClient.service.getFeed()
            @Suppress("UNCHECKED_CAST")
            val list = res["feed"] as? List<Map<String, Any>> ?: emptyList()
            val parsed = list.map { item ->
                com.godstales.app.ui.screens.UnifiedFeedItem(
                    key = item["key"]?.toString() ?: "${item["feed_type"]}-${item["post_id"] ?: item["tale_id"] ?: item["media_id"]}",
                    feedType = item["feed_type"]?.toString() ?: "HEAVENLY_POST",
                    targetId = (item["post_id"] ?: item["tale_id"] ?: item["media_id"] ?: "").toString(),
                    title = item["title"]?.toString() ?: "",
                    body = (item["body"] ?: item["summary"] ?: item["description"] ?: "").toString(),
                    authorLabel = (item["author_godname"] ?: item["author_display_name"] ?: item["uploader_label"] ?: "God").toString(),
                    authorAvatarUrl = item["author_avatar_url"]?.toString() ?: "",
                    revealedGodId = item["author_god_id"]?.toString() ?: item["revealed_author_god_id"]?.toString() ?: item["revealed_uploader_god_id"]?.toString(),
                    conceptName = item["primary_concept_name"]?.toString(),
                    worldId = item["world_id"]?.toString(),
                    worldName = item["world_name"]?.toString(),
                    mediaType = (item["post_type"] ?: item["media_type"] ?: "TEXT").toString(),
                    mediaUrl = (item["media_url"] ?: item["file_url"] ?: "").toString(),
                    likesCount = (item["likes_count"] as? Number)?.toInt() ?: 0,
                    commentsCount = (item["comments_count"] as? Number)?.toInt() ?: 0,
                    myReaction = item["my_reaction"]?.toString(),
                    recommendationReason = item["recommendation_reason"]?.toString() ?: "Personalized Timeline",
                    createdAt = item["created_at"]?.toString() ?: ""
                )
            }
            feedItems.clear()
            feedItems.addAll(parsed)
        }
    }

    suspend fun refreshDiscoverLive() {
        runCatching {
            val res = ApiClient.service.getDiscover()
            // Discover items populate fypGods, fypWorlds, trendingTags, leaderboard
        }
    }

    suspend fun refreshFypLive(leaderboardSort: String = "angels") {
        val fyp = ApiClient.service.getFyp()
        fypGods.clear()
        fypGods.addAll(fyp.recommendedGods)
        fypWorlds.clear()
        fypWorlds.addAll(fyp.recommendedWorlds)
        fypTales.clear()
        fypTales.addAll(fyp.recentTales)
        fypMedia.clear()
        fypMedia.addAll(fyp.recentMedia)
        heavenlyPosts.clear()
        heavenlyPosts.addAll(fyp.heavenlyPosts)
        trendingTags.clear()
        trendingTags.addAll(fyp.trendingTags)

        refreshFeedLive()
        refreshDiscoverLive()

        runCatching { ApiClient.service.getLeaderboard(leaderboardSort) }.onSuccess {
            leaderboard.clear()
            leaderboard.addAll(it.leaderboard)
        }
        runCatching { ApiClient.service.getMessages() }.onSuccess {
            messages.clear()
            messages.addAll(it.messages)
        }
        runCatching { ApiClient.service.getActiveLiveStreams() }.onSuccess { res ->
            @Suppress("UNCHECKED_CAST")
            val list = res["streams"] as? List<Map<String, Any>> ?: emptyList()
            syncActiveLiveStreams(list)
        }
        runCatching { ApiClient.service.getStories() }.onSuccess { res ->
            @Suppress("UNCHECKED_CAST")
            val list = res["trays"] as? List<Map<String, Any>> ?: emptyList()
            storyTrays.clear()
            storyTrays.addAll(list)
        }
    }

    suspend fun startLiveStream(title: String): Map<String, Any>? {
        if (!isLiveMode.value) return null
        return runCatching {
            val res = ApiClient.service.startLiveStream(mapOf("title" to title))
            @Suppress("UNCHECKED_CAST")
            res["stream"] as? Map<String, Any>
        }.getOrNull()
    }

    suspend fun endLiveStream(streamId: String) {
        if (!isLiveMode.value) return
        runCatching { ApiClient.service.endLiveStream(streamId) }
        runCatching { refreshFypLive() }
    }

    suspend fun createStory(mediaType: String, mediaUrl: String, caption: String): String {
        if (!isLiveMode.value) return "Story posted in Sandbox!"
        return try {
            val res = ApiClient.service.createStory(
                mapOf("media_type" to mediaType, "media_url" to mediaUrl, "caption" to caption)
            )
            refreshFypLive()
            res["message"]?.toString() ?: "Story posted for 24h!"
        } catch (e: Exception) {
            e.message ?: "Failed to post story"
        }
    }

    suspend fun loadWorldLive(worldId: String) {
        activeWorldDetail.value = ApiClient.service.getWorldDetail(worldId)
        activeTales.clear()
        activeTales.addAll(ApiClient.service.getTales(worldId).tales)
        activeWorldMedia.clear()
        activeWorldMedia.addAll(ApiClient.service.getWorldMedia(worldId).media)
        activeConvo.clear()
        activeConvoChannels.clear()
        val convoRes = ApiClient.service.getConvo(worldId)
        activeConvoChannels.addAll(convoRes.channels)
        activeConvo.addAll(convoRes.messages)
    }

    suspend fun refreshWorldsFiltered(q: String? = null, category: String? = null) {
        if (!isLiveMode.value) return
        val cat = category?.takeIf { it.isNotBlank() && it != "ALL" }
        runCatching { ApiClient.service.listWorlds(q?.takeIf { it.isNotBlank() }, cat) }.onSuccess { res ->
            worlds.clear()
            worlds.addAll(res.worlds)
        }
    }

    suspend fun uploadMediaBytes(bytes: ByteArray, filename: String, mimeType: String): MediaUploadResponse? {
        if (!isLiveMode.value) return null
        val mediaType = (mimeType.ifBlank { "application/octet-stream" }).toMediaTypeOrNull()
        val body = bytes.toRequestBody(mediaType)
        return ApiClient.service.uploadMedia(mimeType.ifBlank { "application/octet-stream" }, filename, body)
    }

    suspend fun createHeavenlyPost(
        title: String,
        body: String,
        postType: String,
        mediaUrl: String,
        visibility: String = "PUBLIC",
        echoTargetType: String? = null,
        echoTargetId: String? = null
    ): String {
        if (!isLiveMode.value) return "Posted in Sandbox!"
        return try {
            val payload = mutableMapOf<String, Any>(
                "title" to title,
                "body" to body,
                "post_type" to postType,
                "media_url" to mediaUrl,
                "visibility" to visibility
            )
            if (!echoTargetType.isNullOrBlank() && !echoTargetId.isNullOrBlank()) {
                payload["echo_target_type"] = echoTargetType
                payload["echo_target_id"] = echoTargetId
            }
            val res = ApiClient.service.createHeavenlyPost(payload)
            refreshAllLive()
            res["message"]?.toString() ?: "Posted to Heavenly Realm!"
        } catch (e: Exception) {
            e.message ?: "Failed to publish post"
        }
    }

    suspend fun updateHeavenlyPost(postId: String, title: String, body: String, visibility: String): String {
        if (!isLiveMode.value) return "Updated in Sandbox!"
        return try {
            ApiClient.service.updateHeavenlyPost(postId, mapOf("title" to title, "body" to body, "visibility" to visibility))
            refreshFypLive()
            "Post updated."
        } catch (e: Exception) {
            e.message ?: "Failed to update post"
        }
    }

    suspend fun deleteHeavenlyPost(postId: String): String {
        if (!isLiveMode.value) return "Deleted in Sandbox!"
        return try {
            ApiClient.service.deleteHeavenlyPost(postId)
            refreshFypLive()
            "Post deleted."
        } catch (e: Exception) {
            e.message ?: "Failed to delete post"
        }
    }

    suspend fun reactHeavenlyPost(postId: String, reactionType: String): String {
        if (!isLiveMode.value) return "Reacted in Sandbox!"
        return try {
            val res = ApiClient.service.reactHeavenlyPost(postId, mapOf("reaction_type" to reactionType))
            refreshAllLive()
            if (res["removed"] == true) "Reaction removed." else "Reacted ($reactionType)!"
        } catch (e: Exception) {
            e.message ?: "Failed to react"
        }
    }

    suspend fun likeTale(worldId: String, taleId: String): String {
        if (!isLiveMode.value) return "Liked in Sandbox!"
        return try {
            val res = ApiClient.service.likeTale(worldId, taleId)
            loadWorldLive(worldId)
            val already = res["already_liked"] == true
            val dp = (res["dp_rewarded"] as? Number)?.toDouble() ?: 0.0
            when {
                already -> "Already liked."
                dp > 0.0 -> "Liked Tale (+${dp} DP to creator)!"
                else -> "Liked Tale!"
            }
        } catch (e: Exception) {
            e.message ?: "Failed to like Tale"
        }
    }

    suspend fun likeMedia(worldId: String, mediaId: String): String {
        if (!isLiveMode.value) return "Liked in Sandbox!"
        return try {
            val res = ApiClient.service.likeMedia(worldId, mediaId)
            loadWorldLive(worldId)
            val already = res["already_liked"] == true
            val dp = (res["dp_rewarded"] as? Number)?.toDouble() ?: 0.0
            when {
                already -> "Already liked."
                dp > 0.0 -> "Liked Media (+${dp} DP to creator)!"
                else -> "Liked Media!"
            }
        } catch (e: Exception) {
            e.message ?: "Failed to like Media"
        }
    }

    suspend fun executeDivineBundle(
        feedType: String,
        targetId: String,
        worldId: String?,
        authorGodId: String?,
        authorLabel: String,
        giftSpendDp: Double = 10.0
    ): String {
        if (!isLiveMode.value) return "Sandbox: Divine Bundle applied to $authorLabel."
        val me = currentGod.value ?: return "Sign in required."
        val completed = mutableListOf<String>()
        val errors = mutableListOf<String>()

        // 1. Like / React
        try {
            when (feedType) {
                "HEAVENLY_POST" -> ApiClient.service.reactHeavenlyPost(targetId, mapOf("reaction_type" to "LIKE"))
                "TALE" -> ApiClient.service.likeTale(worldId ?: error("Missing worldId"), targetId)
                else -> ApiClient.service.likeMedia(worldId ?: error("Missing worldId"), targetId)
            }
            completed.add("Liked")
        } catch (e: Exception) {
            errors.add("Like failed: ${e.message}")
        }

        // 2. Self-author guard
        val isSelf = authorGodId != null && authorGodId == me.id
        if (isSelf) {
            runCatching { refreshAllLive() }
            return if (errors.isEmpty()) "Liked your own lore (self-gift & self-follow skipped)."
            else errors.joinToString("; ")
        }

        // 3. 10:100 DP Blessing Gift (with idempotency key)
        if (!authorGodId.isNullOrBlank()) {
            try {
                ApiClient.service.sendGift10x(
                    mapOf(
                        "recipient_god_id" to authorGodId,
                        "spend_amount" to giftSpendDp,
                        "idempotency_key" to "bundle-${me.id}-$targetId-${System.currentTimeMillis() / 5000}",
                        "note" to "Android Divine Bundle Blessing"
                    )
                )
                completed.add("10:100 DP sent")
            } catch (e: Exception) {
                errors.add("Gift failed: ${e.message}")
            }

            // 4. Follow as Angel (skip if already following)
            if (!followingGodIds.contains(authorGodId)) {
                try {
                    ApiClient.service.followAngel(mapOf("target_god_id" to authorGodId))
                    followingGodIds.add(authorGodId)
                    completed.add("Followed")
                } catch (e: Exception) {
                    val msg = e.message.orEmpty()
                    if (msg.contains("409") || msg.contains("already", ignoreCase = true)) {
                        followingGodIds.add(authorGodId)
                        completed.add("Already following")
                    } else {
                        errors.add("Follow failed: $msg")
                    }
                }
            } else {
                completed.add("Following")
            }
        }

        runCatching { refreshAllLive() }
        return if (errors.isEmpty()) {
            "Divine Bundle → @$authorLabel: ${completed.joinToString(" · ")}"
        } else {
            "Partial Bundle (${completed.joinToString(" · ").ifBlank { "none" }}) — ${errors.joinToString("; ")}"
        }
    }

    suspend fun toggleBookmark(targetType: String, targetId: String, title: String, subtitle: String): String {
        if (!isLiveMode.value) return "Saved in Sandbox!"
        return try {
            val res = ApiClient.service.toggleBookmark(
                mapOf("target_type" to targetType, "target_id" to targetId, "title" to title, "subtitle" to subtitle)
            )
            runCatching { ApiClient.service.getBookmarks() }.onSuccess {
                bookmarks.clear()
                bookmarks.addAll(it.bookmarks)
            }
            res["message"]?.toString() ?: "Updated Cosmic Vault!"
        } catch (e: Exception) {
            e.message ?: "Failed to bookmark"
        }
    }

    suspend fun claimDailyCheckin(): String {
        if (!isLiveMode.value) return "Sandbox: +5 DP Daily Blessing!"
        return try {
            val res = ApiClient.service.claimCheckin()
            checkinStatus.value = CheckinStatus(res.streakCount, true)
            refreshAllLive()
            res.message
        } catch (e: Exception) {
            e.message ?: "Check-in failed"
        }
    }

    suspend fun sendWhisper(
        recipientGodId: String,
        body: String,
        replyToPmId: String? = null,
        attachment: Map<String, Any>? = null
    ): String {
        if (!isLiveMode.value) return "Whispered in Sandbox!"
        return try {
            val payload = linkedMapOf<String, Any>(
                "recipient_god_id" to recipientGodId,
                "body" to body
            )
            if (!replyToPmId.isNullOrBlank()) payload["reply_to_pm_id"] = replyToPmId
            if (attachment != null) {
                attachment["attachment_url"]?.toString()?.takeIf { it.isNotBlank() }?.let { payload["attachment_url"] = it }
                attachment["attachment_name"]?.toString()?.takeIf { it.isNotBlank() }?.let { payload["attachment_name"] = it }
                attachment["attachment_mime"]?.toString()?.takeIf { it.isNotBlank() }?.let { payload["attachment_mime"] = it }
                attachment["attachment_type"]?.toString()?.takeIf { it.isNotBlank() }?.let { payload["attachment_type"] = it }
                attachment["attachment_size_bytes"]?.let { payload["attachment_size_bytes"] = it }
            }
            ApiClient.service.sendMessage(payload)
            refreshFypLive()
            "Whisper delivered!"
        } catch (e: Exception) {
            e.message ?: "Failed to send whisper"
        }
    }

    suspend fun refreshWhispers(query: String? = null) {
        if (!isLiveMode.value) return
        runCatching { ApiClient.service.getMessages(query?.takeIf { it.isNotBlank() }) }.onSuccess { res ->
            messages.clear()
            messages.addAll(res.messages)
        }
    }

    suspend fun markNotificationRead(notificationId: String? = null, all: Boolean = false) {
        if (!isLiveMode.value) return
        val body = if (all) mapOf<String, Any>("all" to true) else mapOf<String, Any>("notification_id" to (notificationId ?: ""))
        runCatching { ApiClient.service.markNotificationsRead(body) }
        runCatching { ApiClient.service.getNotifications() }.onSuccess {
            notifications.clear()
            notifications.addAll(it.notifications)
        }
    }

    suspend fun deployGame(
        title: String,
        description: String,
        conceptId: String?,
        runtimeType: String,
        appUrl: String,
        htmlBundle: String,
        dpReward: Double,
        dailyCap: Int,
        category: String = "CASUAL",
        orientation: String = "RESPONSIVE",
        controlsHint: String = "",
        version: String = "1.0.0"
    ): String {
        if (!isLiveMode.value) return "Deployed in Sandbox!"
        return try {
            val payload = mutableMapOf<String, Any>(
                "title" to title,
                "description" to description,
                "runtime_type" to runtimeType,
                "app_url" to appUrl,
                "html_bundle" to htmlBundle,
                "dp_reward_per_win" to dpReward,
                "daily_win_cap" to dailyCap,
                "category" to category,
                "orientation" to orientation,
                "controls_hint" to controlsHint,
                "version" to version
            )
            if (!conceptId.isNullOrBlank()) payload["concept_id"] = conceptId
            val res = ApiClient.service.deployGame(payload)
            refreshAllLive()
            res["message"]?.toString() ?: "Game submitted for GOD approval!"
        } catch (e: Exception) {
            e.message ?: "Failed to deploy game"
        }
    }

    suspend fun startGameSession(gameId: String): GameSessionItem? {
        if (!isLiveMode.value) return null
        return runCatching { ApiClient.service.startGameSession(gameId).session }.getOrNull()
    }

    suspend fun recordGameWin(gameId: String, score: Int = 100, session: GameSessionItem? = null): String {
        if (!isLiveMode.value) return "Sandbox Victory!"
        return try {
            val activeSess = if (session != null && session.sessionId.isNotBlank() && session.nonce.isNotBlank()) {
                session
            } else {
                startGameSession(gameId)
            }
            val payload = mutableMapOf<String, Any>("outcome" to "WON", "score" to score)
            if (activeSess != null && activeSess.sessionId.isNotBlank() && activeSess.nonce.isNotBlank()) {
                payload["session_id"] = activeSess.sessionId
                payload["nonce"] = activeSess.nonce
            }
            val res = ApiClient.service.recordGameWin(gameId, payload)
            refreshAllLive()
            res.message
        } catch (e: Exception) {
            e.message ?: "Failed to record game win"
        }
    }

    suspend fun createWorld(
        name: String,
        tagline: String,
        scenario: String,
        conceptId: String,
        templateType: String = "CUSTOM",
        category: String = "GENERAL",
        visibility: String = "PUBLIC"
    ): String {
        if (!isLiveMode.value) return "World created in Sandbox!"
        return try {
            val res = ApiClient.service.createWorld(
                mapOf(
                    "name" to name,
                    "tagline" to tagline,
                    "main_scenario" to scenario,
                    "primary_concept_id" to conceptId,
                    "template_type" to templateType,
                    "category" to category,
                    "visibility" to visibility
                )
            )
            refreshAllLive()
            res["message"]?.toString() ?: "World created!"
        } catch (e: Exception) {
            e.message ?: "Failed to create World"
        }
    }

    suspend fun updateWorldSettings(
        worldId: String,
        tagline: String,
        scenario: String,
        coverUrl: String,
        category: String,
        visibility: String
    ): String {
        return try {
            ApiClient.service.updateWorld(
                worldId,
                mapOf(
                    "tagline" to tagline,
                    "main_scenario" to scenario,
                    "cover_url" to coverUrl,
                    "category" to category,
                    "visibility" to visibility
                )
            )
            loadWorldLive(worldId)
            refreshWorldsFiltered()
            "World updated!"
        } catch (e: Exception) {
            e.message ?: "Failed to update World"
        }
    }

    suspend fun leaveWorldGroup(worldId: String): String {
        return try {
            val res = ApiClient.service.leaveWorld(worldId)
            refreshAllLive()
            res["message"]?.toString() ?: "Left World."
        } catch (e: Exception) {
            e.message ?: "Failed to leave World"
        }
    }

    suspend fun createConvoChannel(worldId: String, name: String): String {
        return try {
            ApiClient.service.createWorldChannel(worldId, mapOf("name" to name.trim()))
            loadWorldLive(worldId)
            "Channel #$name created!"
        } catch (e: Exception) {
            e.message ?: "Failed to create channel"
        }
    }

    suspend fun addWorldRule(worldId: String, title: String, desc: String): String {
        return try {
            ApiClient.service.addWorldRule(worldId, mapOf("title" to title, "body" to desc))
            loadWorldLive(worldId)
            "Rule added!"
        } catch (e: Exception) {
            e.message ?: "Failed to add rule"
        }
    }

    suspend fun deleteWorldRule(worldId: String, ruleId: String): String {
        return try {
            ApiClient.service.deleteWorldRule(worldId, ruleId)
            loadWorldLive(worldId)
            "Rule removed."
        } catch (e: Exception) {
            e.message ?: "Failed to delete rule"
        }
    }

    suspend fun createWorldRole(worldId: String, name: String, rank: Int, canReview: Boolean, canCanon: Boolean): String {
        return try {
            ApiClient.service.createWorldRole(
                worldId,
                mapOf(
                    "name" to name,
                    "rank_order" to rank,
                    "can_review_entry" to canReview,
                    "can_publish_canon" to canCanon,
                    "is_moderator" to (canReview || canCanon)
                )
            )
            loadWorldLive(worldId)
            "Role '$name' created!"
        } catch (e: Exception) {
            e.message ?: "Failed to create role"
        }
    }

    suspend fun promoteWorldMember(worldId: String, avatarId: String, roleId: String): String {
        return try {
            ApiClient.service.promoteMember(worldId, avatarId, mapOf("role_id" to roleId))
            loadWorldLive(worldId)
            "Member role updated!"
        } catch (e: Exception) {
            e.message ?: "Failed to update role"
        }
    }

    suspend fun publishWorldMedia(
        worldId: String,
        title: String,
        mediaType: String,
        fileUrl: String,
        desc: String,
        category: String? = null
    ): String {
        if (!isLiveMode.value) return "Media shared in Sandbox!"
        return try {
            val resolvedCat = category?.takeIf { it.isNotBlank() }
                ?: if (mediaType == "VIDEO") "CHARACTER_ART" else "ILLUSTRATION"
            val res = ApiClient.service.createWorldMedia(
                worldId,
                mapOf(
                    "title" to title,
                    "media_type" to mediaType,
                    "category" to resolvedCat,
                    "file_url" to fileUrl,
                    "description" to desc
                )
            )
            loadWorldLive(worldId)
            refreshFypLive()
            res["message"]?.toString() ?: "Media shared to World!"
        } catch (e: Exception) {
            e.message ?: "Failed to share media"
        }
    }

    suspend fun updateDomainProfile(
        bio: String,
        avatarUrl: String,
        coverUrl: String,
        auraTheme: String,
        profileVis: String,
        allowPm: String,
        videoVis: String = "PUBLIC",
        likedVis: String = "PRIVATE",
        echoVis: String = "PUBLIC",
        followingVis: String = "PUBLIC",
        commentVis: String = "PUBLIC",
        activityVis: String = "PRIVATE",
        conceptVis: String = "PUBLIC",
        worldVis: String = "PUBLIC",
        followerVis: String = "PUBLIC"
    ): String {
        if (!isLiveMode.value) return "Updated in Sandbox!"
        return try {
            ApiClient.service.updateProfile(
                mapOf(
                    "bio" to bio,
                    "avatar_url" to avatarUrl,
                    "cover_url" to coverUrl,
                    "aura_theme" to auraTheme,
                    "profile_visibility" to profileVis,
                    "concept_visibility" to conceptVis,
                    "world_visibility" to worldVis,
                    "follower_visibility" to followerVis,
                    "allow_pm_from" to allowPm,
                    "video_visibility" to videoVis,
                    "liked_visibility" to likedVis,
                    "echo_visibility" to echoVis,
                    "following_visibility" to followingVis,
                    "comment_visibility" to commentVis,
                    "activity_visibility" to activityVis
                )
            )
            refreshAllLive()
            "Domain profile & privacy settings saved!"
        } catch (e: Exception) {
            e.message ?: "Failed to save profile"
        }
    }

    suspend fun respondWorldInvitation(worldId: String, invitationId: String, decision: String, avatarName: String = ""): String {
        if (!isLiveMode.value) return "Updated in Sandbox!"
        return try {
            val body = mutableMapOf("decision" to decision)
            if (decision == "ACCEPTED" && avatarName.isNotBlank()) body["avatar_name"] = avatarName.trim()
            val res = ApiClient.service.respondWorldInvitation(worldId, invitationId, body)
            refreshAllLive()
            res["message"]?.toString() ?: if (decision == "ACCEPTED") "Invitation accepted!" else "Invitation declined."
        } catch (e: Exception) {
            e.message ?: "Failed to respond to invitation"
        }
    }

    suspend fun removeNeighbor(godId: String): String {
        if (!isLiveMode.value) return "Removed in Sandbox!"
        return try {
            val res = ApiClient.service.removeNeighbor(godId)
            refreshAllLive()
            res["message"]?.toString() ?: "Neighbor removed."
        } catch (e: Exception) {
            e.message ?: "Failed to remove neighbor"
        }
    }

    suspend fun blockGod(godId: String): String {
        if (!isLiveMode.value) return "Blocked in Sandbox!"
        return try {
            val res = ApiClient.service.blockGod(mapOf("target_god_id" to godId))
            refreshAllLive()
            res["message"]?.toString() ?: "God blocked."
        } catch (e: Exception) {
            e.message ?: "Failed to block God"
        }
    }

    suspend fun unblockGod(godId: String): String {
        if (!isLiveMode.value) return "Unblocked in Sandbox!"
        return try {
            val res = ApiClient.service.unblockGod(godId)
            refreshAllLive()
            res["message"]?.toString() ?: "God unblocked."
        } catch (e: Exception) {
            e.message ?: "Failed to unblock God"
        }
    }

    suspend fun renameDomain(newName: String): String {
        if (!isLiveMode.value) return "Renamed in Sandbox!"
        return try {
            val res = ApiClient.service.renameDomain(mapOf("new_domain_name" to newName))
            refreshAllLive()
            res["message"]?.toString() ?: "Domain renamed!"
        } catch (e: Exception) {
            e.message ?: "Failed to rename Domain"
        }
    }

    suspend fun followAsAngel(target: GodAccount): String {
        if (!isLiveMode.value) return followSandbox(target)
        return try {
            val res = ApiClient.service.followAngel(mapOf("target_god_id" to target.id))
            followingGodIds.add(target.id)
            refreshAllLive()
            res["message"]?.toString() ?: "Followed as Angel!"
        } catch (e: Exception) {
            e.message ?: "Failed to follow"
        }
    }

    suspend fun unfollowAsAngel(targetGodId: String): String {
        if (!isLiveMode.value) {
            followingGodIds.remove(targetGodId)
            return "Unfollowed in Sandbox."
        }
        return try {
            val res = ApiClient.service.unfollowAngel(mapOf("target_god_id" to targetGodId))
            followingGodIds.remove(targetGodId)
            refreshAllLive()
            res["message"]?.toString() ?: "Unfollowed Angel."
        } catch (e: Exception) {
            e.message ?: "Failed to unfollow"
        }
    }

    suspend fun requestNeighbor(godId: String): String {
        if (!isLiveMode.value) return "Sandbox: Neighbor request sent."
        return try {
            ApiClient.service.requestNeighbor(mapOf("target_god_id" to godId))
            refreshAllLive()
            "Neighbor request sent!"
        } catch (e: Exception) {
            e.message ?: "Failed to send neighbor request"
        }
    }

    suspend fun respondNeighbor(neighborId: String, action: String): String {
        if (!isLiveMode.value) return "Updated in Sandbox!"
        return try {
            ApiClient.service.respondNeighbor(neighborId, mapOf("action" to action))
            refreshAllLive()
            "Neighbor request ${action.lowercase()}."
        } catch (e: Exception) {
            e.message ?: "Failed"
        }
    }

    suspend fun delegateTask(angelGodId: String, title: String, desc: String, reward: Double): String {
        if (!isLiveMode.value) return "Delegated in Sandbox!"
        return try {
            ApiClient.service.delegateTask(
                mapOf("angel_god_id" to angelGodId, "title" to title, "description" to desc, "dp_reward" to reward)
            )
            refreshAllLive()
            "Delegated task assigned!"
        } catch (e: Exception) {
            e.message ?: "Failed to assign task"
        }
    }

    suspend fun completeTask(taskId: String, action: String, note: String = ""): String {
        if (!isLiveMode.value) return "Updated in Sandbox!"
        return try {
            ApiClient.service.completeTask(taskId, mapOf("action" to action, "submission_note" to note))
            refreshAllLive()
            "Task updated ($action)."
        } catch (e: Exception) {
            e.message ?: "Failed to update task"
        }
    }

    suspend fun loadAdminOverview() {
        if (!isLiveMode.value) return
        runCatching { ApiClient.service.getAdminOverview() }.onSuccess {
            adminOverview.value = it
        }
    }

    suspend fun adminAdjustDp(targetGodId: String, action: String, amount: Double, reason: String): String {
        return try {
            val res = ApiClient.service.adjustDp(
                mapOf("target_god_id" to targetGodId, "action" to action, "amount" to amount, "reason" to reason)
            )
            loadAdminOverview()
            refreshAllLive()
            res["message"]?.toString() ?: "DP adjusted."
        } catch (e: Exception) {
            e.message ?: "Failed to adjust DP"
        }
    }

    suspend fun adminReviewGame(gameId: String, status: String, reward: Double, cap: Int): String {
        return try {
            val res = ApiClient.service.reviewPaaSGame(
                gameId,
                mapOf(
                    "status" to status,
                    "review_note" to "Reviewed by GOD on Android",
                    "dp_reward_per_win" to reward,
                    "daily_win_cap" to cap
                )
            )
            loadAdminOverview()
            refreshAllLive()
            res["message"]?.toString() ?: "Game marked $status."
        } catch (e: Exception) {
            e.message ?: "Failed to review game"
        }
    }

    suspend fun sendGift10x(recipient: GodAccount, spend: Double, note: String = ""): String {
        if (!isLiveMode.value) return giftSandbox(recipient, spend)
        return try {
            val body = mutableMapOf<String, Any>(
                "recipient_god_id" to recipient.id,
                "spend_amount" to spend,
                "idempotency_key" to "gift-${currentGod.value?.id.orEmpty()}-${java.util.UUID.randomUUID()}"
            )
            if (note.isNotBlank()) body["note"] = note.trim()
            val res = ApiClient.service.sendGift10x(body)
            refreshAllLive()
            res["message"]?.toString() ?: "Gift sent!"
        } catch (e: Exception) {
            e.message ?: "Failed to send gift"
        }
    }

    suspend fun submitAvatarEntry(worldId: String, avatarName: String, bio: String, message: String): String {
        if (!isLiveMode.value) {
            val me = currentGod.value ?: return "Not logged in"
            val idx = worlds.indexOfFirst { it.id == worldId }
            if (idx != -1) {
                val w = worlds[idx]
                worlds[idx] = w.copy(pendingRequests = w.pendingRequests + EntryRequest("req-${System.currentTimeMillis()}", avatarName, me.primaryConcept, message, bio))
            }
            return "Sandbox entry request queued."
        }
        return try {
            val res = ApiClient.service.createAvatar(
                mapOf("world_id" to worldId, "avatar_name" to avatarName, "character_bio" to bio, "application_message" to message)
            )
            loadWorldLive(worldId)
            res["message"]?.toString() ?: "Entry request submitted."
        } catch (e: Exception) {
            e.message ?: "Failed to submit Avatar"
        }
    }

    suspend fun approveEntry(worldId: String, req: EntryRequest): String {
        if (!isLiveMode.value) return "Approved in sandbox."
        return try {
            ApiClient.service.reviewEntry(worldId, req.requestId, mapOf("decision" to "APPROVED"))
            loadWorldLive(worldId)
            "Approved ${req.avatarName}!"
        } catch (e: Exception) {
            e.message ?: "Failed to approve"
        }
    }

    suspend fun rejectEntry(worldId: String, req: EntryRequest): String {
        if (!isLiveMode.value) return "Rejected in sandbox."
        return try {
            ApiClient.service.reviewEntry(worldId, req.requestId, mapOf("decision" to "REJECTED"))
            loadWorldLive(worldId)
            "Rejected ${req.avatarName}."
        } catch (e: Exception) {
            e.message ?: "Failed to reject"
        }
    }

    suspend fun revealMyAvatar(worldId: String, avatarId: String): String {
        if (!isLiveMode.value) return "Revealed in sandbox."
        return try {
            val res = ApiClient.service.revealAvatar(avatarId)
            loadWorldLive(worldId)
            res["message"]?.toString() ?: "Identity revealed!"
        } catch (e: Exception) {
            e.message ?: "Failed to reveal identity"
        }
    }

    suspend fun publishTale(worldId: String, title: String, content: String, chapterTitle: String = "Chapter 1"): String {
        if (!isLiveMode.value) return "Published in sandbox."
        return try {
            val res = ApiClient.service.createTale(
                worldId,
                mapOf("title" to title, "content" to content, "chapter_title" to chapterTitle.ifBlank { "Chapter 1" })
            )
            loadWorldLive(worldId)
            refreshAllLive()
            res["message"]?.toString() ?: "Tale published!"
        } catch (e: Exception) {
            e.message ?: "Failed to publish Tale"
        }
    }

    suspend fun addTaleChapter(worldId: String, taleId: String, title: String, content: String): String {
        return try {
            ApiClient.service.addTaleChapter(worldId, taleId, mapOf("title" to title, "content" to content))
            loadWorldLive(worldId)
            "Chapter added!"
        } catch (e: Exception) {
            e.message ?: "Failed to add chapter"
        }
    }

    suspend fun editTaleChapter(worldId: String, taleId: String, chapterId: String, title: String, content: String): String {
        return try {
            ApiClient.service.editTaleChapter(worldId, taleId, chapterId, mapOf("title" to title, "content" to content))
            loadWorldLive(worldId)
            "Chapter updated!"
        } catch (e: Exception) {
            e.message ?: "Failed to edit chapter"
        }
    }

    suspend fun ratifyTaleCanon(worldId: String, taleId: String, status: String): String {
        return try {
            ApiClient.service.ratifyTaleCanon(worldId, taleId, mapOf("canon_status" to status))
            loadWorldLive(worldId)
            "Tale marked $status!"
        } catch (e: Exception) {
            e.message ?: "Failed to update canon status"
        }
    }

    suspend fun sendConvoMessage(worldId: String, body: String, isIdea: Boolean, channelId: String? = null): String {
        if (!isLiveMode.value) return "Sent in sandbox."
        return try {
            val payload = linkedMapOf<String, Any>("body" to body, "is_idea_proposal" to isIdea)
            if (!channelId.isNullOrBlank()) payload["channel_id"] = channelId
            ApiClient.service.sendConvo(worldId, payload)
            loadWorldLive(worldId)
            "Message delivered."
        } catch (e: Exception) {
            e.message ?: "Failed to send message"
        }
    }

    suspend fun reviewConvoIdea(worldId: String, messageId: String, action: String, taleTitle: String? = null): String {
        return try {
            val payload = linkedMapOf("idea_status" to action)
            if (!taleTitle.isNullOrBlank()) payload["tale_title"] = taleTitle
            val res = ApiClient.service.reviewConvoIdea(worldId, messageId, payload)
            loadWorldLive(worldId)
            res["message"]?.toString() ?: "Idea updated ($action)."
        } catch (e: Exception) {
            e.message ?: "Failed to review idea"
        }
    }

    suspend fun deleteAccount(confirmation: String): String {
        val godId = currentGod.value?.id
        return try {
            val res = ApiClient.service.deleteAccount(mapOf("confirmation" to confirmation))
            if (!godId.isNullOrBlank()) SecureAuthStore.removeAccount(godId)
            ApiClient.saveAuthToken(null)
            currentGod.value = null
            messages.clear()
            notifications.clear()
            ownedConcepts.clear()
            myWorlds.clear()
            myAvatars.clear()
            res["message"]?.toString() ?: "Account deleted."
        } catch (e: Exception) {
            e.message ?: "Account deletion failed."
        }
    }

    fun logout() {
        com.godstales.app.webrtc.WhisperCallManager.disconnectSignaling()
        val tokenSnapshot = ApiClient.authToken
        CoroutineScope(Dispatchers.IO).launch {
            if (!tokenSnapshot.isNullOrBlank()) {
                ApiClient.logoutServer(tokenSnapshot)
            }
        }
        ApiClient.saveAuthToken(null)
        currentGod.value = null
        ownedConcepts.clear()
        myWorlds.clear()
        myAvatars.clear()
        delegatedTasks.clear()
        messages.clear()
        notifications.clear()
        bookmarks.clear()
        ledger.clear()
        activeWorldDetail.value = null
        activeTales.clear()
        activeWorldMedia.clear()
        activeConvo.clear()
        adminOverview.value = null
    }

    fun enterOfflineSandbox(godname: String = "Chronos Prime") {
        isLiveMode.value = false
        ApiClient.authToken = null
        currentGod.value = sandboxGods.firstOrNull { it.godname.equals(godname.trim(), ignoreCase = true) } ?: sandboxGods.first()
        fypGods.clear()
        fypGods.addAll(sandboxGods.filter { it.id != currentGod.value?.id })
        angelLinkedConcepts.clear()
        angelLinkedConcepts.addAll(listOf("Water (via Angel Nerissa Tide)", "Fire (via Angel Ignis Sol)"))
        ledger.clear()
        ledger.add(DpTransactionItem("tx-1", "GENESIS_GRANT", "Sandbox initial DP", 0.0, 200.0, 200.0))
        worlds.clear()
        worlds.add(
            WorldItem(
                id = "w-winter",
                creatorGodId = "g-chronos",
                creatorGodname = "Chronos Prime",
                name = "The Kingdom of Eternal Winter",
                mainScenario = "Five frostbound thrones compete around a dying sun-forge.",
                primaryConcept = "Time"
            )
        )
        heavenlyPosts.clear()
        heavenlyPosts.add(
            HeavenlyPostItem(
                postId = "hp-sb-1",
                authorGodId = "g-ignis",
                authorGodname = "Ignis Sol",
                primaryConceptName = "Fire",
                title = "Ember Dawn #SolarFlare",
                body = "Welcome to the offline sandbox Heavenly Feed!",
                postType = "TEXT",
                likesCount = 12
            )
        )
        games.clear()
        games.add(
            PaasGameItem(
                gameId = "gm-sb-1",
                creatorGodname = "Chronos Prime",
                title = "Star-Core Tap (Sandbox)",
                description = "Tap 10 times to test the native WebView PaaS bridge!",
                conceptName = "Time",
                runtimeType = "SANDBOX_HTML",
                htmlBundle = "<html><body style='background:#070913;color:#f5c451;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;font-family:sans-serif'><h3>Star-Core Tap</h3><button onclick=\"window.parent.postMessage({type:'GODS_TALES_GAME_WIN',score:100},'*')\" style='padding:14px 26px;border-radius:99px;border:none;background:#f5c451;font-weight:bold'>Claim Victory</button></body></html>",
                status = "APPROVED"
            )
        )
    }

    private fun followSandbox(target: GodAccount): String {
        val me = currentGod.value ?: return "Not logged in"
        if (me.dpBalance < 50.0) return "Insufficient DP"
        currentGod.value = me.copy(dpBalance = me.dpBalance - 50.0)
        followingGodIds.add(target.id)
        return "Sandbox: Followed ${target.godname} (-50 DP)."
    }

    private fun giftSandbox(recipient: GodAccount, spend: Double): String {
        val me = currentGod.value ?: return "Not logged in"
        if (spend <= 0 || me.dpBalance < spend) return "Invalid DP balance"
        val credit = spend * 10.0
        currentGod.value = me.copy(dpBalance = me.dpBalance - spend)
        ledger.add(0, DpTransactionItem("tx-${System.currentTimeMillis()}", "GIFT_10X", "Sandbox 10:100 to ${recipient.godname}", spend, credit, credit - spend))
        return "Sandbox: Gifted $spend DP -> +$credit DP (${credit - spend} newly issued)."
    }
}
