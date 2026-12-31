import 'package:video_player/video_player.dart';

import 'vibe_video_controller_stub.dart'
    if (dart.library.io) 'vibe_video_controller_io.dart' as impl;

class VibeVideoHandle {
  const VibeVideoHandle({this.controller, this.tempFilePath});

  final VideoPlayerController? controller;
  final String? tempFilePath;
}

Future<VibeVideoHandle> createVibeVideoController(
  String sourceUrl, {
  String? localFilePath,
}) {
  return impl.createVibeVideoControllerImpl(sourceUrl, localFilePath: localFilePath);
}

void cleanupVibeTempFile(String? tempFilePath) {
  impl.cleanupVibeTempFileImpl(tempFilePath);
}
