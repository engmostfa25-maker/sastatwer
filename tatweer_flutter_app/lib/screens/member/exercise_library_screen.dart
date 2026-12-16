import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:video_player/video_player.dart';

import '../../models/exercise.dart';
import '../../services/exercise_library_service.dart';
import '../../theme/app_theme.dart';

/// The exercise library inside the member app.
///
/// The list, the cues and the videos all come from the same `library.json` the
/// member web page reads, so the app never shows a different exercise than the
/// site does. Videos stream on demand; a video that has been watched is kept on
/// the device and plays offline afterwards.
class ExerciseLibraryScreen extends StatefulWidget {
  /// Tests render the screen from a fixture instead of the network.
  final ExerciseLibrary? injectedLibrary;

  /// Tests pass false: a video surface needs a platform view.
  final bool enableVideo;

  const ExerciseLibraryScreen({
    super.key,
    this.injectedLibrary,
    this.enableVideo = true,
  });

  @override
  State<ExerciseLibraryScreen> createState() => _ExerciseLibraryScreenState();
}

class _ExerciseLibraryScreenState extends State<ExerciseLibraryScreen> {
  ExerciseLibrary? _library;
  bool _loading = true;
  String? _error;

  String _muscle = ExerciseLibrary.allLabel;
  String _level = ExerciseLibrary.allLabel;
  String _equipment = ExerciseLibrary.allLabel;
  final TextEditingController _search = TextEditingController();

  int _cacheBytes = 0;

  @override
  void initState() {
    super.initState();
    _boot();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _boot() async {
    if (widget.injectedLibrary != null) {
      setState(() {
        _library = widget.injectedLibrary;
        _loading = false;
      });
      return;
    }
    try {
      final library = await ExerciseLibraryService.load();
      if (!mounted) return;
      setState(() {
        _library = library;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'مكتبة التمارين مش متاحة دلوقتي. اتأكد من النت وجرب تاني.';
        _loading = false;
      });
    }
    final bytes = await ExerciseLibraryService.cacheSizeBytes();
    if (!mounted) return;
    setState(() => _cacheBytes = bytes);
  }

  Future<void> _reload() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final library = await ExerciseLibraryService.load(forceRefresh: true);
      if (!mounted) return;
      setState(() {
        _library = library;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'مش قادر أحدّث المكتبة. النسخة المحفوظة على الجهاز هي اللي شغالة.';
        _loading = false;
      });
    }
  }

  void _pick({String? muscle, String? level, String? equipment}) {
    setState(() {
      if (muscle != null) _muscle = muscle;
      if (level != null) _level = level;
      if (equipment != null) _equipment = equipment;
    });
  }

  List<Exercise> get _visible {
    final library = _library;
    if (library == null) return const <Exercise>[];
    return library.filtered(
      muscle: _muscle,
      level: _level,
      equipment: _equipment,
      query: _search.text,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('مكتبة التمارين'),
        actions: [
          IconButton(
            tooltip: 'تحديث المكتبة',
            onPressed: _loading ? null : _reload,
            icon: const Icon(Icons.refresh, size: 20),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: _loading
            ? const Center(child: CircularProgressIndicator(color: AppTheme.primary))
            : _error != null && _library == null
                ? _ErrorState(message: _error!, onRetry: _reload)
                : _content(context),
      ),
    );
  }

  Widget _content(BuildContext context) {
    final library = _library!;
    final visible = _visible;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: _SearchField(
            controller: _search,
            onChanged: (_) => setState(() {}),
          ),
        ),
        const SizedBox(height: 10),
        _ChipRow(
          label: 'العضلة',
          values: library.muscles,
          selected: _muscle,
          onSelected: (value) => _pick(muscle: value),
        ),
        _ChipRow(
          label: 'المستوى',
          values: library.levels,
          selected: _level,
          onSelected: (value) => _pick(level: value),
        ),
        _ChipRow(
          label: 'الأدوات',
          values: library.equipments,
          selected: _equipment,
          onSelected: (value) => _pick(equipment: value),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
          child: Row(
            children: [
              Text(
                '${visible.length} تمرين',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w900,
                  color: AppTheme.textPrimary,
                ),
              ),
              const SizedBox(width: 8),
              if (_cacheBytes > 0)
                Text(
                  '· محفوظ على الجهاز ${_formatBytes(_cacheBytes)}',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.success,
                  ),
                ),
              const Spacer(),
              if (_error != null)
                const Icon(LucideIcons.alertCircle, size: 14, color: AppTheme.warning),
            ],
          ),
        ),
        Expanded(
          child: visible.isEmpty
              ? const _EmptyState()
              : GridView.builder(
                  padding: EdgeInsets.fromLTRB(16, 0, 16, bottomInset + 24),
                  physics: const BouncingScrollPhysics(),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 12,
                    childAspectRatio: 1.0,
                  ),
                  itemCount: visible.length,
                  itemBuilder: (context, index) {
                    final exercise = visible[index];
                    return _ExerciseCard(
                      exercise: exercise,
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => ExerciseDetailScreen(
                            exercise: exercise,
                            enableVideo: widget.enableVideo,
                          ),
                        ),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  static String _formatBytes(int bytes) {
    final mb = bytes / (1024 * 1024);
    if (mb >= 1) return '${mb.toStringAsFixed(1)} م.ب';
    return '${(bytes / 1024).round()} ك.ب';
  }
}

class _SearchField extends StatelessWidget {
  final TextEditingController controller;
  final ValueChanged<String> onChanged;

  const _SearchField({required this.controller, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 44,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.border),
      ),
      child: TextField(
        controller: controller,
        onChanged: onChanged,
        textInputAction: TextInputAction.search,
        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
        decoration: const InputDecoration(
          isDense: true,
          border: InputBorder.none,
          contentPadding: EdgeInsets.symmetric(vertical: 12),
          prefixIcon: Icon(LucideIcons.search, size: 16, color: AppTheme.textMuted),
          hintText: 'دوّر على تمرين أو عضلة',
          hintStyle: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.textMuted),
        ),
      ),
    );
  }
}

class _ChipRow extends StatefulWidget {
  final String label;
  final List<String> values;
  final String selected;
  final ValueChanged<String> onSelected;

  const _ChipRow({
    required this.label,
    required this.values,
    required this.selected,
    required this.onSelected,
  });

  @override
  State<_ChipRow> createState() => _ChipRowState();
}

class _ChipRowState extends State<_ChipRow> {
  final ScrollController _controller = ScrollController();
  bool _atStart = true;
  bool _atEnd = false;

  @override
  void initState() {
    super.initState();
    _controller.addListener(_updateEdges);
    WidgetsBinding.instance.addPostFrameCallback((_) => _updateEdges());
  }

  @override
  void dispose() {
    _controller.removeListener(_updateEdges);
    _controller.dispose();
    super.dispose();
  }

  void _updateEdges() {
    if (!_controller.hasClients) return;
    final position = _controller.position;
    final atStart = position.pixels <= position.minScrollExtent + 0.5;
    final atEnd = position.pixels >= position.maxScrollExtent - 0.5;
    if (atStart != _atStart || atEnd != _atEnd) {
      setState(() {
        _atStart = atStart;
        _atEnd = atEnd;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final all = <String>[ExerciseLibrary.allLabel, ...widget.values];
    return SizedBox(
      height: 38,
      child: Row(
        children: [
          SizedBox(
            width: 68,
            child: Padding(
              padding: const EdgeInsetsDirectional.only(start: 16),
              child: Text(
                widget.label,
                style: const TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  color: AppTheme.textMuted,
                ),
              ),
            ),
          ),
          Expanded(
            child: Stack(
              children: [
                ListView.separated(
                  controller: _controller,
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsetsDirectional.only(end: 20),
                  itemCount: all.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 6),
                  itemBuilder: (context, index) {
                    final value = all[index];
                    return _FilterChip(
                      label: value,
                      selected: value == widget.selected,
                      onTap: () => widget.onSelected(value),
                    );
                  },
                ),
                // Only where content continues: a fade on the edge that has more
                // chips, so nothing is ever cut in half at the row edge.
                if (!_atStart) const _RowFade(edge: _RowFadeEdge.start),
                if (!_atEnd) const _RowFade(edge: _RowFadeEdge.end),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

enum _RowFadeEdge { start, end }

/// A soft edge on a horizontally scrolling row, painted in the screen background
/// colour so a chip that runs off the side fades out instead of being clipped.
class _RowFade extends StatelessWidget {
  final _RowFadeEdge edge;

  const _RowFade({required this.edge});

  @override
  Widget build(BuildContext context) {
    final from = AppTheme.background;
    final to = AppTheme.background.withValues(alpha: 0);
    final isStart = edge == _RowFadeEdge.start;
    return PositionedDirectional(
      top: 0,
      bottom: 0,
      start: isStart ? 0 : null,
      end: isStart ? null : 0,
      width: 22,
      child: IgnorePointer(
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: isStart ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
              end: isStart ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
              colors: [from, to],
            ),
          ),
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterChip({required this.label, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Container(
        alignment: Alignment.center,
        constraints: const BoxConstraints(minWidth: 54),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        decoration: BoxDecoration(
          color: selected ? AppTheme.primary : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: selected ? AppTheme.primary : AppTheme.border),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w900,
            color: selected ? Colors.white : AppTheme.textSecondary,
          ),
        ),
      ),
    );
  }
}

class _ExerciseCard extends StatelessWidget {
  final Exercise exercise;
  final VoidCallback onTap;

  const _ExerciseCard({required this.exercise, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(20),
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppTheme.border),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.04),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              height: 64,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [AppTheme.primary, AppTheme.primaryDark],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
                borderRadius: BorderRadius.vertical(top: Radius.circular(19)),
              ),
              child: Stack(
                children: [
                  Center(
                    child: Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.22),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 20),
                    ),
                  ),
                  if (exercise.durationLabel.isNotEmpty)
                    PositionedDirectional(
                      bottom: 6,
                      start: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.35),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          exercise.durationLabel,
                          style: const TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w900,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Expanded(
              child: Padding(
              padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    exercise.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w900,
                      height: 1.25,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      _MiniTag(text: exercise.muscle, color: AppTheme.primary),
                      const SizedBox(width: 4),
                      _MiniTag(text: exercise.level, color: AppTheme.textSecondary),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    exercise.equipmentLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 9.5,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.textMuted,
                    ),
                  ),
                ],
              ),
            ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MiniTag extends StatelessWidget {
  final String text;
  final Color color;

  const _MiniTag({required this.text, required this.color});

  @override
  Widget build(BuildContext context) {
    return Flexible(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.10),
          borderRadius: BorderRadius.circular(6),
        ),
        child: Text(
          text,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(fontSize: 9, fontWeight: FontWeight.w900, color: color),
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: const [
            Icon(LucideIcons.search, size: 28, color: AppTheme.textMuted),
            SizedBox(height: 10),
            Text(
              'مفيش تمرين بالفلاتر دي. جرب فلتر تاني.',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.textSecondary),
            ),
          ],
        ),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const _ErrorState({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(LucideIcons.alertCircle, size: 28, color: AppTheme.warning),
            const SizedBox(height: 10),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.bold,
                color: AppTheme.textSecondary,
              ),
            ),
            const SizedBox(height: 12),
            TextButton(onPressed: onRetry, child: const Text('جرب تاني')),
          ],
        ),
      ),
    );
  }
}

/// One exercise: the video, the cues that go with it, and the offline copy.
class ExerciseDetailScreen extends StatefulWidget {
  final Exercise exercise;
  final bool enableVideo;

  const ExerciseDetailScreen({super.key, required this.exercise, this.enableVideo = true});

  @override
  State<ExerciseDetailScreen> createState() => _ExerciseDetailScreenState();
}

class _ExerciseDetailScreenState extends State<ExerciseDetailScreen> {
  File? _cachedFile;
  bool _downloading = false;
  double _progress = 0;
  String? _downloadError;

  @override
  void initState() {
    super.initState();
    _checkCache();
  }

  Future<void> _checkCache() async {
    final file = await ExerciseLibraryService.cachedVideo(widget.exercise);
    if (!mounted) return;
    setState(() => _cachedFile = file);
  }

  Future<void> _saveOffline() async {
    setState(() {
      _downloading = true;
      _progress = 0;
      _downloadError = null;
    });
    try {
      final file = await ExerciseLibraryService.downloadVideo(
        widget.exercise,
        onProgress: (value) {
          if (!mounted) return;
          setState(() => _progress = value);
        },
      );
      if (!mounted) return;
      setState(() {
        _cachedFile = file;
        _downloading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _downloading = false;
        _downloadError = 'التحميل ما كملش. جرب تاني وانت متصل.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final exercise = widget.exercise;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      appBar: AppBar(title: Text(exercise.name, maxLines: 1, overflow: TextOverflow.ellipsis)),
      body: ListView(
        physics: const BouncingScrollPhysics(),
        padding: EdgeInsets.fromLTRB(16, 12, 16, bottomInset + 24),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(20),
            child: AspectRatio(
              aspectRatio: 16 / 9,
              child: _VideoStage(exercise: exercise, enableVideo: widget.enableVideo),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            exercise.name,
            style: const TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w900,
              color: AppTheme.textPrimary,
            ),
          ),
          if (exercise.nameEn.isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              exercise.nameEn,
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: AppTheme.textMuted,
              ),
            ),
          ],
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              _MetaPill(icon: LucideIcons.activity, text: exercise.muscle),
              _MetaPill(icon: LucideIcons.trendingUp, text: exercise.level),
              if (exercise.equipmentLabel.isNotEmpty)
                _MetaPill(icon: LucideIcons.dumbbell, text: exercise.equipmentLabel),
              if (exercise.durationLabel.isNotEmpty)
                _MetaPill(icon: Icons.schedule, text: exercise.durationLabel),
            ],
          ),
          const SizedBox(height: 16),
          const Text(
            'الخطوات',
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: AppTheme.textPrimary),
          ),
          const SizedBox(height: 8),
          ...exercise.cues.asMap().entries.map(
                (entry) => Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 20,
                        height: 20,
                        alignment: Alignment.center,
                        decoration: const BoxDecoration(
                          color: AppTheme.primaryLight,
                          shape: BoxShape.circle,
                        ),
                        child: Text(
                          '${entry.key + 1}',
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w900,
                            color: AppTheme.primary,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          entry.value,
                          style: const TextStyle(
                            fontSize: 12.5,
                            height: 1.45,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textSecondary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          const SizedBox(height: 8),
          _OfflineCard(
            cached: _cachedFile != null,
            downloading: _downloading,
            progress: _progress,
            error: _downloadError,
            sizeLabel: exercise.sizeLabel,
            onSave: _saveOffline,
          ),
          const SizedBox(height: 10),
          Text(
            'الفيديوهات من مكتبة Workout Free Videos — مرخّصة CC0 1.0.',
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.bold,
              color: AppTheme.textMuted.withValues(alpha: 0.9),
            ),
          ),
        ],
      ),
    );
  }
}

class _MetaPill extends StatelessWidget {
  final IconData icon;
  final String text;

  const _MetaPill({required this.icon, required this.text});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppTheme.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12, color: AppTheme.primary),
          const SizedBox(width: 5),
          Text(
            text,
            style: const TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w900,
              color: AppTheme.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

class _OfflineCard extends StatelessWidget {
  final bool cached;
  final bool downloading;
  final double progress;
  final String? error;
  final String sizeLabel;
  final VoidCallback onSave;

  const _OfflineCard({
    required this.cached,
    required this.downloading,
    required this.progress,
    required this.error,
    required this.sizeLabel,
    required this.onSave,
  });

  @override
  Widget build(BuildContext context) {
    final subtitle = cached
        ? 'الفيديو محفوظ على الجهاز — بيشتغل من غير نت.'
        : downloading
            ? 'بيتحمّل… ${(progress * 100).round()}%'
            : 'بيتشغّل من النت. احفظه عشان يشتغل من غير نت بعد كده.';
    final color = cached ? AppTheme.success : AppTheme.primary;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withValues(alpha: 0.25)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(
                cached ? LucideIcons.checkCircle2 : Icons.download_rounded,
                size: 16,
                color: color,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  subtitle,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.bold,
                    color: cached ? AppTheme.success : AppTheme.textSecondary,
                  ),
                ),
              ),
            ],
          ),
          if (downloading) ...[
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: LinearProgressIndicator(
                value: progress == 0 ? null : progress,
                minHeight: 5,
                backgroundColor: color.withValues(alpha: 0.15),
                valueColor: AlwaysStoppedAnimation<Color>(color),
              ),
            ),
          ],
          if (error != null) ...[
            const SizedBox(height: 6),
            Text(
              error!,
              style: const TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.bold,
                color: AppTheme.danger,
              ),
            ),
          ],
          if (!cached && !downloading) ...[
            const SizedBox(height: 10),
            SizedBox(
              height: 36,
              child: ElevatedButton(
                onPressed: onSave,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.primary,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: Text(
                  sizeLabel.isEmpty
                      ? 'احفظ الفيديو للاستخدام بدون نت'
                      : 'احفظ الفيديو ($sizeLabel) للاستخدام بدون نت',
                  style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w900),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// The video area. Before it plays it shows the poster the member sees, so the
/// screen is never an empty black box while the stream starts.
class _VideoStage extends StatefulWidget {
  final Exercise exercise;
  final bool enableVideo;

  const _VideoStage({required this.exercise, required this.enableVideo});

  @override
  State<_VideoStage> createState() => _VideoStageState();
}

class _VideoStageState extends State<_VideoStage> {
  VideoPlayerController? _controller;
  bool _starting = false;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    if (widget.enableVideo) {
      _start();
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    if (_starting || _controller != null) return;
    if (mounted) {
      setState(() {
        _starting = true;
        _failed = false;
      });
    }
    try {
      final cached = await ExerciseLibraryService.cachedVideo(widget.exercise);
      final controller = cached != null
          ? VideoPlayerController.file(cached)
          : VideoPlayerController.networkUrl(
              Uri.parse(widget.exercise.videoUrl(ExerciseLibraryService.baseUrl)),
            );
      await controller.initialize();
      await controller.setLooping(true);
      await controller.play();
      if (!mounted) {
        await controller.dispose();
        return;
      }
      setState(() {
        _controller = controller;
        _starting = false;
      });
      if (cached == null) {
        // Keep it for the next open, without holding the member on a download.
        unawaited(
          ExerciseLibraryService.downloadVideo(widget.exercise).catchError((_) {
            return File('');
          }),
        );
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _starting = false;
        _failed = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    if (controller != null && controller.value.isInitialized) {
      return GestureDetector(
        onTap: () {
          if (controller.value.isPlaying) {
            controller.pause();
          } else {
            controller.play();
          }
          setState(() {});
        },
        child: Stack(
          alignment: Alignment.center,
          children: [
            AspectRatio(
              aspectRatio: controller.value.aspectRatio == 0 ? 16 / 9 : controller.value.aspectRatio,
              child: VideoPlayer(controller),
            ),
            if (!controller.value.isPlaying)
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.45),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 30),
              ),
          ],
        ),
      );
    }
    return _Poster(
      exercise: widget.exercise,
      starting: _starting,
      failed: _failed,
      onPlay: widget.enableVideo ? _start : null,
    );
  }
}

class _Poster extends StatelessWidget {
  final Exercise exercise;
  final bool starting;
  final bool failed;
  final VoidCallback? onPlay;

  const _Poster({
    required this.exercise,
    required this.starting,
    required this.failed,
    required this.onPlay,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF0F172A), Color(0xFF1E293B)],
          begin: Alignment.topRight,
          end: Alignment.bottomLeft,
        ),
      ),
      child: Stack(
        children: [
          PositionedDirectional(
            start: 18,
            top: 0,
            bottom: 0,
            child: Icon(
              LucideIcons.dumbbell,
              color: Colors.white.withValues(alpha: 0.10),
              size: 78,
            ),
          ),
          Center(
            child: starting
                ? const SizedBox(
                    width: 26,
                    height: 26,
                    child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2.4),
                  )
                : InkWell(
                    onTap: onPlay,
                    borderRadius: BorderRadius.circular(999),
                    child: Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        color: AppTheme.accentLime,
                        shape: BoxShape.circle,
                        boxShadow: [
                          BoxShadow(
                            color: AppTheme.accentLime.withValues(alpha: 0.35),
                            blurRadius: 18,
                          ),
                        ],
                      ),
                      child: const Icon(Icons.play_arrow_rounded, color: Color(0xFF0F172A), size: 34),
                    ),
                  ),
          ),
          PositionedDirectional(
            bottom: 10,
            start: 12,
            end: 12,
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    failed ? 'الفيديو مش راضي يشتغل — اتأكد من النت' : exercise.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w900,
                      color: Colors.white,
                    ),
                  ),
                ),
                if (exercise.durationLabel.isNotEmpty)
                  Text(
                    exercise.durationLabel,
                    style: const TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w900,
                      color: Colors.white70,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
