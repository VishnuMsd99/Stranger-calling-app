import 'dart:convert';
import 'dart:io';

import 'package:video_player/video_player.dart';

import 'vibe_video_controller.dart';

String _extFromDataUri(String uri) {
  final header = uri.split(',').first.toLowerCase();
  if (header.contains('webm')) return 'webm';
  if (header.contains('quicktime')) return 'mov';
  if (header.contains('3gpp')) return '3gp';
  if (header.contains('x-matroska')) return 'mkv';
  return 'mp4';
}

Future<VibeVideoHandle> createVibeVideoControllerImpl(
  String sourceUrl, {
  String? localFilePath,
}) async {
  String? createdTempPath;
  VideoPlayerController? ctrl;
  try {
    if (localFilePath != null && localFilePath.isNotEmpty) {
      final f = File(localFilePath);
      if (await f.exists()) {
        ctrl = VideoPlayerController.file(f);
      }
    }
    if (ctrl == null && sourceUrl.startsWith('data:video/')) {
      final commaIdx = sourceUrl.indexOf(',');
      if (commaIdx > 0) {
        final bytes = base64Decode(sourceUrl.substring(commaIdx + 1));
        final ext = _extFromDataUri(sourceUrl);
        final file = File('${Directory.systemTemp.path}/cn_vibe_${DateTime.now().microsecondsSinceEpoch}.$ext');
        await file.writeAsBytes(bytes, flush: true);
        createdTempPath = file.path;
        ctrl = VideoPlayerController.file(file);
      }
    } else if (ctrl == null && sourceUrl.startsWith('http')) {
      ctrl = VideoPlayerController.networkUrl(Uri.parse(sourceUrl));
    }
    if (ctrl == null) return const VibeVideoHandle();
    await ctrl.initialize().timeout(const Duration(seconds: 6));
    return VibeVideoHandle(controller: ctrl, tempFilePath: createdTempPath);
  } catch (_) {
    try {
      await ctrl?.dispose();
    } catch (_) {}
    cleanupVibeTempFileImpl(createdTempPath);
    return const VibeVideoHandle();
  }
}

void cleanupVibeTempFileImpl(String? tempFilePath) {
  if (tempFilePath == null || tempFilePath.isEmpty) return;
  try {
    final f = File(tempFilePath);
    if (f.existsSync()) f.deleteSync();
  } catch (_) {}
}
