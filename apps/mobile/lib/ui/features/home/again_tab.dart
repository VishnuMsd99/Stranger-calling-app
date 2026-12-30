import 'package:flutter/material.dart';

import '../../../app/app_state.dart';
import '../../../app/theme.dart';
import '../../../data/models/call_models.dart';
import '../../core/avatar_art.dart';
import '../../core/widgets.dart';

class AgainTab extends StatelessWidget {
  const AgainTab({super.key, required this.appState});

  final AppState appState;

  @override
  Widget build(BuildContext context) {
    final isFemale = appState.me?.isFemale ?? false;
    final favIds = appState.favorites.map((f) => f.id).toSet();

    return RefreshIndicator(
      onRefresh: () => appState.refreshAll(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Calls',
                      style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      isFemale
                          ? 'Recent calls, 24h mutual invites, and pinned callers.'
                          : 'Recent calls & 24-hour mutual alias reconnects.',
                      style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: AppColors.softViolet,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '${appState.recentCalls.length} calls',
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.accentViolet,
                    fontFeatures: AppColors.tabularFigures,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),

          if (appState.reconnects.isNotEmpty) ...[
            const Text(
              '24h Mutual Invites',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.primaryPlum),
            ),
            const SizedBox(height: 10),
            ...appState.reconnects.map(
              (inv) => Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  children: [
                    AvatarArt(avatarId: inv.peer.avatarId, nickname: inv.peer.nickname, size: 46),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            inv.peer.nickname,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: AppColors.primaryPlum),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${inv.topic} · ${inv.status}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    if (!isFemale && inv.status == 'MUTUAL') ...[
                      ElevatedButton(
                        onPressed: (inv.peer.isOnline && !inv.peer.isBusy)
                            ? () => appState.startDirectCall(inv.peer.id, 'AUDIO', topic: inv.topic)
                            : null,
                        style: ElevatedButton.styleFrom(
                          minimumSize: const Size(64, 38),
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                        ),
                        child: const Text('Call', style: TextStyle(fontSize: 12.5)),
                      ),
                      const SizedBox(width: 4),
                    ],
                    IconButton(
                      icon: const Icon(Icons.close_rounded, size: 19, color: AppColors.textMuted),
                      onPressed: () async {
                        if (appState.token != null) {
                          await appState.callRepo.removeReconnect(appState.token!, inv.inviteId);
                          await appState.refreshAll();
                        }
                      },
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],

          const SectionHeader(title: 'Recent Sessions'),
          const SizedBox(height: 10),
          if (appState.recentCalls.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 34, horizontal: 20),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppColors.border),
              ),
              child: const Column(
                children: [
                  Icon(Icons.history_rounded, size: 40, color: AppColors.textMuted),
                  SizedBox(height: 10),
                  Text('No recent calls yet.', style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.primaryPlum)),
                  SizedBox(height: 4),
                  Text(
                    'Your completed voice & video sessions appear here.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                  ),
                ],
              ),
            )
          else
            ...appState.recentCalls.map((item) => _buildRecentCard(item, isFemale, favIds.contains(item.peer.id))),
        ],
      ),
    );
  }

  Widget _buildRecentCard(RecentCallItem item, bool isFemale, bool isFav) {
    final mm = (item.durationSeconds ~/ 60).toString().padLeft(2, '0');
    final ss = (item.durationSeconds % 60).toString().padLeft(2, '0');
    final isOnline = item.peer.isOnline;
    final isMissed = item.status == 'MISSED' || item.status == 'NO_ANSWER' || item.durationSeconds == 0;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Stack(
                children: [
                  AvatarArt(avatarId: item.peer.avatarId, nickname: item.peer.nickname, size: 46),
                  if (isOnline)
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
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            item.peer.nickname,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: AppColors.primaryPlum),
                          ),
                        ),
                        const SizedBox(width: 6),
                        if (isOnline)
                          const Text(
                            '● Online',
                            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.mint),
                          ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      isFemale
                          ? '${item.startedAt} · +₹${(item.hostEarnedPaise / 100).toStringAsFixed(2)}'
                          : item.startedAt,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textMuted,
                        fontFeatures: AppColors.tabularFigures,
                      ),
                    ),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  if (isMissed) ...[
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2.5),
                      decoration: BoxDecoration(
                        color: AppColors.coralBg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.danger.withValues(alpha: 0.3)),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.call_missed_rounded, size: 11, color: AppColors.danger),
                          SizedBox(width: 3),
                          Text(
                            'Missed',
                            style: TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w800,
                              color: AppColors.danger,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 4),
                  ],
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppColors.softViolet,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      '${item.callType} $mm:$ss',
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.accentViolet,
                        fontFeatures: AppColors.tabularFigures,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              if (isFemale)
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => appState.toggleFavorite(item.peer.id),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(0, 44),
                      backgroundColor: isFav ? AppColors.softViolet : Colors.white,
                      foregroundColor: isFav ? AppColors.accentVioletDark : AppColors.primaryPlum,
                      side: BorderSide(color: isFav ? AppColors.accentViolet : AppColors.border),
                    ),
                    icon: Icon(
                      isFav ? Icons.push_pin_rounded : Icons.push_pin_outlined,
                      size: 17,
                      color: isFav ? AppColors.accentViolet : AppColors.textMuted,
                    ),
                    label: Text(
                      isFav ? 'Pinned Caller' : 'Pin Caller',
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ),
                )
              else ...[
                SizedBox(
                  width: 48,
                  height: 44,
                  child: OutlinedButton(
                    onPressed: () => appState.toggleFavorite(item.peer.id),
                    style: OutlinedButton.styleFrom(
                      padding: EdgeInsets.zero,
                      backgroundColor: isFav ? AppColors.softViolet : Colors.white,
                      side: BorderSide(color: isFav ? AppColors.accentViolet : AppColors.border),
                    ),
                    child: Icon(
                      isFav ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                      size: 18,
                      color: isFav ? AppColors.coral : AppColors.textMuted,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                if (item.peer.acceptsAudio)
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: (isOnline && !item.peer.isBusy)
                          ? () => appState.startDirectCall(item.peer.id, 'AUDIO')
                          : null,
                      icon: const Icon(Icons.call_rounded, size: 16),
                      label: const Text('Audio'),
                      style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44)),
                    ),
                  ),
                if (item.peer.acceptsAudio && item.peer.acceptsVideo) const SizedBox(width: 8),
                if (item.peer.acceptsVideo)
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: (isOnline && !item.peer.isBusy)
                          ? () => appState.startDirectCall(item.peer.id, 'VIDEO')
                          : null,
                      icon: const Icon(Icons.videocam_outlined, size: 17),
                      label: const Text('Video'),
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                    ),
                  ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
