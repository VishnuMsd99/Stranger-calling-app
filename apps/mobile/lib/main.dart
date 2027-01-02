import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:livekit_client/livekit_client.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/app_router.dart';
import 'app/app_state.dart';
import 'app/mobile_preview_shell.dart';
import 'app/theme.dart';
import 'l10n/app_localizations.dart';
import 'ui/core/carenlove_splash.dart';
import 'ui/features/call/active_call_screen.dart';
import 'ui/features/call/incoming_call_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (!kIsWeb) {
    await LiveKitClient.initialize().catchError((_) {});
  }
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

class _WebtoolinerAppState extends State<WebtoolinerApp> with WidgetsBindingObserver {
  late final GoRouter _router = createAppRouter(widget.appState);
  final GlobalKey<NavigatorState> _callOverlayNavKey = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Future<bool> didPopRoute() async {
    if (widget.appState.activeCall != null && !widget.appState.callMinimized) {
      if (_callOverlayNavKey.currentState?.canPop() ?? false) {
        await _callOverlayNavKey.currentState!.maybePop();
        return true;
      }
      widget.appState.minimizeActiveCall();
      return true;
    }
    return super.didPopRoute();
  }

  @override
  Widget build(BuildContext context) {
    final app = ListenableBuilder(
      listenable: widget.appState,
      builder: (context, _) {
        final liveCall = widget.appState.activeCall;
        final incomingCall = widget.appState.incomingCall;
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
            child: CareNloveIncomingOverlayScope(
              child: Stack(
                children: [
                  child ?? const SizedBox.shrink(),
                  if (liveCall == null && incomingCall != null && widget.appState.me != null)
                    Positioned.fill(
                      child: HeroControllerScope.none(
                        key: ValueKey('incoming-overlay-${incomingCall.callId}'),
                        child: Navigator(
                          onGenerateRoute: (_) => MaterialPageRoute<void>(
                            builder: (_) => IncomingCallScreen(
                              key: ValueKey('incoming-call-${incomingCall.callId}'),
                              appState: widget.appState,
                              call: incomingCall,
                              isFemale: widget.appState.me!.isFemale,
                            ),
                          ),
                        ),
                      ),
                    ),
                  if (liveCall != null && widget.appState.me != null)
                    Positioned.fill(
                      child: Offstage(
                        offstage: widget.appState.callMinimized,
                        child: HeroControllerScope.none(
                          key: ValueKey('call-overlay-${liveCall.callId}'),
                          child: Navigator(
                            key: _callOverlayNavKey,
                            onGenerateRoute: (_) => MaterialPageRoute<void>(
                              builder: (_) => ActiveCallScreen(
                                key: ValueKey('active-call-${liveCall.callId}'),
                                appState: widget.appState,
                                session: liveCall,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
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
