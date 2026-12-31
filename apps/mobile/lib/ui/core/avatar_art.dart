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
    [Color(0xFF6D28D9), Color(0xFF8B5CF6)],
    [Color(0xFFEC4899), Color(0xFFF43F5E)],
    [Color(0xFF161224), Color(0xFF6D28D9)],
    [Color(0xFF7C3AED), Color(0xFFEC4899)],
    [Color(0xFF4F46E5), Color(0xFF7C3AED)],
    [Color(0xFFBE185D), Color(0xFFF43F5E)],
  ];

  static final Map<String, Uint8List> _decodedCache = <String, Uint8List>{};

  Uint8List? _tryDecodeDataUri(String raw) {
    if (!raw.startsWith('data:image/')) return null;
    final cached = _decodedCache[raw];
    if (cached != null) return cached;
    try {
      final bytes = UriData.parse(raw).contentAsBytes();
      if (_decodedCache.length >= 120) {
        _decodedCache.remove(_decodedCache.keys.first);
      }
      _decodedCache[raw] = bytes;
      return bytes;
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
          gaplessPlayback: true,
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
          gaplessPlayback: true,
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
