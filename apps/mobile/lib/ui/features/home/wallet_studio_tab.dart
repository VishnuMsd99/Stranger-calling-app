import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:in_app_purchase/in_app_purchase.dart';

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
  String? _pendingPlayPackId;
  StreamSubscription<List<PurchaseDetails>>? _purchaseSub;
  int _calcMins = 60;
  bool _estimatorVideo = false;
  String _txFilter = 'ALL';
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _hoursCtrl.text = widget.appState.me?.availabilityHours ?? '';
    final isFirst = widget.appState.walletSummary?.isFirstRechargeAvailable ?? true;
    final visiblePacks = widget.appState.packs
        .where((p) => p.id != 'pack-welcome' || isFirst)
        .toList();
    if (visiblePacks.isNotEmpty) {
      _selectedPackId = visiblePacks.length > 1 ? visiblePacks[1].id : visiblePacks.first.id;
    }
    if (!kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS)) {
      try {
        _purchaseSub = InAppPurchase.instance.purchaseStream.listen(
          _onPurchaseUpdated,
          onError: (Object err) {
            if (mounted) {
              setState(() => _busy = false);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text('Google Play Billing error: $err')),
              );
            }
          },
        );
      } catch (_) {
        // Store plugin unavailable on unsupported test/desktop hosts
      }
    }
  }

  @override
  void dispose() {
    _purchaseSub?.cancel();
    _promoCtrl.dispose();
    _upiCtrl.dispose();
    _panCtrl.dispose();
    _hoursCtrl.dispose();
    super.dispose();
  }

  Future<void> _onPurchaseUpdated(List<PurchaseDetails> purchases) async {
    final t = widget.appState.token;
    for (final purchase in purchases) {
      if (purchase.status == PurchaseStatus.pending) {
        if (mounted) setState(() => _busy = true);
        continue;
      }
      if (purchase.status == PurchaseStatus.error) {
        if (mounted) {
          setState(() => _busy = false);
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(purchase.error?.message ?? 'Purchase cancelled or failed')),
          );
        }
      } else if (purchase.status == PurchaseStatus.purchased ||
          purchase.status == PurchaseStatus.restored) {
        final matchingPack = widget.appState.packs.cast<CoinPack?>().firstWhere(
              (p) => p?.playSku == purchase.productID || p?.id == _pendingPlayPackId,
              orElse: () => null,
            );
        if (t != null && matchingPack != null) {
          try {
            final res = await widget.appState.walletRepo.verifyGooglePlayPurchase(
              t,
              packId: matchingPack.id,
              purchaseToken: purchase.verificationData.serverVerificationData,
            );
            if (res['coinBalance'] is num) {
              widget.appState.updateCoinBalanceLocally((res['coinBalance'] as num).toInt());
            } else {
              widget.appState.addCoinsLocally(matchingPack.totalCoins);
            }
            widget.appState.markFirstRechargeUsedLocally();
            await widget.appState.refreshAll();
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text('${matchingPack.totalCoins} hearts added!')),
              );
            }
          } catch (e) {
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
            }
          }
        }
      }
      if (purchase.pendingCompletePurchase) {
        await InAppPurchase.instance.completePurchase(purchase);
      }
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _claimCheckin() async {
    final t = widget.appState.token;
    if (t == null || _busy) return;
    if (widget.appState.walletSummary?.dailyCheckin?.claimedToday == true) return;
    setState(() => _busy = true);
    try {
      if (t == 'preview-demo-token') {
        final nextBal = (widget.appState.me?.coinBalance ?? 0) + 15;
        widget.appState.markDailyCheckinClaimedLocally(coinBalance: nextBal);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('+15 daily hearts added! Balance: ${widget.appState.me?.coinBalance ?? 0}')),
          );
        }
        return;
      }
      final res = await widget.appState.walletRepo.claimDailyCheckin(t);
      final newBal = res['coinBalance'] is num ? (res['coinBalance'] as num).toInt() : null;
      final newStreak = res['streakDays'] is num ? (res['streakDays'] as num).toInt() : null;
      widget.appState.markDailyCheckinClaimedLocally(coinBalance: newBal, streakDays: newStreak);
      await widget.appState.refreshAll();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Daily free hearts claimed! Come back tomorrow.')),
        );
      }
    } catch (e) {
      if (e.toString().toLowerCase().contains('already claimed')) {
        widget.appState.markDailyCheckinClaimedLocally();
      }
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
        widget.appState.markFirstRechargeUsedLocally();
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                '${pack.totalCoins} hearts recharged (₹${pack.priceInr})! Balance: ${widget.appState.me?.coinBalance ?? 0}',
              ),
            ),
          );
        }
        return;
      }
      if (!kIsWeb) {
        var available = false;
        ProductDetailsResponse? response;
        if (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS) {
          try {
            final iap = InAppPurchase.instance;
            available = await iap.isAvailable().timeout(const Duration(seconds: 4));
            if (available) {
              response = await iap.queryProductDetails({pack.playSku}).timeout(const Duration(seconds: 5));
            }
            if (available && response != null && response.productDetails.isNotEmpty) {
              _pendingPlayPackId = pack.id;
              await iap.buyConsumable(
                purchaseParam: PurchaseParam(productDetails: response.productDetails.first),
                autoConsume: true,
              );
              return;
            }
          } catch (_) {
            available = false;
          }
        }
        if (!widget.appState.paymentSandboxEnabled) {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  !available
                      ? 'Google Play Billing is unavailable on this device.'
                      : 'Play Store product "${pack.playSku}" is not configured yet.',
                ),
              ),
            );
          }
          return;
        }
        if (!mounted) return;
        final confirmTest = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Test Payment (Sandbox)'),
            content: Text(
              'Play Store billing products are not live yet. Complete a sandbox test recharge for ${pack.totalCoins} Hearts (₹${pack.priceInr})?',
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
              ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Complete Test Pay')),
            ],
          ),
        );
        if (confirmTest != true) return;
      }
      final order = await widget.appState.walletRepo.createOrder(t, pack.id);
      if (order['provider'] == 'RAZORPAY') {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Use Google Play Billing on Android to purchase hearts.')),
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
      widget.appState.markFirstRechargeUsedLocally();
      await widget.appState.refreshAll();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${pack.totalCoins} hearts added!')));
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
            SnackBar(content: Text('Promo applied (+50 hearts)! Balance: ${widget.appState.me?.coinBalance ?? 0}')),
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
    final upi = _upiCtrl.text.trim();
    if (upi.length < 4 || !upi.contains('@')) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid UPI ID (e.g. name@okaxis)')),
      );
      return;
    }
    setState(() => _busy = true);
    try {
      await widget.appState.authRepo.submitKyc(
        t,
        upiId: upi,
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
    if (t == 'preview-demo-token') {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Preview: UPI payout request for ₹${(availablePaise / 100).toStringAsFixed(2)}',
            ),
          ),
        );
      }
      return;
    }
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
    return ListenableBuilder(
      listenable: widget.appState,
      builder: (context, _) {
        final appState = widget.appState;
        final me = appState.me!;
        final summary = appState.walletSummary;
        final isFirstRecharge = summary?.isFirstRechargeAvailable ?? true;
        final packs = appState.packs
            .where((p) => p.id != 'pack-welcome' || isFirstRecharge)
            .toList();
        final selectedPack = packs.isEmpty
            ? null
            : packs.firstWhere((p) => p.id == _selectedPackId, orElse: () => packs.first);

    final audioPerMin = appState.rates.audioCoinsPerMin > 0 ? appState.rates.audioCoinsPerMin : 60;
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
                                color: Colors.white.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: Colors.white.withValues(alpha: 0.2)),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.verified_user_rounded, size: 11, color: AppColors.onlineGreen),
                                  SizedBox(width: 4),
                                  Text(
                                    'UPI Secured',
                                    style: TextStyle(
                                      color: Colors.white,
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
                                      'Hearts',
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
                                    const Icon(Icons.call_rounded, size: 13, color: Color(0xFFC4B5FD)),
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
                                    const Icon(Icons.videocam_rounded, size: 14, color: Color(0xFFFDA4AF)),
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
                                backgroundColor: Colors.white,
                                foregroundColor: AppColors.primaryPlum,
                                disabledBackgroundColor: Colors.white.withValues(alpha: 0.14),
                                disabledForegroundColor: const Color(0xFFE9E2FF),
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
                                    ? 'Claimed Today · Streak ${summary.dailyCheckin!.streakCount}'
                                    : 'Claim Daily Free Hearts',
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
                  'Add Hearts',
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

            if (packs.isEmpty) ...[
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Recharge packs unavailable right now.',
                        style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton(
                      onPressed: () => appState.refreshAll(),
                      child: const Text('Reload'),
                    ),
                  ],
                ),
              ),
            ] else ...[
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 11,
                  crossAxisSpacing: 11,
                  childAspectRatio: 1.24,
                ),
                itemCount: packs.length,
                itemBuilder: (_, idx) {
                  final pack = packs[idx];
                  final selected = selectedPack?.id == pack.id;
                  final isBestValue = pack.priceInr >= 299 || idx == 2;
                  final isPopular = !isBestValue && (idx == 1 || pack.bonusCoins > 0);
                  final strikeLabel = pack.originalPriceLabel;

                  return InkWell(
                    borderRadius: BorderRadius.circular(20),
                    onTap: () => setState(() => _selectedPackId = pack.id),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 160),
                      padding: const EdgeInsets.fromLTRB(13, 11, 13, 11),
                      decoration: BoxDecoration(
                        gradient: selected
                            ? const LinearGradient(
                                colors: [Color(0xFFF5F0FF), Color(0xFFFFFFFF)],
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                              )
                            : null,
                        color: selected ? null : Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: selected ? AppColors.accentViolet : AppColors.border,
                          width: selected ? 2 : 1,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: selected
                                ? AppColors.accentViolet.withValues(alpha: 0.14)
                                : AppColors.primaryPlum.withValues(alpha: 0.04),
                            blurRadius: selected ? 12 : 8,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          // Top Row: Badge / Pack Name + Checkmark
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(
                                  pack.title,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 4),
                              if (selected)
                                const Icon(Icons.check_circle_rounded, size: 18, color: AppColors.accentViolet)
                              else if (pack.discountPercent >= 10)
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: AppColors.mint.withValues(alpha: 0.14),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    '${pack.discountPercent}% OFF',
                                    style: const TextStyle(
                                      color: AppColors.mintDark,
                                      fontSize: 8.5,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                )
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

                          // Hero Center: LARGE Heart Icon + Big Heart Count
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.center,
                            children: [
                              Container(
                                padding: const EdgeInsets.all(6),
                                decoration: BoxDecoration(
                                  color: AppColors.coral.withValues(alpha: 0.12),
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: const Icon(Icons.favorite_rounded, color: AppColors.coral, size: 22),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerLeft,
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text(
                                        '${pack.coins} Hearts',
                                        style: const TextStyle(
                                          fontSize: 19,
                                          fontWeight: FontWeight.w900,
                                          color: AppColors.primaryPlum,
                                          letterSpacing: -0.3,
                                          fontFeatures: AppColors.tabularFigures,
                                        ),
                                      ),
                                      if (pack.bonusCoins > 0)
                                        Text(
                                          '+${pack.bonusCoins} free bonus',
                                          style: const TextStyle(
                                            fontSize: 10,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.mintDark,
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),

                          // Bottom Price Bar: Smaller Price + Grey Strikethrough MRP
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                            decoration: BoxDecoration(
                              color: selected ? Colors.white : AppColors.background,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: selected ? AppColors.accentViolet.withValues(alpha: 0.25) : AppColors.border,
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (strikeLabel != null) ...[
                                  Text(
                                    strikeLabel,
                                    style: const TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w600,
                                      color: Color(0xFF948DA6),
                                      decoration: TextDecoration.lineThrough,
                                      decorationColor: Color(0xFF948DA6),
                                      decorationThickness: 1.8,
                                      fontFeatures: AppColors.tabularFigures,
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                ],
                                Text(
                                  pack.priceLabel,
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryPlum,
                                    fontFeatures: AppColors.tabularFigures,
                                  ),
                                ),
                              ],
                            ),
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
            // Modern Female Host Earnings Studio
            Builder(
              builder: (context) {
                final minPayoutPaise = summary?.minPayoutPaise ?? 120000;
                final payoutProgress = (me.hostEarningsPaise / (minPayoutPaise > 0 ? minPayoutPaise : 120000))
                    .clamp(0.0, 1.0);
                final remainingForMin = (minPayoutPaise - me.hostEarningsPaise).clamp(0, minPayoutPaise);
                final todayEarnPaise = summary?.hostStats?.todayEarningsPaise ?? 0;
                final weekEarnPaise = summary?.hostStats?.weeklyEarningsPaise ?? 0;
                final todayTalkMins = summary?.hostStats?.todayMinutes ?? (summary?.dailyStreak?.todayMinutes ?? 0);
                final weekTalkMins = summary?.hostStats?.weeklyMinutes ?? todayTalkMins;
                final streakToday = summary?.dailyStreak?.todayMinutes ?? 0;
                final streakTarget = summary?.dailyStreak?.targetMinutes ?? 240;
                final streakBonusInr = ((summary?.dailyStreak?.bonusPaise ?? 5000) / 100).toStringAsFixed(0);
                final streakRatio = (streakToday / (streakTarget > 0 ? streakTarget : 240)).clamp(0.0, 1.0);
                final estRatePerMinInr = _estimatorVideo ? 16.0 : 4.0;
                final estDailyInr = _calcMins * estRatePerMinInr;
                final payouts = summary?.payouts ?? const <PayoutRequestItem>[];

                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Earnings',
                                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                              ),
                              SizedBox(height: 1),
                              Text(
                                'UPI payouts & streak perks',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: me.kycStatus == 'APPROVED' ? AppColors.mintBg : AppColors.softViolet,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: (me.kycStatus == 'APPROVED' ? AppColors.mintDark : AppColors.accentViolet)
                                  .withValues(alpha: 0.25),
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                me.kycStatus == 'APPROVED' ? Icons.verified_user_rounded : Icons.schedule_rounded,
                                size: 12.5,
                                color: me.kycStatus == 'APPROVED' ? AppColors.mintDark : AppColors.accentViolet,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                'KYC: ${me.kycStatus}',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: me.kycStatus == 'APPROVED' ? AppColors.mintDark : AppColors.accentViolet,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    // Hero Midnight-Plum & Violet Payout Vault Card
                    Container(
                      clipBehavior: Clip.antiAlias,
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [Color(0xFF1F1538), Color(0xFF3F2786), Color(0xFF6845D7)],
                        ),
                        borderRadius: BorderRadius.circular(24),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.accentVioletDark.withValues(alpha: 0.24),
                            blurRadius: 18,
                            offset: const Offset(0, 8),
                          ),
                        ],
                      ),
                      child: Stack(
                        children: [
                          Positioned(
                            right: -34,
                            top: -34,
                            child: Container(
                              width: 132,
                              height: 132,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: Colors.white.withValues(alpha: 0.08),
                              ),
                            ),
                          ),
                          Positioned(
                            left: -24,
                            bottom: -40,
                            child: Container(
                              width: 104,
                              height: 104,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: AppColors.coral.withValues(alpha: 0.16),
                              ),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(18),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    const Expanded(
                                      child: Text(
                                        'Available payout balance',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(color: Color(0xFFE9E2FF), fontSize: 12, fontWeight: FontWeight.w600),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
                                      decoration: BoxDecoration(
                                        color: Colors.white.withValues(alpha: 0.16),
                                        borderRadius: BorderRadius.circular(999),
                                        border: Border.all(color: Colors.white.withValues(alpha: 0.18)),
                                      ),
                                      child: Text(
                                        'Min ₹${(minPayoutPaise / 100).toStringAsFixed(0)}',
                                        style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w800),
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
                                        child: Text(
                                          '₹${(me.hostEarningsPaise / 100).toStringAsFixed(2)}',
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
                                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                      decoration: BoxDecoration(
                                        color: remainingForMin == 0
                                            ? AppColors.coral.withValues(alpha: 0.25)
                                            : Colors.white.withValues(alpha: 0.14),
                                        borderRadius: BorderRadius.circular(10),
                                      ),
                                      child: Text(
                                        remainingForMin == 0
                                            ? 'Ready to withdraw'
                                            : '${(payoutProgress * 100).round()}% of min',
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 10.5,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(999),
                                  child: LinearProgressIndicator(
                                    value: payoutProgress,
                                    minHeight: 6,
                                    backgroundColor: Colors.white.withValues(alpha: 0.16),
                                    valueColor: AlwaysStoppedAnimation<Color>(
                                      remainingForMin == 0 ? AppColors.coral : const Color(0xFFC4B5FD),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  remainingForMin == 0
                                      ? 'Minimum threshold unlocked · Request direct UPI settlement anytime'
                                      : 'Earn ₹${(remainingForMin / 100).toStringAsFixed(2)} more to unlock minimum UPI withdrawal',
                                  style: const TextStyle(color: Color(0xFFDDD6FE), fontSize: 11, fontWeight: FontWeight.w600),
                                ),
                                const SizedBox(height: 12),
                                Row(
                                  children: [
                                    Expanded(
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
                                        decoration: BoxDecoration(
                                          color: Colors.white.withValues(alpha: 0.11),
                                          borderRadius: BorderRadius.circular(13),
                                          border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
                                        ),
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            const Text(
                                              'Today',
                                              style: TextStyle(color: Color(0xFFD6CEEB), fontSize: 10.5, fontWeight: FontWeight.w700),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              '₹${(todayEarnPaise / 100).toStringAsFixed(2)}',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                color: Colors.white,
                                                fontSize: 15,
                                                fontWeight: FontWeight.w800,
                                                fontFeatures: AppColors.tabularFigures,
                                              ),
                                            ),
                                            Text(
                                              '${todayTalkMins}m talked',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(color: Color(0xFFC4B5FD), fontSize: 10),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
                                        decoration: BoxDecoration(
                                          color: Colors.white.withValues(alpha: 0.11),
                                          borderRadius: BorderRadius.circular(13),
                                          border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
                                        ),
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            const Text(
                                              'This Week',
                                              style: TextStyle(color: Color(0xFFD6CEEB), fontSize: 10.5, fontWeight: FontWeight.w700),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              '₹${(weekEarnPaise / 100).toStringAsFixed(2)}',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                color: Colors.white,
                                                fontSize: 15,
                                                fontWeight: FontWeight.w800,
                                                fontFeatures: AppColors.tabularFigures,
                                              ),
                                            ),
                                            Text(
                                              '${weekTalkMins}m talked',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(color: Color(0xFFC4B5FD), fontSize: 10),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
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
                                      minimumSize: const Size(0, 44),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                const Text(
                                  'Before TDS / applicable deductions · Skip or decline calls anytime without penalty.',
                                  style: TextStyle(color: Color(0xFFDDD6FE), fontSize: 10.5),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),

                    // Daily Streak Target Progress Card (Upgraded)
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
                              Expanded(
                                child: Row(
                                  children: [
                                    Container(
                                      width: 30,
                                      height: 30,
                                      decoration: BoxDecoration(
                                        color: AppColors.coralBg,
                                        borderRadius: BorderRadius.circular(9),
                                      ),
                                      child: const Icon(Icons.local_fire_department_rounded, color: AppColors.coral, size: 18),
                                    ),
                                    const SizedBox(width: 8),
                                    const Flexible(
                                      child: Text(
                                        'Daily Streak Target',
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
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                decoration: BoxDecoration(
                                  color: AppColors.coralBg,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(color: AppColors.coral.withValues(alpha: 0.25)),
                                ),
                                child: Text(
                                  '$streakToday/${streakTarget}m',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.coral,
                                    fontFeatures: AppColors.tabularFigures,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Talk 4 hrs ($streakTarget paid mins) today to earn +₹$streakBonusInr streak bonus',
                            style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                          ),
                          const SizedBox(height: 10),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(999),
                            child: LinearProgressIndicator(
                              value: streakRatio,
                              minHeight: 10,
                              backgroundColor: AppColors.coralBg,
                              valueColor: const AlwaysStoppedAnimation<Color>(AppColors.coral),
                            ),
                          ),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(
                                  summary?.dailyStreak?.claimedToday == true
                                      ? '₹$streakBonusInr bonus credited today ✓'
                                      : streakToday >= streakTarget
                                          ? 'Target unlocked! Claim your ₹$streakBonusInr bonus'
                                          : '${(streakTarget - streakToday).clamp(0, streakTarget)} mins left for +₹$streakBonusInr bonus',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: streakToday >= streakTarget ? AppColors.accentVioletDark : AppColors.textMuted,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                decoration: BoxDecoration(
                                  color: AppColors.softViolet,
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  '+₹$streakBonusInr',
                                  style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: AppColors.accentVioletDark),
                                ),
                              ),
                            ],
                          ),
                          if (summary?.dailyStreak?.canClaim == true) ...[
                            const SizedBox(height: 10),
                            SizedBox(
                              width: double.infinity,
                              child: ElevatedButton(
                                onPressed: _busy ? null : _claimStreak,
                                child: Text('Claim +₹$streakBonusInr Streak Bonus'),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),

                    // Interactive Earnings Estimator (Audio / Video + Daily/Weekly/Monthly Projections)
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
                              const Expanded(
                                child: Row(
                                  children: [
                                    Icon(Icons.calculate_rounded, size: 18, color: AppColors.accentViolet),
                                    SizedBox(width: 6),
                                    Flexible(
                                      child: Text(
                                        'Earnings Estimator',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: AppColors.primaryPlum),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.all(3),
                                decoration: BoxDecoration(
                                  color: AppColors.background,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(color: AppColors.border),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    _EstimatorModeChip(
                                      label: 'Audio',
                                      selected: !_estimatorVideo,
                                      onTap: () => setState(() => _estimatorVideo = false),
                                    ),
                                    _EstimatorModeChip(
                                      label: 'Video',
                                      selected: _estimatorVideo,
                                      onTap: () => setState(() => _estimatorVideo = true),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            '$_calcMins paid ${_estimatorVideo ? "video" : "audio"} mins/day at ₹${estRatePerMinInr.toStringAsFixed(0)}/min${_estimatorVideo ? " (24h)" : " (₹5/min 12–6 AM IST)"}',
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
                          Row(
                            children: [
                              Expanded(
                                child: _EstimateBox(
                                  label: 'Daily',
                                  value: '₹${estDailyInr.toStringAsFixed(0)}',
                                  highlight: false,
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: _EstimateBox(
                                  label: 'Weekly',
                                  value: '₹${(estDailyInr * 7).toStringAsFixed(0)}',
                                  highlight: false,
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: _EstimateBox(
                                  label: 'Monthly',
                                  value: '₹${(estDailyInr * 30).toStringAsFixed(0)}',
                                  highlight: true,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),

                    // Host Weekly Auto-Payout Schedule Card
                    _HostAutoPayoutScheduleCard(
                      kycStatus: me.kycStatus,
                      hasMinimumBalance: remainingForMin == 0,
                      minPayoutInr: (minPayoutPaise / 100).round(),
                    ),
                    const SizedBox(height: 14),

                    // Recent UPI Payout Requests (if any)
                    if (payouts.isNotEmpty) ...[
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
                                const Expanded(
                                  child: Text(
                                    'Recent UPI Payouts',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: AppColors.primaryPlum),
                                  ),
                                ),
                                Text(
                                  '${payouts.length} requests',
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                                ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            for (var i = 0; i < payouts.take(3).length; i++) ...[
                              if (i > 0) const Divider(height: 14, color: AppColors.border),
                              Builder(
                                builder: (_) {
                                  final p = payouts[i];
                                  final statusColor = p.status == 'PAID'
                                      ? AppColors.mintDark
                                      : p.status == 'REJECTED'
                                          ? AppColors.danger
                                          : AppColors.accentVioletDark;
                                  final statusBg = p.status == 'PAID'
                                      ? AppColors.mintBg
                                      : p.status == 'REJECTED'
                                          ? AppColors.coralBg
                                          : AppColors.softViolet;
                                  return Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              p.upiId.isNotEmpty ? p.upiId : 'Private UPI',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.primaryPlum),
                                            ),
                                            Text(
                                              'Net ₹${(p.netPaise / 100).toStringAsFixed(2)} (TDS ₹${(p.tdsPaise / 100).toStringAsFixed(0)})',
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                                            ),
                                          ],
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                        decoration: BoxDecoration(color: statusBg, borderRadius: BorderRadius.circular(999)),
                                        child: Text(
                                          p.status,
                                          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: statusColor),
                                        ),
                                      ),
                                    ],
                                  );
                                },
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),
                    ],

                    // Host Schedule & Private UPI KYC Card (with quick slot chips)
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
                                child: Text(
                                  'Host Schedule & UPI KYC',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: AppColors.primaryPlum),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: AppColors.softViolet,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(Icons.lock_outline_rounded, size: 11, color: AppColors.accentViolet),
                                    SizedBox(width: 4),
                                    Text(
                                      'Private',
                                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.accentViolet),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              for (final slot in const ['8 PM – 11 PM IST', '9 PM – 1 AM IST', '2 PM – 5 PM IST'])
                                InkWell(
                                  borderRadius: BorderRadius.circular(999),
                                  onTap: () => setState(() => _hoursCtrl.text = slot),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                    decoration: BoxDecoration(
                                      color: _hoursCtrl.text == slot ? AppColors.softViolet : AppColors.background,
                                      borderRadius: BorderRadius.circular(999),
                                      border: Border.all(
                                        color: _hoursCtrl.text == slot ? AppColors.accentViolet : AppColors.border,
                                      ),
                                    ),
                                    child: Text(
                                      slot,
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        color: _hoursCtrl.text == slot ? AppColors.accentVioletDark : AppColors.textMuted,
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: _hoursCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Preferred Online Hours (e.g. 8 PM - 11 PM IST)',
                              prefixIcon: Icon(Icons.schedule_rounded, size: 18),
                            ),
                          ),
                          const SizedBox(height: 10),
                          ElevatedButton(
                            onPressed: _busy || appState.token == null
                                ? null
                                : () async {
                                    if (appState.token == 'preview-demo-token') {
                                      ScaffoldMessenger.of(context).showSnackBar(
                                        SnackBar(content: Text('Schedule updated: ${_hoursCtrl.text.trim()}')),
                                      );
                                      return;
                                    }
                                    setState(() => _busy = true);
                                    try {
                                      await appState.authRepo.updateProfile(
                                        appState.token!,
                                        availabilityHours: _hoursCtrl.text.trim(),
                                      );
                                      await appState.refreshAll();
                                      if (context.mounted) {
                                        ScaffoldMessenger.of(context).showSnackBar(
                                          const SnackBar(content: Text('Schedule saved!')),
                                        );
                                      }
                                    } catch (e) {
                                      if (context.mounted) {
                                        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
                                      }
                                    } finally {
                                      if (mounted) setState(() => _busy = false);
                                    }
                                  },
                            child: const Text('Save Schedule'),
                          ),
                          const Divider(height: 26, color: AppColors.border),
                          TextField(
                            controller: _upiCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Private UPI ID (never shown to callers)',
                              prefixIcon: Icon(Icons.alternate_email_rounded, size: 18),
                            ),
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            controller: _panCtrl,
                            decoration: const InputDecoration(
                              labelText: 'PAN Number (Optional · avoids 20% TDS)',
                              prefixIcon: Icon(Icons.badge_outlined, size: 18),
                            ),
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
                );
              },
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
          if (!me.isMale && transactions.isNotEmpty) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                for (final item in const [('ALL', 'All'), ('CREDITS', 'Calls & Gifts'), ('DEBITS', 'Payouts')]) ...[
                  Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: _EstimatorModeChip(
                      label: item.$2,
                      selected: _txFilter == item.$1,
                      onTap: () => setState(() => _txFilter = item.$1),
                    ),
                  ),
                ],
              ],
            ),
          ],
          const SizedBox(height: 10),
          Builder(
            builder: (_) {
              final visibleTx = (!me.isMale && _txFilter != 'ALL')
                  ? transactions.where((t) => _txFilter == 'CREDITS' ? t.amount >= 0 : t.amount < 0).toList()
                  : transactions;
              if (visibleTx.isEmpty) {
                return Container(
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
                );
              }
              return Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  children: [
                    for (var i = 0; i < visibleTx.take(12).length; i++) ...[
                      if (i > 0) const Divider(height: 1, indent: 62, color: AppColors.border),
                      Builder(
                        builder: (_) {
                          final tx = visibleTx[i];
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
                                      ? '${isCredit ? "+" : "-"}₹${(tx.amount.abs() / 100).toStringAsFixed(2)}'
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
              );
            },
          ),
          const SizedBox(height: 16),
          _WalletSupportCard(
            isFemale: !me.isMale,
            publicHandle: me.publicHandle,
            onOpenHelpSheet: () => _openWalletSupportSheet(context, isFemale: !me.isMale, publicHandle: me.publicHandle),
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
                    Row(
                      children: [
                        const Icon(Icons.favorite_rounded, size: 16, color: AppColors.coral),
                        const SizedBox(width: 5),
                        Flexible(
                          child: Text(
                            selectedPack.bonusCoins > 0
                                ? '${selectedPack.coins} + ${selectedPack.bonusCoins} Hearts'
                                : '${selectedPack.coins} Hearts',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w900,
                              color: AppColors.primaryPlum,
                              fontFeatures: AppColors.tabularFigures,
                            ),
                          ),
                        ),
                        if (selectedPack.originalPriceLabel != null) ...[
                          const SizedBox(width: 6),
                          Text(
                            selectedPack.originalPriceLabel!,
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF948DA6),
                              decoration: TextDecoration.lineThrough,
                              decorationColor: Color(0xFF948DA6),
                            ),
                          ),
                        ],
                      ],
                    ),
                    const Text(
                      kIsWeb ? 'Razorpay UPI · Instant credit' : 'Google Play Billing · Instant credit',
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
                  'Pay ${selectedPack.priceLabel}',
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
        ),
      ],
    );
      },
    );
  }
}

class _HostAutoPayoutScheduleCard extends StatelessWidget {
  const _HostAutoPayoutScheduleCard({
    required this.kycStatus,
    required this.hasMinimumBalance,
    required this.minPayoutInr,
  });

  final String kycStatus;
  final bool hasMinimumBalance;
  final int minPayoutInr;

  String _nextCycleLabel() {
    final now = DateTime.now();
    // 2x weekly automated cycle preview: Monday & Thursday
    for (var offset = 0; offset <= 7; offset++) {
      final candidate = now.add(Duration(days: offset));
      if (candidate.weekday == DateTime.monday || candidate.weekday == DateTime.thursday) {
        if (offset == 0) return 'Today · Next batch 6:00 PM IST';
        if (offset == 1) return 'Tomorrow · Scheduled batch';
        final dayName = candidate.weekday == DateTime.monday ? 'Monday' : 'Thursday';
        return 'Next window: $dayName';
      }
    }
    return 'Mon & Thu cycle';
  }

  @override
  Widget build(BuildContext context) {
    final kycVerified = kycStatus == 'APPROVED' || kycStatus == 'VERIFIED';
    final cycleLabel = _nextCycleLabel();

    return Container(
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
              Expanded(
                child: Row(
                  children: [
                    Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(
                        color: AppColors.mintBg,
                        borderRadius: BorderRadius.circular(9),
                      ),
                      child: const Icon(Icons.event_repeat_rounded, color: AppColors.mintDark, size: 17),
                    ),
                    const SizedBox(width: 8),
                    const Flexible(
                      child: Text(
                        'Weekly Auto-Payout Cycle',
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
                decoration: BoxDecoration(
                  color: AppColors.mintBg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Text(
                  '2x Weekly',
                  style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.mintDark),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Twice-weekly payouts run every Monday & Thursday once your KYC is verified and minimum ₹$minPayoutInr balance is reached.',
            style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted, height: 1.4),
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: AppColors.background,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    const Icon(Icons.schedule_rounded, size: 15, color: AppColors.accentViolet),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        cycleLabel,
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  children: [
                    Icon(
                      kycVerified ? Icons.verified_rounded : Icons.info_outline_rounded,
                      size: 14,
                      color: kycVerified ? AppColors.mintDark : AppColors.accentViolet,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        kycVerified
                            ? (hasMinimumBalance
                                ? 'KYC verified & threshold met · Eligible for next payout batch'
                                : 'KYC verified · Reach ₹$minPayoutInr balance to qualify automatically')
                            : 'Add your private UPI ID below to enable auto-credit (PAN optional)',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: kycVerified ? AppColors.mintDark : AppColors.textMuted,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _EstimatorModeChip extends StatelessWidget {
  const _EstimatorModeChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: selected ? AppColors.accentViolet : Colors.transparent,
          borderRadius: BorderRadius.circular(999),
          border: selected ? null : Border.all(color: Colors.transparent),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w800,
            color: selected ? Colors.white : AppColors.textMuted,
          ),
        ),
      ),
    );
  }
}

class _EstimateBox extends StatelessWidget {
  const _EstimateBox({
    required this.label,
    required this.value,
    required this.highlight,
  });

  final String label;
  final String value;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
      decoration: BoxDecoration(
        color: highlight ? AppColors.softViolet : AppColors.background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: highlight ? AppColors.accentViolet.withValues(alpha: 0.25) : AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: highlight ? AppColors.accentViolet : AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 2),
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
        ],
      ),
    );
  }
}

void _openWalletSupportSheet(
  BuildContext context, {
  required bool isFemale,
  required String publicHandle,
}) {
  const supportEmail = 'contactus@carenlove.in';
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (ctx) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: AppColors.softViolet,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.support_agent_rounded, color: AppColors.accentViolet, size: 22),
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Wallet & Billing Support',
                        style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                      ),
                      Text(
                        'CareNlove Priority Desk · 24h response',
                        style: TextStyle(fontSize: 11.5, color: AppColors.textMuted, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.pop(ctx),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.background,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Your Account Reference ID',
                          style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.textMuted),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          publicHandle.isNotEmpty ? publicHandle : 'Member',
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryPlum,
                            fontFeatures: AppColors.tabularFigures,
                          ),
                        ),
                      ],
                    ),
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: publicHandle));
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Account Reference ID copied')),
                      );
                    },
                    icon: const Icon(Icons.copy_rounded, size: 14),
                    label: const Text('Copy ID', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            if (isFemale) ...[
              const _SupportFaqRow(
                icon: Icons.currency_rupee_rounded,
                title: 'Payout Rates & Night Bonus',
                subtitle: 'Audio earns ₹4/min (₹5/min from 12 AM – 6 AM IST). Video earns ₹16/min all day.',
              ),
              const SizedBox(height: 8),
              const _SupportFaqRow(
                icon: Icons.account_balance_rounded,
                title: 'UPI Settlement & TDS',
                subtitle: 'Minimum ₹1,200 per request. Automated Mon/Thu payout schedule with transparent TDS summary.',
              ),
            ] else ...[
              const _SupportFaqRow(
                icon: Icons.verified_user_outlined,
                title: '15s Free Intro & Per-Second Billing',
                subtitle: 'First 15s are free. After intro: 1 heart/sec Audio, 5 hearts/sec Video. Unused hearts stay safe.',
              ),
              const SizedBox(height: 8),
              const _SupportFaqRow(
                icon: Icons.receipt_long_rounded,
                title: 'Payment Deducted / Hearts Not Added?',
                subtitle: 'Pull down to refresh Wallet. Still pending after 5 mins? Email us with your Reference ID.',
              ),
            ],
            const SizedBox(height: 14),
            ElevatedButton.icon(
              onPressed: () {
                Clipboard.setData(const ClipboardData(text: supportEmail));
                Navigator.pop(ctx);
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('Copied $supportEmail · Mention ID $publicHandle')),
                );
              },
              icon: const Icon(Icons.mail_outline_rounded, size: 18),
              label: const Text('Copy Support Email ($supportEmail)'),
            ),
          ],
        ),
      ),
    ),
  );
}

class _WalletSupportCard extends StatelessWidget {
  const _WalletSupportCard({
    required this.isFemale,
    required this.publicHandle,
    required this.onOpenHelpSheet,
  });

  final bool isFemale;
  final String publicHandle;
  final VoidCallback onOpenHelpSheet;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFFAF8FF), Color(0xFFF3EEFF)],
        ),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.22)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.accentViolet.withValues(alpha: 0.18)),
                ),
                child: const Icon(Icons.verified_user_rounded, size: 20, color: AppColors.accentViolet),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      isFemale ? 'Host Payout Support Desk' : 'Protected Wallet & Billing Support',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      isFemale
                          ? 'UPI settlements, TDS queries & bonus help'
                          : 'Instant credit check, refunds & GST help',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textMuted),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              _TrustBadgeChip(label: isFemale ? 'Mon/Thu UPI Cycle' : 'Encrypted Checkout'),
              _TrustBadgeChip(
                label: 'Ref: ${publicHandle.isNotEmpty ? publicHandle : 'Member'}',
                bold: true,
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: onOpenHelpSheet,
                  style: OutlinedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: AppColors.accentVioletDark,
                    side: BorderSide(color: AppColors.accentViolet.withValues(alpha: 0.35)),
                    minimumSize: const Size(0, 42),
                  ),
                  icon: const Icon(Icons.support_agent_rounded, size: 17),
                  label: const Text('Help & Support', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: () {
                  Clipboard.setData(const ClipboardData(text: 'contactus@carenlove.in'));
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Copied contactus@carenlove.in')),
                  );
                },
                style: OutlinedButton.styleFrom(
                  backgroundColor: Colors.white,
                  foregroundColor: AppColors.primaryPlum,
                  side: const BorderSide(color: AppColors.border),
                  minimumSize: const Size(0, 42),
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                ),
                icon: const Icon(Icons.mail_outline_rounded, size: 16),
                label: const Text('Email', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _TrustBadgeChip extends StatelessWidget {
  const _TrustBadgeChip({required this.label, this.bold = false});

  final String label;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.border),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: bold ? FontWeight.w800 : FontWeight.w600,
          color: bold ? AppColors.accentVioletDark : AppColors.textMuted,
          fontFeatures: AppColors.tabularFigures,
        ),
      ),
    );
  }
}

class _SupportFaqRow extends StatelessWidget {
  const _SupportFaqRow({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  final IconData icon;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: AppColors.accentViolet),
          const SizedBox(width: 9),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted, height: 1.35),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
