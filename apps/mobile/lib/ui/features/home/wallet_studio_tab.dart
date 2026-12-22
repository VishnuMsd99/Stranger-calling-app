import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/wallet_models.dart';
import '../../core/widgets.dart';

class WalletStudioTab extends StatefulWidget {
  const WalletStudioTab({super.key, required this.appState});

  final AppState appState;

  @override
  State<WalletStudioTab> createState() => _WalletStudioTabState();
}

class _WalletStudioTabState extends State<WalletStudioTab> {
  final _promoCtrl = TextEditingController();
  final _upiCtrl = TextEditingController();
  final _panCtrl = TextEditingController();
  final _hoursCtrl = TextEditingController();
  String? _selectedPackId;
  int _calcMins = 60;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _hoursCtrl.text = widget.appState.me?.availabilityHours ?? '';
    if (widget.appState.packs.isNotEmpty) {
      _selectedPackId = widget.appState.packs.length > 1
          ? widget.appState.packs[1].id
          : widget.appState.packs.first.id;
    }
  }

  @override
  void dispose() {
    _promoCtrl.dispose();
    _upiCtrl.dispose();
    _panCtrl.dispose();
    _hoursCtrl.dispose();
    super.dispose();
  }

  Future<void> _claimCheckin() async {
    final t = widget.appState.token;
    if (t == null) return;
    setState(() => _busy = true);
    try {
      if (t == 'preview-demo-token') {
        widget.appState.addCoinsLocally(15);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('+15 daily coins added! Balance: ${widget.appState.me?.coinBalance ?? 0}')),
          );
        }
        return;
      }
      final res = await widget.appState.walletRepo.claimDailyCheckin(t);
      if (res['coinBalance'] is num) {
        widget.appState.updateCoinBalanceLocally((res['coinBalance'] as num).toInt());
      }
      await widget.appState.refreshAll();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Daily check-in claimed!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _claimStreak() async {
    final t = widget.appState.token;
    if (t == null) return;
    setState(() => _busy = true);
    try {
      await widget.appState.walletRepo.claimHostStreak(t);
      await widget.appState.refreshAll();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Daily streak bonus added!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _buyPack(CoinPack pack) async {
    final t = widget.appState.token;
    if (t == null) return;
    setState(() => _busy = true);
    try {
      if (t == 'preview-demo-token') {
        widget.appState.addCoinsLocally(pack.totalCoins);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                '${pack.totalCoins} coins recharged (₹${pack.priceInr})! Balance: ${widget.appState.me?.coinBalance ?? 0}',
              ),
            ),
          );
        }
        return;
      }
      final order = await widget.appState.walletRepo.createOrder(t, pack.id);
      if (order['provider'] == 'RAZORPAY') {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Complete Razorpay/Play checkout on call.webtooliner.com for live INR orders.')),
          );
        }
        return;
      }
      final verified = await widget.appState.walletRepo.verifyOrder(
        t,
        orderId: (order['orderId'] as String?) ?? '',
        providerOrderId: (order['providerOrderId'] as String?) ?? '',
        providerPaymentId: 'pay_mobile_dev_${DateTime.now().millisecondsSinceEpoch}',
      );
      if (verified['coinBalance'] is num) {
        widget.appState.updateCoinBalanceLocally((verified['coinBalance'] as num).toInt());
      } else {
        widget.appState.addCoinsLocally(pack.totalCoins);
      }
      await widget.appState.refreshAll();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${pack.totalCoins} coins added!')));
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _claimPromo() async {
    final t = widget.appState.token;
    if (t == null || _promoCtrl.text.trim().isEmpty) return;
    setState(() => _busy = true);
    try {
      if (t == 'preview-demo-token') {
        widget.appState.addCoinsLocally(50);
        _promoCtrl.clear();
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Promo applied (+50 coins)! Balance: ${widget.appState.me?.coinBalance ?? 0}')),
          );
        }
        return;
      }
      final res = await widget.appState.walletRepo.claimPromo(t, _promoCtrl.text.trim());
      _promoCtrl.clear();
      if (res['coinBalance'] is num) {
        widget.appState.updateCoinBalanceLocally((res['coinBalance'] as num).toInt());
      }
      await widget.appState.refreshAll();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Promo claimed!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitKyc() async {
    final t = widget.appState.token;
    if (t == null) return;
    setState(() => _busy = true);
    try {
      await widget.appState.authRepo.submitKyc(
        t,
        upiId: _upiCtrl.text.trim(),
        panNumber: _panCtrl.text.trim().toUpperCase(),
      );
      await widget.appState.refreshAll();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('KYC submitted for review!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestPayout(int availablePaise) async {
    final t = widget.appState.token;
    if (t == null) return;
    setState(() => _busy = true);
    try {
      await widget.appState.walletRepo.requestPayout(
        t,
        upiId: _upiCtrl.text.trim(),
        amountPaise: availablePaise,
      );
      await widget.appState.refreshAll();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Payout requested!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;
    final me = appState.me!;
    final summary = appState.walletSummary;
    final packs = appState.packs;
    final selectedPack = packs.isEmpty
        ? null
        : packs.firstWhere((p) => p.id == _selectedPackId, orElse: () => packs.first);

    final audioPerMin = appState.rates.audioCoinsPerMin > 0 ? appState.rates.audioCoinsPerMin : 120;
    final videoPerMin = appState.rates.videoCoinsPerMin > 0 ? appState.rates.videoCoinsPerMin : 300;
    final audioMins = (me.coinBalance / audioPerMin).floor();
    final videoMins = (me.coinBalance / videoPerMin).floor();
    final transactions = summary?.transactions ?? const <WalletTransactionItem>[];

    final content = RefreshIndicator(
      onRefresh: () => appState.refreshAll(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
        children: [
          if (me.isMale) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                const Text(
                  'Wallet',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: AppColors.softViolet,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      'Audio ${(audioPerMin / 60).round()}c/s · Video ${(videoPerMin / 60).round()}c/s',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.accentVioletDark,
                        fontFeatures: AppColors.tabularFigures,
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),

            // Compact Midnight-Plum Wallet Vault Card
            Container(
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [AppColors.darkCallBg, Color(0xFF281952)],
                ),
                borderRadius: BorderRadius.circular(22),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.primaryPlum.withValues(alpha: 0.16),
                    blurRadius: 16,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Stack(
                children: [
                  Positioned(
                    right: -28,
                    top: -28,
                    child: Container(
                      width: 108,
                      height: 108,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppColors.accentViolet.withValues(alpha: 0.22),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Expanded(
                              child: Text(
                                'Available Balance',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  color: Color(0xFFD6CEEB),
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: AppColors.mint.withValues(alpha: 0.18),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: AppColors.mint.withValues(alpha: 0.35)),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.verified_user_rounded, size: 11, color: AppColors.mint),
                                  SizedBox(width: 4),
                                  Text(
                                    'UPI Secured',
                                    style: TextStyle(
                                      color: Color(0xFFD1FAE5),
                                      fontSize: 10,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Expanded(
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerLeft,
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.baseline,
                                  textBaseline: TextBaseline.alphabetic,
                                  children: [
                                    Text(
                                      '${me.coinBalance}',
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 28,
                                        fontWeight: FontWeight.w800,
                                        height: 1.05,
                                        fontFeatures: AppColors.tabularFigures,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    const Text(
                                      'Coins',
                                      style: TextStyle(
                                        color: Color(0xFFD6CEEB),
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                '₹${((me.coinBalance * 11) / 100).toStringAsFixed(2)} INR',
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                  fontFeatures: AppColors.tabularFigures,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.08),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(Icons.call_rounded, size: 13, color: AppColors.mint),
                                    const SizedBox(width: 5),
                                    Flexible(
                                      child: Text(
                                        'Audio ~$audioMins min',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          fontFeatures: AppColors.tabularFigures,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.08),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(Icons.videocam_rounded, size: 14, color: Color(0xFFC4B5FD)),
                                    const SizedBox(width: 5),
                                    Flexible(
                                      child: Text(
                                        'Video ~$videoMins min',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          fontFeatures: AppColors.tabularFigures,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        if (summary?.dailyCheckin != null) ...[
                          const SizedBox(height: 10),
                          SizedBox(
                            width: double.infinity,
                            height: 38,
                            child: ElevatedButton.icon(
                              onPressed: (summary!.dailyCheckin!.claimedToday || _busy) ? null : _claimCheckin,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.mint,
                                foregroundColor: Colors.white,
                                disabledBackgroundColor: Colors.white.withValues(alpha: 0.14),
                                disabledForegroundColor: const Color(0xFFD1FAE5),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                              ),
                              icon: Icon(
                                summary.dailyCheckin!.claimedToday
                                    ? Icons.check_circle_rounded
                                    : Icons.card_giftcard_rounded,
                                size: 15,
                              ),
                              label: Text(
                                summary.dailyCheckin!.claimedToday
                                    ? 'Checked in today · Streak ${summary.dailyCheckin!.streakCount}'
                                    : 'Claim Daily Free Coins',
                                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            const Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Add Coins',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                SizedBox(width: 8),
                Flexible(
                  child: Text(
                    'Tap pack · Pay below',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),

            if (packs.isNotEmpty) ...[
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  childAspectRatio: 1.56,
                ),
                itemCount: packs.length,
                itemBuilder: (_, idx) {
                  final pack = packs[idx];
                  final selected = selectedPack?.id == pack.id;
                  final isBestValue = pack.priceInr >= 299 || idx == 2;
                  final isPopular = !isBestValue && (idx == 1 || pack.bonusCoins > 0);

                  return InkWell(
                    borderRadius: BorderRadius.circular(18),
                    onTap: () => setState(() => _selectedPackId = pack.id),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 160),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: selected ? AppColors.softViolet : Colors.white,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(
                          color: selected ? AppColors.accentViolet : AppColors.border,
                          width: selected ? 2 : 1,
                        ),
                        boxShadow: selected
                            ? [
                                BoxShadow(
                                  color: AppColors.accentViolet.withValues(alpha: 0.12),
                                  blurRadius: 10,
                                  offset: const Offset(0, 4),
                                ),
                              ]
                            : null,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            crossAxisAlignment: CrossAxisAlignment.center,
                            children: [
                              Expanded(
                                child: FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerLeft,
                                  child: Text(
                                    '₹${pack.priceInr}',
                                    style: const TextStyle(
                                      fontSize: 19,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.primaryPlum,
                                      fontFeatures: AppColors.tabularFigures,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 4),
                              if (selected)
                                const Icon(Icons.check_circle_rounded, size: 19, color: AppColors.accentViolet)
                              else if (isBestValue || isPopular)
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: isBestValue ? AppColors.coral : AppColors.accentViolet,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    isBestValue ? 'Best Value' : 'Popular',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 8.5,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${pack.totalCoins} Coins',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.accentVioletDark,
                                  fontFeatures: AppColors.tabularFigures,
                                ),
                              ),
                              Text(
                                pack.bonusCoins > 0 ? '+${pack.bonusCoins} Bonus' : pack.title,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: pack.bonusCoins > 0 ? FontWeight.w700 : FontWeight.w500,
                                  color: pack.bonusCoins > 0 ? AppColors.mintDark : AppColors.textMuted,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ],
            const SizedBox(height: 14),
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
                  const Row(
                    children: [
                      Icon(Icons.confirmation_number_outlined, size: 16, color: AppColors.accentViolet),
                      SizedBox(width: 6),
                      Text(
                        'Have a promo code?',
                        style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _promoCtrl,
                          decoration: const InputDecoration(
                            hintText: 'Enter code',
                            contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      ElevatedButton(
                        onPressed: _busy ? null : _claimPromo,
                        style: ElevatedButton.styleFrom(
                          minimumSize: const Size(86, 48),
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                        ),
                        child: const Text('Apply'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ] else ...[
            // PDF Screen 5: Female Host Studio
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Host studio',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(
                    color: me.kycStatus == 'APPROVED' ? AppColors.mintBg : AppColors.softViolet,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    'KYC: ${me.kycStatus}',
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w800,
                      color: me.kycStatus == 'APPROVED' ? AppColors.mintDark : AppColors.accentViolet,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            // Deep Violet Payout Balance Card (PDF Screen 5)
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [AppColors.accentViolet, AppColors.accentVioletDark],
                ),
                borderRadius: BorderRadius.circular(24),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Available payout balance',
                        style: TextStyle(color: Color(0xFFEDE9FE), fontSize: 12, fontWeight: FontWeight.w600),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          'Min ₹${((summary?.minPayoutPaise ?? 50000) / 100).toStringAsFixed(0)}',
                          style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w800),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '₹${(me.hostEarningsPaise / 100).toStringAsFixed(2)}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 30,
                      fontWeight: FontWeight.w800,
                      fontFeatures: AppColors.tabularFigures,
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Before TDS / applicable deductions. Decline any call freely without ranking penalty.',
                    style: TextStyle(color: Color(0xFFDDD6FE), fontSize: 11),
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      onPressed: _busy ? null : () => _requestPayout(me.hostEarningsPaise),
                      icon: const Icon(Icons.account_balance_wallet_outlined, size: 17),
                      label: const Text('Request UPI payout'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.white,
                        foregroundColor: AppColors.accentVioletDark,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Daily Streak Target Progress Bar (Emerald Green — PDF Screen 5)
            Container(
              padding: const EdgeInsets.all(16),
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
                      const Row(
                        children: [
                          Icon(Icons.local_fire_department_rounded, color: AppColors.coral, size: 19),
                          SizedBox(width: 6),
                          Text(
                            'Daily Streak Target',
                            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                          ),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFFF7ED),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          '${summary?.dailyStreak?.todayMinutes ?? 0}/${summary?.dailyStreak?.targetMinutes ?? 30}m',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFFEA580C),
                            fontFeatures: AppColors.tabularFigures,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Talk 30 paid mins today to earn +₹50 bonus',
                    style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                  ),
                  const SizedBox(height: 10),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(999),
                    child: LinearProgressIndicator(
                      value: ((summary?.dailyStreak?.todayMinutes ?? 0) /
                              (summary?.dailyStreak?.targetMinutes ?? 30))
                          .clamp(0.0, 1.0),
                      minHeight: 10,
                      backgroundColor: AppColors.mintBg,
                      valueColor: const AlwaysStoppedAnimation<Color>(AppColors.mint),
                    ),
                  ),
                  if (summary?.dailyStreak?.canClaim == true) ...[
                    const SizedBox(height: 10),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _busy ? null : _claimStreak,
                        style: ElevatedButton.styleFrom(backgroundColor: AppColors.mint),
                        child: const Text('Claim +₹50 Streak Bonus'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Earnings Estimator',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: AppColors.primaryPlum),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '$_calcMins paid audio mins/day ≈ ₹${(_calcMins * 3.6).toStringAsFixed(0)}/day before withholding',
                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                  ),
                  Slider(
                    value: _calcMins.toDouble(),
                    min: 15,
                    max: 240,
                    divisions: 15,
                    activeColor: AppColors.accentViolet,
                    onChanged: (v) => setState(() => _calcMins = v.round()),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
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
                  const Text(
                    'Host Schedule & UPI KYC',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: AppColors.primaryPlum),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _hoursCtrl,
                    decoration: const InputDecoration(labelText: 'Preferred Online Hours (e.g. 8 PM - 11 PM IST)'),
                  ),
                  const SizedBox(height: 10),
                  ElevatedButton(
                    onPressed: _busy || appState.token == null
                        ? null
                        : () async {
                            await appState.authRepo.updateProfile(
                              appState.token!,
                              availabilityHours: _hoursCtrl.text.trim(),
                            );
                            await appState.refreshAll();
                          },
                    child: const Text('Save Schedule'),
                  ),
                  const Divider(height: 26, color: AppColors.border),
                  TextField(
                    controller: _upiCtrl,
                    decoration: const InputDecoration(labelText: 'Private UPI ID (never shown to callers)'),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _panCtrl,
                    decoration: const InputDecoration(labelText: 'PAN Number (for 10% TDS 194J)'),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: _busy ? null : _submitKyc,
                          child: const Text('Submit KYC'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ElevatedButton(
                          onPressed: _busy ? null : () => _requestPayout(me.hostEarningsPaise),
                          child: const Text('Request Payout'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 20),
          SectionHeader(
            title: 'Recent Statement',
            trailing: transactions.isEmpty
                ? null
                : Text(
                    '${transactions.length} entries',
                    style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                  ),
          ),
          const SizedBox(height: 10),
          if (transactions.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 18),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: const Column(
                children: [
                  Icon(Icons.receipt_long_rounded, size: 30, color: AppColors.textMuted),
                  SizedBox(height: 8),
                  Text(
                    'No transactions yet',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                  ),
                  SizedBox(height: 2),
                  Text(
                    'Coin recharges, bonuses, and call receipts appear here.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                  ),
                ],
              ),
            )
          else
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                children: [
                  for (var i = 0; i < transactions.take(12).length; i++) ...[
                    if (i > 0) const Divider(height: 1, indent: 62, color: AppColors.border),
                    Builder(
                      builder: (_) {
                        final tx = transactions[i];
                        final isCredit = tx.amount >= 0;
                        return Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                          child: Row(
                            children: [
                              Container(
                                width: 36,
                                height: 36,
                                decoration: BoxDecoration(
                                  color: isCredit ? AppColors.mintBg : AppColors.coralBg,
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: Icon(
                                  isCredit ? Icons.south_west_rounded : Icons.north_east_rounded,
                                  size: 17,
                                  color: isCredit ? AppColors.mintDark : AppColors.coral,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      tx.description,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.primaryPlum,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      tx.txType,
                                      style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 10),
                              Text(
                                tx.ledgerType == 'HOST_EARNING'
                                    ? '₹${(tx.amount / 100).toStringAsFixed(2)}'
                                    : '${tx.amount > 0 ? "+" : ""}${tx.amount}c',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w800,
                                  color: isCredit ? AppColors.mintDark : AppColors.danger,
                                  fontFeatures: AppColors.tabularFigures,
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ],
                ],
              ),
            ),
        ],
      ),
    );

    if (!me.isMale || selectedPack == null) {
      return content;
    }

    return Column(
      children: [
        Expanded(child: content),
        Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          decoration: BoxDecoration(
            color: Colors.white,
            border: const Border(top: BorderSide(color: AppColors.border)),
            boxShadow: [
              BoxShadow(
                color: AppColors.primaryPlum.withValues(alpha: 0.06),
                blurRadius: 12,
                offset: const Offset(0, -3),
              ),
            ],
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '${selectedPack.totalCoins} Coins',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryPlum,
                        fontFeatures: AppColors.tabularFigures,
                      ),
                    ),
                    const Text(
                      'Razorpay UPI · Instant credit',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11, color: AppColors.textMuted, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              ElevatedButton.icon(
                onPressed: _busy ? null : () => _buyPack(selectedPack),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.mint,
                  foregroundColor: Colors.white,
                  minimumSize: const Size(138, 46),
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                ),
                icon: const Icon(Icons.bolt_rounded, size: 18),
                label: Text(
                  'Pay ₹${selectedPack.priceInr}',
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
