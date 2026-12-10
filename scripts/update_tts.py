with open('api/index.js', 'r', encoding='utf-8') as f:
    code = f.read()

# 1. Add import at top
if "import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';" not in code:
    code = "import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';\n" + code

# 2. Update /api/ai/tts section
start_marker = '// -------------------------------------------------------------\n  // 0D. AI TEXT-TO-SPEECH (TTS PROXY WITH CORS)'
end_marker = '// -------------------------------------------------------------\n  // 0B. HIGH-ACCURACY IP GEOLOCATION'

tts_impl = '''// -------------------------------------------------------------
  // 0D. AI TEXT-TO-SPEECH (NATIVE EGYPTIAN NEURAL ENGINE & MULTI-PROVIDER)
  // -------------------------------------------------------------
  if (pathname === '/api/ai/tts') {
    const rawText = (req.url.includes('?text=') ? decodeURIComponent(req.url.split('?text=')[1].split('&')[0]) : '') || 'عاش يا بطل';
    const cleanText = rawText.slice(0, 300);

    // 1. Primary: Microsoft Edge Neural Egyptian Coach Voice (100% Free, Native Egyptian Dialect)
    try {
      const tts = new MsEdgeTTS();
      // ar-EG-ShakirNeural: Natural Egyptian Male Coach Voice
      await tts.setMetadata('ar-EG-ShakirNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(cleanText, { rate: '+0%', pitch: '+0Hz' });
      
      const audioBuffer = await new Promise((resolve, reject) => {
        const chunks = [];
        audioStream.on('data', chunk => chunks.push(chunk));
        audioStream.on('end', () => resolve(Buffer.concat(chunks)));
        audioStream.on('error', err => reject(err));
        setTimeout(() => reject(new Error('Edge TTS timeout')), 6000);
      });

      if (audioBuffer && audioBuffer.length > 500) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.status(200).send(audioBuffer);
      }
    } catch (edgeErr) {
      console.warn('Edge TTS Egyptian fallback trigger:', edgeErr.message);
    }

    // 2. Secondary: ElevenLabs (if library voice is unlocked or paid subscription active)
    const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY || ''; // hardcoded key removed; set ELEVENLABS_API_KEY env var
    const targetVoiceId = process.env.ELEVENLABS_VOICE_ID || 'XLs9B3i7c03AkJV2f5tY';

    if (elevenLabsApiKey) {
      try {
        const elRes = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + targetVoiceId + '?output_format=mp3_44100_128', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': elevenLabsApiKey
          },
          body: JSON.stringify({
            text: cleanText,
            model_id: 'eleven_multilingual_v2',
            voice_settings: { stability: 0.5, similarity_boost: 0.8 }
          })
        });

        if (elRes.ok) {
          const buffer = await elRes.arrayBuffer();
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.setHeader('Access-Control-Allow-Origin', '*');
          return res.status(200).send(Buffer.from(buffer));
        }
      } catch (elErr) {
        console.warn('ElevenLabs fallback failed:', elErr.message);
      }
    }

    // 3. Tertiary: High-reliability Google Translate fallback
    try {
      const googleTtsUrl = 'https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=' + encodeURIComponent(cleanText.slice(0, 200));
      const ttsRes = await fetch(googleTtsUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
      });
      const buffer = await ttsRes.arrayBuffer();
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.status(200).send(Buffer.from(buffer));
    } catch (_) {
      return res.status(500).send('TTS Generation Failed');
    }
  }

  '''

if start_marker in code and end_marker in code:
    idx_s = code.find(start_marker)
    idx_e = code.find(end_marker, idx_s)
    code = code[:idx_s] + tts_impl + code[idx_e:]
    with open('api/index.js', 'w', encoding='utf-8') as f:
        f.write(code)
    print('SUCCESSFULLY UPDATED TTS IN API/INDEX.JS')
else:
    print('MARKERS NOT FOUND')
