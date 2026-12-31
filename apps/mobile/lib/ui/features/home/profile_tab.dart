import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../core/avatar_art.dart';
import '../../core/widgets.dart';
import '../profile/follow_requests_page.dart';
import '../profile/user_profile_page.dart';
import 'legal_safety_page.dart';

class ProfileTab extends StatefulWidget {
  const ProfileTab({
    super.key,
    required this.appState,
    this.onOpenMeetTab,
    this.onOpenAgainTab,
    this.onOpenFavsTab,
    this.onOpenWalletTab,
  });

  final AppState appState;
  final VoidCallback? onOpenMeetTab;
  final VoidCallback? onOpenAgainTab;
  final VoidCallback? onOpenFavsTab;
  final VoidCallback? onOpenWalletTab;

  @override
  State<ProfileTab> createState() => _ProfileTabState();
}

class _ProfileTabState extends State<ProfileTab> {
  Future<void> _openEditProfile() async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => EditProfilePage(appState: widget.appState),
      ),
    );
  }

  Future<void> _openLanguageSheet() async {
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
            child: Text('Change Language', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          ),
          Flexible(
            child: ListView.builder(
              shrinkWrap: true,
              itemCount: langs.length,
              itemBuilder: (_, i) {
                final l = langs[i];
                final active = widget.appState.selectedLanguage == l.code;
                return ListTile(
                  title: Text(l.label, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text(l.nativeName),
                  trailing: active ? const Icon(Icons.check_circle_rounded, color: AppColors.accentViolet) : null,
                  onTap: () async {
                    Navigator.pop(ctx);
                    await widget.appState.saveOnboardingLanguages([l.code]);
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text('Language changed to ${l.label}')),
                      );
                    }
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _openAccountSettings() async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => _AccountSettingsPage(appState: widget.appState),
      ),
    );
  }

  Future<void> _openReferralSheet() async {
    final t = widget.appState.token;
    if (t == null) return;
    final codeCtrl = TextEditingController();
    Map<String, dynamic>? summary;
    bool loading = true;
    bool claiming = false;

    if (t == 'preview-demo-token') {
      summary = {
        'inviteCode': widget.appState.me?.publicHandle.replaceAll(RegExp(r'[^A-Za-z0-9]'), '').toUpperCase() ?? 'KD8842',
        'invitedCount': 2,
        'totalCoinsEarned': 100,
        'hasRedeemedInvite': false,
      };
      loading = false;
    }

    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
      builder: (sheetCtx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          if (loading && t != 'preview-demo-token') {
            widget.appState.authRepo.fetchReferralSummary(t).then((res) {
              if (sheetCtx.mounted) {
                setSheetState(() {
                  summary = res;
                  loading = false;
                });
              }
            }).catchError((_) {
              if (sheetCtx.mounted) setSheetState(() => loading = false);
            });
          }

          final inviteCode = (summary?['inviteCode'] as String?) ??
              widget.appState.me?.publicHandle.replaceAll(RegExp(r'[^A-Za-z0-9]'), '').toUpperCase() ??
              'CARENLOVE';
          final invitedCount = (summary?['invitedCount'] as num?)?.toInt() ?? 0;
          final totalEarned = (summary?['totalCoinsEarned'] as num?)?.toInt() ?? 0;
          final hasRedeemed = summary?['hasRedeemedInvite'] as bool? ?? false;

          return Padding(
            padding: EdgeInsets.fromLTRB(20, 14, 20, 20 + MediaQuery.of(ctx).viewInsets.bottom),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(999)),
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Invite Friends & Earn Hearts',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Share your personal invite code. Both you and your friend receive bonus hearts when they join.',
                    style: TextStyle(fontSize: 12, color: AppColors.textMuted, height: 1.35),
                  ),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.softViolet,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.25)),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'YOUR INVITE CODE',
                                style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                loading ? 'Loading...' : inviteCode,
                                style: const TextStyle(
                                  fontSize: 20,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: 1.4,
                                  color: AppColors.primaryPlum,
                                ),
                              ),
                            ],
                          ),
                        ),
                        FilledButton.icon(
                          onPressed: loading
                              ? null
                              : () async {
                                  await Clipboard.setData(ClipboardData(text: inviteCode));
                                  if (mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(content: Text('Invite code $inviteCode copied!')),
                                    );
                                  }
                                },
                          icon: const Icon(Icons.copy_rounded, size: 16),
                          label: const Text('Copy'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('$invitedCount', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                              const Text('Friends Invited', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.mintBg,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '$totalEarned ♥',
                                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.mintDark),
                              ),
                              const Text('Hearts Earned', style: TextStyle(fontSize: 11, color: AppColors.mintDark)),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (!hasRedeemed) ...[
                    const SizedBox(height: 14),
                    const Text(
                      'Have a friend’s invite code?',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: codeCtrl,
                            textCapitalization: TextCapitalization.characters,
                            decoration: const InputDecoration(hintText: 'Enter code e.g. KD8842'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        ElevatedButton(
                          onPressed: claiming
                              ? null
                              : () async {
                                  final c = codeCtrl.text.trim();
                                  if (c.length < 3) return;
                                  setSheetState(() => claiming = true);
                                  try {
                                    if (t == 'preview-demo-token') {
                                      widget.appState.addCoinsLocally(50);
                                      if (sheetCtx.mounted) Navigator.pop(sheetCtx);
                                      if (mounted) {
                                        ScaffoldMessenger.of(context).showSnackBar(
                                          const SnackBar(content: Text('+50 bonus hearts added!')),
                                        );
                                      }
                                      return;
                                    }
                                    await widget.appState.authRepo.claimReferralCode(t, c);
                                    await widget.appState.refreshAll();
                                    if (sheetCtx.mounted) Navigator.pop(sheetCtx);
                                    if (mounted) {
                                      ScaffoldMessenger.of(context).showSnackBar(
                                        const SnackBar(content: Text('Invite code claimed! Bonus hearts added.')),
                                      );
                                    }
                                  } catch (e) {
                                    setSheetState(() => claiming = false);
                                    if (mounted) {
                                      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
                                    }
                                  }
                                },
                          child: Text(claiming ? '...' : 'Claim'),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Future<void> _openFeedbackSheet() async {
    final msgCtrl = TextEditingController();
    int rating = 5;
    bool sending = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (sheetCtx, setSheetState) => Padding(
          padding: EdgeInsets.fromLTRB(20, 14, 20, 20 + MediaQuery.of(sheetCtx).viewInsets.bottom),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(999)),
                ),
              ),
              const SizedBox(height: 14),
              const Text(
                'Send Feedback',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
              ),
              const SizedBox(height: 4),
              const Text(
                'Tell us how we can make calls & host discovery better.',
                style: TextStyle(fontSize: 12, color: AppColors.textMuted),
              ),
              const SizedBox(height: 10),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [1, 2, 3, 4, 5].map((n) {
                  return IconButton(
                    onPressed: () => setSheetState(() => rating = n),
                    icon: Icon(
                      Icons.star_rounded,
                      size: 32,
                      color: rating >= n ? AppColors.coral : AppColors.border,
                    ),
                  );
                }).toList(),
              ),
              TextField(
                controller: msgCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  hintText: 'Share your feedback or suggestion...',
                ),
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: sending
                    ? null
                    : () async {
                        final text = msgCtrl.text.trim();
                        if (text.isEmpty) return;
                        setSheetState(() => sending = true);
                        try {
                          final t = widget.appState.token;
                          if (t != null && t != 'preview-demo-token') {
                            await widget.appState.authRepo.createSupportTicket(
                              t,
                              category: 'Account / Other',
                              subject: 'App Feedback ($rating★)',
                              message: text,
                            );
                          }
                          if (sheetCtx.mounted) Navigator.pop(sheetCtx);
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Thank you! Your feedback has been received.')),
                            );
                          }
                        } catch (e) {
                          setSheetState(() => sending = false);
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
                          }
                        }
                      },
                child: Text(sending ? 'Submitting...' : 'Submit Feedback'),
              ),
            ],
          ),
        ),
      ),
    );
    msgCtrl.dispose();
  }

  Future<void> _openHelpSupport() async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => _HelpSupportPage(appState: widget.appState),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;
    final me = appState.me!;
    final isFemale = me.isFemale;
    final favs = appState.favorites;
    final langOption = appState.languages.firstWhere(
      (l) => l.code == appState.selectedLanguage,
      orElse: () => appState.languages.first,
    );

    return RefreshIndicator(
      onRefresh: () => appState.refreshAll(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
        children: [
          const Text(
            'Profile',
            style: TextStyle(fontSize: 23, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
          ),
          const SizedBox(height: 14),

          // Hero Profile Identity Card (Large Photo + Edit Pencil Badge + Full Username)
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: AppColors.border),
              boxShadow: [
                BoxShadow(
                  color: AppColors.primaryPlum.withValues(alpha: 0.04),
                  blurRadius: 16,
                  offset: const Offset(0, 6),
                ),
              ],
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    GestureDetector(
                      onTap: _openEditProfile,
                      child: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Container(
                            padding: const EdgeInsets.all(3),
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.45), width: 2),
                            ),
                            child: AvatarArt(avatarId: me.avatarId, nickname: me.nickname, size: 72),
                          ),
                          Positioned(
                            right: -2,
                            bottom: -2,
                            child: Container(
                              width: 28,
                              height: 28,
                              decoration: BoxDecoration(
                                color: AppColors.accentViolet,
                                shape: BoxShape.circle,
                                border: Border.all(color: Colors.white, width: 2),
                              ),
                              child: const Icon(Icons.edit_rounded, size: 14, color: Colors.white),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            me.nickname,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primaryPlum,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            me.publicHandle,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textMuted,
                              fontFeatures: AppColors.tabularFigures,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                            decoration: BoxDecoration(
                              color: AppColors.softViolet,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.verified_rounded, size: 13, color: AppColors.onlineGreen),
                                const SizedBox(width: 4),
                                Flexible(
                                  child: Text(
                                    'Trust ${me.trustScore.toStringAsFixed(0)}/100',
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.accentVioletDark,
                                      fontFeatures: AppColors.tabularFigures,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: _openEditProfile,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                            decoration: BoxDecoration(
                              color: AppColors.softViolet,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: const Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.edit_outlined, size: 15, color: AppColors.accentViolet),
                                SizedBox(width: 4),
                                Text(
                                  'Edit',
                                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 6),
                        InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () {
                            Navigator.of(context).push<void>(
                              MaterialPageRoute<void>(
                                builder: (_) => UserProfilePage(appState: appState, userId: me.id),
                              ),
                            );
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: AppColors.background,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: AppColors.border),
                            ),
                            child: const Text(
                              'View Profile',
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                if (me.bio.trim().isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      me.bio,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, color: AppColors.textMuted, height: 1.35),
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),

          // Wallet & Add Coins Summary Card
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [AppColors.darkCallBg, Color(0xFF281A52)],
              ),
              borderRadius: BorderRadius.circular(22),
            ),
            child: Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    color: (isFemale ? AppColors.accentViolet : AppColors.coral).withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Icon(
                    isFemale ? Icons.currency_rupee_rounded : Icons.favorite_rounded,
                    color: isFemale ? const Color(0xFFC4B5FD) : AppColors.coral,
                    size: 21,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isFemale ? 'Host Payout Wallet' : 'Wallet Balance',
                        style: const TextStyle(color: Color(0xFFD6CEEB), fontSize: 11.5, fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        isFemale
                            ? '₹${(me.hostEarningsPaise / 100).toStringAsFixed(2)}'
                            : '${me.coinBalance} Hearts',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                          fontFeatures: AppColors.tabularFigures,
                        ),
                      ),
                    ],
                  ),
                ),
                ElevatedButton(
                  onPressed: widget.onOpenWalletTab,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: AppColors.primaryPlum,
                    minimumSize: const Size(98, 42),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  ),
                  child: Text(
                    isFemale ? 'Earnings' : '+ Add Hearts',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Favorites / Pinned Profiles Strip directly inside My Profile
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
                    Expanded(
                      child: Row(
                        children: [
                          Icon(
                            isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded,
                            size: 18,
                            color: isFemale ? AppColors.accentViolet : AppColors.coral,
                          ),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              isFemale ? 'Pinned Profiles (${favs.length})' : 'My Favorites (${favs.length})',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryPlum,
                                fontFeatures: AppColors.tabularFigures,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        TextButton(
                          onPressed: isFemale ? widget.onOpenAgainTab : widget.onOpenMeetTab,
                          style: TextButton.styleFrom(
                            minimumSize: Size.zero,
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          child: const Text('+ Add', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                        ),
                        if (favs.isNotEmpty)
                          TextButton(
                            onPressed: widget.onOpenFavsTab,
                            style: TextButton.styleFrom(
                              minimumSize: Size.zero,
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            ),
                            child: const Text('See all', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                          ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                if (favs.isEmpty)
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 12),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Text(
                      isFemale
                          ? 'No pinned callers yet. Tap + Add or Pin during a call.'
                          : 'No favorites added yet. Tap + Add to favorite hosts from Host Live.',
                      style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                    ),
                  )
                else
                  SizedBox(
                    height: 84,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: favs.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 10),
                      itemBuilder: (_, idx) {
                        final f = favs[idx];
                        return InkWell(
                          borderRadius: BorderRadius.circular(16),
                          onTap: () {
                            if (isFemale || !f.isOnline || f.isBusy) {
                              Navigator.of(context).push<void>(
                                MaterialPageRoute<void>(
                                  builder: (_) => UserProfilePage(appState: appState, userId: f.id),
                                ),
                              );
                            } else {
                              appState.startDirectCall(f.id, 'AUDIO');
                            }
                          },
                          child: Container(
                            width: 88,
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
                            decoration: BoxDecoration(
                              color: AppColors.background,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: f.isOnline ? AppColors.onlineGreen.withValues(alpha: 0.4) : AppColors.border,
                              ),
                            ),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Stack(
                                  children: [
                                    AvatarArt(avatarId: f.avatarId, nickname: f.nickname, size: 38),
                                    if (f.isOnline)
                                      Positioned(
                                        right: 0,
                                        bottom: 0,
                                        child: Container(
                                          width: 10,
                                          height: 10,
                                          decoration: BoxDecoration(
                                            color: AppColors.onlineGreen,
                                            shape: BoxShape.circle,
                                            border: Border.all(color: Colors.white, width: 1.5),
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                                const SizedBox(height: 5),
                                Text(
                                  f.nickname,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.primaryPlum,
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
          const SizedBox(height: 14),

          // Modern Customer-Friendly Menu Options Card
          Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              children: [
                _ProfileMenuTile(
                  icon: Icons.account_circle_outlined,
                  iconBg: AppColors.softViolet,
                  iconColor: AppColors.accentViolet,
                  title: 'My Profile, Reviews & Call Stats',
                  subtitle: 'View followers, ratings & talk stats',
                  onTap: () {
                    Navigator.of(context).push<void>(
                      MaterialPageRoute<void>(
                        builder: (_) => UserProfilePage(appState: appState, userId: me.id),
                      ),
                    );
                  },
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: isFemale ? Icons.auto_awesome_rounded : Icons.people_outline_rounded,
                  iconBg: isFemale ? AppColors.coralBg : AppColors.mintBg,
                  iconColor: isFemale ? AppColors.coral : AppColors.mintDark,
                  title: isFemale ? 'Private Vibes & Follow Requests' : 'Following Hosts',
                  subtitle: isFemale
                      ? (appState.pendingFollowRequestsCount > 0
                          ? '${appState.pendingFollowRequestsCount} pending request(s) waiting'
                          : 'Post 24h private Vibes & manage approved followers')
                      : 'Hosts you follow & private Vibes',
                  onTap: () {
                    Navigator.of(context).push<void>(
                      MaterialPageRoute<void>(
                        builder: (_) => FollowRequestsPage(appState: appState),
                      ),
                    );
                  },
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.manage_accounts_rounded,
                  iconBg: AppColors.softViolet,
                  iconColor: AppColors.accentViolet,
                  title: 'Edit Profile',
                  subtitle: 'Name, Photo, Date of birth (18+) & Bio',
                  onTap: _openEditProfile,
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.history_rounded,
                  iconBg: AppColors.softViolet,
                  iconColor: AppColors.accentViolet,
                  title: 'Recent Call History',
                  subtitle: '${appState.recentCalls.length} recent sessions',
                  onTap: widget.onOpenAgainTab ?? () {},
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.account_balance_wallet_rounded,
                  iconBg: AppColors.coralBg,
                  iconColor: AppColors.coral,
                  title: isFemale ? 'Earnings & UPI Payout' : 'Wallet & Add Hearts',
                  subtitle: isFemale ? 'Payout balance, daily streak & KYC' : 'Balance, coin packs & transactions',
                  onTap: widget.onOpenWalletTab ?? () {},
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.translate_rounded,
                  iconBg: AppColors.softViolet,
                  iconColor: AppColors.accentViolet,
                  title: 'Change Language',
                  subtitle: 'Call language: ${langOption.label} (${langOption.nativeName})',
                  onTap: _openLanguageSheet,
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.language_rounded,
                  iconBg: AppColors.mintBg,
                  iconColor: AppColors.mintDark,
                  title: 'App Language (English / മലയാളം)',
                  subtitle: appState.locale.languageCode == 'ml'
                      ? 'മലയാളം സജീവം · Tap to switch to English'
                      : 'English active · Tap to switch to മലയാളം',
                  onTap: () => appState.setAppLocale(appState.locale.languageCode == 'ml' ? 'en' : 'ml'),
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.settings_rounded,
                  iconBg: AppColors.background,
                  iconColor: AppColors.primaryPlum,
                  title: 'Account Settings',
                  subtitle: 'App language, blocked & delete account',
                  onTap: _openAccountSettings,
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.card_giftcard_rounded,
                  iconBg: AppColors.mintBg,
                  iconColor: AppColors.mintDark,
                  title: 'Invite & Earn Hearts',
                  subtitle: 'Share your invite code for bonus hearts',
                  onTap: _openReferralSheet,
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.rate_review_outlined,
                  iconBg: AppColors.coralBg,
                  iconColor: AppColors.coral,
                  title: 'Feedback',
                  subtitle: 'Rate your experience & share suggestions',
                  onTap: _openFeedbackSheet,
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.support_agent_rounded,
                  iconBg: AppColors.softViolet,
                  iconColor: AppColors.accentViolet,
                  title: 'Help & Support',
                  subtitle: '${appState.supportTickets.length} tickets · 24/7 assistance',
                  onTap: _openHelpSupport,
                ),
                const Divider(height: 1, indent: 60, color: AppColors.border),
                _ProfileMenuTile(
                  icon: Icons.policy_outlined,
                  iconBg: AppColors.mintBg,
                  iconColor: AppColors.mintDark,
                  title: 'Privacy, Terms & Safety',
                  subtitle: '18+ rules, data privacy & child safety policy',
                  onTap: () {
                    Navigator.of(context).push<void>(
                      MaterialPageRoute<void>(
                        builder: (_) => const LegalSafetyPage(),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),

          // Prominent Logout Button at the bottom
          SizedBox(
            height: 50,
            child: OutlinedButton.icon(
              onPressed: appState.logout,
              style: OutlinedButton.styleFrom(
                backgroundColor: AppColors.dangerBg,
                foregroundColor: AppColors.danger,
                side: BorderSide(color: AppColors.danger.withValues(alpha: 0.3)),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
              ),
              icon: const Icon(Icons.logout_rounded, size: 20),
              label: const Text('Logout', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
            ),
          ),
        ],
      ),
    );
  }
}

class _ProfileMenuTile extends StatelessWidget {
  const _ProfileMenuTile({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, size: 20, color: iconColor),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.textMuted),
          ],
        ),
      ),
    );
  }
}

/// Separate Edit Profile Page:
/// - Girls: Profile Photo upload (appears on Host Live cards)
/// - Boys & Girls: Full Name, Date of Birth (with strict < 18 rejection), Phone display, Short Bio
/// - NO Gender selector (locked after onboarding)
class EditProfilePage extends StatefulWidget {
  const EditProfilePage({super.key, required this.appState});

  final AppState appState;

  @override
  State<EditProfilePage> createState() => _EditProfilePageState();
}

class _EditProfilePageState extends State<EditProfilePage> {
  final _nameCtrl = TextEditingController();
  final _bioCtrl = TextEditingController();
  final _dobCtrl = TextEditingController();
  DateTime? _selectedDob;
  String? _pendingAvatarId;
  String? _pendingVoiceIntroUrl;
  AudioRecorder? _voiceRecorder;
  AudioPlayer? _previewPlayer;
  Timer? _recordTimer;
  bool _recordingVoice = false;
  bool _playingVoicePreview = false;
  int _recordSeconds = 0;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final me = widget.appState.me;
    _nameCtrl.text = me?.nickname ?? '';
    _bioCtrl.text = me?.bio ?? '';
    _pendingAvatarId = me?.avatarId;
    _pendingVoiceIntroUrl = me?.voiceIntroUrl;
    _loadSavedDob();
  }

  Future<void> _loadSavedDob() async {
    final id = widget.appState.me?.id;
    if (id == null) return;
    final prefs = await SharedPreferences.getInstance();
    final iso = prefs.getString('wt_dob_$id');
    if (iso != null && mounted) {
      final parsed = DateTime.tryParse(iso);
      if (parsed != null) {
        setState(() {
          _selectedDob = parsed;
          _dobCtrl.text = _formatDob(parsed);
        });
      }
    }
  }

  String _formatDob(DateTime d) {
    final dd = d.day.toString().padLeft(2, '0');
    final mm = d.month.toString().padLeft(2, '0');
    return '$dd/$mm/${d.year}';
  }

  int _calculateAge(DateTime dob, [DateTime? now]) {
    final today = now ?? DateTime.now();
    var age = today.year - dob.year;
    if (today.month < dob.month || (today.month == dob.month && today.day < dob.day)) {
      age--;
    }
    return age;
  }

  DateTime? _parseDobInput(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return _selectedDob;
    final match = RegExp(r'^(\d{1,2})/(\d{1,2})/(\d{4})$').firstMatch(trimmed);
    if (match != null) {
      final d = int.tryParse(match.group(1)!);
      final m = int.tryParse(match.group(2)!);
      final y = int.tryParse(match.group(3)!);
      if (d != null && m != null && y != null && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return DateTime(y, m, d);
      }
    }
    return DateTime.tryParse(trimmed);
  }

  Future<void> _pickDob() async {
    final now = DateTime.now();
    final initial = _selectedDob ?? DateTime(now.year - 22, now.month, now.day);
    final picked = await showDatePicker(
      context: context,
      initialDate: initial.isAfter(now) ? now : initial,
      firstDate: DateTime(1930),
      lastDate: now,
    );
    if (picked != null && mounted) {
      setState(() {
        _selectedDob = picked;
        _dobCtrl.text = _formatDob(picked);
        _error = _calculateAge(picked) < 18
            ? 'You must be 18+ years old to use CareNlove. Under-18 profiles are rejected.'
            : null;
      });
    }
  }

  Future<({Uint8List bytes, String ext})?> _compressImageIfNeeded(Uint8List rawBytes, String originalName) async {
    final fallbackExt = originalName.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
    if (rawBytes.length <= 240000) {
      return (bytes: rawBytes, ext: fallbackExt);
    }
    for (final width in [256, 180, 128]) {
      try {
        final codec = await ui.instantiateImageCodec(rawBytes, targetWidth: width);
        final frame = await codec.getNextFrame();
        final data = await frame.image.toByteData(format: ui.ImageByteFormat.png);
        frame.image.dispose();
        codec.dispose();
        if (data != null) {
          final pngBytes = data.buffer.asUint8List();
          if (pngBytes.length <= 240000) {
            return (bytes: pngBytes, ext: 'png');
          }
        }
      } catch (_) {
        break;
      }
    }
    return null;
  }

  Future<void> _pickPhoto() async {
    try {
      final picker = ImagePicker();
      final file = await picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 400,
        maxHeight: 400,
        imageQuality: 75,
      );
      if (file == null) return;
      final rawBytes = await file.readAsBytes();
      final processed = await _compressImageIfNeeded(rawBytes, file.name);
      if (processed == null) {
        if (mounted) {
          setState(() => _error = 'Please choose a smaller image (under 240 KB).');
        }
        return;
      }
      final b64 = base64Encode(processed.bytes);
      if (mounted) {
        setState(() {
          _pendingAvatarId = 'data:image/${processed.ext};base64,$b64';
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _error = 'Unable to pick photo: $e');
      }
    }
  }

  Future<void> _toggleVoiceRecord() async {
    if (_recordingVoice) {
      await _stopVoiceRecord();
      return;
    }
    try {
      final recorder = _voiceRecorder ??= AudioRecorder();
      final allowed = await recorder.hasPermission();
      if (!allowed) {
        if (mounted) setState(() => _error = 'Allow microphone permission to record your 15s voice intro.');
        return;
      }
      String pathArg = '';
      if (!kIsWeb) {
        final dir = await getTemporaryDirectory();
        pathArg = '${dir.path}/carenlove_voice_intro_${DateTime.now().millisecondsSinceEpoch}.m4a';
      }
      await recorder.start(
        const RecordConfig(
          encoder: kIsWeb ? AudioEncoder.opus : AudioEncoder.aacLc,
          bitRate: 24000,
          sampleRate: 22050,
          numChannels: 1,
        ),
        path: pathArg,
      );
      _recordTimer?.cancel();
      if (mounted) {
        setState(() {
          _recordingVoice = true;
          _recordSeconds = 0;
          _error = null;
        });
      }
      _recordTimer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted) {
          t.cancel();
          return;
        }
        setState(() => _recordSeconds += 1);
        if (_recordSeconds >= 15) {
          _stopVoiceRecord();
        }
      });
    } catch (e) {
      if (mounted) setState(() => _error = 'Could not start recording: $e');
    }
  }

  Future<void> _stopVoiceRecord() async {
    _recordTimer?.cancel();
    _recordTimer = null;
    try {
      final recordedPath = await _voiceRecorder?.stop();
      if (mounted) setState(() => _recordingVoice = false);
      if (recordedPath == null || recordedPath.isEmpty) return;

      if (recordedPath.startsWith('data:')) {
        if (mounted) setState(() => _pendingVoiceIntroUrl = recordedPath);
        return;
      }
      final bytes = await XFile(recordedPath).readAsBytes();
      if (bytes.length > 240000) {
        if (mounted) {
          setState(() => _error = 'Voice clip exceeded 240 KB. Please keep it within 15 seconds.');
        }
        return;
      }
      final b64 = base64Encode(bytes);
      const mime = kIsWeb ? 'audio/webm' : 'audio/mp4';
      if (mounted) {
        setState(() {
          _pendingVoiceIntroUrl = 'data:$mime;base64,$b64';
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _recordingVoice = false;
          _error = 'Failed to save voice clip: $e';
        });
      }
    }
  }

  Future<void> _togglePreviewVoice() async {
    final src = _pendingVoiceIntroUrl;
    if (src == null || src.isEmpty) return;
    try {
      final player = _previewPlayer ??= AudioPlayer();
      if (_playingVoicePreview) {
        await player.stop();
        if (mounted) setState(() => _playingVoicePreview = false);
        return;
      }
      player.onPlayerComplete.listen((_) {
        if (mounted) setState(() => _playingVoicePreview = false);
      });
      if (src.startsWith('data:')) {
        final commaIdx = src.indexOf(',');
        if (commaIdx > 0) {
          final bytes = base64Decode(src.substring(commaIdx + 1));
          await player.play(BytesSource(bytes));
        }
      } else {
        await player.play(UrlSource(src));
      }
      if (mounted) setState(() => _playingVoicePreview = true);
    } catch (_) {
      if (mounted) setState(() => _playingVoicePreview = false);
    }
  }

  Future<void> _save() async {
    final name = _nameCtrl.text.trim();
    if (name.length < 2) {
      setState(() => _error = 'Enter your name (at least 2 characters).');
      return;
    }

    final dob = _parseDobInput(_dobCtrl.text);
    if (_dobCtrl.text.trim().isNotEmpty && dob == null) {
      setState(() => _error = 'Enter a valid Date of Birth (DD/MM/YYYY).');
      return;
    }
    if (dob != null && _calculateAge(dob) < 18) {
      setState(() => _error = 'You must be 18+ years old to use CareNlove. Under-18 profiles are rejected.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      if (dob != null && widget.appState.me != null) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('wt_dob_${widget.appState.me!.id}', dob.toIso8601String());
      }
      await widget.appState.saveProfileDetails(
        nickname: name,
        bio: _bioCtrl.text.trim(),
        avatarId: _pendingAvatarId,
        voiceIntroUrl: _pendingVoiceIntroUrl,
      );
      if (mounted) {
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Profile updated successfully!')),
        );
      }
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  void dispose() {
    _recordTimer?.cancel();
    _voiceRecorder?.dispose();
    _previewPlayer?.dispose();
    _nameCtrl.dispose();
    _bioCtrl.dispose();
    _dobCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.appState.me!;
    final isFemale = me.isFemale;
    final hasUploadedPhoto = (_pendingAvatarId ?? '').startsWith('data:image/') ||
        (_pendingAvatarId ?? '').startsWith('https://');

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text('Edit Profile', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.fromLTRB(20, 22, 20, 20),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFFF5F0FF), Color(0xFFFFFFFF)],
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                      ),
                      borderRadius: BorderRadius.circular(26),
                      border: Border.all(color: AppColors.border),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primaryPlum.withValues(alpha: 0.05),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Column(
                      children: [
                        GestureDetector(
                          onTap: _pickPhoto,
                          child: Stack(
                            clipBehavior: Clip.none,
                            children: [
                              Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  gradient: const LinearGradient(
                                    colors: [AppColors.accentViolet, AppColors.coral],
                                    begin: Alignment.topLeft,
                                    end: Alignment.bottomRight,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: AppColors.accentViolet.withValues(alpha: 0.2),
                                      blurRadius: 14,
                                      offset: const Offset(0, 5),
                                    ),
                                  ],
                                ),
                                child: Container(
                                  padding: const EdgeInsets.all(2.5),
                                  decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                                  child: AvatarArt(
                                    avatarId: _pendingAvatarId ?? me.avatarId,
                                    nickname: _nameCtrl.text.trim().isEmpty ? me.nickname : _nameCtrl.text.trim(),
                                    size: 92,
                                  ),
                                ),
                              ),
                              Positioned(
                                right: -2,
                                bottom: -2,
                                child: Container(
                                  width: 34,
                                  height: 34,
                                  decoration: BoxDecoration(
                                    color: AppColors.primaryPlum,
                                    shape: BoxShape.circle,
                                    border: Border.all(color: Colors.white, width: 2.5),
                                  ),
                                  child: const Icon(Icons.camera_alt_rounded, size: 16, color: Colors.white),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          alignment: WrapAlignment.center,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            ElevatedButton.icon(
                              onPressed: _pickPhoto,
                              icon: const Icon(Icons.upload_rounded, size: 17),
                              label: Text(hasUploadedPhoto ? 'Change Photo' : 'Upload Photo'),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.accentViolet,
                                foregroundColor: Colors.white,
                                minimumSize: const Size(152, 42),
                                padding: const EdgeInsets.symmetric(horizontal: 18),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              ),
                            ),
                            if (hasUploadedPhoto)
                              OutlinedButton(
                                onPressed: () => setState(() => _pendingAvatarId = isFemale ? 'av-2' : 'av-1'),
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(88, 42),
                                  padding: const EdgeInsets.symmetric(horizontal: 14),
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                ),
                                child: const Text('Remove'),
                              ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                          decoration: BoxDecoration(
                            color: AppColors.softViolet,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            isFemale
                                ? '${me.publicHandle} · Host Live Profile'
                                : '${me.publicHandle} · Private Caller Alias',
                            textAlign: TextAlign.center,
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.accentVioletDark),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),

                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(26),
                      border: Border.all(color: AppColors.border),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primaryPlum.withValues(alpha: 0.04),
                          blurRadius: 12,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: AppColors.softViolet,
                                borderRadius: BorderRadius.circular(11),
                              ),
                              child: const Icon(Icons.badge_outlined, size: 18, color: AppColors.accentViolet),
                            ),
                            const SizedBox(width: 10),
                            const Text(
                              'Profile Details',
                              style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        TextField(
                          controller: _nameCtrl,
                          maxLength: 24,
                          decoration: InputDecoration(
                            labelText: 'Full Name / Username',
                            hintText: 'Enter your display name',
                            filled: true,
                            fillColor: AppColors.background,
                            prefixIcon: const Icon(Icons.person_outline_rounded, size: 19, color: AppColors.accentViolet),
                            counterText: '',
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(color: AppColors.border),
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(color: AppColors.border),
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        TextField(
                          controller: _dobCtrl,
                          keyboardType: TextInputType.datetime,
                          decoration: InputDecoration(
                            labelText: 'Date of Birth (18+ required)',
                            hintText: 'DD/MM/YYYY',
                            filled: true,
                            fillColor: AppColors.background,
                            prefixIcon: const Icon(Icons.cake_outlined, size: 19, color: AppColors.accentViolet),
                            suffixIcon: IconButton(
                              tooltip: 'Pick Date of Birth',
                              onPressed: _pickDob,
                              icon: const Icon(Icons.calendar_today_rounded, size: 18, color: AppColors.accentViolet),
                            ),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(color: AppColors.border),
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(color: AppColors.border),
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                          decoration: BoxDecoration(
                            color: AppColors.background,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.phone_android_rounded, size: 19, color: AppColors.textMuted),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'Private Account Login',
                                      style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      (me.phone ?? '').startsWith('google:')
                                          ? 'Google Account (Private)'
                                          : (me.phone ?? 'Verified via OTP (Private)'),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.primaryPlum,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                decoration: BoxDecoration(
                                  color: AppColors.mintBg,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(Icons.verified_user_rounded, size: 13, color: AppColors.mintDark),
                                    SizedBox(width: 4),
                                    Text(
                                      'Verified',
                                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.mintDark),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),
                        TextField(
                          controller: _bioCtrl,
                          maxLength: 160,
                          maxLines: 3,
                          decoration: InputDecoration(
                            labelText: 'Short Bio',
                            hintText: 'Interests, languages or topics...',
                            alignLabelWithHint: true,
                            filled: true,
                            fillColor: AppColors.background,
                            prefixIcon: const Padding(
                              padding: EdgeInsets.only(bottom: 36),
                              child: Icon(Icons.notes_rounded, size: 19, color: AppColors.accentViolet),
                            ),
                            counterText: '',
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(color: AppColors.border),
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(color: AppColors.border),
                            ),
                          ),
                        ),
                        if (isFemale) ...[
                          const SizedBox(height: 16),
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: AppColors.background,
                              borderRadius: BorderRadius.circular(18),
                              border: Border.all(color: AppColors.border),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  children: [
                                    const Icon(Icons.mic_rounded, size: 18, color: AppColors.accentViolet),
                                    const SizedBox(width: 8),
                                    const Expanded(
                                      child: Text(
                                        '15s Voice Intro (Host Live)',
                                        style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800),
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                      decoration: BoxDecoration(
                                        color: _recordingVoice
                                            ? AppColors.dangerBg
                                            : (_pendingVoiceIntroUrl != null ? AppColors.mintBg : Colors.white),
                                        borderRadius: BorderRadius.circular(999),
                                      ),
                                      child: Text(
                                        _recordingVoice
                                            ? '0:${_recordSeconds.toString().padLeft(2, '0')} / 0:15'
                                            : (_pendingVoiceIntroUrl != null ? 'Recorded' : '0:15 max'),
                                        style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w800,
                                          color: _recordingVoice
                                              ? AppColors.danger
                                              : (_pendingVoiceIntroUrl != null ? AppColors.mintDark : AppColors.textMuted),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                const Text(
                                  'Record a friendly 15-second greeting so callers can hear your voice before dialing.',
                                  style: TextStyle(fontSize: 11.5, color: AppColors.textMuted, height: 1.35),
                                ),
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    ElevatedButton.icon(
                                      onPressed: _toggleVoiceRecord,
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: _recordingVoice ? AppColors.danger : AppColors.accentViolet,
                                        minimumSize: const Size(150, 40),
                                        padding: const EdgeInsets.symmetric(horizontal: 14),
                                      ),
                                      icon: Icon(_recordingVoice ? Icons.stop_rounded : Icons.mic_rounded, size: 17),
                                      label: Text(_recordingVoice ? 'Stop (${15 - _recordSeconds}s)' : 'Record 15s Intro'),
                                    ),
                                    if (_pendingVoiceIntroUrl != null && !_recordingVoice)
                                      OutlinedButton.icon(
                                        onPressed: _togglePreviewVoice,
                                        style: OutlinedButton.styleFrom(
                                          minimumSize: const Size(100, 40),
                                          padding: const EdgeInsets.symmetric(horizontal: 14),
                                        ),
                                        icon: Icon(
                                          _playingVoicePreview ? Icons.stop_rounded : Icons.play_arrow_rounded,
                                          size: 18,
                                        ),
                                        label: Text(_playingVoicePreview ? 'Stop' : 'Play'),
                                      ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                        if (_error != null) ...[
                          const SizedBox(height: 14),
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: AppColors.dangerBg,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Text(
                              _error!,
                              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.danger),
                            ),
                          ),
                        ],
                        const SizedBox(height: 18),
                        SizedBox(
                          height: 50,
                          child: ElevatedButton(
                            onPressed: _saving ? null : _save,
                            child: Text(_saving ? 'Saving...' : 'Save Changes'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _AccountSettingsPage extends StatefulWidget {
  const _AccountSettingsPage({required this.appState});

  final AppState appState;

  @override
  State<_AccountSettingsPage> createState() => _AccountSettingsPageState();
}

class _AccountSettingsPageState extends State<_AccountSettingsPage> {
  Future<void> _requestDeletion() async {
    final me = widget.appState.me;
    if (me == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Request Account Deletion?'),
        content: const Text(
          'This queues full deletion of your alias profile and private number within 72 hours (excluding statutory tax records).',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
            child: const Text('Confirm Deletion'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    if (widget.appState.token != 'preview-demo-token') {
      await widget.appState.authRepo.submitDeletionRequest(
        phoneOrHandle: me.phone ?? me.publicHandle,
        reason: 'User requested in-app account deletion',
      );
    }
    if (mounted) Navigator.pop(context);
    await widget.appState.logout();
  }

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text('Account Settings', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: ListenableBuilder(
          listenable: appState,
          builder: (context, _) => SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 540),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: AppColors.border),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.primaryPlum.withValues(alpha: 0.04),
                            blurRadius: 12,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: AppColors.softViolet,
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: const Icon(Icons.translate_rounded, size: 18, color: AppColors.accentViolet),
                              ),
                              const SizedBox(width: 10),
                              const Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'App Interface Language',
                                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                                    ),
                                    Text(
                                      'Choose English or Malayalam across navigation & labels.',
                                      style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          SegmentedButton<String>(
                            segments: const [
                              ButtonSegment(value: 'en', label: Text('English (EN)')),
                              ButtonSegment(value: 'ml', label: Text('മലയാളം (ML)')),
                            ],
                            selected: {appState.locale.languageCode},
                            onSelectionChanged: (v) => appState.setAppLocale(v.first),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),

                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: AppColors.coral.withValues(alpha: 0.12),
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: const Icon(Icons.block_rounded, size: 18, color: AppColors.coral),
                              ),
                              const SizedBox(width: 10),
                              const Expanded(
                                child: Text(
                                  'Blocked Accounts',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                                decoration: BoxDecoration(
                                  color: AppColors.softViolet,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  '${appState.safetyBlocks.length}',
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.accentVioletDark),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'Blocked users cannot call or message your alias.',
                            style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                          ),
                          const SizedBox(height: 12),
                          if (appState.safetyBlocks.isEmpty)
                            Container(
                              padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 14),
                              decoration: BoxDecoration(
                                color: AppColors.background,
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: const Row(
                                children: [
                                  Icon(Icons.verified_user_outlined, size: 18, color: AppColors.mint),
                                  SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      'No blocked accounts right now.',
                                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                                    ),
                                  ),
                                ],
                              ),
                            )
                          else
                            ...appState.safetyBlocks.map(
                              (b) => Container(
                                margin: const EdgeInsets.only(bottom: 8),
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                                decoration: BoxDecoration(
                                  color: AppColors.background,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        (b['blocked_nickname'] as String?) ?? 'Blocked user',
                                        style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                                      ),
                                    ),
                                    TextButton(
                                      onPressed: () async {
                                        if (appState.token != null && b['blocked_id'] is String) {
                                          await appState.callRepo.unblockUser(appState.token!, b['blocked_id'] as String);
                                          await appState.refreshAll();
                                        }
                                      },
                                      child: const Text('Unblock'),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),

                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: AppColors.mintBg,
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: const Icon(Icons.shield_outlined, size: 18, color: AppColors.mintDark),
                              ),
                              const SizedBox(width: 10),
                              const Expanded(
                                child: Text(
                                  'Privacy, Terms & Child Safety (18+)',
                                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'CareNlove is strictly 18+. Real phone numbers and UPI/PAN details are never shown to other users. Zero tolerance for nudity, harassment, or CSAE.',
                            style: TextStyle(fontSize: 12, color: AppColors.textMuted, height: 1.4),
                          ),
                          const SizedBox(height: 12),
                          for (final item in const [
                            (label: 'Privacy Policy', tab: LegalSafetyTab.privacy, icon: Icons.privacy_tip_outlined),
                            (label: 'Terms of Use', tab: LegalSafetyTab.terms, icon: Icons.description_outlined),
                            (label: '18+ Child Safety', tab: LegalSafetyTab.childSafety, icon: Icons.verified_user_outlined),
                          ])
                            Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: Material(
                                color: AppColors.background,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(14),
                                  side: const BorderSide(color: AppColors.border),
                                ),
                                clipBehavior: Clip.antiAlias,
                                child: ListTile(
                                  dense: true,
                                  leading: Icon(item.icon, size: 18, color: AppColors.accentViolet),
                                  title: Text(
                                    item.label,
                                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                                  ),
                                  trailing: const Icon(Icons.chevron_right_rounded, size: 18, color: AppColors.textMuted),
                                  onTap: () {
                                    Navigator.of(context).push<void>(
                                      MaterialPageRoute<void>(
                                        builder: (_) => LegalSafetyPage(initialTab: item.tab),
                                      ),
                                    );
                                  },
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),

                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: AppColors.dangerBg,
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: AppColors.danger.withValues(alpha: 0.28)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Text(
                            'Delete Account & Data',
                            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.danger),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'Queues removal of your alias, profile photo, and private phone number within 72 hours.',
                            style: TextStyle(fontSize: 12, color: AppColors.peachText, height: 1.35),
                          ),
                          const SizedBox(height: 14),
                          SizedBox(
                            height: 48,
                            child: OutlinedButton.icon(
                              onPressed: _requestDeletion,
                              style: OutlinedButton.styleFrom(
                                backgroundColor: Colors.white,
                                foregroundColor: AppColors.danger,
                                side: BorderSide(color: AppColors.danger.withValues(alpha: 0.35)),
                              ),
                              icon: const Icon(Icons.delete_forever_outlined),
                              label: const Text('Delete Account & Data'),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _HelpSupportPage extends StatefulWidget {
  const _HelpSupportPage({required this.appState});

  final AppState appState;

  @override
  State<_HelpSupportPage> createState() => _HelpSupportPageState();
}

class _HelpSupportPageState extends State<_HelpSupportPage> {
  final _subCtrl = TextEditingController();
  final _msgCtrl = TextEditingController();
  String _category = 'Account / Other';
  bool _sending = false;

  @override
  void dispose() {
    _subCtrl.dispose();
    _msgCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = widget.appState.token;
    if (t == null || _subCtrl.text.trim().isEmpty || _msgCtrl.text.trim().isEmpty) return;
    setState(() => _sending = true);
    try {
      if (t != 'preview-demo-token') {
        await widget.appState.authRepo.createSupportTicket(
          t,
          category: _category,
          subject: _subCtrl.text.trim(),
          message: _msgCtrl.text.trim(),
        );
        await widget.appState.refreshAll();
      }
      _subCtrl.clear();
      _msgCtrl.clear();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Support ticket sent!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tickets = widget.appState.supportTickets;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text('Help & Support', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 540),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Text(
                          'Create Support Ticket',
                          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                        ),
                        const SizedBox(height: 14),
                        DropdownButtonFormField<String>(
                          initialValue: _category,
                          items: const [
                            DropdownMenuItem(value: 'Payment / Hearts', child: Text('Payment / Hearts')),
                            DropdownMenuItem(value: 'Host KYC / Payout', child: Text('Host KYC / Payout')),
                            DropdownMenuItem(value: 'Call Quality', child: Text('Call Quality')),
                            DropdownMenuItem(value: 'Account / Other', child: Text('Account / Other')),
                          ],
                          onChanged: (v) {
                            if (v != null) setState(() => _category = v);
                          },
                          decoration: const InputDecoration(labelText: 'Category'),
                        ),
                        const SizedBox(height: 12),
                        TextField(controller: _subCtrl, decoration: const InputDecoration(labelText: 'Subject')),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _msgCtrl,
                          maxLines: 3,
                          decoration: const InputDecoration(labelText: 'Message', alignLabelWithHint: true),
                        ),
                        const SizedBox(height: 16),
                        SizedBox(
                          height: 50,
                          child: ElevatedButton(
                            onPressed: _sending ? null : _submit,
                            child: Text(_sending ? 'Sending...' : 'Send Ticket'),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  const SectionHeader(title: 'Your Tickets'),
                  const SizedBox(height: 10),
                  if (tickets.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: const Text(
                        'No support tickets yet.',
                        style: TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                      ),
                    )
                  else
                    ...tickets.map(
                      (tk) => Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${tk.category}: ${tk.subject}',
                                    style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    tk.adminReply ?? tk.message,
                                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                              decoration: BoxDecoration(
                                color: AppColors.softViolet,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                tk.status,
                                style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
