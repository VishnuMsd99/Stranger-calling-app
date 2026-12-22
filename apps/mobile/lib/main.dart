import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';

import 'app/app_router.dart';
import 'app/app_state.dart';
import 'app/mobile_preview_shell.dart';
import 'app/theme.dart';
import 'l10n/app_localizations.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final appState = AppState();
  await appState.init();
  runApp(WebtoolinerApp(appState: appState));
}

class WebtoolinerApp extends StatefulWidget {
  const WebtoolinerApp({super.key, required this.appState});

  final AppState appState;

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
          title: 'Webtooliner',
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
        );
      },
    );

    if (kIsWeb) {
      return MobilePhoneFrameShell(appState: widget.appState, child: app);
    }
    return app;
  }
}
