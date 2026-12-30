import { shellAr } from './parts/shell.ar'
import { insightAr } from './parts/insight.ar'
import { reviewAr } from './parts/review.ar'
import { settingsAr } from './parts/settings.ar'
import { scmAr } from './parts/scm.ar'
import { toolsAr } from './parts/tools.ar'
import { menuAr } from './parts/menu.ar'
import type { TranslationSchema } from './en'

/**
 * The forms a counted sentence can take. English uses `one` and `other`; Arabic also has a dual
 * (`two`), a 3–10 form (`few`) and an 11–99 form (`many`). Any form left out falls back to `other`.
 */
export interface PluralForms {
  zero?: string
  one?: string
  two?: string
  few?: string
  many?: string
  other?: string
}

export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends { other: string } ? PluralForms : T[P] extends object ? DeepPartial<T[P]> : string
}

export const ar: DeepPartial<TranslationSchema> = {
  common: {
    language: 'اللغة',
    english: 'English',
    arabic: 'العربية',
    today: 'اليوم',
    yesterday: 'أمس'
  },
  welcome: {
    title: 'ATOMIC Studio',
    subtitle: 'بيئة تطوير يقرأ فيها الوكيل مشروعك ويشغله ويعدله — ويتراجع عن الجلسة كاملة بنقرة واحدة.',
    cards: {
      openProject: {
        title: 'فتح مشروع',
        desc: 'وجّه الاستوديو إلى مجلد موجود بالفعل على هذا الجهاز.'
      },
      newProject: {
        title: 'بدء مشروع جديد',
        desc: 'أنشئ هيكل مشروع جديد، ثم صِف ما تريد بناءه.'
      },
      connectWorkspace: {
        title: 'الاتصال ببيئة عمل',
        desc: 'تعديل مجلد على خادم عبر SSH، أو بيئة عمل ATOMIC.'
      }
    },
    clone: {
      prompt: 'هل لديك رابط مستودع؟',
      action: 'استنساخ مستودع…'
    },
    recent: {
      title: 'الأحدث',
      emptyTitle: 'لا يوجد شيء هنا بعد',
      emptySub: 'المجلدات التي تفتحها ستظهر هنا، الأحدث أولاً.'
    },
    footer: {
      commandPalette: 'كل شيء آخر تجده في لوحة الأوامر.'
    }
  },
  editorEmpty: {
    regionLabel: 'المحرر',
    openAgent: 'فتح محادثة الوكيل',
    showCommands: 'عرض كل الأوامر',
    toggleTerminal: 'إظهار الطرفية أو إخفاؤها',
    terminalNeedsProject: 'افتح مشروعاً أولاً — الطرفية تحتاج إلى مجلد تعمل فيه'
  },
  count: {
    files: { one: 'ملف واحد', two: 'ملفان', few: '{n} ملفات', many: '{n} ملفاً', other: '{n} ملف' }
  },
  topBar: {
    noProject: 'لا يوجد مشروع مفتوح',
    openProject: 'فتح مشروع…',
    startPreviewTitle: 'تشغيل المعاينة المباشرة',
    stopPreviewTitle: 'إيقاف المعاينة المباشرة',
    nothingToUndo: 'لا يوجد ما يمكن التراجع عنه بعد',
    showSidebar: 'إظهار الشريط الجانبي',
    hideSidebar: 'إخفاء الشريط الجانبي',
    withShortcut: '{label} ({keys})',
    builderToolsTitle: 'حالة هذا المشروع وسجلّ تغييراته',
    showNamed: 'إظهار {name}',
    hideNamed: 'إخفاء {name}',
    settings: 'الإعدادات',
    labels: {
      builder: { tools: 'المشروع', runPreview: 'معاينة تطبيقي', stopPreview: 'إيقاف المعاينة', undo: 'تراجع عن آخر تغيير' },
      developer: { tools: 'الأدوات', runPreview: 'تشغيل المعاينة', stopPreview: 'إيقاف المعاينة', undo: 'تراجع' }
    }
  },
  statusBar: {
    preview: {
      running: 'المعاينة: تعمل · {url}',
      starting: 'المعاينة: جارٍ التشغيل…',
      errorDetails: 'المعاينة: خطأ — انقر لعرض التفاصيل',
      error: 'المعاينة: خطأ',
      stopped: 'المعاينة: متوقفة',
      title: 'فتح سجلّ النشاط'
    },
    ai: {
      label: 'الذكاء الاصطناعي: {name}',
      title: 'تغيير نموذج الذكاء الاصطناعي'
    },
    agent: {
      working: 'الوكيل: يعمل…',
      /* No "+" here: inside right-to-left text a leading plus is drawn after its number ("2+"). */
      queued: ' ({n} في الانتظار)',
      title: 'يواصل الوكيل عمله حتى لو أُغلقت لوحته'
    },
    spend: {
      label: 'استهلاك الذكاء الاصطناعي: {requests} طلب · ~{tokens} ألف رمز',
      cap: ' / {cap} ألف',
      titleRequests: 'طلبات الذكاء الاصطناعي في هذه الجلسة: {n}',
      titleCap: ' · الحد الأقصى ~{n} رمز',
      titleNoCap: ' · لم يُحدَّد حد أقصى',
      titleLast: ' · آخر نموذج: {model}'
    },
    mode: {
      builder: 'وضع البناء',
      developer: 'وضع المطوّر',
      builderTitle: 'وضع البناء — لا يظهر أي كود على الشاشة. انقر للانتقال إلى وضع المطوّر (المحرر والملفات والطرفية و Git).',
      developerTitle: 'وضع المطوّر — بيئة التطوير الكاملة. انقر للانتقال إلى وضع البناء (المحادثة والمعاينة فقط).'
    },
    companyConnected: 'خادم الشركة: متصل',
    companyTitle: 'الاتصال بخادم الشركة',
    managed: 'تديره شركتك',
    managedTitle: 'ملف سياسات من الشركة يتحكم في مزوّدي الذكاء الاصطناعي وقواعد التصدير على هذا الجهاز',
    airGapped: 'معزول عن الإنترنت',
    onlineAi: 'ذكاء اصطناعي عبر الإنترنت',
    airGappedTitle: 'العزل مفعّل: يعمل النموذج المحلي فقط، والاتصال بخدمات الذكاء الاصطناعي الخارجية محظور. انقر للإيقاف.',
    onlineAiTitle: 'انقر لتفعيل العزل: حظر كل اتصال بخدمات الذكاء الاصطناعي الخارجية واستخدام النموذج المحلي فقط.'
  },
  modeInvite: {
    newHere: 'جديد هنا؟',
    builderTagline: 'صِف ما تريده وشاهده يتحقق أمامك. لن تحتاج إلى النظر في الكود أبداً.',
    switchBack: 'يمكنك الرجوع في أي وقت.',
    tryBuilder: 'جرّب وضع البناء',
    keepDeveloper: 'البقاء في وضع المطوّر'
  },
  toasts: {
    modeBuilder: 'وضع البناء: أُخفي محرر الكود والملفات والطرفية. عملك لم يُمَسّ — يمكنك الرجوع في أي وقت.',
    modeDeveloper: 'وضع المطوّر: عاد المحرر والملفات والطرفية وأدوات Git.',
    unsavedCarryOver: {
      one: 'بقي ملف واحد مفتوحاً وفيه كتابة غير محفوظة — ارجع إلى وضع المطوّر لحفظه.',
      two: 'بقي ملفان مفتوحين وفيهما كتابة غير محفوظة — ارجع إلى وضع المطوّر لحفظهما.',
      few: 'بقيت {n} ملفات مفتوحة وفيها كتابة غير محفوظة — ارجع إلى وضع المطوّر لحفظها.',
      many: 'بقي {n} ملفاً مفتوحاً وفيها كتابة غير محفوظة — ارجع إلى وضع المطوّر لحفظها.',
      other: 'بقي {n} ملف مفتوحاً وفيها كتابة غير محفوظة — ارجع إلى وضع المطوّر لحفظها.'
    },
    reverted: 'تم التراجع عن آخر تغيير.'
  },
  agent: {
    title: 'الوكيل',
    untitled: 'بلا عنوان',
    status: {
      running: 'يعمل',
      ready: 'جاهز',
      title: 'حالة الوكيل: {status}'
    },
    mode: {
      plan: {
        label: 'وضع التخطيط مفعّل',
        hint: 'يقرأ ويبحث ويقترح فقط. لا يستطيع الكتابة في الملفات، ولا الإنفاق على توليد الصور.'
      },
      build: {
        label: 'قبول التعديلات مفعّل',
        hint: 'تُكتب التعديلات على القرص أثناء عمل الوكيل. تُحفظ نقطة استرجاع قبل بدء المهمة، فيمكن التراجع عن المهمة كاملة بنقرة واحدة.'
      },
      switchTitle: '{hint}\n\nانقر للتبديل إلى: {next}',
      aria: 'الوضع: {current}. فعِّل الزر للتبديل إلى {next}.'
    },
    newChat: '＋ جديد',
    newChatTitle: 'بدء محادثة جديدة',
    relay: {
      label: 'تسليم',
      title: 'عند انتهاء هذه المهمة، تُسلَّم نتيجتها إلى مزوّد ثانٍ كسياق — ليس في الوقت نفسه، بل واحداً بعد الآخر',
      providerTitle: 'التسليم باستخدام هذا المزوّد',
      handedOff: 'تم التسليم إلى {provider}…'
    },
    input: {
      placeholder: 'صِف ما تريد بناءه…',
      start: 'ابدأ',
      queue: 'أضف للانتظار',
      stop: 'إيقاف',
      stopTitle: 'إيقاف المهمة الحالية'
    },
    toast: {
      queued: 'أُضيف إلى قائمة الانتظار — سيبدأ عند انتهاء المهمة الحالية',
      couldNotStart: 'تعذّر تشغيل الوكيل',
      applyFailed: 'فشل تطبيق التغييرات',
      syntaxFailed: 'فشل فحص صحة الكود',
      rolledBack: 'تم التراجع عن المهمة — عدد الملفات المستعادة: {n}.'
    },
    compact: {
      tasks: { one: 'مهمة واحدة', two: 'مهمتان', few: '{n} مهام', many: '{n} مهمة', other: '{n} مهمة' },
      filesToReview: {
        one: 'ملف واحد للمراجعة',
        two: 'ملفان للمراجعة',
        few: '{n} ملفات للمراجعة',
        many: '{n} ملفاً للمراجعة',
        other: '{n} ملف للمراجعة'
      },
      steps: { one: 'خطوة واحدة', two: 'خطوتان', few: '{n} خطوات', many: '{n} خطوة', other: '{n} خطوة' },
      artifacts: { one: 'مُخرَج واحد', two: 'مُخرَجان', few: '{n} مخرجات', many: '{n} مخرجاً', other: '{n} مخرج' },
      nothing: 'لا يوجد ما يحتاج إلى مراجعة بعد',
      show: 'إظهار'
    },
    sections: {
      timeline: {
        title: 'خط سير التنفيذ',
        info: 'كل أداة استخدمها الوكيل في هذه المهمة، بالترتيب. الخطوات المتكررة تُدمج، فأربع قراءات تظهر كصف واحد مع عددها.'
      },
      activity: {
        title: 'النشاط',
        info: 'ما كُتب فعلاً على القرص: صف لكل تعديل، مع فحص صحة الكود الذي أُجري بعده.'
      },
      context: {
        title: 'السياق',
        info: 'أين يعمل الوكيل الآن — المجلد، والملف الحالي، وعدد الملفات التي تعتمد عليه.'
      },
      artifacts: {
        title: 'المخرجات',
        info: 'الشروحات الطويلة تُنقل من المحادثة إلى بطاقات، مع ملخص للملفات التي تغيّرت في هذه الجلسة.'
      },
      chat: {
        title: 'المحادثة',
        info: 'المحادثة نفسها — ما طلبتَه، وما ردّ به الوكيل.'
      },
      diff: {
        title: 'معاينة التغييرات',
        info: 'تغييرات الكود، مع زرَّي التطبيق والرفض. العلامات على كل صف هي ضوابط الأمان: درجة الثقة، ومدى التأثير، والتعديل دون قراءة، وأي سرّ تم حجبه.',
        stagedHint: 'بانتظار الموافقة: {n}'
      },
      health: {
        title: 'حالة بيئة العمل',
        info: 'الحالة المباشرة للفحوصات والوكيل وخادم المعاينة و Git — ما يلزم معرفته قبل النشر.'
      }
    },
    hero: {
      idle: 'لا توجد مهمة جارية — صِف في الأسفل ما تريد بناءه.',
      kicker: 'المهمة',
      filesTitle: 'الملفات التي تغيّرت في هذه الجلسة (المقترحة + المطبّقة)',
      confidence: 'الثقة {n}%',
      confidenceTitle: 'متوسط درجة الثقة في التعديلات المقترحة والمطبّقة',
      progressUnknown: 'جارٍ العمل — الوقت المتبقي غير معروف'
    },
    phase: {
      Idle: 'غير نشط',
      Planning: 'يخطّط',
      Working: 'يعمل',
      Building: 'يبني',
      Verifying: 'يتحقق',
      Done: 'اكتمل'
    },
    attention: {
      review: {
        one: 'تغيير واحد بانتظار المراجعة',
        two: 'تغييران بانتظار المراجعة',
        few: '{n} تغييرات بانتظار المراجعة',
        many: '{n} تغييراً بانتظار المراجعة',
        other: '{n} تغيير بانتظار المراجعة'
      },
      secret: 'تم حجب سرّ',
      blocked: 'تم منع أمر',
      failed: 'فشل الفحص',
      action: 'مراجعة'
    },
    context: {
      empty: 'يظهر سياق العمل هنا عند أول تعديل على ملف.',
      workspace: 'بيئة العمل',
      folder: 'المجلد',
      file: 'الملف',
      dependedOnBy: 'يعتمد عليه'
    },
    receipt: {
      artifactTitle: 'إيصال البناء',
      artifactSummary: '{files} · الفحوصات {passed}/{ran} · ~{tokens} رمز',
      checksFailed: 'فشلت الفحوصات',
      checksPassed: 'نجحت الفحوصات',
      done: 'اكتمل',
      shotAlt: 'المعاينة بعد أن استخدم الوكيل التطبيق',
      filesTitle: 'الملفات التي غيّرتها هذه المهمة على القرص',
      bytesTitle: 'إجمالي التغيّر في حجم هذه الملفات',
      checksTitle: 'فحوصات صحة الكود التي أُجريت بعد كل تعديل',
      checks: 'الفحوصات {passed}/{ran}',
      noChecks: 'بلا فحوصات',
      durationTitle: 'الوقت الفعلي من البداية حتى الانتهاء',
      requests: {
        one: 'طلب واحد للنموذج',
        two: 'طلبان للنموذج',
        few: '{n} طلبات للنموذج',
        many: '{n} طلباً للنموذج',
        other: '{n} طلب للنموذج'
      },
      tokens: '~{n} رمز',
      readFirst: '{n}% قُرئت أولاً',
      readFirstTitle: 'نسبة الملفات التي قرأها الوكيل فعلاً قبل أن يغيّرها',
      undoTitle: 'إعادة كل ملف إلى ما كان عليه قبل هذه المهمة',
      rollingBack: 'جارٍ التراجع…',
      undo: 'تراجع عن هذه المهمة كاملة',
      nothingToUndo: 'لا يوجد ما يمكن التراجع عنه — هذه المهمة اقترحت تغييرات فقط.'
    },
    artifacts: {
      empty: 'التقارير والخطط التي يُعدّها الوكيل ستظهر هنا على شكل بطاقات.',
      close: 'إغلاق',
      openTitle: 'فتح {title}',
      open: 'فتح ›',
      filesChanged: 'الملفات التي تغيّرت',
      filesApplied: {
        one: 'تم تطبيق ملف واحد في هذه الجلسة',
        two: 'تم تطبيق ملفين في هذه الجلسة',
        few: 'تم تطبيق {n} ملفات في هذه الجلسة',
        many: 'تم تطبيق {n} ملفاً في هذه الجلسة',
        other: 'تم تطبيق {n} ملف في هذه الجلسة'
      },
      verified: 'تم التحقق',
      checkFailed: 'فشل الفحص: {error}',
      syntaxFailed: 'فشل فحص صحة الكود',
      unchecked: 'لم يُفحص'
    },
    timeline: {
      empty: 'خطوات التنفيذ ستظهر هنا أثناء عمل الوكيل.',
      earlier: 'خطوات سابقة: {n}',
      hideEarlier: 'إخفاء الخطوات السابقة ({n})',
      step: {
        list_files: 'تمت فهرسة المشروع',
        read_file: 'تمت قراءة {target}',
        search_files: 'تم البحث عن “{target}”',
        run_command: 'تم تشغيل {target}',
        write_file: 'تمت كتابة {target}',
        apply_staged: 'تم تطبيق {target}',
        run_preview: 'بدأت المعاينة'
      },
      repeated: {
        read_file: { two: 'تمت القراءة مرتين', few: 'تمت القراءة {n} مرات', other: 'تمت القراءة {n} مرة' },
        search_files: { two: 'تم البحث مرتين', few: 'تم البحث {n} مرات', other: 'تم البحث {n} مرة' },
        run_command: { two: 'تم التشغيل مرتين', few: 'تم التشغيل {n} مرات', other: 'تم التشغيل {n} مرة' },
        write_file: { two: 'تمت الكتابة مرتين', few: 'تمت الكتابة {n} مرات', other: 'تمت الكتابة {n} مرة' },
        apply_staged: { two: 'تم التطبيق مرتين', few: 'تم التطبيق {n} مرات', other: 'تم التطبيق {n} مرة' },
        run_preview: { two: 'بدأت المعاينة مرتين', few: 'بدأت المعاينة {n} مرات', other: 'بدأت المعاينة {n} مرة' },
        unknown: { two: '{tool} مرتين', few: '{tool} {n} مرات', other: '{tool} {n} مرة' }
      },
      tool: 'الأداة',
      target: 'الهدف',
      result: 'النتيجة',
      running: 'قيد التنفيذ…',
      succeeded: 'نجحت',
      failed: 'فشلت'
    },
    chat: {
      empty: 'اطلب تغييراً وسيظهر شرح الوكيل هنا.',
      blocked: ' — تم المنع: لا يستطيع الوكيل تشغيل أوامر الطرفية هنا.'
    },
    activity: {
      empty: 'الإنجازات ستظهر هنا كلما طُبّق تغيير.',
      added: 'تمت إضافة {path}',
      updated: 'تم تحديث {path}',
      verifyPassed: 'نجح التحقق',
      verifyFailed: 'فشل التحقق — {error}',
      checkFailed: 'فشل الفحص'
    },
    health: {
      verify: 'التحقق',
      agent: 'الوكيل',
      queue: 'قائمة الانتظار',
      preview: 'المعاينة',
      git: 'Git',
      warnings: 'التنبيهات',
      noChecks: 'لا فحوصات بعد',
      passed: 'ناجح',
      failed: 'فاشل',
      running: 'يعمل',
      /* Not "في الانتظار": that is what the queue row says, and an idle agent is not waiting for anything. */
      idle: 'غير نشط',
      waiting: 'في الانتظار: {n}',
      unknown: 'غير معروف',
      starting: 'جارٍ التشغيل',
      error: 'خطأ',
      stopped: 'متوقف',
      gitChanged: '{branch} · التغييرات: {n}',
      toReview: 'تحتاج إلى مراجعة: {n}'
    },
    diff: {
      empty: 'لا تغييرات بعد — ستظهر الفروقات هنا عندما يعدّل الوكيل الملفات.',
      proposed: 'تغييرات مقترحة ({n})',
      applyAll: 'تطبيق الكل',
      rejectAll: 'رفض الكل',
      apply: 'تطبيق',
      reject: 'رفض',
      recentlyApplied: 'طُبّقت مؤخراً ({n})',
      verified: '{n}% تم التحقق',
      checkFailed: '{n}% فشل الفحص',
      unchecked: '{n}% لم يُفحص'
    },
    safety: {
      blind: 'عُدّل دون قراءته أولاً',
      secret: 'سرّ محتمل — محجوز للمراجعة',
      secretAria: 'سرّ محتمل — محجوز للمراجعة — {message}',
      entryPoint: 'نقطة دخول التطبيق',
      relyOnIt: 'عدد ما يعتمد عليه: {n}',
      dependents: {
        one: 'ملف واحد يعتمد عليه',
        two: 'ملفان يعتمدان عليه',
        few: '{n} ملفات تعتمد عليه',
        many: '{n} ملفاً تعتمد عليه',
        other: '{n} ملف تعتمد عليه'
      },
      lowImpact: 'تأثير محدود',
      newFile: 'ملف جديد',
      readFirst: 'قُرئ أولاً',
      surgical: 'تغيير دقيق',
      sweeping: 'تغيير واسع',
      existingFile: 'ملف موجود'
    }
  },
  shell: shellAr,
  insight: insightAr,
  review: reviewAr,
  settings: settingsAr,
  scm: scmAr,
  tools: toolsAr,
  menu: menuAr
}
