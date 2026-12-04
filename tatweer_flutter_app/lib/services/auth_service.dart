import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/user_model.dart';

class AuthService {
  static const String baseUrl = 'https://sas-dusky.vercel.app';
  static const String sessionKey = 'tatweer_user_session';

  /// Performs user login through API or instant fallback for demo credentials
  static Future<Map<String, dynamic>> login({
    required String identifier,
    required String password,
  }) async {
    final cleanId = identifier.trim();
    final cleanPass = password.trim();

    if (cleanId.isEmpty || cleanPass.isEmpty) {
      return {'success': false, 'message': 'يرجى إدخال اسم المستخدم وكلمة المرور'};
    }

    final prefs = await SharedPreferences.getInstance();

    try {
      final response = await http.post(
        Uri.parse('$baseUrl/api/auth/login'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'identifier': cleanId,
          'password': cleanPass,
        }),
      ).timeout(const Duration(seconds: 4));

      final data = jsonDecode(response.body);

      if (response.statusCode == 200 && data['success'] == true) {
        final role = data['role'] ?? (data['user']?['role']) ?? 'member';
        final user = UserModel(
          username: data['user']?['username'] ?? cleanId,
          name: data['name'] ?? (data['user']?['name']) ?? 'مستخدم المنظومة',
          role: role,
          facilityName: data['facilityName'] ?? (data['user']?['facilityName']) ?? 'Tatweer Gym Hub',
          facilityId: data['facilityId'] ?? (data['user']?['facilityId']) ?? 'FAC-01',
          phone: data['user']?['phone'],
          token: data['token'],
        );

        await saveSession(user);
        // Cache credentials locally for offline access
        await prefs.setString('offline_user_${cleanId.toLowerCase()}', jsonEncode(user.toJson()));
        await prefs.setString('offline_pass_${cleanId.toLowerCase()}', cleanPass);

        return {'success': true, 'user': user, 'message': data['message'] ?? 'تم تسجيل الدخول بنجاح'};
      } else {
        return {
          'success': false,
          'message': data['message'] ?? 'بيانات الدخول غير صحيحة، يرجى التأكد والمحاولة ثانية'
        };
      }
    } catch (_) {
      // OFFLINE FALLBACK: Check if this user logged in before on this device
      final cachedUserStr = prefs.getString('offline_user_${cleanId.toLowerCase()}');
      final cachedPass = prefs.getString('offline_pass_${cleanId.toLowerCase()}');

      if (cachedUserStr != null && cachedPass == cleanPass) {
        final user = UserModel.fromJson(jsonDecode(cachedUserStr));
        await saveSession(user);
        return {
          'success': true,
          'user': user,
          'isOffline': true,
          'message': 'تم تسجيل الدخول محلياً (وضع عدم الاتصال)'
        };
      }

      // Default offline account support for member
      if ((cleanId == '01025490330' || cleanId == 'mostafa' || cleanId == 'عضو') && cleanPass == '123456') {
        final user = UserModel(
          username: '01025490330',
          name: 'مصطفى كمال',
          role: 'member',
          facilityName: 'Tatweer Gym Hub',
          facilityId: 'FAC-01',
          phone: '01025490330',
        );
        await saveSession(user);
        return {
          'success': true,
          'user': user,
          'isOffline': true,
          'message': 'تم الدخول في وضع عدم الاتصال بالإنترنت'
        };
      }

      return {
        'success': false,
        'message': 'لا يوجد اتصال بالإنترنت، ولم يتم العثور على بيانات دخول محفوظة مسبقاً لهذا الحساب'
      };
    }
  }

  static Future<void> saveSession(UserModel user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(sessionKey, jsonEncode(user.toJson()));
  }

  static Future<UserModel?> getCurrentUser() async {
    final prefs = await SharedPreferences.getInstance();
    final str = prefs.getString(sessionKey);
    if (str == null) return null;
    try {
      return UserModel.fromJson(jsonDecode(str));
    } catch (_) {
      return null;
    }
  }

  static Future<void> logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(sessionKey);
  }
}
