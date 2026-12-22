import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../ui/features/auth/auth_screen.dart';
import '../ui/features/auth/language_onboarding_screen.dart';
import '../ui/features/call/active_call_screen.dart';
import '../ui/features/call/post_call_screen.dart';
import '../ui/features/home/home_shell.dart';
import 'app_state.dart';

GoRouter createAppRouter(AppState appState) {
  return GoRouter(
    initialLocation: '/',
    refreshListenable: appState,
    redirect: (BuildContext context, GoRouterState state) {
      if (!appState.initialized) return null;
      final path = state.matchedLocation;
      final loggedIn = appState.token != null && appState.me != null;

      if (!loggedIn) {
        return path == '/auth' ? null : '/auth';
      }
      if (appState.activeCall != null) {
        return path == '/call' ? null : '/call';
      }
      if (appState.callReceipt != null) {
        return path == '/post-call' ? null : '/post-call';
      }
      if (appState.needsLanguageOnboarding) {
        return path == '/onboarding/language' ? null : '/onboarding/language';
      }
      if (path == '/auth' || path == '/onboarding/language' || path == '/call' || path == '/post-call') {
        return '/';
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/auth',
        builder: (context, state) => AuthScreen(appState: appState),
      ),
      GoRoute(
        path: '/onboarding/language',
        builder: (context, state) => LanguageOnboardingScreen(appState: appState),
      ),
      GoRoute(
        path: '/',
        builder: (context, state) => HomeShell(appState: appState),
      ),
      GoRoute(
        path: '/call',
        builder: (context, state) {
          final session = appState.activeCall;
          if (session == null || appState.me == null) {
            return HomeShell(appState: appState);
          }
          return ActiveCallScreen(appState: appState, session: session);
        },
      ),
      GoRoute(
        path: '/post-call',
        builder: (context, state) {
          final receipt = appState.callReceipt;
          if (receipt == null || appState.me == null) {
            return HomeShell(appState: appState);
          }
          return PostCallScreen(appState: appState, summary: receipt);
        },
      ),
    ],
  );
}
