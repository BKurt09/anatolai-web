// AnatolAI — page interactions (no dependencies)
(function () {
  'use strict';

  // To receive form submissions by email, create a free access key at https://web3forms.com
  // (sent to the address you want messages delivered to) and paste it here.
  var WEB3FORMS_KEY = 'ad592336-8cbe-4884-be65-e8ec6468aaf0';
  var FALLBACK_EMAIL = 'brskrtls@ymail.com';

  // Header background on scroll
  var header = document.querySelector('.site-header');
  function onScroll() { header.classList.toggle('scrolled', window.scrollY > 40); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Brand: "A" + "I" meet as "AI", the name unfolds between them, then the
  // whole lockup docks into the header as the visitor scrolls.
  (function brandIntro() {
    var root = document.documentElement;
    var brand = header.querySelector('.brand');
    var slot = document.getElementById('brandSlot');
    if (!brand || !root.classList.contains('brand-js')) return;
    var mark = brand.querySelector('.brand-mark');
    var mids = brand.querySelectorAll('.bl-mid');
    var fly = root.classList.contains('brand-fly') && slot;
    var base = null, scale = 1, raf = 0;

    function measure() {
      brand.style.transform = 'none';
      var r = brand.getBoundingClientRect();
      base = { left: r.left, top: r.top, h: r.height };
      scale = Math.max(1.6, Math.min(3, innerWidth / 480)); // independent of the unfolding width
      root.style.setProperty('--slot-h', (r.height * scale).toFixed(1) + 'px');
    }
    function place() {
      raf = 0;
      if (!fly || !base) return;
      var s = slot.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, window.scrollY / (innerHeight * 0.45)));
      var e = 1 - Math.pow(1 - p, 3); // easeOutCubic: shrinks early, settles softly
      var k = scale + (1 - scale) * e;
      var w = brand.offsetWidth; // layout width (changes while the name unfolds)
      var fromX = s.left + s.width / 2 - (w * scale) / 2;
      // ride up with the hero until reaching the header line, never above it
      var fromY = Math.max(s.top + s.height / 2 - base.h / 2, base.top);
      var x = (fromX - base.left) * (1 - e), y = (fromY - base.top) * (1 - e);
      brand.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) scale(' + k.toFixed(4) + ')';
      // the 8-ray mark turns a quarter while docking and lands exactly as registered
      mark.style.rotate = (e * 90).toFixed(2) + 'deg';
    }
    function queue() { if (!raf) raf = requestAnimationFrame(place); }

    if (fly) {
      measure(); place();
      window.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', function () { measure(); place(); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); place(); });
    }

    // Intro only at the top of the page; deep links show the finished lockup.
    function runIntro() {
      if (window.scrollY >= 40) { brand.classList.add('placed'); return; }
      var widths = [];
      mids.forEach(function (el, i) { widths.push(el.getBoundingClientRect().width); el.style.setProperty('--i', String(Math.abs(i - 2.5) | 0)); });
      // jump straight to the hidden start state (no fade-out of mark/letters), then reveal
      brand.classList.add('prep', 'intro');
      mids.forEach(function (el) { el.style.width = '0px'; });
      void brand.offsetWidth;
      brand.classList.remove('prep');
      brand.classList.add('placed');
      if (fly) { var until = performance.now() + 2600; (function loop() { place(); if (performance.now() < until) requestAnimationFrame(loop); })(); }
      setTimeout(function () { brand.classList.add('ai'); }, 250);
      setTimeout(function () {
        brand.classList.add('unfold');
        mids.forEach(function (el, i) { el.style.width = widths[i] + 'px'; });
      }, 1150);
      setTimeout(function () {
        brand.classList.remove('intro', 'ai', 'unfold');
        mids.forEach(function (el) { el.style.width = ''; el.style.removeProperty('--i'); });
      }, 2400);
    }
    // wait for the display font so letter widths are measured correctly (max 1.2 s)
    var started = false;
    function start() { if (!started) { started = true; if (fly) measure(); runIntro(); } }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(start);
    setTimeout(start, 1200);
  })();

  // Mobile menu
  var burger = document.getElementById('burger');
  var nav = document.getElementById('nav');
  function setMenu(open) {
    nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  burger.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  // Reveal on scroll
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.15, rootMargin: '0px 0px -5% 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // HUD clock + year
  var clock = document.getElementById('hudClock');
  function tick() { if (clock) clock.textContent = new Date().toISOString().slice(11, 19); }
  tick(); setInterval(tick, 1000);
  var y = document.getElementById('year'); if (y) y.textContent = new Date().getFullYear();

  // Contact form
  var form = document.getElementById('contactForm');
  var status = document.getElementById('formStatus');
  function setStatus(msg, cls) { status.textContent = msg; status.className = 'form-status' + (cls ? ' ' + cls : ''); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements;
    var bad = [];
    [f.first_name, f.email, f.message].forEach(function (el) { el.classList.remove('invalid'); });
    if (!f.first_name.value.trim()) bad.push(f.first_name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) bad.push(f.email);
    if (!f.message.value.trim()) bad.push(f.message);
    if (bad.length) {
      bad.forEach(function (el) { el.classList.add('invalid'); });
      bad[0].focus();
      setStatus('Please fill in your name, a valid email and a message.', 'err');
      return;
    }
    if (f.botcheck.checked) return;

    var name = (f.first_name.value + ' ' + f.last_name.value).trim();
    var subject = 'AnatolAI website — ' + name + (f.interest.value ? ' (' + f.interest.value + ')' : '');

    if (!WEB3FORMS_KEY) {
      var body = 'Name: ' + name + '\nEmail: ' + f.email.value + '\nOrganisation: ' + (f.organisation.value || '—') +
        '\nInterest: ' + (f.interest.value || '—') + '\n\n' + f.message.value;
      window.location.href = 'mailto:' + FALLBACK_EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      setStatus('Opening your email app… If nothing happens, write to us on LinkedIn.', '');
      return;
    }

    var btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    setStatus('Sending…', '');
    var data = {
      access_key: WEB3FORMS_KEY,
      subject: subject,
      from_name: 'AnatolAI website',
      name: name,
      email: f.email.value.trim(),
      organisation: f.organisation.value,
      interest: f.interest.value,
      message: f.message.value
    };
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data)
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.success) { form.reset(); setStatus('Thank you — your message is on its way. We will get back to you soon.', 'ok'); }
      else { throw new Error((res && res.message) || 'Send failed'); }
    }).catch(function () {
      setStatus('Something went wrong. Please try again or reach us on LinkedIn.', 'err');
    }).finally(function () { btn.disabled = false; });
  });
})();
