/* i18n.js — every UI string in Arabic (Algerian dialect) and English. Missions live in missions.json. */
window.I18N = {
  ar: {
    app_title: 'رسائل المدير السرية',
    lang_switch: 'English',
    lang_switch_aria: 'Switch to English',
    event_line: 'BrainerX · الأبواب المفتوحة · 20.12.2026 · عيد ميلادنا الأول 🎉',
    loading: 'المدير راهو يجيب رسالتك…',

    /* Boss speech bubble */
    boss_welcome: 'المدير عندو مهمة سرية ليك 🐾',
    boss_envelope: 'رسالة مختومة غير ليك. اضغط عليها! ✉️',
    boss_reveal: 'ما تقول لحتى واحد! المدير يراقبك 👀',
    boss_assigned: 'يلا يا العميل! كون طبيعي، وكون ذكي 😼',
    boss_done: 'المدير فخور بيك! وصلتو أجوبتك ⭐',

    /* Welcome */
    rules_title: 'القواعد',
    rule_1: 'كمّل مهمتك بشكل طبيعي وانت تهدر مع الناس.',
    rule_2: 'ما تكشفهاش لحتى واحد!',
    rule_3: 'كي تهدر مع الناس، حاول تخمّن مهماتهم ',
    name_label: 'اسمك الكامل',
    name_placeholder: 'مثلا: أمين بن علي',
    get_letter: 'جيب رسالتي',

    /* Envelope + letter */
    tap_to_open: 'اضغط باش تفتح الظرف',
    envelope_aria: 'ظرف مختوم، اضغط باش تفتحو',
    env_to: 'إلى: العميل {name}',
    env_from: 'من المدير : ',
    letter_from: 'رسالة سرية من المدير',
    letter_to: 'إلى العميل {name}،',
    letter_sign: '— المدير',
    dont_tell: 'ما تقول لحتى واحد! المدير يراقبك 👀',
    proof_answers: 'الدليل: اكتب {n} أجوبة جمعتها.',
    proof_answers_1: 'الدليل: اكتب الجواب اللي جمعتو.',
    hide_letter: 'خبّي الرسالة',
    letter_hidden_text: 'رسالتك مخبية باش حتى واحد ما يشوفها من فوق كتفك.',
    show_again: 'ورّيني مهمتي مرة أخرى',
    agent_title: 'العميل {name}',
    agent_number: 'رسالة رقم {n}',

    /* Proof */
    proof_title: 'أجوبة المهمة',
    answer_label: 'الجواب {i}',
    answer_placeholder: 'اكتب الجواب هنا',
    finish_btn: 'خلصت مهمتي',
    confirm_again: 'اضغط مرة أخرى باش تأكد',
    done_text: 'شكرا يا العميل! المدير استلم أجوبتك 🐾',
    your_answers: 'أجوبتك',

    /* Swap */
    swap_btn: 'بدّل مهمتي',
    swap_hint: 'تقدر تبدّل مرة وحدة برك.',
    swap_approved: 'المدير بدّلها ليك! عندك رسالة جديدة ✉️',

    /* Statuses */
    status_assigned: '🐾 استلم الرسالة',
    status_done: '✉️ بعث الأجوبة',

    /* Errors */
    err_name_required: 'اكتب اسمك من فضلك.',
    err_rate_limited: 'بشوية! عاود بعد دقيقة.',
    err_network: 'مكانش اتصال بالخادم. تأكد من الواي فاي وعاود.',
    err_already_submitted: 'راك بعثت هاد المهمة من قبل.',
    err_swap_used: 'راك استعملت التبديل من قبل.',
    err_swap_not_allowed: 'ما تقدرش تبدّل دروك.',
    err_answers_required: 'عمّر كل الأجوبة من فضلك.',
    err_not_found: 'ما لقيناش رسالتك. عاود سجّل.',
    err_mission_missing: 'هاد المهمة ما بقاتش. اهدر مع متطوع.',
    err_generic: 'صرا مشكل صغير. عاود.',
    event_reset: 'اللعبة بدات من جديد. سجّل مرة أخرى!',
    mission_unavailable: 'هاد المهمة ما بقاتش موجودة. اهدر مع متطوع.'
  },

  en: {
    app_title: "The Boss's Secret Letters",
    lang_switch: 'العربية',
    lang_switch_aria: 'التبديل إلى العربية',
    event_line: 'BrainerX · Open Doors · 20.12.2026 · Our 1st birthday 🎉',
    loading: 'The Boss is fetching your letter…',

    boss_welcome: 'The Boss has a secret mission for you 🐾',
    boss_envelope: 'A sealed letter, just for you. Tap it! ✉️',
    boss_reveal: "Don't tell anyone! The Boss is watching 👀",
    boss_assigned: 'Go on, agent! Be natural, be sneaky 😼',
    boss_done: 'The Boss is proud of you! Your answers arrived ⭐',

    rules_title: 'The rules',
    rule_1: 'Complete your mission naturally, while chatting with people.',
    rule_2: "Don't reveal it to anyone!",
    rule_3: "After talking to people, guess their missions and tell a volunteer.",
    name_label: 'Your full name',
    name_placeholder: 'e.g. Amine Benali',
    get_letter: 'Get my letter',

    tap_to_open: 'Tap to open the envelope',
    envelope_aria: 'Sealed envelope, tap to open',
    env_to: 'To: Agent {name}',
    env_from: 'From: The Boss 🐾',
    letter_from: 'A secret letter from The Boss',
    letter_to: 'Dear Agent {name},',
    letter_sign: '— The Boss',
    dont_tell: "Don't tell anyone! The Boss is watching 👀",
    proof_answers: 'Proof: write down the {n} answers you collect.',
    proof_answers_1: 'Proof: write down the answer you collect.',
    hide_letter: 'Hide my letter',
    letter_hidden_text: 'Your letter is hidden so nobody reads it over your shoulder.',
    show_again: 'Show my mission again',
    agent_title: 'Agent {name}',
    agent_number: 'Letter no. {n}',

    proof_title: 'Mission answers',
    answer_label: 'Answer {i}',
    answer_placeholder: 'Type the answer here',
    finish_btn: 'I finished my mission',
    confirm_again: 'Tap again to confirm',
    done_text: 'Thank you, agent! The Boss received your answers 🐾',
    your_answers: 'Your answers',

    swap_btn: 'Swap my mission',
    swap_hint: 'You can swap only once.',
    swap_approved: 'The Boss swapped it for you! You have a new letter ✉️',

    status_assigned: '🐾 Letter received',
    status_done: '✉️ Answers sent',

    err_name_required: 'Please type your name.',
    err_rate_limited: 'Slow down! Try again in a minute.',
    err_network: "Can't reach the server. Check the Wi-Fi and try again.",
    err_already_submitted: 'You already sent this mission.',
    err_swap_used: 'You already used your swap.',
    err_swap_not_allowed: "You can't swap right now.",
    err_answers_required: 'Please fill in every answer.',
    err_not_found: "We couldn't find your letter. Please register again.",
    err_mission_missing: 'This mission no longer exists. Talk to a volunteer.',
    err_generic: 'Something went wrong. Please try again.',
    event_reset: 'The game was restarted. Register again!',
    mission_unavailable: 'This mission no longer exists. Talk to a volunteer.'
  }
};
