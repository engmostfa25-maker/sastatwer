with open('api/index.js', 'r', encoding='utf-8') as f:
    code = f.read()

start_marker = "// 3. Adaptive Non-Repeating Conversational Engine"
end_marker = "// Clean for fluent speech synthesis"

new_engine = '''// 3. Elite Strength Coach & Clinical Sports Nutritionist Engine (Adaptive Non-Repeating)
    if (!replyText) {
      const pastCoachTexts = (history || [])
        .filter(h => h.sender === 'coach')
        .map(h => h.text.toLowerCase());

      const isRepetition = (candidate) => pastCoachTexts.some(p => p.includes(candidate.slice(0, 25).toLowerCase()));

      // A. Logged set & Progressive Overload Evaluation
      if (setMatch || lowerQuery.includes('سجل') || lowerQuery.includes('عدة') || lowerQuery.includes('عدات')) {
        const reps = setMatch ? parseInt(setMatch[1]) : 10;
        const weight = setMatch && setMatch[2] ? parseFloat(setMatch[2]) : (currentWeight || 80);
        const options = [
          `عاش يا وحش! سجلتلك ${toArabicWords(reps)} عدات بوزن ${toArabicWords(Math.round(weight))} كيلو. لو باقي في التانك عدتين قبل الفشل ريح دقيقة ونص ونزود المجموعة الجاية.`,
          `أداء محترم ومسار حركي ثابت! اتسجلت ${toArabicWords(reps)} تكرارات بوزن ${toArabicWords(Math.round(weight))}. اشرب بؤ مية عشان نروي الألياف العضلية، وقولي هتدخل دلوقتي؟`,
          `بمب عالي وضغط ميكانيكي مثالي يا ${athleteName}! اعتمدتلك ${toArabicWords(reps)} بوزن ${toArabicWords(Math.round(weight))} كيلو. ركز على التنفس واستعد للمجموعة.`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // B. Pain, Joint Safety & Biomechanics
      else if (lowerQuery.includes('وجع') || lowerQuery.includes('ألم') || lowerQuery.includes('كتفي') || lowerQuery.includes('ظهري') || lowerQuery.includes('ركبتي') || lowerQuery.includes('طقطقة')) {
        toolAction = {
          tool: 'injury_safety_alert',
          parameters: { exercise: activeExercise, status: 'warning' },
          confirmation_message: 'تنبيه أمان: تم تفعيل بروتوكول سلامة المفاصل والأوتار'
        };
        const options = [
          `سلامتك ألف سلامة يا ${athleteName}! وقف فوراً ومتضغطش على مكان الألم. الألم الحاد إشارة حماية للأوتار، ريح ونزل الوزن، وطمني حاسس بنغزة في المفصل ولا شد خفيف؟`,
          `أهم قاعدة عندنا هي الاستمرارية بدون إصابات يا بطل. ريح الجزء ده خالص، ولو الكتف افتح زاوية الكوع للداخل 45 درجة، طمني الألم قل ولا مستمر؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // C. Nutrition, InBody, Meals & Supplements (Clinical Sports Nutritionist)
      else if (lowerQuery.includes('inbody') || lowerQuery.includes('انبودي') || lowerQuery.includes('وزني') || lowerQuery.includes('دهون') || lowerQuery.includes('عضل') || lowerQuery.includes('بروتين') || lowerQuery.includes('كارب') || lowerQuery.includes('اكل') || lowerQuery.includes('أكل') || lowerQuery.includes('كرياتين') || lowerQuery.includes('مكمل') || lowerQuery.includes('دايت')) {
        toolAction = {
          tool: 'open_inbody',
          parameters: { weight: wVal, fat: fVal },
          confirmation_message: 'تم استعراض فحص الـ InBody المعتمد للمتدرب'
        };
        const options = [
          `علمياً يا ${athleteName}: وزنك ${wVal} كيلو ونسبة دهونك ${fVal}%. هدفنا قفل ${targetProtein} جرام بروتين صافي يومياً وتوقيت كارب معقد قبل التمرين لسد مخازن الجليكوجين. ملتزم بوجباتك؟`,
          `تحليلك الغذائي ممتاز يا كابتن! محتاج تروية عضلية بحوالي ${targetWater} لتر مية مع رشة ملح هيمالايا لضخ الدم، ووجبة بعد التمرين بروتين وكارب سريع. محتاج اقتراح لوجبة الاستشفاء؟`,
          `فحصك بيدلنا على مرحلة بناء عضلي صافي. حافظ على عجز أو فائض طفيف مع 5 جرام كرياتين يومياً لزيادة مخزون الفوسفوكرياتين. ماشي على المكملات ولا معتمد على الأكل الطبيعي؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // D. Technique, Form & Muscle Activation (Head Hypertrophy Coach)
      else if (lowerQuery.includes('تكنيك') || lowerQuery.includes('فورم') || lowerQuery.includes('زاوية') || lowerQuery.includes('اعصر') || lowerQuery.includes('سلبي') || lowerQuery.includes('تمرين') || lowerQuery.includes('سكوات') || lowerQuery.includes('ديدليفت') || lowerQuery.includes('بنش')) {
        const options = [
          `السر في النمو العضلي هو التحكم في النزول السلبي من ثانيتين لتلاتة، والعصر ثانية كاملة في قمة الانقباض. متحركش بوزن أنت مش متحكم في مساره!`,
          `التكنيك الصح بيشغل الألياف المستهدفة ويحمي أوتارك. اثبت كوعك، انزل لمدى حركي كامل بدون عزم، واطلع بالانفجار العضلي. جاهز تطبق ده في مجموعتك الجاية؟`,
          `عشان تعمل أقصى استهداف، ركز على الاتصال العقلي العضلي وافصل المساعدين. مستعد تدخل مجموعتك دي بالتركيز العالي؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // E. Affirmation, Next Set, Fatigue & Motivation
      else if (lowerQuery.includes('تمام') || lowerQuery.includes('جاهز') || lowerQuery.includes('ماشي') || lowerQuery.includes('يلا') || lowerQuery.includes('هزود') || lowerQuery.includes('هثبت') || lowerQuery.includes('تعبت') || lowerQuery.includes('اوك')) {
        const options = [
          `تثبيت الوزن مع ضبط التكنيك والنزول البطيء هو اللي بيبني العضلات الصلبة. ريح دقيقة وخد نفس عميق واستعد للنزول.`,
          `هو ده الكلام يا فورمة! ادخل مجموعتك بكل طاقتك، ركز في كل عدة كأنها الأخيرة، وأنا مستعد أسجلك النتيجة.`,
          `لو حسيت بإجهاد خد راحة دقيقتين عشان تشحن مخازن الـ ATP بالكامل وتدخل المجموعة الجاية بأقصى قوة انفجارية.`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // F. Dynamic Coaching Guidance & Follow-up
      else {
        const options = [
          `سامعك يا ${athleteName}! تركيزنا النهاردة على البناء النقي وتكنيك الحديد الصح. قولي بتلعب إيه دلوقتي وفاضل لك كام مجموعة؟`,
          `معاك خطوة بخطوة يا كابتن. قولي خلصت مجموعتك ومستعد نسجلها، ولا عايز توجيه في التغذية والاستشفاء؟`,
          `أنا في ضهرك يا بطل. طمني على الأداء، الوزن مظبوط معاك ولا محتاج تعديل في الحمل التدريبي؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
    }

    '''

if start_marker in code and end_marker in code:
    idx_s = code.find(start_marker)
    idx_e = code.find(end_marker, idx_s)
    code = code[:idx_s] + new_engine + code[idx_e:]
    with open('api/index.js', 'w', encoding='utf-8') as f:
        f.write(code)
    print("ENRICHED ENGINE SUCCESSFULLY")
else:
    print("MARKERS NOT FOUND")
