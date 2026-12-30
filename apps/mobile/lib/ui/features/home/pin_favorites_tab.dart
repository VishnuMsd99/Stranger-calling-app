import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/user_profile.dart';
import '../../core/avatar_art.dart';

class PinFavoritesTab extends StatefulWidget {
  const PinFavoritesTab({
    super.key,
    required this.appState,
    this.onOpenAgainTab,
  });

  final AppState appState;
  final VoidCallback? onOpenAgainTab;

  @override
  State<PinFavoritesTab> createState() => _PinFavoritesTabState();
}

class _PinFavoritesTabState extends State<PinFavoritesTab> {
  String? _editingId;
  final _noteCtrl = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveNote(String userId) async {
    setState(() => _saving = true);
    try {
      await widget.appState.savePinNote(userId, _noteCtrl.text.trim());
      if (mounted) {
        setState(() => _editingId = null);
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Note saved!')));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final appState = widget.appState;
    final isFemale = appState.me?.isFemale ?? false;
    final items = appState.favorites;
    final online = items.where((f) => f.isOnline).toList();
    final offline = items.where((f) => !f.isOnline).toList();

    return RefreshIndicator(
      onRefresh: () => appState.refreshAll(),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              Icon(
                isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded,
                color: isFemale ? AppColors.accentViolet : AppColors.coral,
                size: 22,
              ),
              const SizedBox(width: 8),
              Text(
                isFemale ? 'Pin' : 'Favorites',
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            isFemale
                ? 'Pin callers from any call or Again. Online pinned callers always rise to the top with instant alerts.'
                : 'Online favorite hosts always rise to the top for quick calling.',
            style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted),
          ),
          const SizedBox(height: 16),

          if (items.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 42, horizontal: 24),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                children: [
                  Container(
                    width: 82,
                    height: 82,
                    decoration: const BoxDecoration(
                      color: AppColors.softViolet,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded,
                      size: 38,
                      color: AppColors.accentViolet,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    isFemale ? 'No pinned callers yet' : 'No favorite hosts yet',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    isFemale
                        ? 'Tap Pin during a call, on your session receipt, or in Again to keep favorite callers here.'
                        : 'Tap the heart on any host card or in Again to keep them here.',
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted, height: 1.4),
                  ),
                  if (widget.onOpenAgainTab != null) ...[
                    const SizedBox(height: 18),
                    ElevatedButton.icon(
                      onPressed: widget.onOpenAgainTab,
                      icon: const Icon(Icons.arrow_forward_rounded, size: 17),
                      label: const Text('Open Recent Calls (Again)'),
                      style: ElevatedButton.styleFrom(
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                      ),
                    ),
                  ],
                ],
              ),
            )
          else ...[
            if (online.isNotEmpty) ...[
              const Text(
                '● Online right now',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.mint),
              ),
              const SizedBox(height: 8),
              ...online.map((fav) => _buildCard(fav, isFemale, online: true)),
              const SizedBox(height: 14),
            ],
            if (offline.isNotEmpty) ...[
              const Text(
                'Currently offline',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.textMuted),
              ),
              const SizedBox(height: 8),
              ...offline.map((fav) => _buildCard(fav, isFemale, online: false)),
            ],
          ],
        ],
      ),
    );
  }

  Widget _buildCard(FavoriteProfile fav, bool isFemale, {required bool online}) {
    final isEditing = _editingId == fav.id;

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      color: online ? const Color(0xFFFCFFFD) : Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Stack(
                  children: [
                    AvatarArt(avatarId: fav.avatarId, nickname: fav.nickname, size: 46),
                    if (online)
                      Positioned(
                        right: 0,
                        bottom: 0,
                        child: Container(
                          width: 12,
                          height: 12,
                          decoration: BoxDecoration(
                            color: AppColors.onlineGreen,
                            shape: BoxShape.circle,
                            border: Border.all(color: Colors.white, width: 2),
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(fav.nickname, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
                      Text(
                        online ? (fav.isBusy ? 'In call' : 'Online now') : 'Offline',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: online ? AppColors.mint : AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: isFemale ? 'Unpin' : 'Remove favorite',
                  onPressed: () => widget.appState.toggleFavorite(fav.id),
                  icon: Icon(
                    isFemale ? Icons.push_pin_rounded : Icons.favorite_rounded,
                    color: isFemale ? AppColors.accentViolet : AppColors.coral,
                  ),
                ),
                if (!isFemale)
                  ElevatedButton(
                    onPressed: (!online || fav.isBusy)
                        ? null
                        : () => widget.appState.startDirectCall(
                              fav.id,
                              fav.acceptsAudio ? 'AUDIO' : 'VIDEO',
                            ),
                    style: ElevatedButton.styleFrom(minimumSize: const Size(68, 44)),
                    child: Text(!online ? 'Offline' : (fav.acceptsAudio ? 'Call' : 'Video')),
                  ),
              ],
            ),

            // Pin Note is strictly for Female hosts only!
            if (isFemale) ...[
              const SizedBox(height: 10),
              if (isEditing)
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _noteCtrl,
                        maxLength: 240,
                        decoration: const InputDecoration(
                          hintText: 'Write a personal note...',
                          isDense: true,
                          counterText: '',
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    ElevatedButton(
                      onPressed: _saving ? null : () => _saveNote(fav.id),
                      style: ElevatedButton.styleFrom(minimumSize: const Size(64, 44)),
                      child: Text(_saving ? '...' : 'Save'),
                    ),
                    IconButton(
                      onPressed: () => setState(() => _editingId = null),
                      icon: const Icon(Icons.close, size: 18),
                    ),
                  ],
                )
              else
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: AppColors.softViolet,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          fav.note.isNotEmpty ? '📝 ${fav.note}' : 'No note yet',
                          style: const TextStyle(fontSize: 12, color: Color(0xFF4F4763)),
                        ),
                      ),
                      TextButton(
                        onPressed: () {
                          setState(() {
                            _editingId = fav.id;
                            _noteCtrl.text = fav.note;
                          });
                        },
                        child: Text(fav.note.isNotEmpty ? 'Edit' : '+ Note'),
                      ),
                    ],
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
