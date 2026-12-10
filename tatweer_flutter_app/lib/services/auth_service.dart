import 'dart:convert';
import 'package:crypto/crypto.dart';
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
        // Cache a hashed copy of the password locally for offline login verification
        await prefs.setString('offline_user_${cleanId.toLowerCase()}', jsonEncode(user.toJson()));
        await prefs.setString('offline_passhash_${cleanId.toLowerCase()}', sha256.convert(utf8.encode(cleanPass)).toString());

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
      final cachedPassHash = prefs.getString('offline_passhash_${cleanId.toLowerCase()}');

      if (cachedUserStr != null && cachedPassHash == sha256.convert(utf8.encode(cleanPass)).toString()) {
        final user = UserModel.fromJson(jsonDecode(cachedUserStr));
        await saveSession(user);
        return {
          'success': true,
          'user': user,
          'isOffline': true,
          'message': 'تم تسجيل الدخول محلياً (وضع عدم الاتصال)'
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

  /// Builds HTTP headers carrying the saved session token for authenticated API calls.
  static Future<Map<String, String>> authHeaders() async {
    final headers = <String, String>{'Content-Type': 'application/json'};
    final user = await getCurrentUser();
    final token = user?.token;
    if (token != null && token.isNotEmpty) {
      headers['Authorization'] = 'Bearer $token';
    }
    return headers;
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
