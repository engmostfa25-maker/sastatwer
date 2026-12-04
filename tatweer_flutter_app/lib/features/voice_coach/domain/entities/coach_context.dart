class CoachContext {
  final String athleteName;
  final String goal; // e.g. bulk, cut, maintenance
  final String level; // e.g. beginner, intermediate, advanced
  final List<String> injuries;
  final double? weightKg;
  final double? bodyFatPercent;
  final double? skeletalMuscleMassKg;
  final String currentScreen;
  final String? activeExerciseName;
  final int? currentSetNumber;
  final double? currentWeightKg;
  final String memorySummary;

  const CoachContext({
    required this.athleteName,
    this.goal = 'تضخيم وبناء عضلي نقي (Hypertrophy)',
    this.level = 'متوسط إلى متقدم',
    this.injuries = const [],
    this.weightKg,
    this.bodyFatPercent,
    this.skeletalMuscleMassKg,
    required this.currentScreen,
    this.activeExerciseName,
    this.currentSetNumber,
    this.currentWeightKg,
    this.memorySummary = '',
  });

  Map<String, dynamic> toJson() => {
        'athlete_name': athleteName,
        'goal': goal,
        'level': level,
        'injuries': injuries,
        'inbody': {
          'weight_kg': weightKg,
          'body_fat_percent': bodyFatPercent,
          'skeletal_muscle_mass_kg': skeletalMuscleMassKg,
        },
        'live_session': {
          'current_screen': currentScreen,
          'active_exercise_name': activeExerciseName,
          'current_set_number': currentSetNumber,
          'current_weight_kg': currentWeightKg,
        },
        'memory_summary': memorySummary,
      };
}
