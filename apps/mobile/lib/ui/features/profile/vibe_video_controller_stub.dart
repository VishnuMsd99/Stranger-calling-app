import 'package:video_player/video_player.dart';

import 'vibe_video_controller.dart';

Future<VibeVideoHandle> createVibeVideoControllerImpl(
  String sourceUrl, {
  String? localFilePath,
}) async {
  try {
    if (sourceUrl.isEmpty) return const VibeVideoHandle();
    final ctrl = VideoPlayerController.networkUrl(Uri.parse(sourceUrl));
    await ctrl.initialize().timeout(const Duration(seconds: 6));
    return VibeVideoHandle(controller: ctrl);
  } catch (_) {
    return const VibeVideoHandle();
  }
}

void cleanupVibeTempFileImpl(String? tempFilePath) {}
