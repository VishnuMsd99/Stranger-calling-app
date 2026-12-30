import 'package:socket_io_client/socket_io_client.dart' as io;

typedef SocketEventHandler = void Function(Map<String, dynamic> data);

class SocketService {
  SocketService({required this.baseUrl});

  final String baseUrl;
  io.Socket? _socket;

  bool get isConnected => _socket?.connected ?? false;

  void connect({
    required String token,
    SocketEventHandler? onIncomingCall,
    SocketEventHandler? onCallAccepted,
    SocketEventHandler? onCallTick,
    SocketEventHandler? onCallEnded,
    SocketEventHandler? onCallForceEnded,
    SocketEventHandler? onCallRejected,
    SocketEventHandler? onRevealUpdated,
    SocketEventHandler? onVideoSwitchRequest,
    SocketEventHandler? onVideoSwitchResponse,
    SocketEventHandler? onGiftReceived,
    SocketEventHandler? onGiftReaction,
    SocketEventHandler? onIcebreaker,
    SocketEventHandler? onTwoTake,
    SocketEventHandler? onFavoriteOnline,
    SocketEventHandler? onFollowRequest,
    SocketEventHandler? onFollowAccepted,
    SocketEventHandler? onPushNotice,
    void Function()? onHostsChanged,
    void Function()? onSparksChanged,
  }) {
    disconnect();
    final socket = io.io(
      baseUrl,
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': token})
          .enableReconnection()
          .build(),
    );

    void bind(String event, SocketEventHandler? cb) {
      if (cb == null) return;
      socket.on(event, (dynamic payload) {
        if (payload is Map<String, dynamic>) {
          cb(payload);
        } else if (payload is Map) {
          cb(Map<String, dynamic>.from(payload));
        }
      });
    }

    bind('call:incoming', onIncomingCall);
    bind('roulette:matched', onIncomingCall);
    bind('call:accepted', onCallAccepted);
    bind('call:tick', onCallTick);
    bind('call:ended', onCallEnded);
    bind('call:force-ended', onCallForceEnded);
    bind('call:rejected', onCallRejected);
    bind('call:reveal-updated', onRevealUpdated);
    bind('call:video-switch-request', onVideoSwitchRequest);
    bind('call:video-switch-response', onVideoSwitchResponse);
    bind('call:gift-received', onGiftReceived);
    bind('call:gift-reaction', onGiftReaction);
    bind('call:icebreaker', onIcebreaker);
    bind('call:twotake', onTwoTake);
    bind('favorite:online', onFavoriteOnline);
    bind('follow:request', onFollowRequest);
    bind('follow:accepted', onFollowAccepted);
    bind('push:notice', onPushNotice);
    if (onHostsChanged != null) {
      socket.on('hosts:changed', (_) => onHostsChanged());
    }
    if (onSparksChanged != null) {
      socket.on('sparks:changed', (_) => onSparksChanged());
    }

    _socket = socket;
  }

  void emit(String event, Map<String, dynamic> data) {
    _socket?.emit(event, data);
  }

  void Function() on(String event, SocketEventHandler handler) {
    void wrapper(dynamic payload) {
      if (payload is Map<String, dynamic>) {
        handler(payload);
      } else if (payload is Map) {
        handler(Map<String, dynamic>.from(payload));
      }
    }

    _socket?.on(event, wrapper);
    return () => _socket?.off(event, wrapper);
  }

  void disconnect() {
    _socket?.dispose();
    _socket = null;
  }
}
