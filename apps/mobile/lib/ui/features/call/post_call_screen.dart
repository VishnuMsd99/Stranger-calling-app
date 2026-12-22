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

  static const _vibeTags = ['Good Listener', 'Friendly', 'Fun Talk'];
  static const _issueTags = ['Nudity', 'Sexual Conduct', 'Not Responding', 'Abusive / Harassment', 'Asking Personal Info'];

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
    await widget.appState.callRepo
        .rateCall(token, widget.summary.callId, stars: stars, vibeTag: tag)
        .catchError((_) {});
    if (mounted) setState(() => _ratingSaved = true);
  }

  Future<void> _submitIssueReview({required bool block}) async {
    final token = widget.appState.token;
    if (token == null || _selectedIssue.isEmpty) return;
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
      if (block) {
        widget.appState.dismissReceipt();
      } else if (mounted) {
        setState(() => _reviewSubmitted = true);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.appState.me!;
    final isFemale = me.isFemale;
    final mm = (widget.summary.durationSeconds ~/ 60).toString().padLeft(2, '0');
    final ss = (widget.summary.durationSeconds % 60).toString().padLeft(2, '0');

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: Row(
          children: [
            Container(
              width: 30,
              height: 30,
              decoration: const BoxDecoration(color: AppColors.coral, shape: BoxShape.circle),
              alignment: Alignment.center,
              child: const Icon(Icons.graphic_eq_rounded, color: Colors.white, size: 17),
            ),
            const SizedBox(width: 8),
            const Text('Webtooliner', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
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
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Emerald Call Ended Header (PDF Screen 9)
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      width: 28,
                      height: 28,
                      decoration: const BoxDecoration(color: AppColors.mintBg, shape: BoxShape.circle),
                      child: const Icon(Icons.check_rounded, size: 17, color: AppColors.mint),
                    ),
                    const SizedBox(width: 8),
                    const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Call Ended', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryPlum)),
                        Text('Talk summary & receipt', style: TextStyle(fontSize: 11.5, color: AppColors.textMuted)),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 16),

                Center(
                  child: AvatarArt(avatarId: widget.summary.peer.avatarId, nickname: widget.summary.peer.nickname, size: 80),
                ),
                const SizedBox(height: 8),
                Text(
                  widget.summary.peer.nickname,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                Text(
                  '${widget.summary.callType} · ${widget.summary.topic}',
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                ),
                const SizedBox(height: 14),

                // 3-Column Summary Stat Card (PDF Screen 9)
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: _ReceiptStat(label: 'Duration', value: '$mm:$ss'),
                      ),
                      Container(width: 1, height: 34, color: AppColors.border),
                      Expanded(
                        child: _ReceiptStat(
                          label: isFemale ? 'Earned' : 'Coins Used',
                          value: isFemale
                              ? '₹${(widget.summary.hostEarnedPaise / 100).toStringAsFixed(2)}'
                              : '${widget.summary.coinsSpent}',
                        ),
                      ),
                      Container(width: 1, height: 34, color: AppColors.border),
                      Expanded(
                        child: _ReceiptStat(
                          label: 'Balance',
                          value: isFemale
                              ? '₹${(me.hostEarningsPaise / 100).toStringAsFixed(0)}'
                              : '${me.coinBalance}',
                          accent: AppColors.mintDark,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),

                // Rating + Safety Issue Review Card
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
                          const Text(
                            'How was your talk?',
                            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.primaryPlum),
                          ),
                          if (_ratingSaved || _reviewSubmitted)
                            Text(
                              _reviewSubmitted ? 'Review logged' : 'Saved',
                              style: const TextStyle(fontSize: 11, color: AppColors.mint, fontWeight: FontWeight.w800),
                            ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [1, 2, 3, 4, 5].map((n) {
                          return IconButton(
                            onPressed: () => _submitRating(n, _vibeTag),
                            icon: Icon(
                              Icons.star_rounded,
                              size: 32,
                              color: _stars >= n ? Colors.amber : AppColors.border,
                            ),
                          );
                        }).toList(),
                      ),
                      Wrap(
                        alignment: WrapAlignment.center,
                        spacing: 6,
                        runSpacing: 6,
                        children: _vibeTags.map((t) {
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
                    ],
                  ),
                ),
                const SizedBox(height: 14),

                // Pin + Girls-only Note CTA (PDF Screen 9)
                ElevatedButton.icon(
                  onPressed: () async {
                    await widget.appState.toggleFavorite(widget.summary.peer.id);
                    if (mounted) setState(() => _favorited = !_favorited);
                  },
                  icon: Icon(isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded, size: 18),
                  label: Text(
                    isFemale
                        ? (_favorited ? 'Pinned ${widget.summary.peer.nickname}' : 'Pin ${widget.summary.peer.nickname}')
                        : (_favorited ? 'Saved in Favorites' : 'Pin ${widget.summary.peer.nickname} to Favorites'),
                  ),
                ),
                if (isFemale) ...[
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _noteCtrl,
                          maxLength: 240,
                          decoration: const InputDecoration(
                            hintText: 'Add a private Pin note...',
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
                        style: ElevatedButton.styleFrom(minimumSize: const Size(82, 48)),
                        child: Text(_noteSaved ? 'Saved' : 'Pin+Note'),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: () {
                    final peer = widget.summary.peer;
                    widget.appState.dismissReceipt();
                    widget.appState.startDirectCall(peer.id, widget.summary.callType);
                  },
                  icon: const Icon(Icons.call_rounded, size: 17),
                  label: const Text('Call Again'),
                ),
                const SizedBox(height: 6),
                TextButton(
                  onPressed: widget.appState.dismissReceipt,
                  child: const Text('Done', style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.textMuted)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ReceiptStat extends StatelessWidget {
  const _ReceiptStat({
    required this.label,
    required this.value,
    this.accent,
  });

  final String label;
  final String value;
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(label, style: const TextStyle(fontSize: 11, color: AppColors.textMuted, fontWeight: FontWeight.w600)),
        const SizedBox(height: 3),
        Text(
          value,
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w800,
            color: accent ?? AppColors.primaryPlum,
            fontFeatures: AppColors.tabularFigures,
          ),
        ),
      ],
    );
  }
}
