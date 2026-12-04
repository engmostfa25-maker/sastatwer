import '../../domain/entities/coach_context.dart';

class CoachContextModel extends CoachContext {
  const CoachContextModel({
    required super.athleteName,
    super.goal,
    super.level,
    super.injuries,
    super.weightKg,
    super.bodyFatPercent,
    super.skeletalMuscleMassKg,
    required super.currentScreen,
    super.activeExerciseName,
    super.currentSetNumber,
    super.currentWeightKg,
    super.memorySummary,
  });

  factory CoachContextModel.fromJson(Map<String, dynamic> json) {
    final inbody = json['inbody'] as Map<String, dynamic>? ?? {};
    final live = json['live_session'] as Map<String, dynamic>? ?? {};

    return CoachContextModel(
      athleteName: json['athlete_name'] ?? 'بطل المنظومة',
      goal: json['goal'] ?? 'بناء أجسام',
      level: json['level'] ?? 'متوسط',
      injuries: (json['injuries'] as List<dynamic>?)?.map((e) => e.toString()).toList() ?? const [],
      weightKg: (inbody['weight_kg'] as num?)?.toDouble(),
      bodyFatPercent: (inbody['body_fat_percent'] as num?)?.toDouble(),
      skeletalMuscleMassKg: (inbody['skeletal_muscle_mass_kg'] as num?)?.toDouble(),
      currentScreen: live['current_screen'] ?? 'الشاشة الرئيسية',
      activeExerciseName: live['active_exercise_name'],
      currentSetNumber: (live['current_set_number'] as num?)?.toInt(),
      currentWeightKg: (live['current_weight_kg'] as num?)?.toDouble(),
      memorySummary: json['memory_summary'] ?? '',
    );
  }
}
