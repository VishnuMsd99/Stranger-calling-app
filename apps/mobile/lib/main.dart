import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/app_router.dart';
import 'app/app_state.dart';
import 'app/mobile_preview_shell.dart';
import 'app/theme.dart';
import 'l10n/app_localizations.dart';
import 'ui/core/carenlove_splash.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final isFirstLaunch = !(prefs.getBool('cn_seen_intro_splash') ?? false);
  if (isFirstLaunch) {
    await prefs.setBool('cn_seen_intro_splash', true);
  }
  final appState = AppState();
  unawaited(appState.init());
  runApp(WebtoolinerApp(appState: appState, isFirstLaunch: isFirstLaunch));
}

class WebtoolinerApp extends StatefulWidget {
  const WebtoolinerApp({
    super.key,
    required this.appState,
    this.isFirstLaunch = false,
  });

  final AppState appState;
  final bool isFirstLaunch;

  @override
  State<WebtoolinerApp> createState() => _WebtoolinerAppState();
}

class _WebtoolinerAppState extends State<WebtoolinerApp> {
  late final GoRouter _router = createAppRouter(widget.appState);

  @override
  Widget build(BuildContext context) {
    final app = ListenableBuilder(
      listenable: widget.appState,
      builder: (context, _) {
        return MaterialApp.router(
          title: 'CareNlove',
          debugShowCheckedModeBanner: false,
          theme: buildWebtoolinerTheme(),
          locale: widget.appState.locale,
          localizationsDelegates: const [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          supportedLocales: const [
            Locale('en'),
            Locale('ml'),
          ],
          routerConfig: _router,
          builder: (context, child) => CareNloveSplashGate(
            appState: widget.appState,
            isFirstLaunch: widget.isFirstLaunch,
            child: child ?? const SizedBox.shrink(),
          ),
        );
      },
    );

    if (kIsWeb) {
      return MobilePhoneFrameShell(appState: widget.appState, child: app);
    }
    return app;
  }
}
