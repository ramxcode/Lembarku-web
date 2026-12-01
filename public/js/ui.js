// public/js/ui.js
// Komponen UI bersama: toast, modal, confetti, format helper

const UI = (() => {

  // ============================================================
  // Toast (R-27: feedback untuk setiap aksi)
  // ============================================================
  const toastContainer = document.getElementById('toast-container');

  function toast(message, type = 'info', durationMs = 4000) {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', 'status');

    const iconClass = type === 'success'
      ? 'fa-solid fa-circle-check'
      : type === 'error'
        ? 'fa-solid fa-circle-xmark'
        : 'fa-solid fa-circle-info';
    const iconEl = document.createElement('i');
    iconEl.className = iconClass;
    iconEl.setAttribute('aria-hidden', 'true');
    iconEl.style.marginRight = '8px';
    el.appendChild(iconEl);
    el.appendChild(document.createTextNode(message));

    toastContainer.appendChild(el);

    // Hapus setelah durasi
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 200ms ease';
      setTimeout(() => el.remove(), 220);
    }, durationMs);
  }

  // ============================================================
  // Modal management (R-26, R-32: Escape menutup modal)
  // ============================================================
  function openModal(modalEl) {
    modalEl.classList.remove('hidden');
    // Fokus ke elemen pertama yang bisa difokus (R-32)
    const focusable = modalEl.querySelector(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable) {
      setTimeout(() => focusable.focus(), 50);
    }

    // Tutup dengan Escape (R-32)
    function onKey(e) {
      if (e.key === 'Escape') {
        closeModal(modalEl);
        document.removeEventListener('keydown', onKey);
      }
    }
    document.addEventListener('keydown', onKey);

    // Tutup dengan klik di luar modal box
    modalEl.addEventListener('click', function onOutside(e) {
      if (e.target === modalEl) {
        closeModal(modalEl);
        modalEl.removeEventListener('click', onOutside);
      }
    });
  }

  function closeModal(modalEl) {
    modalEl.classList.add('hidden');
  }

  // ============================================================
  // Confetti (R-19: tujuan jelas = perayaan buku selesai, sekali pakai)
  // ============================================================
  function fireConfetti() {
    // Jangan animasi jika user prefer reduced motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = document.getElementById('confetti-canvas');
    const ctx    = canvas.getContext('2d');
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors   = ['#C9933A', '#4A7C59', '#F5EFE0', '#7B4F2E', '#E8B56A'];
    const particles = Array.from({ length: 100 }, () => ({
      x:  Math.random() * canvas.width,
      y:  Math.random() * -canvas.height,
      w:  Math.random() * 10 + 5,
      h:  Math.random() * 6 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      vx: Math.random() * 4 - 2,
      vy: Math.random() * 4 + 3,
      angle: Math.random() * Math.PI * 2,
      spin:  (Math.random() - 0.5) * 0.2,
    }));

    let frame;
    let elapsed = 0;

    function animate() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;

      particles.forEach(p => {
        p.x     += p.vx;
        p.y     += p.vy;
        p.angle += p.spin;
        p.vy    += 0.1; // graviti

        if (p.y < canvas.height + 20) alive = true;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });

      elapsed++;
      if (alive && elapsed < 200) {
        frame = requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        cancelAnimationFrame(frame);
      }
    }

    animate();
  }

  // ============================================================
  // Reward popup (XP + badge)
  // ============================================================
  function showReward({ xpGained, newBadges, levelUp, levelTitle }) {
    const popup = document.getElementById('reward-popup');
    document.getElementById('reward-xp-text').textContent = `+${xpGained} XP`;

    const levelUpEl = document.getElementById('reward-level-up');
    if (levelUp && levelTitle) {
      levelUpEl.textContent = `Naik Level: ${levelTitle}!`;
      levelUpEl.classList.remove('hidden');
    } else {
      levelUpEl.classList.add('hidden');
    }

    const badgesEl = document.getElementById('reward-badges');
    badgesEl.innerHTML = '';
    if (newBadges && newBadges.length > 0) {
      newBadges.forEach(b => {
        const chip = document.createElement('div');
        chip.className = 'reward-badge-chip';
        if (b.icon && b.icon.startsWith('fa-')) {
          const i = document.createElement('i');
          i.className = b.icon;
          i.setAttribute('aria-hidden', 'true');
          chip.appendChild(i);
          chip.appendChild(document.createTextNode(` ${b.name}`));
        } else {
          chip.textContent = `${b.icon || ''} ${b.name}`.trim();
        }
        badgesEl.appendChild(chip);
      });
    }

    popup.classList.remove('hidden');
    popup.classList.add('show');
    fireConfetti();

    setTimeout(() => {
      popup.classList.remove('show');
      setTimeout(() => popup.classList.add('hidden'), 350);
    }, 3500);
  }

  // ============================================================
  // Format helper
  // ============================================================
  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function formatNumber(n) {
    return (n || 0).toLocaleString('id-ID');
  }

  function starsHTML(rating) {
    if (!rating) return '';
    return '★'.repeat(rating) + '☆'.repeat(5 - rating);
  }

  // ============================================================
  // Avatar placeholder (initial-based, R-23)
  // ============================================================
  function avatarSrc(url, name) {
    if (url && url.trim()) return url;
    // Buat placeholder berbasis inisial via canvas inline
    return makeInitialAvatar(name || '?');
  }

  function makeInitialAvatar(name) {
    const canvas = document.createElement('canvas');
    canvas.width  = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');

    // Warna berdasarkan huruf pertama
    const hue = (name.charCodeAt(0) * 47) % 360;
    ctx.fillStyle = `hsl(${hue}, 45%, 35%)`;
    ctx.fillRect(0, 0, 96, 96);

    ctx.fillStyle = '#F5EFE0';
    ctx.font = 'bold 40px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name[0].toUpperCase(), 48, 50);

    return canvas.toDataURL();
  }

  // ============================================================
  // Placeholder cover buku
  // ============================================================
  function coverPlaceholderHTML(title) {
    return `<div class="book-card-cover-placeholder" aria-label="Cover buku ${title}"><i class="fa-solid fa-book-open" aria-hidden="true"></i></div>`;
  }

  // ============================================================
  // Set loading state pada tombol
  // ============================================================
  function setButtonLoading(btn, loading) {
    if (loading) {
      btn.disabled = true;
      btn._prevText = btn.textContent;
      btn.textContent = 'Memproses...';
    } else {
      btn.disabled = false;
      btn.textContent = btn._prevText || '';
    }
  }

  // ============================================================
  // Animasi progress bar (R-19: tujuan jelas = feedback visual progres)
  // ============================================================
  function animateBar(el, percent) {
    el.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  }

  return {
    toast,
    openModal,
    closeModal,
    fireConfetti,
    showReward,
    formatDate,
    formatNumber,
    starsHTML,
    avatarSrc,
    makeInitialAvatar,
    coverPlaceholderHTML,
    setButtonLoading,
    animateBar,
  };
})();
