// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'CareNlove';

  @override
  String get tagline => 'Private Voice & Mutual-Reveal Video';

  @override
  String get tabMeet => 'Meet';

  @override
  String get tabAgain => 'Again';

  @override
  String get tabPin => 'Pin';

  @override
  String get tabFavorites => 'Favorites';

  @override
  String get tabCoins => 'Coins';

  @override
  String get tabStudio => 'Studio';

  @override
  String get tabMe => 'Me';

  @override
  String get tabHostLive => 'Host Live';

  @override
  String get tabGoLive => 'Go Live';

  @override
  String get tabCalls => 'Calls';

  @override
  String get tabFavs => 'Favs';

  @override
  String get tabWallet => 'Wallet';

  @override
  String get tabEarnings => 'Earnings';

  @override
  String get endCall => 'End';

  @override
  String get answerCall => 'Answer call';

  @override
  String get verificationPending => 'Verification Pending';

  @override
  String get completeKycTitle => 'Complete KYC Verification';

  @override
  String get completeKycSubtitle =>
      'Record a short voice sample and submit your UPI & PAN details for Admin approval before appearing on Host Live.';

  @override
  String get completeKycBtn => 'Complete KYC Verification';

  @override
  String get pendingApprovalTitle => 'Verification Pending · Admin Approval';

  @override
  String get pendingApprovalSubtitle =>
      'Your KYC and voice sample are under review. Once Admin approves your account, you will appear on Host Live.';

  @override
  String get refreshStatus => 'Refresh Status';

  @override
  String get appLanguageLabel => 'App Language';
}
