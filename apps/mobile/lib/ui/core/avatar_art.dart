import 'dart:typed_data';

import 'package:flutter/material.dart';

class AvatarArt extends StatelessWidget {
  const AvatarArt({
    super.key,
    required this.avatarId,
    required this.nickname,
    this.size = 48,
  });

  final String avatarId;
  final String nickname;
  final double size;

  static const List<List<Color>> _palettes = [
    [Color(0xFF6D28D9), Color(0xFF9E7BFF)],
    [Color(0xFF059669), Color(0xFF10B981)],
    [Color(0xFFE11D48), Color(0xFFF43F5E)],
    [Color(0xFF18122B), Color(0xFF5B21B6)],
    [Color(0xFFC2410C), Color(0xFFF59E0B)],
    [Color(0xFF0369A1), Color(0xFF38BDF8)],
  ];

  Uint8List? _tryDecodeDataUri(String raw) {
    if (!raw.startsWith('data:image/')) return null;
    try {
      return UriData.parse(raw).contentAsBytes();
    } catch (_) {
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final hash = (avatarId.hashCode ^ nickname.hashCode).abs();
    final colors = _palettes[hash % _palettes.length];
    final initials = nickname.trim().isEmpty
        ? '?'
        : nickname.trim().characters.take(2).toString().toUpperCase();

    final dataBytes = _tryDecodeDataUri(avatarId);
    final isNetworkImage = avatarId.startsWith('https://');

    Widget fallback() => Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: colors,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            initials,
            style: TextStyle(
              color: Colors.white,
              fontWeight: FontWeight.w800,
              fontSize: size * 0.36,
              letterSpacing: -0.5,
            ),
          ),
        );

    Widget content;
    if (dataBytes != null && dataBytes.isNotEmpty) {
      content = ClipOval(
        child: Image.memory(
          dataBytes,
          width: size,
          height: size,
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) => fallback(),
        ),
      );
    } else if (isNetworkImage) {
      content = ClipOval(
        child: Image.network(
          avatarId,
          width: size,
          height: size,
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) => fallback(),
        ),
      );
    } else {
      content = fallback();
    }

    return Semantics(
      label: '$nickname avatar',
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: colors.first.withValues(alpha: 0.22),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: content,
      ),
    );
  }
}
