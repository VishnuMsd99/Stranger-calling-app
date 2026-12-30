import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/user_profile.dart';
import '../../core/widgets.dart';

class LanguageOnboardingScreen extends StatefulWidget {
  const LanguageOnboardingScreen({super.key, required this.appState});

  final AppState appState;

  @override
  State<LanguageOnboardingScreen> createState() => _LanguageOnboardingScreenState();
}

class _LanguageOnboardingScreenState extends State<LanguageOnboardingScreen> {
  final Set<String> _selected = {'ml'};
  final TextEditingController _searchController = TextEditingController();
  String _query = '';
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final existing = widget.appState.me?.languages;
    if (existing != null && existing.isNotEmpty) {
      _selected
        ..clear()
        ..addAll(existing);
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _continue() async {
    if (_selected.isEmpty) {
      setState(() => _error = 'Please pick at least one language.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.appState.saveOnboardingLanguages(_selected.toList());
    } catch (err) {
      if (mounted) {
        setState(() => _error = err.toString());
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final allLanguages = widget.appState.languages;
    final trimmed = _query.trim().toLowerCase();
    final List<LanguageOption> languages = trimmed.isEmpty
        ? allLanguages
        : allLanguages
            .where((l) =>
                l.label.toLowerCase().contains(trimmed) ||
                l.nativeName.toLowerCase().contains(trimmed) ||
                l.code.toLowerCase().contains(trimmed))
            .toList();

    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: ResponsiveCenterBox(
          maxWidth: 540,
          padding: EdgeInsets.zero,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Clean Header
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 16, 18, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: AppColors.softViolet,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.translate_rounded, size: 13, color: AppColors.accentViolet),
                              SizedBox(width: 5),
                              Text(
                                'Call Preferences',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.accentViolet,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: AppColors.coralBg,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            '${_selected.length} selected',
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: AppColors.coral,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Choose your languages',
                      style: TextStyle(
                        fontSize: 23.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryPlum,
                      ),
                    ),
                    const SizedBox(height: 5),
                    const Text(
                      'Pick the Indian languages or English you prefer speaking in calls. You can update this anytime.',
                      style: TextStyle(fontSize: 13.5, color: Color(0xFF4C4563), height: 1.4),
                    ),
                    const SizedBox(height: 12),
                    // Search Field
                    TextField(
                      controller: _searchController,
                      onChanged: (val) => setState(() => _query = val),
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.primaryPlum),
                      decoration: InputDecoration(
                        hintText: 'Search language (e.g. Malayalam, Tamil, Hindi)',
                        hintStyle: const TextStyle(fontSize: 13, color: Color(0xFF5D5675)),
                        prefixIcon: const Icon(Icons.search_rounded, size: 19, color: Color(0xFF5D5675)),
                        suffixIcon: _query.isNotEmpty
                            ? IconButton(
                                onPressed: () {
                                  _searchController.clear();
                                  setState(() => _query = '');
                                },
                                icon: const Icon(Icons.close_rounded, size: 18),
                              )
                            : null,
                        filled: true,
                        fillColor: Colors.white,
                        isDense: true,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(color: AppColors.border),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(color: AppColors.border),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(color: AppColors.accentViolet, width: 1.4),
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              // Language Grid
              Expanded(
                child: languages.isEmpty
                    ? Center(
                        child: Text(
                          'No language matching "$_query"',
                          style: const TextStyle(fontSize: 13.5, color: Color(0xFF4C4563)),
                        ),
                      )
                    : GridView.builder(
                        padding: const EdgeInsets.fromLTRB(18, 2, 18, 12),
                        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          mainAxisSpacing: 10,
                          crossAxisSpacing: 10,
                          childAspectRatio: 1.8,
                        ),
                        itemCount: languages.length,
                        itemBuilder: (ctx, idx) {
                          final lang = languages[idx];
                          final active = _selected.contains(lang.code);
                          return InkWell(
                            borderRadius: BorderRadius.circular(16),
                            onTap: _saving
                                ? null
                                : () {
                                    setState(() {
                                      _error = null;
                                      if (active && _selected.length > 1) {
                                        _selected.remove(lang.code);
                                      } else {
                                        _selected.add(lang.code);
                                      }
                                    });
                                  },
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 150),
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                              decoration: BoxDecoration(
                                color: active ? AppColors.softViolet : Colors.white,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: active ? AppColors.accentViolet : AppColors.border,
                                  width: active ? 1.8 : 1,
                                ),
                                boxShadow: active
                                    ? [
                                        BoxShadow(
                                          color: AppColors.accentViolet.withValues(alpha: 0.08),
                                          blurRadius: 8,
                                          offset: const Offset(0, 3),
                                        ),
                                      ]
                                    : null,
                              ),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          lang.nativeName,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontWeight: FontWeight.w800,
                                            fontSize: 15.5,
                                            height: 1.25,
                                            color: active ? AppColors.accentVioletDark : AppColors.primaryPlum,
                                          ),
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          lang.label,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w600,
                                            color: active ? AppColors.accentViolet : const Color(0xFF4C4563),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  Icon(
                                    active ? Icons.check_circle_rounded : Icons.circle_outlined,
                                    size: 19,
                                    color: active ? AppColors.accentViolet : const Color(0xFFB5AEC9),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
              ),

              // Sticky Bottom Action Bar
              Container(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 16),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: AppColors.border)),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (_error != null) ...[
                      Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: AppColors.dangerBg,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          _error!,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.danger,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                    ElevatedButton(
                      onPressed: _saving ? null : _continue,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          if (_saving) ...[
                            const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                            ),
                            const SizedBox(width: 10),
                          ],
                          Text(_saving ? 'Saving languages...' : 'Continue to Host Live'),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
