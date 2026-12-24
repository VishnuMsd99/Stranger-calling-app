import '../models/wallet_models.dart';
import '../services/api_client.dart';

class WalletRepository {
  WalletRepository({required ApiClient apiClient}) : _api = apiClient;

  final ApiClient _api;

  Future<List<CoinPack>> fetchPacks() async {
    final res = await _api.getJson('/api/wallet/packs');
    return (res['packs'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(CoinPack.fromJson)
        .toList();
  }

  Future<WalletSummary> fetchSummary(String token) async {
    final res = await _api.getJson('/api/wallet/summary', token: token);
    return WalletSummary.fromJson(res);
  }

  Future<Map<String, dynamic>> claimDailyCheckin(String token) {
    return _api.postJson('/api/wallet/checkin', token: token);
  }

  Future<Map<String, dynamic>> claimHostStreak(String token) {
    return _api.postJson('/api/wallet/streak/claim', token: token);
  }

  Future<Map<String, dynamic>> claimPromo(String token, String code) {
    return _api.postJson('/api/wallet/promo/claim', token: token, body: {'code': code});
  }

  Future<Map<String, dynamic>> createOrder(String token, String packId) {
    return _api.postJson('/api/wallet/orders/create', token: token, body: {'packId': packId});
  }

  Future<Map<String, dynamic>> verifyOrder(
    String token, {
    required String orderId,
    required String providerOrderId,
    required String providerPaymentId,
    String? signature,
  }) {
    return _api.postJson(
      '/api/wallet/orders/verify',
      token: token,
      body: {
        'orderId': orderId,
        'providerOrderId': providerOrderId,
        'providerPaymentId': providerPaymentId,
        'signature': ?signature,
      },
    );
  }

  Future<Map<String, dynamic>> verifyGooglePlayPurchase(
    String token, {
    required String packId,
    required String purchaseToken,
  }) {
    return _api.postJson(
      '/api/wallet/google-play/verify',
      token: token,
      body: {
        'packId': packId,
        'purchaseToken': purchaseToken,
      },
    );
  }

  Future<void> requestPayout(String token, {required String upiId, required int amountPaise}) async {
    await _api.postJson(
      '/api/wallet/payouts/request',
      token: token,
      body: {'upiId': upiId, 'amountPaise': amountPaise},
    );
  }
}
