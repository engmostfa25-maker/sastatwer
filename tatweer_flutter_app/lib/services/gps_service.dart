import 'dart:convert';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;

class GpsLocation {
  final double latitude;
  final double longitude;
  final String address;
  final bool isRealGps;

  const GpsLocation({
    required this.latitude,
    required this.longitude,
    required this.address,
    this.isRealGps = false,
  });

  String get googleMapsUrl => 'https://www.google.com/maps/search/?api=1&query=$latitude,$longitude';
}

class GpsService {
  // Preset default fallback coordinates across Egypt
  static final List<GpsLocation> popularLocations = [
    const GpsLocation(latitude: 31.0409, longitude: 31.3785, address: 'المنصورة، الدقهلية'),
    const GpsLocation(latitude: 30.0444, longitude: 31.2357, address: 'ميدان التحرير، وسط البلد، القاهرة'),
    const GpsLocation(latitude: 29.9602, longitude: 31.2569, address: 'المعادي - شارع اللاسلكي، القاهرة'),
    const GpsLocation(latitude: 30.0561, longitude: 31.3301, address: 'مدينة نصر - عباس العقاد، القاهرة'),
    const GpsLocation(latitude: 30.0270, longitude: 31.4913, address: 'التجمع الخامس - شارع التسعين، القاهرة الجديدة'),
    const GpsLocation(latitude: 30.0131, longitude: 31.2089, address: 'الدقي والمهندسين، الجيزة'),
    const GpsLocation(latitude: 31.2215, longitude: 29.9482, address: 'سيدي جابر - الكورنيش، الإسكندرية'),
    const GpsLocation(latitude: 30.7865, longitude: 31.0004, address: 'شارع البحر، طنطا، الغربية'),
  ];

  /// Requests permission from device/browser and retrieves the real live GPS position
  /// with automatic fallback to high-accuracy IP Geolocation if sensor is unavailable.
  static Future<GpsLocation> getCurrentPosition() async {
    // 1. First Priority: Native GPS / Browser Geolocation
    try {
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.whileInUse || permission == LocationPermission.always) {
        const LocationSettings locationSettings = LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 5),
        );
        final Position pos = await Geolocator.getCurrentPosition(
          locationSettings: locationSettings,
        );

        // Reverse geocode to find exact neighborhood/city in Arabic
        String friendlyAddress = 'موقعك الفعلي عبر GPS';
        try {
          final url = Uri.parse(
            'https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.latitude}&lon=${pos.longitude}&zoom=16&addressdetails=1&accept-language=ar',
          );
          final res = await http.get(url, headers: {
            'User-Agent': 'TatweerGymApp/1.3.0',
          }).timeout(const Duration(seconds: 3));

          if (res.statusCode == 200) {
            final data = jsonDecode(res.body);
            final addr = data['address'] as Map<String, dynamic>?;
            if (addr != null) {
              final suburb = addr['suburb'] ?? addr['neighbourhood'] ?? addr['residential'] ?? addr['quarter'] ?? addr['subdistrict'];
              final city = addr['city'] ?? addr['town'] ?? addr['state'] ?? addr['governorate'];
              if (suburb != null && city != null) {
                friendlyAddress = '$suburb، $city';
              } else if (data['display_name'] != null) {
                final parts = data['display_name'].toString().split(',');
                friendlyAddress = parts.take(2).join(',').trim();
              }
            }
          }
        } catch (_) {}

        return GpsLocation(
          latitude: pos.latitude,
          longitude: pos.longitude,
          address: friendlyAddress,
          isRealGps: true,
        );
      }
    } catch (e) {
      debugPrint('[GpsService] Native GPS attempt failed: $e - attempting IP Geolocation fallback');
    }

    // 2. Second Priority: High-Accuracy Network IP Geolocation
    // Pinpoints the user's actual city and coordinates in Egypt seamlessly
    try {
      final res = await http.get(
        Uri.parse('https://sas-dusky.vercel.app/api/geo/ip'),
      ).timeout(const Duration(seconds: 4));

      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['lat'] != null && data['lng'] != null) {
          final lat = (data['lat'] as num).toDouble();
          final lng = (data['lng'] as num).toDouble();
          final addr = data['address']?.toString() ?? '${data['city'] ?? 'موقعك'}، مصر';
          return GpsLocation(
            latitude: lat,
            longitude: lng,
            address: addr,
            isRealGps: true,
          );
        }
      }
    } catch (e) {
      debugPrint('[GpsService] IP Geolocation fallback failed: $e');
    }

    // 3. Final Fallback
    return popularLocations[0];
  }

  /// Calculates distance in kilometers between two GPS coordinates using Haversine formula
  static double calculateDistanceKm(double lat1, double lon1, double lat2, double lon2) {
    const earthRadiusKm = 6371.0;

    final dLat = (lat2 - lat1) * (pi / 180.0);
    final dLon = (lon2 - lon1) * (pi / 180.0);

    final a = sin(dLat / 2) * sin(dLat / 2) +
        cos(lat1 * (pi / 180.0)) * cos(lat2 * (pi / 180.0)) * sin(dLon / 2) * sin(dLon / 2);

    final c = 2 * atan2(sqrt(a), sqrt(1 - a));
    final distance = earthRadiusKm * c;

    return (distance * 10).round() / 10.0;
  }

  /// Returns friendly text format for distance (e.g., "350 متر" or "1.8 كم")
  static String formatDistance(double km) {
    if (km < 1.0) {
      final meters = (km * 1000).round();
      return '$meters متر';
    }
    return '${km.toStringAsFixed(1)} كم';
  }
}
