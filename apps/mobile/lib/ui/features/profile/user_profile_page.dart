import 'dart:typed_data';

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
  int _activeTab = 0; // 0 = Sparks (or Reviews for Boys), 1 = Reviews, 2 = Followers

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
          if (!res.hasSparksSection && _activeTab == 0) {
            _activeTab = 1;
          }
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
            SnackBar(content: Text('Follow request sent to ${profile.profile.nickname}')),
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

  Future<void> _toggleFavorite() async {
    final profile = _data;
    if (profile == null) return;
    try {
      final added = await widget.appState.toggleFavorite(profile.profile.id);
      if (mounted) {
        setState(() {});
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(added ? '${profile.profile.nickname} added to Favorites' : 'Removed from Favorites'),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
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
                  ? 'Accepted ${profile.profile.nickname}! Sparks unlocked.'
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

  Uint8List? _tryDecodeDataUri(String raw) {
    if (!raw.startsWith('data:image/')) return null;
    try {
      return UriData.parse(raw).contentAsBytes();
    } catch (_) {
      return null;
    }
  }

  String _formatLanguagesLabel(List<String> codes) {
    if (codes.isEmpty) return 'Malayalam';
    return codes.map((c) {
      final match = widget.appState.languages.where((l) => l.code == c).toList();
      return match.isNotEmpty ? match.first.label : c.toUpperCase();
    }).join(', ');
  }

  Widget _buildHeroPhotoBackdrop(UserFullProfile data) {
    final avatar = data.profile.avatarId;
    final dataBytes = _tryDecodeDataUri(avatar);
    final isNet = avatar.startsWith('https://');

    if (dataBytes != null && dataBytes.isNotEmpty) {
      return Image.memory(
        dataBytes,
        fit: BoxFit.cover,
        width: double.infinity,
        height: double.infinity,
        errorBuilder: (_, _, _) => _buildGradientBackdrop(data),
      );
    }
    if (isNet) {
      return Image.network(
        avatar,
        fit: BoxFit.cover,
        width: double.infinity,
        height: double.infinity,
        errorBuilder: (_, _, _) => _buildGradientBackdrop(data),
      );
    }
    return _buildGradientBackdrop(data);
  }

  Widget _buildGradientBackdrop(UserFullProfile data) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.darkCallBg, Color(0xFF3B1E7A), AppColors.accentViolet],
        ),
      ),
      child: Center(
        child: Padding(
          padding: const EdgeInsets.only(bottom: 36),
          child: AvatarArt(
            avatarId: data.profile.avatarId,
            nickname: data.profile.nickname,
            size: 132,
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.appState.me;
    final data = _data;
    final isSelf = me?.id == widget.userId;
    final showCallFooter = data != null &&
        !isSelf &&
        data.profile.gender == 'FEMALE' &&
        (data.profile.acceptsAudio || data.profile.acceptsVideo);
    final isFav = widget.appState.favorites.any((f) => f.id == widget.userId);
    final audioPerSec =
        ((widget.appState.rates.audioCoinsPerMin > 0 ? widget.appState.rates.audioCoinsPerMin : 120) / 60).round();
    final videoPerSec =
        ((widget.appState.rates.videoCoinsPerMin > 0 ? widget.appState.rates.videoCoinsPerMin : 300) / 60).round();

    return Scaffold(
      backgroundColor: Colors.white,
      bottomNavigationBar: showCallFooter
          ? SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: AppColors.border)),
                ),
                child: Row(
                  children: [
                    if (data.profile.acceptsAudio)
                      Expanded(
                        child: ElevatedButton(
                          onPressed: data.profile.isBusy
                              ? null
                              : () => widget.appState.startDirectCall(data.profile.id, 'AUDIO'),
                          style: ElevatedButton.styleFrom(
                            minimumSize: const Size(0, 48),
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(Icons.call_rounded, size: 17),
                              const SizedBox(width: 6),
                              Column(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Audio',
                                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, height: 1.1),
                                  ),
                                  Text(
                                    '$audioPerSec hearts/sec',
                                    style: const TextStyle(
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w600,
                                      color: Color(0xFFE9D5FF),
                                      height: 1.15,
                                      fontFeatures: AppColors.tabularFigures,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    if (data.profile.acceptsAudio && data.profile.acceptsVideo) const SizedBox(width: 8),
                    if (data.profile.acceptsVideo)
                      Expanded(
                        child: OutlinedButton(
                          onPressed: data.profile.isBusy
                              ? null
                              : () => widget.appState.startDirectCall(data.profile.id, 'VIDEO'),
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 48),
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            backgroundColor: AppColors.softViolet,
                            foregroundColor: AppColors.accentViolet,
                            side: const BorderSide(color: AppColors.accentViolet, width: 1),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(Icons.videocam_rounded, size: 18),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'Video Call',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, height: 1.1),
                                    ),
                                    Text(
                                      '$videoPerSec hearts/sec',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 9.5,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.accentVioletDark,
                                        height: 1.15,
                                        fontFeatures: AppColors.tabularFigures,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            )
          : null,
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null || data == null
              ? SafeArea(
                  child: Center(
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
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: EdgeInsets.zero,
                    children: [
                      // Full-Width Edge-to-Edge Tall Hero Photo Header
                      SizedBox(
                        height: 340,
                        width: double.infinity,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            _buildHeroPhotoBackdrop(data),

                            // Bottom dark gradient scrim for white Name + Available badge contrast
                            DecoratedBox(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                  colors: [
                                    Colors.black.withValues(alpha: 0.25),
                                    Colors.transparent,
                                    Colors.black.withValues(alpha: 0.78),
                                  ],
                                  stops: const [0.0, 0.45, 1.0],
                                ),
                              ),
                            ),

                            // Floating Back (<) & Favorite Heart Buttons
                            Positioned(
                              top: 0,
                              left: 0,
                              right: 0,
                              child: SafeArea(
                                bottom: false,
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                                  child: Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      InkWell(
                                        borderRadius: BorderRadius.circular(999),
                                        onTap: () => Navigator.of(context).pop(),
                                        child: Container(
                                          width: 40,
                                          height: 40,
                                          decoration: BoxDecoration(
                                            color: Colors.black.withValues(alpha: 0.36),
                                            shape: BoxShape.circle,
                                          ),
                                          child: const Icon(
                                            Icons.arrow_back_ios_new_rounded,
                                            color: Colors.white,
                                            size: 18,
                                          ),
                                        ),
                                      ),
                                      if (!isSelf)
                                        InkWell(
                                          borderRadius: BorderRadius.circular(999),
                                          onTap: _toggleFavorite,
                                          child: Container(
                                            width: 40,
                                            height: 40,
                                            decoration: BoxDecoration(
                                              color: Colors.black.withValues(alpha: 0.36),
                                              shape: BoxShape.circle,
                                            ),
                                            child: Icon(
                                              isFav ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                                              color: isFav ? AppColors.coral : Colors.white,
                                              size: 20,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                            ),

                            // Name + Available / Offline Pill anchored at Bottom-Left over Photo
                            Positioned(
                              left: 18,
                              right: 18,
                              bottom: 18,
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
                                            fontSize: 26,
                                            fontWeight: FontWeight.w800,
                                            color: Colors.white,
                                            letterSpacing: -0.3,
                                          ),
                                        ),
                                      ),
                                      if (data.profile.isVerifiedHost) ...[
                                        const SizedBox(width: 6),
                                        const Icon(Icons.verified_rounded, size: 21, color: Color(0xFF34D399)),
                                      ],
                                    ],
                                  ),
                                  const SizedBox(height: 8),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                                    decoration: BoxDecoration(
                                      color: !data.profile.isOnline
                                          ? Colors.black.withValues(alpha: 0.55)
                                          : data.profile.isBusy
                                              ? AppColors.coral
                                              : AppColors.onlineGreen,
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Container(
                                          width: 7,
                                          height: 7,
                                          decoration: const BoxDecoration(
                                            color: Colors.white,
                                            shape: BoxShape.circle,
                                          ),
                                        ),
                                        const SizedBox(width: 6),
                                        Text(
                                          !data.profile.isOnline
                                              ? 'Offline'
                                              : (data.profile.isBusy ? 'Busy' : 'Available'),
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w800,
                                            color: Colors.white,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),

                      // Incoming Follow Request Banner (Girl viewing Boy who requested to follow)
                      if (data.incomingFollowStatus == 'PENDING')
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
                          child: Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: AppColors.softViolet,
                              borderRadius: BorderRadius.circular(18),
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
                        ),

                      // 3 Clean Metrics Row: followers · rating · reviews
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 20, 16, 16),
                        child: Row(
                          children: [
                            Expanded(
                              child: _StatColumn(
                                value: '${data.stats.followersCount}',
                                label: 'followers',
                              ),
                            ),
                            Container(width: 1, height: 30, color: AppColors.border),
                            Expanded(
                              child: _StatColumn(
                                value: data.stats.ratingAvg != null ? data.stats.ratingAvg!.toStringAsFixed(1) : 'New',
                                label: 'rating',
                                showStar: data.stats.ratingAvg != null,
                              ),
                            ),
                            Container(width: 1, height: 30, color: AppColors.border),
                            Expanded(
                              child: _StatColumn(
                                value: '${data.stats.ratingCount}',
                                label: 'reviews',
                              ),
                            ),
                          ],
                        ),
                      ),

                      // Languages, Short Bio & Follow / Requested CTA
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 18),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const Icon(Icons.translate_rounded, size: 15, color: AppColors.textMuted),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    _formatLanguagesLabel(data.profile.languages),
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            if (data.profile.bio.trim().isNotEmpty) ...[
                              const SizedBox(height: 6),
                              Text(
                                data.profile.bio,
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  color: AppColors.primaryPlum,
                                  height: 1.4,
                                ),
                              ),
                            ],
                            const SizedBox(height: 16),

                            if (!isSelf)
                              SizedBox(
                                width: double.infinity,
                                height: 46,
                                child: ElevatedButton.icon(
                                  onPressed: _busyFollow ? null : _toggleFollow,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: data.followStatus == 'ACCEPTED'
                                        ? AppColors.background
                                        : data.followStatus == 'PENDING'
                                            ? AppColors.background
                                            : AppColors.accentViolet,
                                    foregroundColor: data.followStatus == 'ACCEPTED' || data.followStatus == 'PENDING'
                                        ? AppColors.primaryPlum
                                        : Colors.white,
                                    elevation: 0,
                                    side: data.followStatus == 'ACCEPTED' || data.followStatus == 'PENDING'
                                        ? const BorderSide(color: AppColors.border)
                                        : BorderSide.none,
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                  ),
                                  icon: Icon(
                                    data.followStatus == 'ACCEPTED'
                                        ? Icons.check_rounded
                                        : data.followStatus == 'PENDING'
                                            ? Icons.hourglass_top_rounded
                                            : Icons.add_rounded,
                                    size: 18,
                                  ),
                                  label: Text(
                                    data.followStatus == 'ACCEPTED'
                                        ? 'Following'
                                        : data.followStatus == 'PENDING'
                                            ? 'Requested'
                                            : 'Follow',
                                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                                  ),
                                ),
                              )
                            else if (me?.isFemale == true)
                              SizedBox(
                                width: double.infinity,
                                height: 46,
                                child: ElevatedButton.icon(
                                  onPressed: () async {
                                    final posted = await showSparksComposerSheet(context, widget.appState);
                                    if (posted == true) await _load();
                                  },
                                  icon: const Icon(Icons.auto_awesome_rounded, size: 18),
                                  label: const Text('+ Post Spark', style: TextStyle(fontWeight: FontWeight.w800)),
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 18),

                      // Tab Header: Sparks (Girls) | Reviews | Followers
                      Container(
                        decoration: const BoxDecoration(
                          border: Border(
                            top: BorderSide(color: AppColors.border),
                            bottom: BorderSide(color: AppColors.border),
                          ),
                        ),
                        child: Row(
                          children: [
                            if (data.hasSparksSection)
                              Expanded(
                                child: _UnderlineTabButton(
                                  icon: Icons.grid_on_rounded,
                                  label: 'Sparks (${data.sparksCount})',
                                  active: _activeTab == 0,
                                  onTap: () => setState(() => _activeTab = 0),
                                ),
                              ),
                            Expanded(
                              child: _UnderlineTabButton(
                                icon: Icons.star_outline_rounded,
                                label: 'Reviews (${data.reviews.length})',
                                active: _activeTab == 1,
                                onTap: () => setState(() => _activeTab = 1),
                              ),
                            ),
                            Expanded(
                              child: _UnderlineTabButton(
                                icon: Icons.people_outline_rounded,
                                label: 'Followers (${data.followers.length})',
                                active: _activeTab == 2,
                                onTap: () => setState(() => _activeTab = 2),
                              ),
                            ),
                          ],
                        ),
                      ),

                      // Tab Content
                      if (data.hasSparksSection && _activeTab == 0)
                        Padding(
                          padding: const EdgeInsets.all(14),
                          child: !data.sparksUnlocked
                              ? Container(
                                  width: double.infinity,
                                  padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 18),
                                  decoration: BoxDecoration(
                                    color: AppColors.background,
                                    borderRadius: BorderRadius.circular(18),
                                    border: Border.all(color: AppColors.border),
                                  ),
                                  child: Column(
                                    children: [
                                      const Icon(Icons.lock_rounded, color: AppColors.accentViolet, size: 30),
                                      const SizedBox(height: 8),
                                      const Text(
                                        'Sparks are for followers',
                                        style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.primaryPlum,
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        data.followStatus == 'PENDING'
                                            ? 'Request sent. You’ll see ${data.profile.nickname}’s Sparks as soon as they accept.'
                                            : 'Follow ${data.profile.nickname} to view Sparks once accepted.',
                                        textAlign: TextAlign.center,
                                        style: const TextStyle(fontSize: 12, color: AppColors.textMuted, height: 1.4),
                                      ),
                                    ],
                                  ),
                                )
                              : data.sparks.isEmpty
                                  ? Padding(
                                      padding: const EdgeInsets.symmetric(vertical: 24),
                                      child: Text(
                                        isSelf
                                            ? 'No active Sparks yet.'
                                            : '${data.profile.nickname} has no active Sparks right now.',
                                        textAlign: TextAlign.center,
                                        style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                                      ),
                                    )
                                  : GridView.builder(
                                      shrinkWrap: true,
                                      physics: const NeverScrollableScrollPhysics(),
                                      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                        crossAxisCount: 3,
                                        crossAxisSpacing: 6,
                                        mainAxisSpacing: 6,
                                        childAspectRatio: 0.78,
                                      ),
                                      itemCount: data.sparks.length,
                                      itemBuilder: (_, idx) {
                                        final s = data.sparks[idx];
                                        return InkWell(
                                          borderRadius: BorderRadius.circular(12),
                                          onTap: () => _openSparksViewer(idx),
                                          child: Container(
                                            padding: const EdgeInsets.all(8),
                                            decoration: BoxDecoration(
                                              gradient: const LinearGradient(
                                                colors: [Color(0xFF281A52), AppColors.accentViolet],
                                                begin: Alignment.topLeft,
                                                end: Alignment.bottomRight,
                                              ),
                                              borderRadius: BorderRadius.circular(12),
                                            ),
                                            child: s.mediaType == 'IMAGE' && s.mediaUrl != null && _tryDecodeDataUri(s.mediaUrl!) != null
                                                ? ClipRRect(
                                                    borderRadius: BorderRadius.circular(8),
                                                    child: Image.memory(
                                                      _tryDecodeDataUri(s.mediaUrl!)!,
                                                      fit: BoxFit.cover,
                                                    ),
                                                  )
                                                : Column(
                                                    crossAxisAlignment: CrossAxisAlignment.start,
                                                    children: [
                                                      Icon(
                                                        s.mediaType == 'AUDIO'
                                                            ? Icons.graphic_eq_rounded
                                                            : s.mediaType == 'IMAGE'
                                                                ? Icons.photo_rounded
                                                                : Icons.auto_awesome_rounded,
                                                        color: Colors.white,
                                                        size: 16,
                                                      ),
                                                      const Spacer(),
                                                      Text(
                                                        s.caption.isNotEmpty
                                                            ? s.caption
                                                            : (s.mediaType == 'AUDIO' ? 'Voice' : 'Photo'),
                                                        maxLines: 3,
                                                        overflow: TextOverflow.ellipsis,
                                                        style: const TextStyle(
                                                          color: Colors.white,
                                                          fontSize: 11,
                                                          fontWeight: FontWeight.w700,
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                          ),
                                        );
                                      },
                                    ),
                        )
                      else if (_activeTab == 1)
                        Padding(
                          padding: const EdgeInsets.all(16),
                          child: data.reviews.isEmpty
                              ? const Padding(
                                  padding: EdgeInsets.symmetric(vertical: 16),
                                  child: Text(
                                    'No call reviews yet.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                                  ),
                                )
                              : Column(
                                  children: [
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
                                  ],
                                ),
                        )
                      else
                        Padding(
                          padding: const EdgeInsets.all(16),
                          child: data.followers.isEmpty
                              ? const Padding(
                                  padding: EdgeInsets.symmetric(vertical: 16),
                                  child: Text(
                                    'No accepted followers yet.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                                  ),
                                )
                              : Column(
                                  children: [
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
                                                            style: const TextStyle(
                                                              fontSize: 11,
                                                              color: AppColors.textMuted,
                                                            ),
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
                                                child: const Text(
                                                  'Remove',
                                                  style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800),
                                                ),
                                              ),
                                          ],
                                        ),
                                      ),
                                  ],
                                ),
                        ),
                      const SizedBox(height: 24),
                    ],
                  ),
                ),
    );
  }
}

class _StatColumn extends StatelessWidget {
  const _StatColumn({
    required this.value,
    required this.label,
    this.showStar = false,
  });

  final String value;
  final String label;
  final bool showStar;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (showStar) ...[
              const Icon(Icons.star_rounded, size: 17, color: Color(0xFFF59E0B)),
              const SizedBox(width: 3),
            ],
            Text(
              value,
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: AppColors.primaryPlum,
                fontFeatures: AppColors.tabularFigures,
              ),
            ),
          ],
        ),
        const SizedBox(height: 2),
        Text(
          label,
          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textMuted),
        ),
      ],
    );
  }
}

class _UnderlineTabButton extends StatelessWidget {
  const _UnderlineTabButton({
    required this.icon,
    required this.label,
    required this.active,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(
              color: active ? AppColors.primaryPlum : Colors.transparent,
              width: 2.2,
            ),
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 16,
              color: active ? AppColors.primaryPlum : AppColors.textMuted,
            ),
            const SizedBox(width: 5),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                  color: active ? AppColors.primaryPlum : AppColors.textMuted,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
