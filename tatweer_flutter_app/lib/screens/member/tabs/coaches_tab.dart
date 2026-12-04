import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../theme/app_theme.dart';

class CoachesTab extends StatefulWidget {
  final String facilityName;

  const CoachesTab({super.key, this.facilityName = 'Tatweer Gym'});

  @override
  State<CoachesTab> createState() => _CoachesTabState();
}

class _CoachesTabState extends State<CoachesTab> {
  int _ptBalance = 4;
  String _selectedSpecialty = 'all';
  String _searchQuery = '';

  final List<Map<String, dynamic>> _coaches = [
    {
      'id': 'coach-1',
      'name': 'كابتن أحمد النجار',
      'role': 'كبير مدربي كمال الأجسام واللياقة',
      'specialty': 'تضخيم',
      'exp': '8 سنوات خبرة معتمدة',
      'rating': 4.9,
      'sessions': 240,
      'certs': ['ISSA Certified', 'IFBB Pro Coach', 'تغذية رياضية'],
      'bio': 'مدرب دولي معتمد متخصص في بناء البرامج الفردية وتطوير القوة البدنية والتناسق العضلي بأحدث الأساليب العلمية.',
      'hours': 'السبت - الخميس (4م - 11م)',
    },
    {
      'id': 'coach-2',
      'name': 'كابتن محمود فاروق',
      'role': 'أخصائي الفتنس وحرق الدهون وتأهيل الإصابات',
      'specialty': 'فتنس',
      'exp': '6 سنوات خبرة',
      'rating': 4.8,
      'sessions': 190,
      'certs': ['CrossFit L2', 'Rehab Specialist', 'BMR Optimizer'],
      'bio': 'خبير في برامج التحول الجسدي السريع، إنقاص الدهون بنظام علمي، وتدريبات الكروس فيت ورفع الكفاءة القلبية.',
      'hours': 'يومياً ما عدا الجمعة (10ص - 6م)',
    },
    {
      'id': 'coach-3',
      'name': 'كابتن سارة الشامي',
      'role': 'مدربة لياقة بدنية ومرونة وBody Sculpting',
      'specialty': 'فتنس',
      'exp': '5 سنوات خبرة',
      'rating': 5.0,
      'sessions': 160,
      'certs': ['ACE Certified', 'Pilates Coach', 'Weight Loss Specialist'],
      'bio': 'متخصصة في نحت القوام، تمارين المقاومة للبنات، وتحسين المرونة واللياقة مع متابعة دقيقة للنظام الغذائي.',
      'hours': 'السبت، الإثنين، الأربعاء (سيدات فقط)',
    },
    {
      'id': 'coach-4',
      'name': 'كابتن عمر الجزار',
      'role': 'بطل باورليفتنج ومدرب قوة وتحمل',
      'specialty': 'قوة',
      'exp': '9 سنوات خبرة',
      'rating': 4.9,
      'sessions': 310,
      'certs': ['USAPL Coach', 'Strength & Conditioning', 'Biomechanics'],
      'bio': 'متخصص في رفع الأوزان الحرة، تكنيك الرفعات الثلاث الكبرى، وبناء قوة عضلية صلبة بدون إصابات.',
      'hours': 'الأحد - الخميس (5م - 12 منتصف الليل)',
    },
  ];

  @override
  Widget build(BuildContext context) {
    final filtered = _coaches.where((c) {
      final matchSpecialty = _selectedSpecialty == 'all' || c['specialty'] == _selectedSpecialty;
      final matchQuery = _searchQuery.isEmpty ||
          c['name'].toString().contains(_searchQuery) ||
          c['role'].toString().contains(_searchQuery);
      return matchSpecialty && matchQuery;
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
          // PT Balance Banner
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF0B132B), Color(0xFF1C2541)],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.circular(24),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF0B132B).withValues(alpha: 0.3),
                  blurRadius: 16,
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
                              'طاقم التدريب المعتمد',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w900,
                                color: Color(0xFF0B132B),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              widget.facilityName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 11, color: Color(0xFFCBD5E1)),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'المدرب الخاص (Personal Trainers)',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'احجز حصص تدريب خاص وتابع برنامجك مباشرة مع الكباتن داخل الصالة.',
                        style: TextStyle(fontSize: 11, color: const Color(0xFFCBD5E1)),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 14),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.2)),
                  ),
                  child: Column(
                    children: [
                      const Text(
                        'رصيد الحصص',
                        style: TextStyle(fontSize: 10, color: Colors.white70),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '$_ptBalance',
                        style: const TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w900,
                          color: AppTheme.accentLime,
                          fontFamily: 'Roboto',
                        ),
                      ),
                      const Text(
                        'حصص متبقية',
                        style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.greenAccent),
                      ),
                    ],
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
              hintText: 'ابحث عن كابتن أو تخصص تدريبي...',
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

          // Specialty Filter Pills
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            child: Row(
              children: [
                _buildFilterChip('all', 'جميع الكباتن'),
                const SizedBox(width: 8),
                _buildFilterChip('تضخيم', 'كمال أجسام وتضخيم'),
                const SizedBox(width: 8),
                _buildFilterChip('فتنس', 'فتنس وكروس فيت'),
                const SizedBox(width: 8),
                _buildFilterChip('قوة', 'قوة وتحمل بدني'),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Coaches List
          if (filtered.isEmpty)
            Container(
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppTheme.border),
              ),
              child: const Column(
                children: [
                  Icon(LucideIcons.userX, size: 36, color: AppTheme.textMuted),
                  SizedBox(height: 10),
                  Text('لا يوجد كباتن مطابقين للبحث', style: TextStyle(fontWeight: FontWeight.bold)),
                ],
              ),
            )
          else
            ...filtered.map((c) => _buildCoachCard(c)),
        ],
      ),
    );
  }

  Widget _buildFilterChip(String key, String label) {
    final isSelected = _selectedSpecialty == key;
    return ChoiceChip(
      label: Text(label),
      selected: isSelected,
      onSelected: (_) => setState(() => _selectedSpecialty = key),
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

  Widget _buildCoachCard(Map<String, dynamic> c) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppTheme.border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.02),
            blurRadius: 8,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 26,
                backgroundColor: AppTheme.primary.withValues(alpha: 0.1),
                child: Text(
                  c['name'].toString().split(' ').last.substring(0, 1),
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w900,
                    color: AppTheme.primary,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            c['name'],
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w900,
                              color: AppTheme.textPrimary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: Colors.amber.shade50,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: Colors.amber.shade200),
                          ),
                          child: Row(
                            children: [
                              const Icon(LucideIcons.star, size: 12, color: Colors.amber),
                              const SizedBox(width: 4),
                              Text(
                                '${c['rating']}',
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.amber.shade900,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      c['role'],
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.primary),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      c['exp'],
                      style: const TextStyle(fontSize: 10, color: AppTheme.textMuted),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Bio snippet
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFFF8FAFC),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Text(
              c['bio'],
              style: TextStyle(fontSize: 11, color: const Color(0xFF334155), height: 1.3),
            ),
          ),

          const SizedBox(height: 12),

          // Certifications tags
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: (c['certs'] as List<String>).map((cert) {
              return Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: Colors.blue.shade50,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.blue.shade100),
                ),
                child: Text(
                  cert,
                  style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.blue.shade800),
                ),
              );
            }).toList(),
          ),

          const SizedBox(height: 14),

          // Action Buttons: Book & Chat
          Row(
            children: [
              Expanded(
                flex: 3,
                child: ElevatedButton.icon(
                  onPressed: () => _showBookingDialog(c),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  icon: const Icon(LucideIcons.calendarCheck, size: 15),
                  label: const Text(
                    'حجز حصة (1 حصة)',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                flex: 2,
                child: OutlinedButton.icon(
                  onPressed: () => _openChatSheet(c),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.primary,
                    side: const BorderSide(color: AppTheme.primary),
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  icon: const Icon(LucideIcons.messageSquare, size: 15),
                  label: const Text(
                    'محادثة',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _showBookingDialog(Map<String, dynamic> c) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        title: Row(
          children: [
            const Icon(LucideIcons.calendarCheck, color: AppTheme.primary, size: 22),
            const SizedBox(width: 8),
            Text('تأكيد حجز حصة تدريب', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('المدرب: ${c['name']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
            const SizedBox(height: 4),
            Text('مواعيد التواجد: ${c['hours']}', style: const TextStyle(fontSize: 11, color: AppTheme.textMuted)),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFECFDF5),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFA7F3D0)),
              ),
              child: Row(
                children: [
                  const Icon(LucideIcons.checkCircle2, color: AppTheme.success, size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'سيتم خصم حصة واحدة من رصيدك المتبقي ($_ptBalance حصص).',
                      style: TextStyle(fontSize: 11, color: const Color(0xFF064E3B), fontWeight: FontWeight.bold),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('إلغاء'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              if (_ptBalance > 0) {
                setState(() => _ptBalance--);
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text('تم حجز الحصة بنجاح مع ${c['name']}! المتبقي: $_ptBalance حصص'),
                    backgroundColor: AppTheme.success,
                  ),
                );
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.primary),
            child: const Text('تأكيد الحجز', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  void _openChatSheet(Map<String, dynamic> c) {
    final msgController = TextEditingController();
    final List<Map<String, String>> messages = [
      {'sender': 'coach', 'text': 'أهلاً بك يا بطل! جاهز لتمرين اليوم؟'},
      {'sender': 'member', 'text': 'تمام يا كابتن، مستعد للبرنامج الجديد.'},
    ];

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setSheetState) => Container(
          height: MediaQuery.of(context).size.height * 0.8,
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: EdgeInsets.only(
            bottom: MediaQuery.of(context).viewInsets.bottom,
          ),
          child: Column(
            children: [
              // Chat Header
              Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    CircleAvatar(
                      backgroundColor: AppTheme.primary.withValues(alpha: 0.1),
                      child: const Icon(LucideIcons.userCheck, color: AppTheme.primary),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(c['name'], style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                          const Text('محادثة موثقة بإشراف إدارة الجيم', style: TextStyle(fontSize: 10, color: AppTheme.textMuted)),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: const Icon(LucideIcons.x, size: 20),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1),

              // Chat Messages
              Expanded(
                child: ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: messages.length,
                  itemBuilder: (context, idx) {
                    final msg = messages[idx];
                    final isMe = msg['sender'] == 'member';
                    return Align(
                      alignment: isMe ? Alignment.centerLeft : Alignment.centerRight,
                      child: Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        decoration: BoxDecoration(
                          color: isMe ? AppTheme.primary : const Color(0xFFF1F5F9),
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Text(
                          msg['text']!,
                          style: TextStyle(
                            fontSize: 12,
                            color: isMe ? Colors.white : AppTheme.textPrimary,
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),

              // Chat Input
              Container(
                padding: const EdgeInsets.all(12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: AppTheme.border)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: msgController,
                        decoration: InputDecoration(
                          hintText: 'اكتب رسالتك للكابتن...',
                          hintStyle: const TextStyle(fontSize: 12),
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(20)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton(
                      icon: const Icon(LucideIcons.send, color: AppTheme.primary),
                      onPressed: () {
                        if (msgController.text.trim().isNotEmpty) {
                          setSheetState(() {
                            messages.add({'sender': 'member', 'text': msgController.text.trim()});
                            msgController.clear();
                          });
                        }
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
