import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

class LocalCacheService {
  static const String _offlineWorkoutsKey = 'offline_completed_workouts';
  static const String _equipmentSelectionKey = 'user_selected_equipment';
  static const String _volumeLoadKey = 'user_cumulative_volume_load';
  static const String _wearableStatsKey = 'wearable_synced_stats';

  /// Save completed workout offline
  static Future<void> saveWorkoutCompletionLocally(String workoutTitle, bool isDone) async {
    final prefs = await SharedPreferences.getInstance();
    final data = prefs.getString(_offlineWorkoutsKey);
    Map<String, dynamic> map = data != null ? jsonDecode(data) : {};
    map[workoutTitle] = {
      'done': isDone,
      'timestamp': DateTime.now().toIso8601String(),
      'synced': false,
    };
    await prefs.setString(_offlineWorkoutsKey, jsonEncode(map));
  }

  /// Get locally cached workout statuses
  static Future<Map<String, dynamic>> getOfflineWorkouts() async {
    final prefs = await SharedPreferences.getInstance();
    final data = prefs.getString(_offlineWorkoutsKey);
    return data != null ? jsonDecode(data) : {};
  }

  /// Save equipment selection
  static Future<void> saveEquipment(List<String> equipment) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_equipmentSelectionKey, equipment);
  }

  /// Get equipment selection
  static Future<List<String>> getEquipment() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getStringList(_equipmentSelectionKey) ?? ['dumbbells', 'barbell', 'bench', 'cables'];
  }

  /// Track volume load (kg lifted today)
  static Future<int> addVolumeLoad(int kg) async {
    final prefs = await SharedPreferences.getInstance();
    final current = prefs.getInt(_volumeLoadKey) ?? 4850;
    final updated = current + kg;
    await prefs.setInt(_volumeLoadKey, updated);
    return updated;
  }

  static Future<int> getVolumeLoad() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getInt(_volumeLoadKey) ?? 4850;
  }

  /// Save Wearable Health Stats (Smart Watch)
  static Future<void> saveWearableStats({required int steps, required int heartRate, required int activeCalories}) async {
    final prefs = await SharedPreferences.getInstance();
    final data = {
      'steps': steps,
      'heartRate': heartRate,
      'activeCalories': activeCalories,
      'lastSync': DateTime.now().toIso8601String(),
    };
    await prefs.setString(_wearableStatsKey, jsonEncode(data));
  }

  static Future<Map<String, dynamic>> getWearableStats() async {
    final prefs = await SharedPreferences.getInstance();
    final data = prefs.getString(_wearableStatsKey);
    return data != null
        ? jsonDecode(data)
        : {
            'steps': 8420,
            'heartRate': 72,
            'activeCalories': 540,
            'lastSync': 'متزامن تلقائياً من الساعة الذكية',
          };
  }
}
