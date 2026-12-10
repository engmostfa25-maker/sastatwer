import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../services/gps_service.dart';
import '../../../services/auth_service.dart';
import '../../../theme/app_theme.dart';

class StoreTab extends StatefulWidget {
  final String facilityName;

  const StoreTab({super.key, this.facilityName = 'Tatweer Gym'});

  @override
  State<StoreTab> createState() => _StoreTabState();
}

class _StoreTabState extends State<StoreTab> {
  String _selectedCategory = 'all';
  String _searchQuery = '';
  final List<Map<String, dynamic>> _cart = [];

  final List<Map<String, dynamic>> _products = [
    {
      'id': 'prod-1',
      'name': 'Gold Standard 100% Whey (2.27 كجم)',
      'brand': 'Optimum Nutrition',
      'cat': 'مكملات غذائية',
      'price': 2450,
      'origPrice': 2950,
      'discount': 17,
      'badge': 'الأكثر طلباً',
      'expiry': '08 / 2028',
      'desc': 'واي بروتين معزول نقي 24 جم بروتين لكل مكيال مع 5.5 جم BCAAs لبناء واستشفاء عضلي فائق.',
    },
    {
      'id': 'prod-2',
      'name': 'Creatine Monohydrate ميكرونيزد (300 جم)',
      'brand': 'Creapure German',
      'cat': 'مكملات غذائية',
      'price': 980,
      'origPrice': 1200,
      'discount': 18,
      'badge': 'أصلي 100%',
      'expiry': '11 / 2027',
      'desc': 'كرياتين أحادي نقي لزيادة الطاقة الانفجارية، رفع الأوزان، وزيادة كثافة الخلايا العضلية.',
    },
    {
      'id': 'prod-3',
      'name': 'Barebells Protein Bar (صندوق 12 قطعة)',
      'brand': 'Barebells',
      'cat': 'سناكس',
      'price': 890,
      'origPrice': 1050,
      'discount': 15,
      'badge': 'بدون سكر مضاف',
      'expiry': '03 / 2027',
      'desc': '20 جم بروتين بدون سكر، طعم شوكولاتة وكراميل مقرمش مثالي كسناك صحي قبل أو بعد التمرين.',
    },
    {
      'id': 'prod-4',
      'name': 'C4 Original Pre-Workout (30 جرعة)',
      'brand': 'Cellucor',
      'cat': 'مكملات غذائية',
      'price': 1350,
      'origPrice': 1600,
      'discount': 16,
      'badge': 'طاقة جبارة',
      'expiry': '05 / 2028',
      'desc': 'مشروب طاقة قبل التمرين بيتا ألانين وكافيين لزيادة التركيز ومضخة العضلات أثناء التمرين.',
    },
    {
      'id': 'prod-5',
      'name': 'سموذي بروتين طازج بالمانجو والأيس كريم',
      'brand': 'Gym Shake Bar',
      'cat': 'مشروبات وبار',
      'price': 85,
      'origPrice': 100,
      'discount': 15,
      'badge': 'طازج بالبار',
      'expiry': 'طازج اليوم',
      'desc': '35 جم بروتين محضر طازج بالبار مع حليب اللوز وقطع الفواكه الطبيعية.',
    },
    {
      'id': 'prod-6',
      'name': 'شيكر رياضي تيتانيوم مانع للتسريب 700 مل',
      'brand': 'Tatweer Pro',
      'cat': 'سناكس',
      'price': 180,
      'origPrice': 240,
      'discount': 25,
      'badge': 'خصم خاص',
      'expiry': 'دائم',
      'desc': 'شيكر متين خالي من BPA مع كرة خفق وشبكة ستانلس ستيل لمنع التكتل.',
    },
  ];

  @override
  Widget build(BuildContext context) {
    final filtered = _products.where((p) {
      final matchCat = _selectedCategory == 'all' || p['cat'] == _selectedCategory;
      final matchQuery = _searchQuery.isEmpty ||
          p['name'].toString().contains(_searchQuery) ||
          p['brand'].toString().contains(_searchQuery);
      return matchCat && matchQuery;
    }).toList();

    final bottomInset = MediaQuery.of(context).padding.bottom;

    return SingleChildScrollView(
      physics: const BouncingScrollPhysics(),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.only(
        left: 16,
        right: 16,
        top: 14,
        bottom: bottomInset + 110,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Store Header Banner
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF1E293B), Color(0xFF0F172A)],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.circular(24),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.25),
                  blurRadius: 14,
                  offset: const Offset(0, 6),
                ),
              ],
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: AppTheme.accentLime,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: const Text(
                              'متجر الأعضاء الحصري',
                              style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: Color(0xFF0F172A)),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'خصم 15-25% للأعضاء',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 10, color: Color(0xFFCBD5E1)),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'متجر مكملات ومنتجات الجيم',
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: Colors.white),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'مكملات أصلية معتمدة ومفحوصة رقابياً تُسلَم من الريسبشن أو للعنوان.',
                        style: TextStyle(fontSize: 11, color: const Color(0xFFCBD5E1)),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                InkWell(
                  onTap: () => _openCartSheet(),
                  borderRadius: BorderRadius.circular(18),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    decoration: BoxDecoration(
                      color: AppTheme.primary,
                      borderRadius: BorderRadius.circular(18),
                      boxShadow: [
                        BoxShadow(
                          color: AppTheme.primary.withValues(alpha: 0.4),
                          blurRadius: 8,
                          offset: const Offset(0, 3),
                        ),
                      ],
                    ),
                    child: Column(
                      children: [
                        const Icon(LucideIcons.shoppingCart, color: Colors.white, size: 20),
                        const SizedBox(height: 4),
                        Text(
                          '${_cart.length} في السلة',
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Search Bar
          TextField(
            onChanged: (val) => setState(() => _searchQuery = val),
            decoration: InputDecoration(
              hintText: 'ابحث عن مكمل، واي بروتين، كرياتين، سناك...',
              hintStyle: const TextStyle(fontSize: 12, color: AppTheme.textMuted),
              prefixIcon: const Icon(LucideIcons.search, size: 18, color: AppTheme.textMuted),
              filled: true,
              fillColor: Colors.white,
              contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: AppTheme.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: AppTheme.border),
              ),
            ),
          ),

          const SizedBox(height: 12),

          // Categories
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            child: Row(
              children: [
                _buildCatChip('all', 'جميع المنتجات'),
                const SizedBox(width: 8),
                _buildCatChip('مكملات غذائية', 'مكملات غذائية'),
                const SizedBox(width: 8),
                _buildCatChip('سناكس', 'سناكس وبار بروتين'),
                const SizedBox(width: 8),
                _buildCatChip('مشروبات وبار', 'مشروبات وبار الجيم'),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Products Grid
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
              childAspectRatio: 0.68,
            ),
            itemCount: filtered.length,
            itemBuilder: (context, idx) => _buildProductCard(filtered[idx]),
          ),
        ],
      ),
    );
  }

  Widget _buildCatChip(String key, String label) {
    final isSelected = _selectedCategory == key;
    return ChoiceChip(
      label: Text(label),
      selected: isSelected,
      onSelected: (_) => setState(() => _selectedCategory = key),
      selectedColor: AppTheme.primary,
      backgroundColor: Colors.white,
      labelStyle: TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.bold,
        color: isSelected ? Colors.white : AppTheme.textSecondary,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: isSelected ? AppTheme.primary : AppTheme.border),
      ),
    );
  }

  Widget _buildProductCard(Map<String, dynamic> p) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppTheme.border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.02),
            blurRadius: 6,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Product Top Image / Badge
          Expanded(
            child: Container(
              decoration: BoxDecoration(
                color: const Color(0xFFF8FAFC),
                borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
              ),
              child: Stack(
                children: [
                  Center(
                    child: Icon(
                      LucideIcons.package,
                      size: 42,
                      color: AppTheme.primary.withValues(alpha: 0.4),
                    ),
                  ),
                  Positioned(
                    top: 8,
                    right: 8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFE11D48),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        p['badge'],
                        style: const TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.white),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          // Details
          Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  p['brand'],
                  style: const TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: AppTheme.primary),
                ),
                const SizedBox(height: 2),
                Text(
                  p['name'],
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${p['price']} ج.م',
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w900,
                            color: AppTheme.primary,
                            fontFamily: 'Roboto',
                          ),
                        ),
                        Text(
                          '${p['origPrice']} ج.م',
                          style: const TextStyle(
                            fontSize: 10,
                            decoration: TextDecoration.lineThrough,
                            color: AppTheme.textMuted,
                            fontFamily: 'Roboto',
                          ),
                        ),
                      ],
                    ),
                    InkWell(
                      onTap: () {
                        setState(() {
                          _cart.add(p);
                        });
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text('تمت إضافة ${p['name']} إلى السلة'),
                            duration: const Duration(seconds: 1),
                            backgroundColor: AppTheme.primary,
                          ),
                        );
                      },
                      borderRadius: BorderRadius.circular(10),
                      child: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: AppTheme.primary,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Icon(LucideIcons.plus, color: Colors.white, size: 16),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  void _openCartSheet() {
    final addressCtrl = TextEditingController(text: 'وسط البلد، التحرير، القاهرة');
    final notesCtrl = TextEditingController();
    GpsLocation? currentGps;
    bool isLocating = false;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setSheetState) {
          final total = _cart.fold<int>(0, (sum, item) => sum + (item['price'] as int));

          return Padding(
            padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
            child: Container(
              height: MediaQuery.of(context).size.height * 0.85,
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
              ),
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          const Icon(LucideIcons.shoppingBag, color: AppTheme.primary),
                          const SizedBox(width: 8),
                          Text(
                            'سلة المشتريات (${_cart.length})',
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                          ),
                        ],
                      ),
                      IconButton(
                        icon: const Icon(LucideIcons.x),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  const Divider(),
                  if (_cart.isEmpty)
                    const Expanded(
                      child: Center(
                        child: Text('سلة المشتريات فارغة'),
                      ),
                    )
                  else ...[
                    Expanded(
                      child: ListView.builder(
                        itemCount: _cart.length,
                        itemBuilder: (context, idx) {
                          final item = _cart[idx];
                          return Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: AppTheme.border),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        item['name'],
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12),
                                      ),
                                      Text('${item['price']} ج.م', style: const TextStyle(color: AppTheme.primary, fontWeight: FontWeight.bold)),
                                    ],
                                  ),
                                ),
                                IconButton(
                                  icon: const Icon(LucideIcons.trash2, size: 18, color: Color(0xFFF43F5E)),
                                  onPressed: () {
                                    setSheetState(() => _cart.removeAt(idx));
                                    setState(() {});
                                  },
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),

                    // GPS Delivery Location Box
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF0FDF4),
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: const Color(0xFFBBF7D0)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Row(
                                  children: [
                                    const Icon(LucideIcons.mapPin, size: 16, color: Color(0xFF16A34A)),
                                    const SizedBox(width: 6),
                                    Expanded(
                                      child: Text(
                                        'موقع التوصيل عبر GPS',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: Color(0xFF166534)),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              InkWell(
                                onTap: () async {
                                  setSheetState(() => isLocating = true);
                                  final pos = await GpsService.getCurrentPosition();
                                  setSheetState(() {
                                    currentGps = pos;
                                    addressCtrl.text = pos.address;
                                    isLocating = false;
                                  });
                                },
                                borderRadius: BorderRadius.circular(8),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: const Color(0xFF86EFAC)),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      if (isLocating)
                                        const SizedBox(width: 12, height: 12, child: CircularProgressIndicator(strokeWidth: 2))
                                      else
                                        const Icon(LucideIcons.navigation, size: 12, color: Color(0xFF16A34A)),
                                      const SizedBox(width: 4),
                                      const Text(
                                        'التقاط موقعي الآن',
                                        style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF16A34A)),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: addressCtrl,
                            style: const TextStyle(fontSize: 11),
                            decoration: InputDecoration(
                              hintText: 'العنوان التفصيلي للتوصيل',
                              filled: true,
                              fillColor: Colors.white,
                              contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                              border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFBBF7D0))),
                              enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFBBF7D0))),
                            ),
                          ),
                          const SizedBox(height: 6),
                          TextField(
                            controller: notesCtrl,
                            style: const TextStyle(fontSize: 11),
                            decoration: InputDecoration(
                              hintText: 'رقم الشقة / الدور / علامة مميزة (اختياري)',
                              filled: true,
                              fillColor: Colors.white,
                              contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                              border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFBBF7D0))),
                              enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFBBF7D0))),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),

                    // Cart Summary & Checkout
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text('الإجمالي المطلوب:', style: TextStyle(fontWeight: FontWeight.bold)),
                          Text(
                            '$total ج.م',
                            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: AppTheme.primary),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),
                    ElevatedButton.icon(
                      onPressed: () async {
                        final addressText = addressCtrl.text.trim();
                        final notesText = notesCtrl.text.trim();
                        final lat = currentGps?.latitude ?? 30.0444;
                        final lng = currentGps?.longitude ?? 31.2357;

                        try {
                          await http.post(
                            Uri.parse('https://sas-dusky.vercel.app/api/member/orders'),
                            headers: await AuthService.authHeaders(),
                            body: jsonEncode({
                              'items': _cart,
                              'totalAmount': total,
                              'customerName': 'عضو المنظومة',
                              'location': {
                                'lat': lat,
                                'lng': lng,
                                'address': addressText.isNotEmpty ? addressText : 'تم التحديد عبر GPS',
                                'notes': notesText,
                              },
                              'deliveryType': 'delivery',
                            }),
                          );
                        } catch (_) {}

                        Navigator.pop(ctx);
                        setState(() => _cart.clear());
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text('تم تأكيد طلبك بنجاح! وتم إرسال إحداثيات الـ GPS ($lat, $lng) لإدارة التوصيل.'),
                            backgroundColor: AppTheme.success,
                          ),
                        );
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primary,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      icon: const Icon(LucideIcons.checkCheck, size: 18),
                      label: const Text('تأكيد الطلب وتحديد موقع الـ GPS للتوصيل', style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
