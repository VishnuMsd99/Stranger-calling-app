import 'dart:math';

import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/call_models.dart';
import '../../core/avatar_art.dart';
import '../../core/widgets.dart';

class PostCallScreen extends StatefulWidget {
  const PostCallScreen({
    super.key,
    required this.appState,
    required this.summary,
  });

  final AppState appState;
  final CallEndSummary summary;

  @override
  State<PostCallScreen> createState() => _PostCallScreenState();
}

class _PostCallScreenState extends State<PostCallScreen> {
  int _stars = 0;
  String _vibeTag = 'Good Listener';
  bool _ratingSaved = false;

  String _selectedIssue = '';
  final _issueDetailsCtrl = TextEditingController();
  bool _reviewSubmitted = false;

  late bool _favorited = widget.appState.favorites.any((f) => f.id == widget.summary.peer.id);
  final _noteCtrl = TextEditingController();
  bool _noteSaved = false;
  bool _busy = false;

  static const _boyVibeTags = ['Good Listener', 'Friendly', 'Fun Talk'];
  static const _girlVibeTags = ['Respectful', 'Polite', 'Fun Talk'];
  static const _issueTags = ['Nudity', 'Sexual Conduct', 'Not Responding', 'Abusive / Harassment', 'Asking Personal Info'];

  @override
  void initState() {
    super.initState();
    for (final f in widget.appState.favorites) {
      if (f.id == widget.summary.peer.id && f.note.isNotEmpty) {
        _noteCtrl.text = f.note;
        break;
      }
    }
    if (widget.appState.me?.isFemale ?? false) {
      _vibeTag = _girlVibeTags.first;
    }
  }

  @override
  void dispose() {
    _issueDetailsCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitRating(int stars, String tag) async {
    setState(() {
      _stars = stars;
      _vibeTag = tag;
    });
    final token = widget.appState.token;
    if (token == null) return;
    if (token == 'preview-demo-token') {
      if (mounted) setState(() => _ratingSaved = true);
      return;
    }
    await widget.appState.callRepo
        .rateCall(token, widget.summary.callId, stars: stars, vibeTag: tag)
        .catchError((_) {});
    if (mounted) setState(() => _ratingSaved = true);
  }

  Future<void> _submitIssueReview({required bool block}) async {
    final token = widget.appState.token;
    if (token == null || _selectedIssue.isEmpty) return;
    if (token == 'preview-demo-token') {
      widget.appState.showNotice(
        block ? 'Reported & blocked ${widget.summary.peer.nickname}' : 'Safety report submitted',
      );
      if (block) {
        widget.appState.dismissReceipt();
      } else if (mounted) {
        setState(() => _reviewSubmitted = true);
      }
      return;
    }
    setState(() => _busy = true);
    try {
      await widget.appState.callRepo.submitReport(
        token,
        reportedUserId: widget.summary.peer.id,
        callId: widget.summary.callId,
        reason: _selectedIssue,
        details: _issueDetailsCtrl.text.trim(),
        blockUser: block,
      );
      widget.appState.showNotice(
        block ? 'Reported & blocked ${widget.summary.peer.nickname}' : 'Safety report submitted',
      );
      if (block) {
        widget.appState.dismissReceipt();
      } else if (mounted) {
        setState(() => _reviewSubmitted = true);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _quickBlockPeer() async {
    final peer = widget.summary.peer;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Block ${peer.nickname}?'),
        content: const Text(
          'You will not receive calls from this person and you will be hidden from each other on CareNlove.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
            child: const Text('Block'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final token = widget.appState.token;
    if (token != null && token != 'preview-demo-token') {
      setState(() => _busy = true);
      try {
        await widget.appState.callRepo.blockUser(token, peer.id);
      } catch (_) {}
      if (mounted) setState(() => _busy = false);
    }
    if (mounted) {
      widget.appState.showNotice('Blocked ${peer.nickname}');
      widget.appState.dismissReceipt();
    }
  }

  String _formatDuration(int totalSeconds) {
    final safe = max(0, totalSeconds);
    final mm = (safe ~/ 60).toString().padLeft(2, '0');
    final ss = (safe % 60).toString().padLeft(2, '0');
    return '$mm:$ss';
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.appState.me!;
    final isFemale = me.isFemale;
    final totalDuration = max(0, widget.summary.durationSeconds);
    final paidSeconds = max(0, totalDuration - widget.summary.freeVibeCheckSeconds);
    final durationFormatted = _formatDuration(totalDuration);
    final paidFormatted = _formatDuration(paidSeconds);

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          widget.appState.dismissReceipt();
        }
      },
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: AppBar(
          backgroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          leading: IconButton(
            onPressed: widget.appState.dismissReceipt,
            icon: const Icon(Icons.arrow_back_rounded),
          ),
          title: Row(
          children: [
            const Flexible(child: CareNloveBrandHeader(iconSize: 30, fontSize: 16.5)),
            const SizedBox(width: 8),
            Flexible(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: isFemale ? AppColors.mintBg : AppColors.softViolet,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  isFemale ? 'Host Summary' : 'Call Receipt',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: isFemale ? AppColors.mintDark : AppColors.accentVioletDark,
                  ),
                ),
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: widget.appState.dismissReceipt,
            icon: const Icon(Icons.close_rounded),
          ),
        ],
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          child: ResponsiveCenterBox(
            maxWidth: 480,
            child: isFemale
                ? _buildFemaleHostEndScreen(
                    context: context,
                    meBalancePaise: me.hostEarningsPaise,
                    durationFormatted: durationFormatted,
                    paidFormatted: paidFormatted,
                  )
                : _buildMaleCallerEndScreen(
                    context: context,
                    meCoins: me.coinBalance,
                    durationFormatted: durationFormatted,
                    paidSeconds: paidSeconds,
                  ),
          ),
        ),
      ),
    ),
    );
  }

  /// Dedicated Call End Screen for Female Hosts:
  /// Emphasizes exact session duration, INR reward earned, streak credit,
  /// Pin Caller + Private Note, Caller politeness/safety review, and Back to Go Live.
  Widget _buildFemaleHostEndScreen({
    required BuildContext context,
    required int meBalancePaise,
    required String durationFormatted,
    required String paidFormatted,
  }) {
    final earnedInr = (widget.summary.hostEarnedPaise / 100).toStringAsFixed(2);
    final totalBalanceInr = (meBalancePaise / 100).toStringAsFixed(2);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // CareNlove Midnight-Plum Host Settlement Hero Card
        Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFF161224), Color(0xFF2B1B54), Color(0xFF4C1D95)],
            ),
            borderRadius: BorderRadius.circular(24),
            boxShadow: [
              BoxShadow(
                color: AppColors.accentVioletDark.withValues(alpha: 0.2),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Stack(
            children: [
              Positioned(
                right: -30,
                top: -30,
                child: Container(
                  width: 112,
                  height: 112,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.08),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        AvatarArt(
                          avatarId: widget.summary.peer.avatarId,
                          nickname: widget.summary.peer.nickname,
                          size: 46,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                widget.summary.peer.nickname,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: Colors.white, fontSize: 16.5, fontWeight: FontWeight.w800),
                              ),
                              Text(
                                '${widget.summary.callType} · ${widget.summary.topic}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: Color(0xFFDDD6FE), fontSize: 11.5, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.timer_outlined, size: 13, color: Colors.white),
                              const SizedBox(width: 4),
                              Text(
                                durationFormatted,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  fontFeatures: AppColors.tabularFigures,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Session Reward Earned',
                      style: TextStyle(color: Color(0xFFDDD6FE), fontSize: 11.5, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        Expanded(
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerLeft,
                            child: Text(
                              '+₹$earnedInr',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 32,
                                fontWeight: FontWeight.w800,
                                height: 1.08,
                                fontFeatures: AppColors.tabularFigures,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            'Payout Bal ₹$totalBalanceInr',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              fontFeatures: AppColors.tabularFigures,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: _HeroStatChip(label: 'Total Duration', value: durationFormatted),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _HeroStatChip(label: 'Paid Time', value: paidFormatted),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _HeroStatChip(
                            label: 'Free Intro',
                            value: '${widget.summary.freeVibeCheckSeconds}s',
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Host-Only Pin Caller + Private Note Card
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Row(
                      children: [
                        Icon(Icons.push_pin_rounded, size: 17, color: AppColors.accentViolet),
                        SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            'Pin Caller & Private Note',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: AppColors.softViolet, borderRadius: BorderRadius.circular(999)),
                    child: const Text(
                      'Host Only',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.accentVioletDark),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: () async {
                  await widget.appState.toggleFavorite(widget.summary.peer.id);
                  if (mounted) setState(() => _favorited = !_favorited);
                },
                style: OutlinedButton.styleFrom(
                  backgroundColor: _favorited ? AppColors.softViolet : Colors.white,
                  foregroundColor: AppColors.accentVioletDark,
                  side: BorderSide(color: _favorited ? AppColors.accentViolet : AppColors.border),
                ),
                icon: Icon(
                  Icons.push_pin_rounded,
                  size: 17,
                  color: _favorited ? AppColors.accentViolet : AppColors.primaryPlum,
                ),
                label: Text(_favorited ? 'Pinned ${widget.summary.peer.nickname}' : 'Pin ${widget.summary.peer.nickname}'),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _noteCtrl,
                      maxLength: 240,
                      onChanged: (_) => setState(() => _noteSaved = false),
                      decoration: InputDecoration(
                        hintText: 'Private note about ${widget.summary.peer.nickname}...',
                        isDense: true,
                        counterText: '',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: () async {
                      await widget.appState.savePinNote(widget.summary.peer.id, _noteCtrl.text.trim());
                      if (mounted) {
                        setState(() {
                          _favorited = true;
                          _noteSaved = true;
                        });
                      }
                    },
                    style: ElevatedButton.styleFrom(minimumSize: const Size(86, 48)),
                    child: Text(_noteSaved ? 'Saved' : 'Pin+Note'),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Host Feedback & Issue Safety Card
        _buildFeedbackAndSafetyCard(
          title: 'How was this caller?',
          vibeTags: _girlVibeTags,
        ),
        const SizedBox(height: 14),

        // Host Primary Next Action (Hosts receive calls; no outgoing dial back)
        ElevatedButton.icon(
          onPressed: widget.appState.dismissReceipt,
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.accentViolet,
            foregroundColor: Colors.white,
            minimumSize: const Size(0, 50),
          ),
          icon: const Icon(Icons.podcasts_rounded, size: 19),
          label: const Text('Back to Go Live'),
        ),
        const SizedBox(height: 4),
      ],
    );
  }

  /// Dedicated Call End Screen for Male Callers:
  /// Emphasizes synced duration, coins used, remaining wallet balance,
  /// talk rating, Favorites heart button, Reconnect / Call Again, and issue review.
  Widget _buildMaleCallerEndScreen({
    required BuildContext context,
    required int meCoins,
    required String durationFormatted,
    required int paidSeconds,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.summary.reason == 'INSUFFICIENT_COINS') ...[
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            decoration: BoxDecoration(
              color: AppColors.coralBg,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.coral.withValues(alpha: 0.35)),
            ),
            child: const Row(
              children: [
                Icon(Icons.account_balance_wallet_outlined, color: AppColors.coral, size: 20),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Call ended because your Heart balance reached 0. Recharge in Wallet to talk longer.',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                  ),
                ),
              ],
            ),
          ),
        ],
        // Midnight-Plum Call Receipt Card
        Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFF1F1538), Color(0xFF39237A), Color(0xFF5D3BC9)],
            ),
            borderRadius: BorderRadius.circular(24),
            boxShadow: [
              BoxShadow(
                color: AppColors.accentVioletDark.withValues(alpha: 0.22),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Stack(
            children: [
              Positioned(
                right: -30,
                top: -30,
                child: Container(
                  width: 112,
                  height: 112,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.08),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  children: [
                    Row(
                      children: [
                        AvatarArt(
                          avatarId: widget.summary.peer.avatarId,
                          nickname: widget.summary.peer.nickname,
                          size: 52,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Flexible(
                                    child: Text(
                                      widget.summary.peer.nickname,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800),
                                    ),
                                  ),
                                  const SizedBox(width: 5),
                                  const Icon(Icons.verified_rounded, size: 15, color: Color(0xFF6EE7B7)),
                                ],
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${widget.summary.callType} · ${widget.summary.topic}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: Color(0xFFDDD6FE), fontSize: 12, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Text(
                            'Call Ended',
                            style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w800),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        Expanded(
                          child: _HeroStatChip(label: 'Duration', value: durationFormatted),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _HeroStatChip(label: 'Hearts Used', value: '${widget.summary.coinsSpent} ♥'),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _HeroStatChip(label: 'Balance', value: '$meCoins ♥'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      'First ${widget.summary.freeVibeCheckSeconds}s free intro excluded · ${paidSeconds}s billed',
                      style: const TextStyle(color: Color(0xFFDDD6FE), fontSize: 11, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Favorites + Reconnect Quick Card (Boys)
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ElevatedButton.icon(
                onPressed: () async {
                  await widget.appState.toggleFavorite(widget.summary.peer.id);
                  if (mounted) setState(() => _favorited = !_favorited);
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: _favorited ? AppColors.coralBg : AppColors.softViolet,
                  foregroundColor: _favorited ? AppColors.coral : AppColors.accentVioletDark,
                ),
                icon: Icon(_favorited ? Icons.favorite_rounded : Icons.favorite_border_rounded, size: 18),
                label: Text(
                  _favorited ? 'Saved in Favorites' : 'Pin ${widget.summary.peer.nickname} to Favorites',
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: (!widget.summary.peer.isOnline || widget.summary.peer.isBusy)
                          ? null
                          : () {
                              final peer = widget.summary.peer;
                              widget.appState.dismissReceipt();
                              widget.appState.startDirectCall(peer.id, widget.summary.callType);
                            },
                      icon: const Icon(Icons.call_rounded, size: 17),
                      label: const Text('Call Again'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: widget.appState.dismissReceipt,
                      child: const Text('Done'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Rating + Safety Issue Review Card (Boys)
        _buildFeedbackAndSafetyCard(
          title: 'How was your talk?',
          vibeTags: _boyVibeTags,
        ),
      ],
    );
  }

  Widget _buildFeedbackAndSafetyCard({
    required String title,
    required List<String> vibeTags,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.primaryPlum),
                ),
              ),
              if (_ratingSaved || _reviewSubmitted) ...[
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(color: AppColors.mintBg, borderRadius: BorderRadius.circular(999)),
                  child: Text(
                    _reviewSubmitted ? 'Review logged' : 'Saved',
                    style: const TextStyle(fontSize: 10.5, color: AppColors.mintDark, fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [1, 2, 3, 4, 5].map((n) {
              return IconButton(
                onPressed: () => _submitRating(n, _vibeTag),
                icon: Icon(
                  Icons.star_rounded,
                  size: 32,
                  color: _stars >= n ? AppColors.coral : AppColors.border,
                ),
              );
            }).toList(),
          ),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 6,
            runSpacing: 6,
            children: vibeTags.map((t) {
              final selected = _vibeTag == t;
              return ChoiceChip(
                label: Text(t, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                selected: selected,
                selectedColor: AppColors.softViolet,
                onSelected: (_) {
                  setState(() => _vibeTag = t);
                  if (_stars > 0) _submitRating(_stars, t);
                },
              );
            }).toList(),
          ),
          const Divider(height: 22),
          const Text(
            'Report or flag an issue:',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: _issueTags.map((issue) {
              final selected = _selectedIssue == issue;
              return ChoiceChip(
                label: Text(issue, style: TextStyle(fontSize: 11, color: selected ? Colors.white : AppColors.danger)),
                selected: selected,
                selectedColor: AppColors.danger,
                onSelected: (_) => setState(() {
                  _selectedIssue = selected ? '' : issue;
                  _reviewSubmitted = false;
                }),
              );
            }).toList(),
          ),
          if (_selectedIssue.isNotEmpty && !_reviewSubmitted) ...[
            const SizedBox(height: 8),
            TextField(
              controller: _issueDetailsCtrl,
              decoration: InputDecoration(hintText: 'Optional details for "$_selectedIssue"...', isDense: true),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: ElevatedButton(
                    onPressed: _busy ? null : () => _submitIssueReview(block: false),
                    style: ElevatedButton.styleFrom(backgroundColor: AppColors.primaryPlum),
                    child: Text('Submit ($_selectedIssue)'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: ElevatedButton(
                    onPressed: _busy ? null : () => _submitIssueReview(block: true),
                    style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
                    child: const Text('Report & Block'),
                  ),
                ),
              ],
            ),
          ],
          const Divider(height: 22),
          OutlinedButton.icon(
            onPressed: _busy ? null : _quickBlockPeer,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.danger,
              side: BorderSide(color: AppColors.danger.withValues(alpha: 0.35)),
              minimumSize: const Size(0, 44),
            ),
            icon: const Icon(Icons.block_rounded, size: 17),
            label: Text(
              "Don't want to talk? Block ${widget.summary.peer.nickname}",
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }
}

class _HeroStatChip extends StatelessWidget {
  const _HeroStatChip({
    required this.label,
    required this.value,
  });

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(13),
        border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(color: Color(0xFFD6CEEB), fontSize: 10, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 15,
              fontWeight: FontWeight.w800,
              fontFeatures: AppColors.tabularFigures,
            ),
          ),
        ],
      ),
    );
  }
}
