import '../../data/datasources/audio_capture_datasource.dart';

class StartListeningUsecase {
  final AudioCaptureDatasource capture;
  StartListeningUsecase(this.capture);

  Future<void> call() async {
    await capture.startRecording();
  }
}
