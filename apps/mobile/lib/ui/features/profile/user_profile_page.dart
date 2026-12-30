import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/profile_social_models.dart';
import '../../core/avatar_art.dart';
import 'sparks_composer_sheet.dart';
import 'sparks_viewer_page.dart';

class UserProfilePage extends StatefulWidget {
  const UserProfilePage({
    super.key,
    required this.appState,
    required this.userId,
  });

  final AppState appState;
  final String userId;

  @override
  State<UserProfilePage> createState() => _UserProfilePageState();
}

class _UserProfilePageState extends State<UserProfilePage> {
  UserFullProfile? _data;
  bool _loading = true;
  bool _busyFollow = false;
  String? _error;
  int _bottomTab = 0; // 0 = Reviews, 1 = Followers

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _data == null;
      _error = null;
    });
    try {
      final res = await widget.appState.fetchUserProfile(widget.userId);
      if (mounted) {
        setState(() {
          _data = res;
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  Future<void> _toggleFollow() async {
    final profile = _data;
    if (profile == null || _busyFollow) return;
    setState(() => _busyFollow = true);
    try {
      if (profile.followStatus == 'NONE') {
        await widget.appState.sendFollowRequest(profile.profile.id);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Follow request sent to ${profile.profile.nickname}!')),
          );
        }
      } else {
        await widget.appState.unfollowOrCancel(profile.profile.id);
      }
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _busyFollow = false);
    }
  }

  Future<void> _respondIncoming(bool accept) async {
    final profile = _data;
    if (profile == null || _busyFollow) return;
    setState(() => _busyFollow = true);
    try {
      await widget.appState.respondFollowRequest(profile.profile.id, accept: accept);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              accept
                  ? 'Accepted ${profile.profile.nickname}! They can now view your private Sparks.'
                  : 'Declined follow request.',
            ),
          ),
        );
      }
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _busyFollow = false);
    }
  }

  Future<void> _removeFollower(ProfileFollowerEntry follower) async {
    try {
      await widget.appState.removeFollower(follower.id);
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _openSparksViewer([int initialIndex = 0]) async {
    final data = _data;
    if (data == null || !data.sparksUnlocked || data.sparks.isEmpty) return;
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => SparksViewerPage(
          appState: widget.appState,
          host: data.profile,
          sparks: data.sparks,
          initialIndex: initialIndex,
        ),
      ),
    );
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.appState.me;
    final data = _data;
    final isSelf = me?.id == widget.userId;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: Text(
          data?.profile.nickname ?? 'Profile',
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null || data == null
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(_error ?? 'Profile not found', textAlign: TextAlign.center),
                          const SizedBox(height: 12),
                          ElevatedButton(onPressed: _load, child: const Text('Retry')),
                        ],
                      ),
                    ),
                  )
                : RefreshIndicator(
                    onRefresh: _load,
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 36),
                      children: [
                        // Incoming Follow Request Banner (so a Girl viewing a Boy's profile can Accept/Decline directly)
                        if (data.incomingFollowStatus == 'PENDING')
                          Container(
                            margin: const EdgeInsets.only(bottom: 12),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: AppColors.softViolet,
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.3)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${data.profile.nickname} sent you a Follow Request',
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryPlum,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                const Text(
                                  'Accepting lets them view your private 24h Sparks.',
                                  style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                                ),
                                const SizedBox(height: 10),
                                Row(
                                  children: [
                                    Expanded(
                                      child: ElevatedButton(
                                        onPressed: _busyFollow ? null : () => _respondIncoming(true),
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: AppColors.onlineGreen,
                                          minimumSize: const Size(0, 40),
                                        ),
                                        child: const Text('Accept', style: TextStyle(fontWeight: FontWeight.w800)),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: OutlinedButton(
                                        onPressed: _busyFollow ? null : () => _respondIncoming(false),
                                        style: OutlinedButton.styleFrom(
                                          minimumSize: const Size(0, 40),
                                          foregroundColor: AppColors.danger,
                                        ),
                                        child: const Text('Decline', style: TextStyle(fontWeight: FontWeight.w800)),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),

                        // Main Identity Card
                        Container(
                          padding: const EdgeInsets.all(18),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(24),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Stack(
                                    children: [
                                      AvatarArt(
                                        avatarId: data.profile.avatarId,
                                        nickname: data.profile.nickname,
                                        size: 68,
                                      ),
                                      Positioned(
                                        right: 2,
                                        bottom: 2,
                                        child: Container(
                                          width: 15,
                                          height: 15,
                                          decoration: BoxDecoration(
                                            color: data.profile.isOnline
                                                ? (data.profile.isBusy ? AppColors.coral : AppColors.onlineGreen)
                                                : AppColors.textMuted,
                                            shape: BoxShape.circle,
                                            border: Border.all(color: Colors.white, width: 2.5),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(width: 14),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Flexible(
                                              child: Text(
                                                data.profile.nickname,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontSize: 20,
                                                  fontWeight: FontWeight.w800,
                                                  color: AppColors.primaryPlum,
                                                ),
                                              ),
                                            ),
                                            if (data.profile.isVerifiedHost) ...[
                                              const SizedBox(width: 5),
                                              const Icon(Icons.verified_rounded, size: 18, color: AppColors.mint),
                                            ],
                                          ],
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          '${data.profile.publicHandle} · ${data.profile.gender == 'FEMALE' ? 'Host' : 'Caller'}',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w600,
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                        const SizedBox(height: 6),
                                        Wrap(
                                          spacing: 6,
                                          runSpacing: 4,
                                          children: data.profile.languages.take(4).map((l) {
                                            return Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                              decoration: BoxDecoration(
                                                color: AppColors.softViolet,
                                                borderRadius: BorderRadius.circular(999),
                                              ),
                                              child: Text(
                                                l.toUpperCase(),
                                                style: const TextStyle(
                                                  fontSize: 10,
                                                  fontWeight: FontWeight.w800,
                                                  color: AppColors.accentVioletDark,
                                                ),
                                              ),
                                            );
                                          }).toList(),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              if (data.profile.bio.trim().isNotEmpty) ...[
                                const SizedBox(height: 12),
                                Text(
                                  data.profile.bio,
                                  style: const TextStyle(fontSize: 13, color: AppColors.textMuted, height: 1.4),
                                ),
                              ],
                              const SizedBox(height: 14),

                              // Action Row: Follow / Requested / Following + Direct Audio/Video Call
                              if (!isSelf)
                                Row(
                                  children: [
                                    Expanded(
                                      flex: 3,
                                      child: ElevatedButton.icon(
                                        onPressed: _busyFollow ? null : _toggleFollow,
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: data.followStatus == 'ACCEPTED'
                                              ? AppColors.mintBg
                                              : data.followStatus == 'PENDING'
                                                  ? AppColors.softViolet
                                                  : AppColors.accentViolet,
                                          foregroundColor: data.followStatus == 'ACCEPTED'
                                              ? AppColors.mintDark
                                              : data.followStatus == 'PENDING'
                                                  ? AppColors.accentVioletDark
                                                  : Colors.white,
                                          minimumSize: const Size(0, 44),
                                          elevation: 0,
                                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                        ),
                                        icon: Icon(
                                          data.followStatus == 'ACCEPTED'
                                              ? Icons.check_circle_rounded
                                              : data.followStatus == 'PENDING'
                                                  ? Icons.hourglass_top_rounded
                                                  : Icons.person_add_alt_1_rounded,
                                          size: 17,
                                        ),
                                        label: Text(
                                          data.followStatus == 'ACCEPTED'
                                              ? 'Following'
                                              : data.followStatus == 'PENDING'
                                                  ? 'Requested'
                                                  : 'Follow',
                                          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                                        ),
                                      ),
                                    ),
                                    if (data.profile.gender == 'FEMALE' && !data.profile.isBusy) ...[
                                      if (data.profile.acceptsAudio) ...[
                                        const SizedBox(width: 8),
                                        IconButton.filled(
                                          onPressed: () => widget.appState.startDirectCall(data.profile.id, 'AUDIO'),
                                          style: IconButton.styleFrom(
                                            backgroundColor: AppColors.primaryPlum,
                                            foregroundColor: Colors.white,
                                            minimumSize: const Size(44, 44),
                                          ),
                                          icon: const Icon(Icons.call_rounded, size: 19),
                                          tooltip: 'Audio Call',
                                        ),
                                      ],
                                      if (data.profile.acceptsVideo) ...[
                                        const SizedBox(width: 6),
                                        IconButton.filled(
                                          onPressed: () => widget.appState.startDirectCall(data.profile.id, 'VIDEO'),
                                          style: IconButton.styleFrom(
                                            backgroundColor: AppColors.coral,
                                            foregroundColor: Colors.white,
                                            minimumSize: const Size(44, 44),
                                          ),
                                          icon: const Icon(Icons.videocam_rounded, size: 19),
                                          tooltip: 'Video Call',
                                        ),
                                      ],
                                    ],
                                  ],
                                )
                              else if (me?.isFemale == true)
                                SizedBox(
                                  width: double.infinity,
                                  child: ElevatedButton.icon(
                                    onPressed: () async {
                                      final posted = await showSparksComposerSheet(context, widget.appState);
                                      if (posted == true) await _load();
                                    },
                                    icon: const Icon(Icons.auto_awesome_rounded, size: 18),
                                    label: const Text('+ Post Private Spark', style: TextStyle(fontWeight: FontWeight.w800)),
                                  ),
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),

                        // 4 Stats Tiles: Followers · Rating · Audio Seconds · Video Seconds
                        GridView.count(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          crossAxisCount: 2,
                          crossAxisSpacing: 10,
                          mainAxisSpacing: 10,
                          childAspectRatio: 2.3,
                          children: [
                            _ProfileStatTile(
                              icon: Icons.people_alt_rounded,
                              iconColor: AppColors.accentViolet,
                              label: 'Followers',
                              value: '${data.stats.followersCount}',
                            ),
                            _ProfileStatTile(
                              icon: Icons.star_rounded,
                              iconColor: const Color(0xFFD97706),
                              label: 'Rating',
                              value: data.stats.ratingAvg != null
                                  ? '${data.stats.ratingAvg!.toStringAsFixed(1)} (${data.stats.ratingCount})'
                                  : 'New',
                            ),
                            _ProfileStatTile(
                              icon: Icons.call_rounded,
                              iconColor: AppColors.mintDark,
                              label: 'Audio Talk Time',
                              value: formatDurationSecondsCompact(data.stats.audioSeconds),
                            ),
                            _ProfileStatTile(
                              icon: Icons.videocam_rounded,
                              iconColor: AppColors.coral,
                              label: 'Video Talk Time',
                              value: formatDurationSecondsCompact(data.stats.videoSeconds),
                            ),
                          ],
                        ),

                        // Private Sparks Section (ONLY on Girls' Profiles — Boys keep clean Profile only)
                        if (data.hasSparksSection) ...[
                          const SizedBox(height: 14),
                          Container(
                            padding: const EdgeInsets.all(16),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(22),
                              border: Border.all(color: AppColors.border),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Row(
                                      children: [
                                        const Icon(Icons.auto_awesome_rounded, size: 18, color: AppColors.accentViolet),
                                        const SizedBox(width: 6),
                                        Text(
                                          'Private Sparks (${data.sparksCount})',
                                          style: const TextStyle(
                                            fontSize: 15,
                                            fontWeight: FontWeight.w800,
                                            color: AppColors.primaryPlum,
                                          ),
                                        ),
                                      ],
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                                      decoration: BoxDecoration(
                                        color: data.sparksUnlocked ? AppColors.mintBg : AppColors.softViolet,
                                        borderRadius: BorderRadius.circular(999),
                                      ),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Icon(
                                            data.sparksUnlocked ? Icons.lock_open_rounded : Icons.lock_rounded,
                                            size: 12,
                                            color: data.sparksUnlocked ? AppColors.mintDark : AppColors.accentViolet,
                                          ),
                                          const SizedBox(width: 4),
                                          Text(
                                            data.sparksUnlocked ? 'Unlocked' : 'Private',
                                            style: TextStyle(
                                              fontSize: 10.5,
                                              fontWeight: FontWeight.w800,
                                              color: data.sparksUnlocked ? AppColors.mintDark : AppColors.accentViolet,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                if (!data.sparksUnlocked)
                                  Container(
                                    width: double.infinity,
                                    padding: const EdgeInsets.all(16),
                                    decoration: BoxDecoration(
                                      color: AppColors.background,
                                      borderRadius: BorderRadius.circular(18),
                                      border: Border.all(color: AppColors.border),
                                    ),
                                    child: Column(
                                      children: [
                                        Container(
                                          width: 44,
                                          height: 44,
                                          decoration: const BoxDecoration(
                                            color: AppColors.softViolet,
                                            shape: BoxShape.circle,
                                          ),
                                          child: const Icon(Icons.lock_rounded, color: AppColors.accentViolet, size: 22),
                                        ),
                                        const SizedBox(height: 8),
                                        Text(
                                          data.followStatus == 'PENDING'
                                              ? 'Follow Request Sent'
                                              : '${data.profile.nickname}\'s Sparks are Private',
                                          style: const TextStyle(
                                            fontSize: 13.5,
                                            fontWeight: FontWeight.w800,
                                            color: AppColors.primaryPlum,
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          data.followStatus == 'PENDING'
                                              ? 'Waiting for ${data.profile.nickname} to accept your request. Once accepted, her private Sparks unlock here.'
                                              : 'Tap Follow to send a request. Only accepted followers can unlock and view her Sparks.',
                                          textAlign: TextAlign.center,
                                          style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted, height: 1.4),
                                        ),
                                        const SizedBox(height: 12),
                                        ElevatedButton.icon(
                                          onPressed: _busyFollow ? null : _toggleFollow,
                                          style: ElevatedButton.styleFrom(
                                            backgroundColor: data.followStatus == 'PENDING'
                                                ? AppColors.softViolet
                                                : AppColors.accentViolet,
                                            foregroundColor: data.followStatus == 'PENDING'
                                                ? AppColors.accentVioletDark
                                                : Colors.white,
                                            minimumSize: const Size(150, 40),
                                          ),
                                          icon: Icon(
                                            data.followStatus == 'PENDING'
                                                ? Icons.hourglass_top_rounded
                                                : Icons.person_add_alt_1_rounded,
                                            size: 16,
                                          ),
                                          label: Text(
                                            data.followStatus == 'PENDING' ? 'Requested' : 'Follow to Unlock',
                                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                                          ),
                                        ),
                                      ],
                                    ),
                                  )
                                else if (data.sparks.isEmpty)
                                  Container(
                                    width: double.infinity,
                                    padding: const EdgeInsets.all(14),
                                    decoration: BoxDecoration(
                                      color: AppColors.background,
                                      borderRadius: BorderRadius.circular(14),
                                    ),
                                    child: Text(
                                      isSelf
                                          ? 'No active Sparks yet. Post a mood, voice note, or photo Spark for your accepted followers.'
                                          : '${data.profile.nickname} has no active Sparks right now.',
                                      style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                                    ),
                                  )
                                else
                                  SizedBox(
                                    height: 108,
                                    child: ListView.separated(
                                      scrollDirection: Axis.horizontal,
                                      itemCount: data.sparks.length,
                                      separatorBuilder: (_, _) => const SizedBox(width: 10),
                                      itemBuilder: (_, idx) {
                                        final s = data.sparks[idx];
                                        return InkWell(
                                          borderRadius: BorderRadius.circular(18),
                                          onTap: () => _openSparksViewer(idx),
                                          child: Container(
                                            width: 138,
                                            padding: const EdgeInsets.all(12),
                                            decoration: BoxDecoration(
                                              gradient: const LinearGradient(
                                                colors: [Color(0xFF281A52), AppColors.accentViolet],
                                                begin: Alignment.topLeft,
                                                end: Alignment.bottomRight,
                                              ),
                                              borderRadius: BorderRadius.circular(18),
                                            ),
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Row(
                                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                  children: [
                                                    Icon(
                                                      s.mediaType == 'AUDIO'
                                                          ? Icons.graphic_eq_rounded
                                                          : s.mediaType == 'IMAGE'
                                                              ? Icons.photo_rounded
                                                              : Icons.auto_awesome_rounded,
                                                      color: Colors.white,
                                                      size: 18,
                                                    ),
                                                    if (isSelf && s.viewCount != null)
                                                      Text(
                                                        '👁 ${s.viewCount}',
                                                        style: const TextStyle(
                                                          color: Colors.white70,
                                                          fontSize: 10.5,
                                                          fontWeight: FontWeight.w700,
                                                        ),
                                                      ),
                                                  ],
                                                ),
                                                const Spacer(),
                                                Text(
                                                  s.caption.isNotEmpty
                                                      ? s.caption
                                                      : (s.mediaType == 'AUDIO' ? 'Voice Spark' : 'Photo Spark'),
                                                  maxLines: 2,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: const TextStyle(
                                                    color: Colors.white,
                                                    fontSize: 12,
                                                    fontWeight: FontWeight.w700,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        );
                                      },
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                        const SizedBox(height: 14),

                        // Bottom Section Switcher: Reviews & Followers List
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(22),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: InkWell(
                                      borderRadius: BorderRadius.circular(12),
                                      onTap: () => setState(() => _bottomTab = 0),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(vertical: 10),
                                        alignment: Alignment.center,
                                        decoration: BoxDecoration(
                                          color: _bottomTab == 0 ? AppColors.primaryPlum : AppColors.background,
                                          borderRadius: BorderRadius.circular(12),
                                        ),
                                        child: Text(
                                          'Reviews (${data.reviews.length})',
                                          style: TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w800,
                                            color: _bottomTab == 0 ? Colors.white : AppColors.textMuted,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: InkWell(
                                      borderRadius: BorderRadius.circular(12),
                                      onTap: () => setState(() => _bottomTab = 1),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(vertical: 10),
                                        alignment: Alignment.center,
                                        decoration: BoxDecoration(
                                          color: _bottomTab == 1 ? AppColors.primaryPlum : AppColors.background,
                                          borderRadius: BorderRadius.circular(12),
                                        ),
                                        child: Text(
                                          'Followers (${data.followers.length})',
                                          style: TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w800,
                                            color: _bottomTab == 1 ? Colors.white : AppColors.textMuted,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),

                              if (_bottomTab == 0) ...[
                                if (data.reviews.isEmpty)
                                  const Padding(
                                    padding: EdgeInsets.symmetric(vertical: 12),
                                    child: Text(
                                      'No call reviews yet.',
                                      style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                                    ),
                                  )
                                else
                                  for (final rev in data.reviews)
                                    InkWell(
                                      onTap: () {
                                        Navigator.of(context).push<void>(
                                          MaterialPageRoute<void>(
                                            builder: (_) => UserProfilePage(
                                              appState: widget.appState,
                                              userId: rev.rater.id,
                                            ),
                                          ),
                                        );
                                      },
                                      borderRadius: BorderRadius.circular(14),
                                      child: Container(
                                        margin: const EdgeInsets.only(bottom: 8),
                                        padding: const EdgeInsets.all(12),
                                        decoration: BoxDecoration(
                                          color: AppColors.background,
                                          borderRadius: BorderRadius.circular(14),
                                        ),
                                        child: Row(
                                          children: [
                                            AvatarArt(
                                              avatarId: rev.rater.avatarId,
                                              nickname: rev.rater.nickname,
                                              size: 38,
                                            ),
                                            const SizedBox(width: 10),
                                            Expanded(
                                              child: Column(
                                                crossAxisAlignment: CrossAxisAlignment.start,
                                                children: [
                                                  Text(
                                                    rev.rater.nickname,
                                                    style: const TextStyle(
                                                      fontSize: 13,
                                                      fontWeight: FontWeight.w800,
                                                      color: AppColors.primaryPlum,
                                                    ),
                                                  ),
                                                  Text(
                                                    rev.vibeTag,
                                                    style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                                                  ),
                                                ],
                                              ),
                                            ),
                                            Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                              decoration: BoxDecoration(
                                                color: const Color(0xFFFFFBEB),
                                                borderRadius: BorderRadius.circular(999),
                                              ),
                                              child: Row(
                                                mainAxisSize: MainAxisSize.min,
                                                children: [
                                                  const Icon(Icons.star_rounded, size: 13, color: Color(0xFFD97706)),
                                                  const SizedBox(width: 2),
                                                  Text(
                                                    '${rev.stars}.0',
                                                    style: const TextStyle(
                                                      fontSize: 11,
                                                      fontWeight: FontWeight.w800,
                                                      color: Color(0xFFB45309),
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                              ] else ...[
                                if (data.followers.isEmpty)
                                  const Padding(
                                    padding: EdgeInsets.symmetric(vertical: 12),
                                    child: Text(
                                      'No accepted followers yet.',
                                      style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                                    ),
                                  )
                                else
                                  for (final fol in data.followers)
                                    Container(
                                      margin: const EdgeInsets.only(bottom: 8),
                                      padding: const EdgeInsets.all(10),
                                      decoration: BoxDecoration(
                                        color: AppColors.background,
                                        borderRadius: BorderRadius.circular(14),
                                      ),
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: InkWell(
                                              onTap: () {
                                                Navigator.of(context).push<void>(
                                                  MaterialPageRoute<void>(
                                                    builder: (_) => UserProfilePage(
                                                      appState: widget.appState,
                                                      userId: fol.id,
                                                    ),
                                                  ),
                                                );
                                              },
                                              child: Row(
                                                children: [
                                                  AvatarArt(avatarId: fol.avatarId, nickname: fol.nickname, size: 38),
                                                  const SizedBox(width: 10),
                                                  Expanded(
                                                    child: Column(
                                                      crossAxisAlignment: CrossAxisAlignment.start,
                                                      children: [
                                                        Text(
                                                          fol.nickname,
                                                          style: const TextStyle(
                                                            fontSize: 13,
                                                            fontWeight: FontWeight.w800,
                                                            color: AppColors.primaryPlum,
                                                          ),
                                                        ),
                                                        Text(
                                                          fol.publicHandle,
                                                          style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                                                        ),
                                                      ],
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            ),
                                          ),
                                          if (isSelf)
                                            TextButton(
                                              onPressed: () => _removeFollower(fol),
                                              style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                                              child: const Text('Remove', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800)),
                                            ),
                                        ],
                                      ),
                                    ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
      ),
    );
  }
}

class _ProfileStatTile extends StatelessWidget {
  const _ProfileStatTile({
    required this.icon,
    required this.iconColor,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final Color iconColor;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: iconColor.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 18, color: iconColor),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  value,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryPlum,
                    fontFeatures: AppColors.tabularFigures,
                  ),
                ),
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
