class UserModel {
  final String username;
  final String name;
  final String role; // 'member', 'admin', 'coach', 'manager', 'superadmin'
  final String facilityName;
  final String facilityId;
  final String facilityType;
  final String? token;
  final String? phone;
  final Map<String, dynamic>? inbody;

  UserModel({
    required this.username,
    required this.name,
    required this.role,
    this.facilityName = 'Tatweer Gym',
    this.facilityId = 'FAC-01',
    this.facilityType = 'gym',
    this.token,
    this.phone,
    this.inbody,
  });

  bool get isMember => role == 'member';
  bool get isAdmin => role == 'admin' || role == 'superadmin' || role == 'manager';
  bool get isCoach => role == 'coach' || role == 'trainer';

  double? get inbodyWeight => (inbody?['weight'] as num?)?.toDouble();
  double? get inbodyFat => (inbody?['fat'] as num?)?.toDouble();
  double? get inbodyMuscle => (inbody?['muscle'] as num?)?.toDouble();

  factory UserModel.fromJson(Map<String, dynamic> json) {
    return UserModel(
      username: json['username'] ?? '',
      name: json['name'] ?? 'مستخدم المنظومة',
      role: json['role'] ?? 'member',
      facilityName: json['facilityName'] ?? 'Tatweer Gym',
      facilityId: json['facilityId'] ?? 'FAC-01',
      facilityType: json['facilityType'] ?? 'gym',
      token: json['token'],
      phone: json['phone'],
      inbody: json['inbody'] is Map<String, dynamic> ? json['inbody'] : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'username': username,
      'name': name,
      'role': role,
      'facilityName': facilityName,
      'facilityId': facilityId,
      'facilityType': facilityType,
      'token': token,
      'phone': phone,
      'inbody': inbody,
    };
  }
}
