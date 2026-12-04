class CoachToolAction {
  final String tool;
  final Map<String, dynamic> parameters;
  final String? confirmationMessage;

  const CoachToolAction({
    required this.tool,
    this.parameters = const {},
    this.confirmationMessage,
  });

  factory CoachToolAction.fromJson(Map<String, dynamic> json) {
    return CoachToolAction(
      tool: json['tool'] ?? json['name'] ?? '',
      parameters: json['parameters'] is Map<String, dynamic>
          ? json['parameters']
          : (json['args'] is Map<String, dynamic> ? json['args'] : {}),
      confirmationMessage: json['confirmation_message'] ?? json['message'],
    );
  }

  Map<String, dynamic> toJson() => {
        'tool': tool,
        'parameters': parameters,
        'confirmation_message': confirmationMessage,
      };
}
