import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/profile_social_models.dart';
import '../../core/avatar_art.dart';
import 'sparks_composer_sheet.dart';
import 'user_profile_page.dart';

class FollowRequestsPage extends StatefulWidget {
  const FollowRequestsPage({super.key, required this.appState});

  final AppState appState;

  @override
  State<FollowRequestsPage> createState() => _FollowRequestsPageState();
}

class _FollowRequestsPageState extends State<FollowRequestsPage> {
  FollowRequestsSnapshot? _snapshot;
  UserFullProfile? _myProfile;
  bool _loading = true;
  int _tab = 0; // 0 = Requests, 1 = Followers

  @override
  void initState() {
    super.initState();
    _tab = (widget.appState.me?.isFemale ?? false) ? 0 : 1;
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = _snapshot == null);
    try {
      final meId = widget.appState.me?.id;
      final results = await Future.wait([
        widget.appState.fetchFollowRequests(),
        if (meId != null) widget.appState.fetchUserProfile(meId),
      ]);
      if (mounted) {
        setState(() {
          _snapshot = results[0] as FollowRequestsSnapshot;
          if (results.length > 1) _myProfile = results[1] as UserFullProfile;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _respond(FollowRequestEntry entry, bool accept) async {
    try {
      await widget.appState.respondFollowRequest(entry.profile.id, accept: accept);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              accept
                  ? '${entry.profile.nickname} accepted! Private Vibes unlocked for them.'
                  : 'Declined ${entry.profile.nickname}.',
            ),
          ),
        );
      }
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _removeFollower(FollowRequestEntry entry) async {
    try {
      await widget.appState.removeFollower(entry.profile.id);
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isFemale = widget.appState.me?.isFemale ?? false;
    final requests = _snapshot?.requests ?? const <FollowRequestEntry>[];
    final followers = _snapshot?.followers ?? const <FollowRequestEntry>[];
    final following = _snapshot?.following ?? const <FollowRequestEntry>[];
    final mySparks = _myProfile?.sparks ?? const <SparkItem>[];

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        titleSpacing: 4,
        title: Text(
          isFemale ? 'Vibes & Requests' : 'Following Hosts',
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
        ),
        actions: [
          if (isFemale)
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: TextButton.icon(
                onPressed: () async {
                  final ok = await showSparksComposerSheet(context, widget.appState);
                  if (ok == true) await _load();
                },
                icon: const Icon(Icons.add_circle_outline_rounded, size: 17),
                label: const Text('Add Vibe', style: TextStyle(fontWeight: FontWeight.w800)),
              ),
            ),
        ],
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
                  children: [
                    if (isFemale) ...[
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(20),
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
                                      'My Active Vibes (${mySparks.length})',
                                      style: const TextStyle(
                                        fontSize: 14.5,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.primaryPlum,
                                      ),
                                    ),
                                  ],
                                ),
                                TextButton(
                                  onPressed: () async {
                                    final ok = await showSparksComposerSheet(context, widget.appState);
                                    if (ok == true) await _load();
                                  },
                                  child: const Text('+ Post Vibe', style: TextStyle(fontWeight: FontWeight.w800)),
                                ),
                              ],
                            ),
                            if (mySparks.isEmpty)
                              const Text(
                                'Post a 24h private Vibe (mood, voice, or photo). Only followers you accept can see it.',
                                style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                              )
                            else
                              Column(
                                children: [
                                  for (final sp in mySparks)
                                    Container(
                                      margin: const EdgeInsets.only(top: 8),
                                      padding: const EdgeInsets.all(10),
                                      decoration: BoxDecoration(
                                        color: AppColors.background,
                                        borderRadius: BorderRadius.circular(14),
                                      ),
                                      child: Row(
                                        children: [
                                          Icon(
                                            sp.mediaType == 'AUDIO'
                                                ? Icons.mic_rounded
                                                : sp.mediaType == 'VIDEO'
                                                    ? Icons.videocam_rounded
                                                    : sp.mediaType == 'IMAGE'
                                                        ? Icons.photo_rounded
                                                        : Icons.auto_awesome_rounded,
                                            size: 18,
                                            color: AppColors.accentViolet,
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  sp.caption.isNotEmpty ? sp.caption : '${sp.mediaType} Vibe',
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: const TextStyle(
                                                    fontSize: 12.5,
                                                    fontWeight: FontWeight.w700,
                                                    color: AppColors.primaryPlum,
                                                  ),
                                                ),
                                                Text(
                                                  'Seen by ${sp.viewCount ?? 0} followers',
                                                  style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                                                ),
                                              ],
                                            ),
                                          ),
                                          IconButton(
                                            onPressed: () async {
                                              await widget.appState.deleteSpark(sp.id);
                                              await _load();
                                            },
                                            icon: const Icon(Icons.delete_outline_rounded, size: 19, color: AppColors.danger),
                                          ),
                                        ],
                                      ),
                                    ),
                                ],
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),
                    ],

                    if (isFemale) ...[
                    // Switcher Tabs: Pending Requests / Accepted Followers
                    Row(
                      children: [
                        Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(14),
                            onTap: () => setState(() => _tab = 0),
                            child: Container(
                              padding: const EdgeInsets.symmetric(vertical: 11),
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: _tab == 0 ? AppColors.primaryPlum : Colors.white,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: _tab == 0 ? AppColors.primaryPlum : AppColors.border),
                              ),
                              child: Text(
                                'Requests (${requests.length})',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: _tab == 0 ? Colors.white : AppColors.textMuted,
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(14),
                            onTap: () => setState(() => _tab = 1),
                            child: Container(
                              padding: const EdgeInsets.symmetric(vertical: 11),
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: _tab == 1 ? AppColors.primaryPlum : Colors.white,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: _tab == 1 ? AppColors.primaryPlum : AppColors.border),
                              ),
                              child: Text(
                                'Followers (${followers.length})',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: _tab == 1 ? Colors.white : AppColors.textMuted,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    ],

                    if (!isFemale) ...[
                      if (following.isEmpty)
                        Container(
                          padding: const EdgeInsets.all(24),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: const Text(
                            'No followed hosts yet. Tap + Follow on any Host Vibe or profile to send a request.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 13, color: Color(0xFF4C4563)),
                          ),
                        )
                      else
                        for (final fol in following)
                          Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(18),
                              border: Border.all(color: AppColors.border),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: InkWell(
                                    onTap: () async {
                                      await Navigator.of(context).push<void>(
                                        MaterialPageRoute<void>(
                                          builder: (_) => UserProfilePage(
                                            appState: widget.appState,
                                            userId: fol.profile.id,
                                          ),
                                        ),
                                      );
                                      await _load();
                                    },
                                    child: Row(
                                      children: [
                                        AvatarArt(
                                          avatarId: fol.profile.avatarId,
                                          nickname: fol.profile.nickname,
                                          size: 44,
                                        ),
                                        const SizedBox(width: 10),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                fol.profile.nickname,
                                                style: const TextStyle(
                                                  fontSize: 14,
                                                  fontWeight: FontWeight.w800,
                                                  color: AppColors.primaryPlum,
                                                ),
                                              ),
                                              Text(
                                                fol.status == 'ACCEPTED'
                                                    ? 'Following · Private Vibes unlocked'
                                                    : 'Requested · Waiting host approval',
                                                style: TextStyle(
                                                  fontSize: 11.5,
                                                  fontWeight: FontWeight.w600,
                                                  color: fol.status == 'ACCEPTED'
                                                      ? AppColors.mintDark
                                                      : AppColors.textMuted,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                                TextButton(
                                  onPressed: () async {
                                    await widget.appState.unfollowOrCancel(fol.profile.id);
                                    await _load();
                                  },
                                  style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                                  child: Text(
                                    fol.status == 'ACCEPTED' ? 'Unfollow' : 'Cancel',
                                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
                                  ),
                                ),
                              ],
                            ),
                          ),
                    ] else if (_tab == 0) ...[
                      if (requests.isEmpty)
                        Container(
                          padding: const EdgeInsets.all(24),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: const Text(
                            'No pending follow requests right now.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                          ),
                        )
                      else
                        for (final req in requests)
                          Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(color: AppColors.border),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                InkWell(
                                  onTap: () async {
                                    await Navigator.of(context).push<void>(
                                      MaterialPageRoute<void>(
                                        builder: (_) => UserProfilePage(
                                          appState: widget.appState,
                                          userId: req.profile.id,
                                        ),
                                      ),
                                    );
                                    await _load();
                                  },
                                  child: Row(
                                    children: [
                                      AvatarArt(
                                        avatarId: req.profile.avatarId,
                                        nickname: req.profile.nickname,
                                        size: 48,
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              req.profile.nickname,
                                              style: const TextStyle(
                                                fontSize: 15,
                                                fontWeight: FontWeight.w800,
                                                color: AppColors.primaryPlum,
                                              ),
                                            ),
                                            Text(
                                              '${req.profile.publicHandle} · Tap to view profile',
                                              style: const TextStyle(fontSize: 11.5, color: AppColors.accentViolet),
                                            ),
                                          ],
                                        ),
                                      ),
                                      const Icon(Icons.chevron_right_rounded, color: AppColors.textMuted),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 6,
                                  children: [
                                    _miniStatPill('Audio: ${formatDurationSecondsCompact(req.audioSeconds)}'),
                                    _miniStatPill('Video: ${formatDurationSecondsCompact(req.videoSeconds)}'),
                                    _miniStatPill(
                                      req.ratingAvg != null
                                          ? '★ ${req.ratingAvg!.toStringAsFixed(1)} (${req.ratingCount})'
                                          : 'New Member',
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 12),
                                Row(
                                  children: [
                                    Expanded(
                                      child: ElevatedButton(
                                        onPressed: () => _respond(req, true),
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: AppColors.onlineGreen,
                                          minimumSize: const Size(0, 42),
                                        ),
                                        child: const Text('Accept', style: TextStyle(fontWeight: FontWeight.w800)),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: OutlinedButton(
                                        onPressed: () => _respond(req, false),
                                        style: OutlinedButton.styleFrom(
                                          minimumSize: const Size(0, 42),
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
                    ] else ...[
                      if (followers.isEmpty)
                        Container(
                          padding: const EdgeInsets.all(24),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: const Text(
                            'No accepted followers yet.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                          ),
                        )
                      else
                        for (final fol in followers)
                          Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(18),
                              border: Border.all(color: AppColors.border),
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
                                            userId: fol.profile.id,
                                          ),
                                        ),
                                      );
                                    },
                                    child: Row(
                                      children: [
                                        AvatarArt(
                                          avatarId: fol.profile.avatarId,
                                          nickname: fol.profile.nickname,
                                          size: 44,
                                        ),
                                        const SizedBox(width: 10),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                fol.profile.nickname,
                                                style: const TextStyle(
                                                  fontSize: 14,
                                                  fontWeight: FontWeight.w800,
                                                  color: AppColors.primaryPlum,
                                                ),
                                              ),
                                              Text(
                                                '${fol.profile.publicHandle} · Audio ${formatDurationSecondsCompact(fol.audioSeconds)}',
                                                style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                                TextButton(
                                  onPressed: () => _removeFollower(fol),
                                  style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                                  child: const Text('Remove', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
                                ),
                              ],
                            ),
                          ),
                    ],
                  ],
                ),
              ),
      ),
    );
  }

  Widget _miniStatPill(String text) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.softViolet,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w800,
          color: AppColors.accentVioletDark,
          fontFeatures: AppColors.tabularFigures,
        ),
      ),
    );
  }
}
