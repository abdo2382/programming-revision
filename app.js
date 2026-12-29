// الأسعار والأرقام واللينك مش هنا. كلهم في CONFIG في أول ملف index.html
(() => {
  const SESSIONS = 12;
  const SAVED = 'revision-registration';
  const $ = id => document.getElementById(id);
  const form = $('form');

  const CHOICES = {
    package:         { name: 'باكج', amount: CONFIG.packagePrice, price: `${CONFIG.packagePrice} جنيه`, note: 'الباكج الكامل: 12 حصة، و3 حصص حل شامل، والملزمة، وملزمة الأسئلة.' },
    session:         { name: 'حصة بحصة', amount: CONFIG.sessionPrice, price: `${CONFIG.sessionPrice} جنيه للحصة`, note: `ده سعر أول حصة، وكل حصة بعدها بـ ${CONFIG.sessionPrice} جنيه.` },
    sessionBooklets: { name: 'حصة بحصة + الملازم', amount: CONFIG.sessionPrice + CONFIG.bookletsPrice, price: `${CONFIG.sessionPrice + CONFIG.bookletsPrice} جنيه أول مرة`, note: `أول حصة بـ ${CONFIG.sessionPrice} والملازم بـ ${CONFIG.bookletsPrice}، وكل حصة بعدها بـ ${CONFIG.sessionPrice} جنيه.` },
  };

  // ---------- الأسعار في الصفحة ----------
  const PRICES = { package: CONFIG.packagePrice, session: CONFIG.sessionPrice, booklets: CONFIG.bookletsPrice };
  document.querySelectorAll('[data-price]').forEach(el => { el.textContent = PRICES[el.dataset.price]; });
  const apart = SESSIONS * CONFIG.sessionPrice + CONFIG.bookletsPrice;
  $('saving').hidden = apart <= CONFIG.packagePrice;
  $('saving').textContent = `بدل ${apart}، بتوفر ${apart - CONFIG.packagePrice} جنيه.`;
  form.querySelectorAll('.choice').forEach(label => { label.querySelector('.choice-price').textContent = CHOICES[label.querySelector('input').value].price; });

  // ---------- واتساب ----------
  const digits = text => String(text || '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/\D/g, '');
  // بيقبل 010 و+2010 و002010، بمسافات أو من غير، وبأرقام عربي. ويرجعه 01xxxxxxxxx أو فاضي لو غلط
  const egyptianMobile = text => {
    const n = digits(text).replace(/^(?:00)?20(?=1\d{9}$)/, '0');
    return /^01[0125]\d{8}$/.test(n) ? n : '';
  };
  const whatsapp = message => `https://wa.me/2${egyptianMobile(CONFIG.whatsapp)}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
  $('ask').href = whatsapp('السلام عليكم، عندي سؤال عن مراجعة البرمجة للبكالوريا.');

  // ---------- الفورم ----------
  const RULES = {
    name:   v => v.trim().length >= 3 ? '' : 'اكتب الاسم.',
    phone:  v => !v.trim() ? 'اكتب رقم الواتساب.' : egyptianMobile(v) ? '' : 'الرقم ده مش مظبوط. اكتب رقم موبايل مصري من 11 رقم، زي 01012345678.',
    school: v => v.trim().length >= 2 ? '' : 'اكتب اسم المدرسة.',
    choice: v => CHOICES[v] ? '' : 'اختار واحد من التلاتة.',
  };
  const show = (field, message) => {
    const box = $(`${field}-error`);
    box.textContent = message;
    box.hidden = !message;
    form.querySelectorAll(`[name="${field}"]`).forEach(input => message ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid'));
    return !message;
  };
  const check = field => show(field, RULES[field](form.elements[field].value));
  Object.keys(RULES).forEach(field => {
    const inputs = form.querySelectorAll(`[name="${field}"]`);
    inputs.forEach(input => {
      input.addEventListener('blur', () => { if (input.type !== 'radio' && input.value.trim()) check(field); });
      input.addEventListener(input.type === 'radio' ? 'change' : 'input', () => { if (!$(`${field}-error`).hidden) check(field); });
    });
  });
  form.addEventListener('focusin', () => { new Image().src = CONFIG.scriptUrl ? 'assets/registered.webp' : 'assets/monitor.webp'; }, { once: true });

  // زرار الكارت بيختار نفس الاختيار في الفورم
  document.querySelectorAll('[data-pick]').forEach(link => link.addEventListener('click', () => {
    form.elements.choice.value = link.dataset.pick;
    check('choice');
  }));

  // زرار المسافة بينزل وهو بيتداس
  const keyboard = $('keyboard'), button = $('submit');
  let busy = false;
  const press = down => keyboard.classList.toggle('down', down || busy);
  button.addEventListener('pointerdown', () => press(true));
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(e => button.addEventListener(e, () => press(false)));

  const setBusy = on => {
    busy = on;
    press(on);
    form.setAttribute('aria-busy', on);
    button.textContent = on ? 'بنسجّل...' : 'احجز مكانك';
  };

  const send = async data => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 30000);
    try {
      // من غير headers مخصوصة، عشان المتصفح يبعته لجوجل على طول
      const answer = await (await fetch(CONFIG.scriptUrl, { method: 'POST', body: JSON.stringify(data), signal: stop.signal })).json();
      if (!answer.ok) throw new Error(answer.error || 'refused');
    } finally { clearTimeout(timer); }
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    $('failed').hidden = true;
    const wrong = Object.keys(RULES).filter(field => !check(field));
    if (wrong.length) { form.querySelector(`[name="${wrong[0]}"]`).focus(); return; }

    const choice = CHOICES[form.elements.choice.value];
    const data = {
      name: form.elements.name.value.trim().replace(/\s+/g, ' '),
      phone: egyptianMobile(form.elements.phone.value),
      school: form.elements.school.value.trim().replace(/\s+/g, ' '),
      choice: choice.name,
      amount: choice.amount,
      website: form.elements.website.value,
    };
    setBusy(true);
    try {
      // من غير لينك الشيت: مفيش حاجة بتتحفظ، والبيانات كلها بتتبعت مع الإيصال على واتساب
      const inSheet = !!CONFIG.scriptUrl;
      if (inSheet) await send(data);
      localStorage.setItem(SAVED, JSON.stringify({ name: data.name, key: form.elements.choice.value, amount: data.amount, inSheet, ...(inSheet ? {} : { phone: data.phone, school: data.school }) }));
      form.reset();
      history.pushState(null, '', '#done');
      route();
    } catch (error) {
      console.error(error);
      const link = document.createElement('a');
      link.textContent = 'ابعت بياناتك على واتساب';
      link.target = '_blank';
      link.rel = 'noopener';
      link.href = whatsapp(`تسجيل جديد في مراجعة البرمجة للبكالوريا.\nالاسم: ${data.name}\nالرقم: ${data.phone}\nالمدرسة: ${data.school}\nالاختيار: ${data.choice}`);
      $('failed').replaceChildren('التسجيل مكملش، غالبًا من النت. دوس على الزرار تاني، أو ', link, '.');
      $('failed').hidden = false;
      $('failed').scrollIntoView({ block: 'center' });
    } finally { setBusy(false); }
  });

  // ---------- صفحة "تم التسجيل" ----------
  const saved = () => { try { const s = JSON.parse(localStorage.getItem(SAVED)); return s && CHOICES[s.key] ? s : null; } catch { return null; } };

  // "عبد الرحمن" و"نور الدين" اسم واحد مش اتنين
  const firstName = name => { const [a, b = ''] = name.split(' '); return /^(عبد|أبو|ابو)$/.test(a) || b === 'الدين' ? `${a} ${b}` : a; };

  function route() {
    const s = saved(), done = location.hash === '#done' && !!s;
    $('page').hidden = done;
    $('done').hidden = !done;
    document.documentElement.classList.toggle('is-done', done);
    document.querySelector('meta[name="theme-color"]').content = done ? '#4fcfa6' : '#1f3df0';
    $('resume').hidden = !s;
    if (s) $('resume').textContent = `كمّل الدفع باسم ${s.name}`;
    if (!done) return;

    const choice = CHOICES[s.key];
    $('done-title').textContent = `${s.inSheet ? 'تم التسجيل' : 'فاضل خطوة'} يا ${firstName(s.name)}`;
    $('done-art').src = s.inSheet ? 'assets/registered.webp' : 'assets/monitor.webp'; // "تم التسجيل" أو "فاضل زرار واحد"
    $('must-send').hidden = s.inSheet;
    $('due-amount').textContent = s.amount;
    $('due-note').textContent = choice.note;
    const ways = [['instapay', CONFIG.instapay, 'ادفع على InstaPay'], ['vodafone', CONFIG.vodafoneCash, 'ادفع بفودافون كاش']];
    ways.forEach(([id, value]) => { $(id).textContent = value; $(`way-${id}`).hidden = !value; });
    const used = ways.filter(way => way[1]);
    $('pay-title').textContent = used.length === 1 ? used[0][2] : 'ادفع بأي طريقة';
    $('ways').classList.toggle('one', used.length === 1);
    const details = s.inSheet ? '' : `الرقم: ${s.phone}\nالمدرسة: ${s.school}\n`;
    $('receipt').href = whatsapp(`السلام عليكم، أنا ${s.name}.\n${s.inSheet ? 'سجلت' : 'ده تسجيلي'} في مراجعة البرمجة للبكالوريا.\n${details}اختياري: ${choice.name}\nالمبلغ: ${s.amount} جنيه\nوده إيصال التحويل:`);
    window.scrollTo({ top: 0, behavior: 'instant' });
    $('done-title').focus({ preventScroll: true });
  }
  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', route);

  $('again').addEventListener('click', () => {
    localStorage.removeItem(SAVED);
    location.hash = '#register';
  });

  // ---------- نسخ الرقم ----------
  const copy = async text => {
    try { await navigator.clipboard.writeText(text); return; } catch { /* متصفحات قديمة */ }
    const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    const worked = document.execCommand('copy');
    area.remove();
    if (!worked) throw new Error('copy');
  };
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const source = $(b.dataset.copy);
    try {
      await copy(source.textContent);
      b.textContent = 'اتنسخ';
      $('copied').textContent = `اتنسخ الرقم ${source.textContent}`;
    } catch {
      getSelection().selectAllChildren(source); // لو النسخ مقفول، على الأقل الرقم يبقى متعلّم عليه
      b.textContent = 'انسخه بإيدك';
    }
    setTimeout(() => { b.textContent = 'نسخ'; }, 2200);
  }));

  // ---------- دخول العناصر ----------
  const movers = document.querySelectorAll('[data-rise]');
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    movers.forEach(el => seen.observe(el));
  } else movers.forEach(el => el.classList.add('in'));

  route();
})();
