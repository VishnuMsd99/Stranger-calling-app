import 'dart:async';
import 'dart:convert';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/profile_social_models.dart';
import '../../../data/models/user_profile.dart';
import '../../core/avatar_art.dart';
import '../call/pre_call_screen.dart';
import '../profile/sparks_viewer_page.dart';
import '../profile/user_profile_page.dart';

class MeetTab extends StatefulWidget {
  const MeetTab({super.key, required this.appState, required this.onOpenWalletTab});

  final AppState appState;
  final VoidCallback onOpenWalletTab;

  @override
  State<MeetTab> createState() => _MeetTabState();
}

class _MeetTabState extends State<MeetTab> {
  String? _playingIntroId;
  AudioPlayer? _introPlayer;
  StreamSubscription<void>? _introCompleteSub;
  bool _hideOfferBanner = false;
  bool _reminderSet = false;
  final Set<String> _watchingBusy = {};
  final PageController _promoSliderCtrl = PageController();
  int _promoSlide = 0;
  Timer? _promoTimer;

  @override
  void initState() {
    super.initState();
    _promoTimer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (!mounted || !_promoSliderCtrl.hasClients) return;
      final next = (_promoSlide + 1) % 3;
      _promoSliderCtrl.animateToPage(
        next,
        duration: const Duration(milliseconds: 350),
        curve: Curves.easeOutCubic,
      );
    });
  }

  @override
  void dispose() {
    _introCompleteSub?.cancel();
    _introPlayer?.dispose();
    _promoTimer?.cancel();
    _promoSliderCtrl.dispose();
    super.dispose();
  }

  Future<void> _dialHost(PublicProfile host, String callType) async {
    try {
      await widget.appState.startDirectCall(
        host.id,
        callType,
        topic: host.moods.isNotEmpty ? host.moods.first : widget.appState.selectedMood,
      );
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(err.toString())));
    }
  }

  Future<void> _openHostProfile(String userId) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => UserProfilePage(appState: widget.appState, userId: userId),
      ),
    );
  }

  Future<void> _toggleSparkFollow(SparkFeedEntry entry) async {
    try {
      if (widget.appState.token == 'preview-demo-token') {
        final nextStatus = entry.followStatus == 'PENDING' ? 'NONE' : 'PENDING';
        widget.appState.sparksFeed = widget.appState.sparksFeed
            .map(
              (e) => e.host.id == entry.host.id
                  ? SparkFeedEntry(
                      host: e.host,
                      followStatus: nextStatus,
                      isUnlocked: false,
                      activeCount: e.activeCount,
                      hasUnseen: e.hasUnseen,
                      latestCreatedAt: e.latestCreatedAt,
                    )
                  : e,
            )
            .toList();
        if (mounted) setState(() {});
        return;
      }

      if (entry.followStatus == 'NONE') {
        await widget.appState.sendFollowRequest(entry.host.id);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Follow request sent to ${entry.host.nickname}')),
          );
        }
      } else {
        await widget.appState.unfollowOrCancel(entry.host.id);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _showLockedSparkSheet(SparkFeedEntry entry) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.background,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (sheetCtx) {
        String status = entry.followStatus;
        bool busy = false;
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            final isPending = status == 'PENDING';
            return SafeArea(
              top: false,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(999)),
                    ),
                    const SizedBox(height: 22),
                    Container(
                      width: 82,
                      height: 82,
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFF281A52), AppColors.accentViolet],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        shape: BoxShape.circle,
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.accentViolet.withValues(alpha: 0.22),
                            blurRadius: 18,
                            offset: const Offset(0, 6),
                          ),
                        ],
                      ),
                      child: const Icon(Icons.lock_rounded, color: Colors.white, size: 32),
                    ),
                    const SizedBox(height: 18),
                    const Text(
                      'Sparks are for followers',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryPlum,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      isPending
                          ? 'Request sent. You’ll see ${entry.host.nickname}’s Sparks as soon as they accept.'
                          : 'Send a follow request to see ${entry.host.nickname}’s Sparks as soon as they accept.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 13.5, color: AppColors.textMuted, height: 1.4),
                    ),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: 220,
                      height: 46,
                      child: OutlinedButton.icon(
                        onPressed: busy
                            ? null
                            : () async {
                                setSheetState(() => busy = true);
                                try {
                                  await _toggleSparkFollow(entry);
                                  setSheetState(() {
                                    status = status == 'NONE' ? 'PENDING' : 'NONE';
                                    busy = false;
                                  });
                                } catch (_) {
                                  setSheetState(() => busy = false);
                                }
                              },
                        style: OutlinedButton.styleFrom(
                          backgroundColor: isPending ? Colors.white : AppColors.accentViolet,
                          foregroundColor: isPending ? AppColors.primaryPlum : Colors.white,
                          side: BorderSide(
                            color: isPending ? AppColors.accentViolet.withValues(alpha: 0.45) : AppColors.accentViolet,
                          ),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                        icon: Icon(isPending ? Icons.check_rounded : Icons.add_rounded, size: 18),
                        label: Text(
                          isPending ? 'Requested' : 'Follow',
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextButton(
                      onPressed: () {
                        Navigator.pop(sheetCtx);
                        _openHostProfile(entry.host.id);
                      },
                      child: Text(
                        'View ${entry.host.nickname}’s profile',
                        style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.accentViolet),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _openSparkEntry(SparkFeedEntry entry) async {
    if (!entry.isUnlocked) {
      await _showLockedSparkSheet(entry);
      return;
    }
    try {
      final full = await widget.appState.fetchUserProfile(entry.host.id);
      if (!mounted) return;
      if (full.sparks.isEmpty) {
        await _openHostProfile(entry.host.id);
        return;
      }
      await Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => SparksViewerPage(
            appState: widget.appState,
            host: full.profile,
            sparks: full.sparks,
            onOpenProfile: () => _openHostProfile(full.profile.id),
          ),
        ),
      );
      await widget.appState.refreshSparksFeed();
    } catch (_) {
      if (mounted) await _openHostProfile(entry.host.id);
    }
  }

  Future<void> _startRandomHostCall(String callType) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => PreCallMatchingScreen(
          appState: widget.appState,
          callType: callType,
        ),
      ),
    );
  }

  Future<void> _toggleFav(PublicProfile host) async {
    try {
      final added = await widget.appState.toggleFavorite(host.id);
      if (!mounted) return;
      final isFemale = widget.appState.me?.isFemale ?? false;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            added
                ? '${host.nickname} ${isFemale ? "pinned" : "added to Favorites"}'
                : '${host.nickname} ${isFemale ? "unpinned" : "removed from Favorites"}',
          ),
          duration: const Duration(seconds: 2),
        ),
      );
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(err.toString())));
    }
  }

  Future<void> _openLanguagePicker() async {
    final langs = widget.appState.languages;
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(height: 10),
          Container(
            width: 38,
            height: 4,
            decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(999)),
          ),
          const Padding(
            padding: EdgeInsets.all(14),
            child: Text('Filter by language', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          ),
          Flexible(
            child: ListView.builder(
              shrinkWrap: true,
              itemCount: langs.length + 1,
              itemBuilder: (_, i) {
                if (i == 0) {
                  final active = widget.appState.selectedLanguage == 'ALL';
                  return ListTile(
                    title: const Text('All languages', style: TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: const Text('Show hosts across every language'),
                    trailing: active ? const Icon(Icons.check_circle_rounded, color: AppColors.accentViolet) : null,
                    onTap: () {
                      setState(() => widget.appState.selectedLanguage = 'ALL');
                      Navigator.pop(ctx);
                    },
                  );
                }
                final l = langs[i - 1];
                final active = widget.appState.selectedLanguage == l.code;
                return ListTile(
                  title: Text(l.label, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text(l.nativeName),
                  trailing: active ? const Icon(Icons.check_circle_rounded, color: AppColors.accentViolet) : null,
                  onTap: () {
                    setState(() => widget.appState.selectedLanguage = l.code);
                    Navigator.pop(ctx);
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _toggleIntro(PublicProfile host) async {
    final hostId = host.id;
    if (_playingIntroId == hostId) {
      await _introPlayer?.stop();
      if (mounted) setState(() => _playingIntroId = null);
      return;
    }

    await _introPlayer?.stop();
    setState(() => _playingIntroId = hostId);

    final voiceUrl = host.voiceIntroUrl;
    if (voiceUrl != null && voiceUrl.isNotEmpty) {
      try {
        final player = _introPlayer ??= AudioPlayer();
        _introCompleteSub?.cancel();
        _introCompleteSub = player.onPlayerComplete.listen((_) {
          if (mounted && _playingIntroId == hostId) {
            setState(() => _playingIntroId = null);
          }
        });
        if (voiceUrl.startsWith('data:')) {
          final commaIdx = voiceUrl.indexOf(',');
          if (commaIdx > 0) {
            final bytes = base64Decode(voiceUrl.substring(commaIdx + 1));
            await player.play(BytesSource(bytes));
            return;
          }
        } else if (voiceUrl.startsWith('http')) {
          await player.play(UrlSource(voiceUrl));
          return;
        }
      } catch (_) {
        // Fall back to timed preview indicator if native audio plugin is unavailable (e.g. unit tests)
      }
    }

    Future<void>.delayed(const Duration(seconds: 4), () {
      if (mounted && _playingIntroId == hostId) {
        setState(() => _playingIntroId = null);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;
    final me = appState.me!;
    final favIds = appState.favorites.map((f) => f.id).toSet();
    final activeLang = appState.selectedLanguage;
    final hosts = appState.hosts.where((h) {
      if (activeLang == 'ALL' || activeLang.isEmpty) return true;
      return h.languages.contains(activeLang);
    }).toList();
    final selectedLangLabel = activeLang == 'ALL'
        ? 'All languages'
        : appState.languages
            .firstWhere(
              (l) => l.code == activeLang,
              orElse: () => const LanguageOption(code: 'ml', label: 'Malayalam', nativeName: 'മലയാളം'),
            )
            .label;

    return RefreshIndicator(
      onRefresh: () => appState.refreshAll(),
      child: Stack(
        children: [
          ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
            children: [
              // Large Total Remaining Coins & Indian Rupees Balance Card on Home
              if (me.isMale) ...[
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [AppColors.darkCallBg, Color(0xFF281A52)],
                    ),
                    borderRadius: BorderRadius.circular(24),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primaryPlum.withValues(alpha: 0.18),
                        blurRadius: 18,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Flexible(
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: AppColors.coral.withValues(alpha: 0.16),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: AppColors.coral.withValues(alpha: 0.35)),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.favorite_rounded, size: 13, color: AppColors.coral),
                                  SizedBox(width: 5),
                                  Flexible(
                                    child: Text(
                                      'Total Remaining Hearts',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: Color(0xFFFFD6DF),
                                        fontSize: 11,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          InkWell(
                            borderRadius: BorderRadius.circular(999),
                            onTap: widget.onOpenWalletTab,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.add_rounded, size: 15, color: AppColors.primaryPlum),
                                  SizedBox(width: 3),
                                  Text(
                                    'Recharge',
                                    style: TextStyle(color: AppColors.primaryPlum, fontSize: 11.5, fontWeight: FontWeight.w800),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text(
                        '❤️ ${me.coinBalance} Hearts',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 28,
                          fontWeight: FontWeight.w800,
                          height: 1.1,
                          fontFeatures: AppColors.tabularFigures,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Compact 3-Slide Feature & Reminder Strip (same compact height, swipeable + auto-advance)
              Builder(
                builder: (_) {
                  final freeSec = appState.rates.freeVibeCheckSeconds;
                  final audioPerSec = ((appState.rates.audioCoinsPerMin > 0 ? appState.rates.audioCoinsPerMin : 120) / 60).round();
                  final videoPerSec = ((appState.rates.videoCoinsPerMin > 0 ? appState.rates.videoCoinsPerMin : 300) / 60).round();

                  return Column(
                    children: [
                      SizedBox(
                        height: 52,
                        child: PageView(
                          controller: _promoSliderCtrl,
                          onPageChanged: (idx) => setState(() => _promoSlide = idx),
                          children: [
                            // Slide 1: Tea Break Evening Calls Reminder
                            _CompactPromoSlide(
                              gradientColors: const [Colors.white, Colors.white],
                              borderColor: AppColors.border,
                              badgeText: '8 PM',
                              badgeColor: AppColors.coral,
                              title: 'Tea break · Evening calls',
                              trailing: InkWell(
                                borderRadius: BorderRadius.circular(999),
                                onTap: () {
                                  setState(() => _reminderSet = true);
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(content: Text('Tea break notification set for 8 PM IST!')),
                                  );
                                },
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
                                  decoration: BoxDecoration(
                                    color: _reminderSet ? AppColors.primaryPlum : AppColors.accentViolet,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        _reminderSet ? Icons.notifications_active_rounded : Icons.notifications_none_rounded,
                                        size: 14,
                                        color: Colors.white,
                                      ),
                                      const SizedBox(width: 4),
                                      Text(
                                        _reminderSet ? 'Reminded' : 'Remind me',
                                        style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            // Slide 2: Free Vibe Check Preview Info
                            _CompactPromoSlide(
                              gradientColors: const [Colors.white, Colors.white],
                              borderColor: AppColors.border,
                              badgeText: '${freeSec}s Free',
                              badgeColor: AppColors.accentViolet,
                              title: '${freeSec}s free preview on every call',
                              trailing: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(
                                  color: AppColors.softViolet,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: const Text(
                                  'Free Intro',
                                  style: TextStyle(color: AppColors.accentVioletDark, fontSize: 10.5, fontWeight: FontWeight.w800),
                                ),
                              ),
                            ),
                            // Slide 3: Audio & Video Call Coin Rates
                            _CompactPromoSlide(
                              gradientColors: const [Colors.white, Colors.white],
                              borderColor: AppColors.border,
                              badgeText: 'Rates',
                              badgeColor: AppColors.coral,
                              title: 'Audio $audioPerSec · Video $videoPerSec hearts/sec',
                              trailing: InkWell(
                                borderRadius: BorderRadius.circular(999),
                                onTap: widget.onOpenWalletTab,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: AppColors.accentViolet,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: const Text(
                                    'Add Hearts',
                                    style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w800),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: List.generate(3, (i) {
                          final active = _promoSlide == i;
                          return AnimatedContainer(
                            duration: const Duration(milliseconds: 200),
                            margin: const EdgeInsets.symmetric(horizontal: 3),
                            width: active ? 14 : 5,
                            height: 4,
                            decoration: BoxDecoration(
                              color: active ? AppColors.accentViolet : AppColors.border,
                              borderRadius: BorderRadius.circular(999),
                            ),
                          );
                        }),
                      ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 12),

              // Sparks Section (Scrollable above Host Live — medium CareNlove gradient cards)
              if (appState.sparksFeed.isNotEmpty) ...[
                const Text(
                  'Sparks',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                const SizedBox(height: 10),
                SizedBox(
                  height: 152,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: appState.sparksFeed.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 10),
                    itemBuilder: (_, idx) {
                      final entry = appState.sparksFeed[idx];
                      final isLocked = !entry.isUnlocked;
                      final isPending = entry.followStatus == 'PENDING';
                      return InkWell(
                        borderRadius: BorderRadius.circular(18),
                        onTap: () => _openSparkEntry(entry),
                        child: Container(
                          width: 112,
                          padding: const EdgeInsets.fromLTRB(8, 12, 8, 10),
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                              colors: [Color(0xFF281A52), AppColors.darkCallBg],
                            ),
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(
                              color: AppColors.accentViolet.withValues(alpha: 0.35),
                              width: 1,
                            ),
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Stack(
                                clipBehavior: Clip.none,
                                alignment: Alignment.center,
                                children: [
                                  Container(
                                    padding: const EdgeInsets.all(2.5),
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: entry.isUnlocked ? AppColors.coral : AppColors.onlineGreen,
                                        width: 2.2,
                                      ),
                                    ),
                                    child: AvatarArt(
                                      avatarId: entry.host.avatarId,
                                      nickname: entry.host.nickname,
                                      size: 52,
                                    ),
                                  ),
                                  if (isLocked)
                                    Positioned(
                                      bottom: -5,
                                      child: Container(
                                        width: 22,
                                        height: 22,
                                        decoration: BoxDecoration(
                                          color: Colors.white,
                                          shape: BoxShape.circle,
                                          boxShadow: [
                                            BoxShadow(
                                              color: Colors.black.withValues(alpha: 0.25),
                                              blurRadius: 4,
                                            ),
                                          ],
                                        ),
                                        child: const Icon(
                                          Icons.lock_rounded,
                                          size: 12,
                                          color: AppColors.primaryPlum,
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                              InkWell(
                                onTap: () => _openHostProfile(entry.host.id),
                                child: Text(
                                  entry.host.nickname,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    color: Colors.white,
                                  ),
                                ),
                              ),
                              SizedBox(
                                width: double.infinity,
                                height: 27,
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(999),
                                  onTap: () => isLocked ? _toggleSparkFollow(entry) : _openSparkEntry(entry),
                                  child: Container(
                                    decoration: BoxDecoration(
                                      color: !isLocked
                                          ? AppColors.mint
                                          : isPending
                                              ? Colors.white.withValues(alpha: 0.14)
                                              : Colors.white,
                                      borderRadius: BorderRadius.circular(999),
                                      border: isPending
                                          ? Border.all(color: Colors.white.withValues(alpha: 0.35))
                                          : null,
                                    ),
                                    alignment: Alignment.center,
                                    child: Text(
                                      !isLocked
                                          ? 'View'
                                          : (isPending ? '✓ Requested' : '+ Follow'),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 10.5,
                                        fontWeight: FontWeight.w800,
                                        color: !isLocked
                                            ? Colors.white
                                            : isPending
                                                ? Colors.white
                                                : AppColors.primaryPlum,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 14),
              ],

              // Host Live Title Row
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Text.rich(
                      TextSpan(
                        style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                        children: [
                          TextSpan(
                            text: 'Host ',
                            style: TextStyle(color: AppColors.primaryPlum),
                          ),
                          TextSpan(
                            text: 'Live',
                            style: TextStyle(color: AppColors.onlineGreen),
                          ),
                        ],
                      ),
                    ),
                  ),
                  InkWell(
                    borderRadius: BorderRadius.circular(999),
                    onTap: _openLanguagePicker,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.language_rounded, size: 14, color: AppColors.accentViolet),
                          const SizedBox(width: 4),
                          Text(
                            selectedLangLabel,
                            style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                          ),
                          const Icon(Icons.keyboard_arrow_down_rounded, size: 16, color: AppColors.textMuted),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),

              if (hosts.isEmpty)
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      Text(
                        activeLang == 'ALL'
                            ? 'No verified hosts matching right now. Pull down to refresh!'
                            : 'No $selectedLangLabel hosts online right now.',
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: AppColors.textMuted, fontWeight: FontWeight.w600),
                      ),
                      if (activeLang != 'ALL') ...[
                        const SizedBox(height: 10),
                        TextButton(
                          onPressed: () => setState(() => appState.selectedLanguage = 'ALL'),
                          child: const Text('Show all languages'),
                        ),
                      ],
                    ],
                  ),
                )
              else
                ...hosts.map((h) {
                  final isFav = favIds.contains(h.id);
                  final isFemale = me.isFemale;
                  final playingIntro = _playingIntroId == h.id;

                  return Container(
                    margin: const EdgeInsets.only(bottom: 14),
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(color: AppColors.border, width: 1.2),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primaryPlum.withValues(alpha: 0.04),
                          blurRadius: 16,
                          offset: const Offset(0, 5),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            // Avatar Ring + Live Pill (tappable to view Host Profile)
                            InkWell(
                              borderRadius: BorderRadius.circular(18),
                              onTap: () => _openHostProfile(h.id),
                              child: Column(
                                children: [
                                  Stack(
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.all(2.5),
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          border: Border.all(
                                            color: !h.isOnline
                                                ? AppColors.border
                                                : h.isBusy
                                                    ? AppColors.coral
                                                    : AppColors.onlineGreen,
                                            width: 2,
                                          ),
                                        ),
                                        child: AvatarArt(avatarId: h.avatarId, nickname: h.nickname, size: 48),
                                      ),
                                      Positioned(
                                        right: 1,
                                        bottom: 1,
                                        child: Container(
                                          width: 13,
                                          height: 13,
                                          decoration: BoxDecoration(
                                            color: !h.isOnline
                                                ? AppColors.textMuted
                                                : h.isBusy
                                                    ? AppColors.coral
                                                    : AppColors.onlineGreen,
                                            shape: BoxShape.circle,
                                            border: Border.all(color: Colors.white, width: 2),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 6),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2.5),
                                    decoration: BoxDecoration(
                                      color: !h.isOnline
                                          ? AppColors.background
                                          : h.isBusy
                                              ? AppColors.coralBg
                                              : AppColors.mintBg,
                                      borderRadius: BorderRadius.circular(999),
                                      border: Border.all(
                                        color: !h.isOnline
                                            ? AppColors.border
                                            : h.isBusy
                                                ? AppColors.coral.withValues(alpha: 0.3)
                                                : AppColors.onlineGreen.withValues(alpha: 0.35),
                                      ),
                                    ),
                                    child: Text(
                                      !h.isOnline ? 'Offline' : (h.isBusy ? 'Busy' : '● Live'),
                                      style: TextStyle(
                                        fontSize: 9.5,
                                        fontWeight: FontWeight.w800,
                                        color: !h.isOnline
                                            ? AppColors.textMuted
                                            : h.isBusy
                                                ? AppColors.coral
                                                : AppColors.mintDark,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: InkWell(
                                borderRadius: BorderRadius.circular(14),
                                onTap: () => _openHostProfile(h.id),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const SizedBox(height: 2),
                                    Row(
                                      children: [
                                        Flexible(
                                          child: Text(
                                            h.nickname,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontWeight: FontWeight.w800,
                                              fontSize: 16,
                                              color: AppColors.primaryPlum,
                                            ),
                                          ),
                                        ),
                                        if (h.isVerifiedHost)
                                          const Padding(
                                            padding: EdgeInsets.only(left: 5),
                                            child: Icon(Icons.verified_rounded, size: 16, color: AppColors.mint),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: 5),
                                    Text(
                                      h.bio.isNotEmpty ? h.bio : 'Friendly listener for relaxed everyday talks.',
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted, height: 1.38),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            InkWell(
                              borderRadius: BorderRadius.circular(12),
                              onTap: () => _toggleFav(h),
                              child: Container(
                                width: 36,
                                height: 36,
                                decoration: BoxDecoration(
                                  color: isFav
                                      ? (isFemale ? AppColors.softViolet : AppColors.coralBg)
                                      : AppColors.background,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: isFav
                                        ? (isFemale
                                            ? AppColors.accentViolet.withValues(alpha: 0.35)
                                            : AppColors.coral.withValues(alpha: 0.35))
                                        : AppColors.border,
                                  ),
                                ),
                                child: Icon(
                                  isFemale
                                      ? (isFav ? Icons.push_pin_rounded : Icons.push_pin_outlined)
                                      : (isFav ? Icons.favorite_rounded : Icons.favorite_border_rounded),
                                  size: 18,
                                  color: isFav
                                      ? (isFemale ? AppColors.accentViolet : AppColors.coral)
                                      : AppColors.textMuted,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),

                        // 15s Voice Intro Preview Bar (PDF Page 2 Screen 2 & Page 3 Section 3)
                        InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () => _toggleIntro(h),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
                            decoration: BoxDecoration(
                              color: playingIntro ? AppColors.softViolet : AppColors.background,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: playingIntro
                                    ? AppColors.accentViolet
                                    : AppColors.border.withValues(alpha: 0.9),
                              ),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  playingIntro ? Icons.pause_circle_filled_rounded : Icons.play_circle_fill_rounded,
                                  size: 22,
                                  color: AppColors.accentViolet,
                                ),
                                const SizedBox(width: 8),
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  crossAxisAlignment: CrossAxisAlignment.center,
                                  children: [
                                    for (final barH in const [7.0, 13.0, 9.0, 15.0, 8.0])
                                      Container(
                                        width: 2.5,
                                        height: barH,
                                        margin: const EdgeInsets.only(right: 2),
                                        decoration: BoxDecoration(
                                          color: AppColors.accentViolet.withValues(alpha: playingIntro ? 1.0 : 0.7),
                                          borderRadius: BorderRadius.circular(99),
                                        ),
                                      ),
                                  ],
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    playingIntro ? 'Playing voice intro...' : 'Hear real voice intro',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primaryPlum,
                                    ),
                                  ),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(color: AppColors.border),
                                  ),
                                  child: const Text(
                                    '0:15',
                                    style: TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.textMuted,
                                      fontFeatures: AppColors.tabularFigures,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),

                        // Call Now CTA Row
                        if (h.isBusy)
                          SizedBox(
                            width: double.infinity,
                            child: OutlinedButton.icon(
                              onPressed: _watchingBusy.contains(h.id) || appState.token == null
                                  ? null
                                  : () async {
                                      await appState.callRepo.watchBusyHost(appState.token!, h.id);
                                      setState(() => _watchingBusy.add(h.id));
                                      appState.showNotice('Will notify when ${h.nickname} is free!');
                                    },
                              icon: const Icon(Icons.notifications_none_rounded, size: 17),
                              label: Text(_watchingBusy.contains(h.id) ? 'Alert set' : 'Notify when free'),
                            ),
                          )
                        else
                            Row(
                              children: [
                                if (h.acceptsAudio)
                                  Expanded(
                                    child: ElevatedButton(
                                      onPressed: () => _dialHost(h, 'AUDIO'),
                                      style: ElevatedButton.styleFrom(
                                        minimumSize: const Size(0, 48),
                                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                      ),
                                      child: const Row(
                                        mainAxisAlignment: MainAxisAlignment.center,
                                        children: [
                                          Icon(Icons.call_rounded, size: 17),
                                          SizedBox(width: 6),
                                          Column(
                                            mainAxisSize: MainAxisSize.min,
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                'Audio',
                                                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, height: 1.1),
                                              ),
                                              Text(
                                                '2 hearts/sec',
                                                style: TextStyle(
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
                                if (h.acceptsAudio && h.acceptsVideo) const SizedBox(width: 8),
                                if (h.acceptsVideo)
                                  Expanded(
                                    child: OutlinedButton(
                                      onPressed: () => _dialHost(h, 'VIDEO'),
                                      style: OutlinedButton.styleFrom(
                                        minimumSize: const Size(0, 48),
                                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                        backgroundColor: AppColors.softViolet,
                                        foregroundColor: AppColors.accentViolet,
                                        side: const BorderSide(color: AppColors.accentViolet, width: 1),
                                      ),
                                      child: const Row(
                                        mainAxisAlignment: MainAxisAlignment.center,
                                        children: [
                                          Icon(Icons.videocam_rounded, size: 18),
                                          SizedBox(width: 6),
                                          Flexible(
                                            child: Column(
                                              mainAxisSize: MainAxisSize.min,
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  'Video Call',
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, height: 1.1),
                                                ),
                                                Text(
                                                  '5 hearts/sec',
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: TextStyle(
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
                      ],
                    ),
                  );
                }),
            ],
          ),

          // Dismissible Bottom Starter Pack Offer for Boys (leaves right space for Random Audio/Video buttons)
          if (me.isMale && !_hideOfferBanner && appState.packs.isNotEmpty)
            Positioned(
              left: 12,
              right: 132,
              bottom: 10,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                  color: AppColors.darkCallBg,
                  borderRadius: BorderRadius.circular(18),
                  boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.22), blurRadius: 12)],
                ),
                child: Row(
                  children: [
                    Container(
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        color: AppColors.coral.withValues(alpha: 0.18),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(Icons.favorite_rounded, color: AppColors.coral, size: 15),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            '${appState.packs.first.title} · ₹${appState.packs.first.priceInr}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w800,
                              fontSize: 11,
                              fontFeatures: AppColors.tabularFigures,
                            ),
                          ),
                          Text(
                            '${appState.packs.first.totalCoins} hearts',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Color(0xFFD6CEEB), fontSize: 10),
                          ),
                        ],
                      ),
                    ),
                    TextButton(
                      onPressed: widget.onOpenWalletTab,
                      style: TextButton.styleFrom(
                        foregroundColor: Colors.white,
                        minimumSize: Size.zero,
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: const Text('Top up', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                    ),
                    InkWell(
                      onTap: () => setState(() => _hideOfferBanner = true),
                      child: const Padding(
                        padding: EdgeInsets.all(4),
                        child: Icon(Icons.close, color: Colors.white70, size: 16),
                      ),
                    ),
                  ],
                ),
              ),
            ),

          // Bottom-Right Floating Random Audio & Video Quick-Call Dock (just above bottom navbar)
          Positioned(
            right: 12,
            bottom: 10,
            child: Container(
              padding: const EdgeInsets.all(5),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: AppColors.border),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.primaryPlum.withValues(alpha: 0.16),
                    blurRadius: 16,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Tooltip(
                    message: 'Random Audio Call',
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: () => _startRandomHostCall('AUDIO'),
                      child: Container(
                        width: 46,
                        height: 46,
                        decoration: const BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [AppColors.accentViolet, AppColors.accentVioletDark],
                          ),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.call_rounded,
                          color: Colors.white,
                          size: 21,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Tooltip(
                    message: 'Random Video Call',
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: () => _startRandomHostCall('VIDEO'),
                      child: Container(
                        width: 46,
                        height: 46,
                        decoration: const BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [AppColors.coral, Color(0xFFE11D48)],
                          ),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.videocam_rounded,
                          color: Colors.white,
                          size: 22,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _CompactPromoSlide extends StatelessWidget {
  const _CompactPromoSlide({
    required this.gradientColors,
    required this.borderColor,
    required this.badgeText,
    required this.badgeColor,
    required this.title,
    required this.trailing,
  });

  final List<Color> gradientColors;
  final Color borderColor;
  final String badgeText;
  final Color badgeColor;
  final String title;
  final Widget trailing;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: gradientColors,
        ),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: badgeColor,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              badgeText,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 10,
                fontWeight: FontWeight.w800,
                fontFeatures: AppColors.tabularFigures,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w800,
                color: AppColors.primaryPlum,
              ),
            ),
          ),
          const SizedBox(width: 8),
          trailing,
        ],
      ),
    );
  }
}
