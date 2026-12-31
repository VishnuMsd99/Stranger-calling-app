import 'package:flutter/material.dart';

class AppColors {
  // PDF Design System Tokens (Stranger Calling — UI/UX Screens, Features & Checks)
  static const Color background = Color(0xFFF9F8FC); // Clean whisper off-white canvas
  static const Color surface = Colors.white;
  static const Color primaryPlum = Color(0xFF161224); // Deep CareNlove Indigo-Ink
  static const Color accentViolet = Color(0xFF6D28D9); // CareNlove Brand Violet
  static const Color accentVioletDark = Color(0xFF5B21B6);
  static const Color softViolet = Color(0xFFF3EEFF);
  static const Color border = Color(0xFFE9E5F2);
  static const Color textMuted = Color(0xFF4E4763);
  static const Color mint = Color(0xFF10B981); // Reserved strictly for Online dot / Verified / Answer CTA
  static const Color mintDark = Color(0xFF059669);
  static const Color mintBg = Color(0xFFECFDF5);
  static const Color onlineGreen = Color(0xFF10B981);
  static const Color coral = Color(0xFFF43F5E); // CareNlove Brand Coral-Rose
  static const Color coralBg = Color(0xFFFFF1F4);
  static const Color darkCallBg = Color(0xFF0F0A1E); // Deep midnight plum for Active Call
  static const Color darkCallSurface = Color(0xFF1C1533);
  static const Color darkCallBorder = Color(0xFF2E254D);
  static const Color danger = Color(0xFFF43F5E);
  static const Color dangerBg = Color(0xFFFFF1F2);
  static const Color peachBg = Color(0xFFFFECE5);
  static const Color peachText = Color(0xFF8C2D2D);

  static const List<FontFeature> tabularFigures = [FontFeature.tabularFigures()];
}

ThemeData buildWebtoolinerTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.accentViolet,
    surface: AppColors.background,
    primary: AppColors.accentViolet,
    secondary: AppColors.mint,
    error: AppColors.danger,
  );

  return ThemeData(
    useMaterial3: true,
    fontFamily: 'DMSans',
    fontFamilyFallback: const [
      'NotoSansMalayalam',
      'Noto Sans Devanagari',
      'Noto Sans Tamil',
      'Noto Sans Telugu',
      'Noto Sans Kannada',
      'Noto Sans Bengali',
      'Noto Sans Gujarati',
      'Noto Sans Gurmukhi',
      'Noto Sans',
      'Roboto',
      'sans-serif',
    ],
    colorScheme: scheme,
    scaffoldBackgroundColor: AppColors.background,
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.background,
      foregroundColor: AppColors.primaryPlum,
      elevation: 0,
      scrolledUnderElevation: 0,
    ),
    cardTheme: CardThemeData(
      color: AppColors.surface,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: AppColors.border),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      indicatorColor: AppColors.softViolet,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          fontSize: 11,
          fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
          color: selected ? AppColors.accentViolet : AppColors.textMuted,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(
          size: 22,
          color: selected ? AppColors.accentViolet : AppColors.textMuted,
        );
      }),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: AppColors.accentViolet, width: 1.6),
      ),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: AppColors.accentViolet,
        foregroundColor: Colors.white,
        minimumSize: const Size(48, 48),
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.accentViolet,
        minimumSize: const Size(48, 48),
        side: const BorderSide(color: AppColors.border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
      ),
    ),
  );
}
