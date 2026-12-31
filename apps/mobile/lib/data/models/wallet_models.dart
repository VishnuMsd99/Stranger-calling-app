class CoinPack {
  final String id;
  final String title;
  final int coins;
  final int bonusCoins;
  final int totalCoins;
  final int priceInrPaise;
  final num priceInr;
  final int originalPriceInrPaise;
  final num? originalPriceInr;
  final String playSku;

  const CoinPack({
    required this.id,
    required this.title,
    required this.coins,
    required this.bonusCoins,
    required this.totalCoins,
    required this.priceInrPaise,
    required this.priceInr,
    this.originalPriceInrPaise = 0,
    this.originalPriceInr,
    required this.playSku,
  });

  bool get hasStrikePrice => originalPriceInr != null && originalPriceInr! > priceInr;

  int get discountPercent =>
      hasStrikePrice ? (((originalPriceInr! - priceInr) / originalPriceInr!) * 100).round().clamp(1, 99) : 0;

  static String formatInr(num val) =>
      val == val.roundToDouble() ? '₹${val.toInt()}' : '₹${val.toStringAsFixed(2)}';

  String get priceLabel => formatInr(priceInr);

  String? get originalPriceLabel => hasStrikePrice ? formatInr(originalPriceInr!) : null;

  factory CoinPack.fromJson(Map<String, dynamic> json) {
    final pricePaise = (json['priceInrPaise'] as num?)?.toInt() ?? 0;
    final priceInr = (json['priceInr'] as num?) ?? 0;
    final origPaise = (json['originalPriceInrPaise'] as num?)?.toInt() ?? 0;
    final rawOrig = json['originalPriceInr'] as num?;
    final origInr = rawOrig ?? (origPaise > pricePaise ? origPaise / 100 : null);
    return CoinPack(
      id: (json['id'] as String?) ?? '',
      title: (json['title'] as String?) ?? 'Coin Pack',
      coins: (json['coins'] as num?)?.toInt() ?? 0,
      bonusCoins: (json['bonusCoins'] as num?)?.toInt() ?? 0,
      totalCoins: (json['totalCoins'] as num?)?.toInt() ?? 0,
      priceInrPaise: pricePaise,
      priceInr: priceInr,
      originalPriceInrPaise: origPaise,
      originalPriceInr: (origInr != null && origInr > priceInr) ? origInr : null,
      playSku: (json['playSku'] as String?) ?? '',
    );
  }
}

class WalletTransactionItem {
  final String id;
  final String ledgerType;
  final String txType;
  final int amount;
  final String description;
  final String createdAt;

  const WalletTransactionItem({
    required this.id,
    required this.ledgerType,
    required this.txType,
    required this.amount,
    required this.description,
    required this.createdAt,
  });

  factory WalletTransactionItem.fromJson(Map<String, dynamic> json) {
    return WalletTransactionItem(
      id: (json['id'] as String?) ?? '',
      ledgerType: (json['ledger_type'] as String?) ?? 'COIN',
      txType: (json['tx_type'] as String?) ?? '',
      amount: (json['amount'] as num?)?.toInt() ?? 0,
      description: (json['description'] as String?) ?? '',
      createdAt: (json['created_at'] as String?) ?? '',
    );
  }
}

class PayoutRequestItem {
  final String id;
  final String upiId;
  final int grossPaise;
  final int tdsPaise;
  final int netPaise;
  final String status;
  final String createdAt;

  const PayoutRequestItem({
    required this.id,
    required this.upiId,
    required this.grossPaise,
    required this.tdsPaise,
    required this.netPaise,
    required this.status,
    required this.createdAt,
  });

  factory PayoutRequestItem.fromJson(Map<String, dynamic> json) {
    return PayoutRequestItem(
      id: (json['id'] as String?) ?? '',
      upiId: (json['upi_id'] as String?) ?? '',
      grossPaise: (json['gross_paise'] as num?)?.toInt() ?? 0,
      tdsPaise: (json['tds_paise'] as num?)?.toInt() ?? 0,
      netPaise: (json['net_paise'] as num?)?.toInt() ?? 0,
      status: (json['status'] as String?) ?? 'PENDING',
      createdAt: (json['created_at'] as String?) ?? '',
    );
  }
}

class DailyCheckinState {
  final bool claimedToday;
  final int streakCount;

  const DailyCheckinState({
    required this.claimedToday,
    required this.streakCount,
  });

  factory DailyCheckinState.fromJson(Map<String, dynamic> json) {
    return DailyCheckinState(
      claimedToday: (json['checkedInToday'] as bool?) ?? (json['claimedToday'] as bool?) ?? false,
      streakCount: (json['streakDays'] as num?)?.toInt() ?? (json['streakCount'] as num?)?.toInt() ?? 0,
    );
  }
}

class HostStreakState {
  final int todayMinutes;
  final int targetMinutes;
  final int bonusPaise;
  final bool claimedToday;
  final bool canClaim;

  const HostStreakState({
    required this.todayMinutes,
    required this.targetMinutes,
    required this.bonusPaise,
    required this.claimedToday,
    required this.canClaim,
  });

  factory HostStreakState.fromJson(Map<String, dynamic> json) {
    return HostStreakState(
      todayMinutes: (json['todayMinutes'] as num?)?.toInt() ?? 0,
      targetMinutes: (json['targetMinutes'] as num?)?.toInt() ?? 240,
      bonusPaise: (json['bonusPaise'] as num?)?.toInt() ?? 5000,
      claimedToday: json['claimedToday'] as bool? ?? false,
      canClaim: json['canClaim'] as bool? ?? false,
    );
  }
}

class HostEarningsStats {
  final int todayEarningsPaise;
  final int weeklyEarningsPaise;
  final int todayMinutes;
  final int weeklyMinutes;

  const HostEarningsStats({
    required this.todayEarningsPaise,
    required this.weeklyEarningsPaise,
    required this.todayMinutes,
    required this.weeklyMinutes,
  });

  factory HostEarningsStats.fromJson(Map<String, dynamic> json) {
    return HostEarningsStats(
      todayEarningsPaise: (json['todayEarningsPaise'] as num?)?.toInt() ?? 0,
      weeklyEarningsPaise: (json['weeklyEarningsPaise'] as num?)?.toInt() ?? 0,
      todayMinutes: (json['todayMinutes'] as num?)?.toInt() ?? 0,
      weeklyMinutes: (json['weeklyMinutes'] as num?)?.toInt() ?? 0,
    );
  }
}

class WalletSummary {
  final int coinBalance;
  final int hostEarningsPaise;
  final int minPayoutPaise;
  final bool isFirstRechargeAvailable;
  final DailyCheckinState? dailyCheckin;
  final HostStreakState? dailyStreak;
  final HostEarningsStats? hostStats;
  final List<WalletTransactionItem> transactions;
  final List<PayoutRequestItem> payouts;

  const WalletSummary({
    required this.coinBalance,
    required this.hostEarningsPaise,
    required this.minPayoutPaise,
    required this.isFirstRechargeAvailable,
    this.dailyCheckin,
    this.dailyStreak,
    this.hostStats,
    required this.transactions,
    required this.payouts,
  });

  factory WalletSummary.fromJson(Map<String, dynamic> json) {
    return WalletSummary(
      coinBalance: (json['coinBalance'] as num?)?.toInt() ?? 0,
      hostEarningsPaise: (json['hostEarningsPaise'] as num?)?.toInt() ?? 0,
      minPayoutPaise: (json['minPayoutPaise'] as num?)?.toInt() ?? 120000,
      isFirstRechargeAvailable: json['isFirstRechargeAvailable'] as bool? ?? false,
      dailyCheckin: json['dailyCheckin'] is Map<String, dynamic>
          ? DailyCheckinState.fromJson(json['dailyCheckin'] as Map<String, dynamic>)
          : null,
      dailyStreak: json['dailyStreak'] is Map<String, dynamic>
          ? HostStreakState.fromJson(json['dailyStreak'] as Map<String, dynamic>)
          : null,
      hostStats: json['hostStats'] is Map<String, dynamic>
          ? HostEarningsStats.fromJson(json['hostStats'] as Map<String, dynamic>)
          : null,
      transactions: (json['transactions'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(WalletTransactionItem.fromJson)
          .toList(),
      payouts: (json['payouts'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(PayoutRequestItem.fromJson)
          .toList(),
    );
  }
}

class SupportTicketItem {
  final String id;
  final String category;
  final String subject;
  final String message;
  final String status;
  final String? adminReply;
  final String createdAt;

  const SupportTicketItem({
    required this.id,
    required this.category,
    required this.subject,
    required this.message,
    required this.status,
    this.adminReply,
    required this.createdAt,
  });

  factory SupportTicketItem.fromJson(Map<String, dynamic> json) {
    return SupportTicketItem(
      id: (json['id'] as String?) ?? '',
      category: (json['category'] as String?) ?? 'Account / Other',
      subject: (json['subject'] as String?) ?? 'Support Request',
      message: (json['message'] as String?) ?? '',
      status: (json['status'] as String?) ?? 'OPEN',
      adminReply: json['admin_reply'] as String? ?? json['adminReply'] as String?,
      createdAt: (json['created_at'] as String?) ?? (json['createdAt'] as String?) ?? '',
    );
  }
}
