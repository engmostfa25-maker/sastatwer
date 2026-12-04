import '../../data/datasources/audio_playback_datasource.dart';

class StopSpeakingUsecase {
  final AudioPlaybackDatasource playback;
  StopSpeakingUsecase(this.playback);

  Future<void> call() async {
    await playback.stop();
  }
}
