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
