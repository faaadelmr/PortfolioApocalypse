import { SkillPinNote, STATION_CONTENT, StationId } from '../data/portfolioData';
import { ProfileBoardHit } from '../scene/interactiveBoards';
import { HoverTooltipInfo } from '../systems/interaction';

export interface HudCallbacks {
  onSelectStation: (station: StationId) => void;
  onToggleFlashlight: () => boolean;
  onToggleRain: () => boolean;
  onToggleAudio: () => boolean;
  onTogglePerformance: () => boolean;
  onSyncProject?: (projectIndex: number) => void;
  onScrollBoard?: (dir: -1 | 1) => void;
  onMoveInput?: (x: number, y: number) => void;
}

export interface HudController {
  setProgress: (percent: number, message: string) => void;
  revealScene: (zombieCount: number) => void;
  setActiveStation: (station: StationId) => void;
  setHover: (info: HoverTooltipInfo | null, clientX: number, clientY: number) => void;
  syncFlashlightState: (enabled: boolean) => void;
  syncRainState: (enabled: boolean) => void;
  syncAudioState: (enabled: boolean) => void;
  syncPerformanceMode: (low: boolean) => void;
  openCertLightbox: (certIndex: number) => void;
  openProjectModal: (projectIndex: number) => void;
  openSkillNoteModal: (note: SkillPinNote) => void;
  openProfileModal: (hit: ProfileBoardHit) => void;
  isModalOpen: () => boolean;
  dispose: () => void;
}

export function createHudController(callbacks: HudCallbacks): HudController {
  const loaderEl = document.getElementById('loader')!;
  const loaderBarEl = document.getElementById('loader-bar')!;
  const loaderStatusEl = document.getElementById('loader-status')!;
  const hudEl = document.getElementById('hud')!;

  const flashlightBtn = document.getElementById('btn-flashlight')!;
  const rainBtn = document.getElementById('btn-rain')!;
  const audioBtn = document.getElementById('btn-audio')!;
  const perfBtn = document.getElementById('btn-perf')!;
  const perfLabel = document.getElementById('perf-label')!;
  const iconAudioOff = document.getElementById('icon-audio-off')!;
  const iconAudioOn = document.getElementById('icon-audio-on')!;
  const helpBtn = document.getElementById('btn-help')!;
  const helpPanel = document.getElementById('help-panel')!;
  const closeHelpBtn = document.getElementById('btn-close-help')!;

  const hoverTooltip = document.getElementById('hover-tooltip')!;
  const tooltipAction = document.getElementById('tooltip-action')!;
  const tooltipTitle = document.getElementById('tooltip-title')!;
  const tooltipSub = document.getElementById('tooltip-sub')!;

  const diegeticBar = document.getElementById('diegetic-bar')!;
  const diegeticTitle = document.getElementById('diegetic-title')!;
  const diegeticHint = document.getElementById('diegetic-hint')!;
  const diegeticScrollGroup = document.getElementById('diegetic-scroll-group')!;
  const diegeticUpBtn = document.getElementById('btn-diegetic-up')!;
  const diegeticDownBtn = document.getElementById('btn-diegetic-down')!;
  const diegeticBackBtn = document.getElementById('btn-diegetic-back')!;

  const touchJoystick = document.getElementById('touch-joystick')!;
  const touchJoystickKnob = document.getElementById('touch-joystick-knob')!;

  const drawerEl = document.getElementById('inspection-drawer')!;
  const drawerTitle = document.getElementById('drawer-title')!;
  const drawerSubtitle = document.getElementById('drawer-subtitle')!;
  const drawerBody = document.getElementById('drawer-body')!;
  const drawerFooterTag = drawerEl.querySelector<HTMLElement>('.placeholder-tag');
  const closeDrawerBtn = document.getElementById('btn-close-drawer')!;
  const backRoomBtn = document.getElementById('btn-back-room')!;

  const cardModalEl = document.getElementById('card-modal')!;
  const cardModalBackdrop = document.getElementById('card-modal-backdrop')!;
  const cardModalBox = document.getElementById('card-modal-box')!;

  const lightboxEl = document.getElementById('lightbox')!;
  const lightboxBackdrop = document.getElementById('lightbox-backdrop')!;
  const lightboxImg = document.getElementById('lightbox-img') as HTMLImageElement;
  const lightboxCaption = document.getElementById('lightbox-caption')!;
  const lightboxPrevBtn = document.getElementById('btn-lightbox-prev')!;
  const lightboxNextBtn = document.getElementById('btn-lightbox-next')!;
  const closeLightboxBtn = document.getElementById('btn-close-lightbox')!;

  const dockBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.dock-btn'));

  let activeCertIndex: number | null = null;

  const openLightbox = (src: string, caption: string, showCertNav = false) => {
    lightboxImg.src = src;
    lightboxImg.alt = caption;
    lightboxCaption.textContent = caption;
    lightboxPrevBtn.classList.toggle('hidden', !showCertNav);
    lightboxNextBtn.classList.toggle('hidden', !showCertNav);
    lightboxEl.classList.remove('hidden');
  };

  const openCertLightbox = (certIndex: number) => {
    const certs = STATION_CONTENT.toolrack.certifications ?? [];
    if (certs.length === 0) return;
    const idx = ((certIndex % certs.length) + certs.length) % certs.length;
    activeCertIndex = idx;
    const cert = certs[idx];
    openLightbox(
      cert.imageUrl,
      `[${idx + 1}/${certs.length}] ${cert.title} (${cert.issuer}, ${cert.date})`,
      true
    );
  };

  const closeLightbox = () => {
    activeCertIndex = null;
    lightboxEl.classList.add('hidden');
    lightboxImg.src = '';
  };

  const closeCardModal = () => {
    cardModalEl.classList.add('hidden');
    cardModalBox.innerHTML = '';
    cardModalBox.className = 'card-modal-box';
  };

  const isModalOpen = () =>
    !lightboxEl.classList.contains('hidden') || !cardModalEl.classList.contains('hidden');

  const createModalCloseBtn = () => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'close-btn';
    btn.setAttribute('aria-label', 'Tutup detail');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    btn.addEventListener('click', closeCardModal);
    return btn;
  };

  const createTagRow = (tags: string[]) => {
    const row = document.createElement('div');
    row.className = 'tag-row';
    tags.forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'tag-chip';
      chip.textContent = tag;
      row.appendChild(chip);
    });
    return row;
  };

  const createModalHead = (metaText: string, titleText: string, rightEl: HTMLElement = createModalCloseBtn()) => {
    const head = document.createElement('div');
    head.className = 'card-modal-head';
    const titleWrap = document.createElement('div');
    const meta = document.createElement('span');
    meta.className = 'card-modal-meta';
    meta.textContent = metaText;
    const h3 = document.createElement('h3');
    h3.className = 'card-modal-title';
    h3.textContent = titleText;
    titleWrap.append(meta, h3);
    head.append(titleWrap, rightEl);
    return head;
  };

  const createExtLink = (href: string, text: string, variant: 'primary' | 'ghost') => {
    const a = document.createElement('a');
    a.className = `link-btn ${variant}`;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };

  const createActionBtn = (text: string, className: string, onClick: () => void) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = text;
    btn.addEventListener('click', onClick);
    return btn;
  };

  const openSkillNoteModal = (note: SkillPinNote) => {
    hoverTooltip.classList.add('hidden');
    cardModalBox.className = 'card-modal-box sticky-note-card';
    cardModalBox.style.setProperty('--note-accent', note.color);
    cardModalBox.innerHTML = '';

    const body = document.createElement('div');
    body.className = 'card-modal-body';

    const desc = document.createElement('p');
    desc.className = 'card-modal-desc';
    desc.textContent = note.summary;
    body.appendChild(desc);

    if (note.highlights.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'note-highlights';
      note.highlights.forEach((h) => {
        const li = document.createElement('li');
        li.textContent = h;
        ul.appendChild(li);
      });
      body.appendChild(ul);
    }

    body.appendChild(createTagRow(note.tags));

    const footer = document.createElement('div');
    footer.className = 'card-modal-footer';
    const footTag = document.createElement('span');
    footTag.className = 'placeholder-tag';
    footTag.textContent = 'Tertempel di Dinding Skill IT';
    footer.append(footTag, createActionBtn('Tutup Pin Note', 'btn-secondary', closeCardModal));

    cardModalBox.append(createModalHead(`PIN NOTE SKILL · ${note.meta}`, note.title), body, footer);
    cardModalEl.classList.remove('hidden');
  };

  const openProjectModal = (projectIndex: number) => {
    const projects = STATION_CONTENT.workbench.projects ?? [];
    if (projects.length === 0) return;
    const idx = ((projectIndex % projects.length) + projects.length) % projects.length;
    const proj = projects[idx];
    callbacks.onSyncProject?.(idx);

    hoverTooltip.classList.add('hidden');
    cardModalBox.className = 'card-modal-box';
    cardModalBox.innerHTML = '';

    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'project-thumb-btn';
    thumbBtn.title = `Perbesar pratinjau ${proj.title}`;
    thumbBtn.addEventListener('click', () => openLightbox(proj.imageUrl, proj.title, false));

    const thumb = document.createElement('img');
    thumb.className = 'project-thumb';
    thumb.src = proj.imageUrl;
    thumb.alt = proj.title;
    thumbBtn.appendChild(thumb);

    const body = document.createElement('div');
    body.className = 'card-modal-body';

    const statusRow = document.createElement('div');
    statusRow.className = 'project-head';
    const status = document.createElement('span');
    status.className = `status-pill ${proj.status}`;
    status.textContent = proj.status === 'active' ? 'Aktif' : 'Dihentikan';
    statusRow.appendChild(status);

    const desc = document.createElement('p');
    desc.className = 'card-modal-desc';
    desc.textContent = proj.description;

    body.append(statusRow, desc, createTagRow(proj.technologies));

    if (proj.liveUrl || proj.githubUrl) {
      const links = document.createElement('div');
      links.className = 'project-links';
      if (proj.liveUrl) links.appendChild(createExtLink(proj.liveUrl, proj.liveLabel ?? 'Kunjungi Website', 'primary'));
      if (proj.githubUrl) links.appendChild(createExtLink(proj.githubUrl, 'GitHub', 'ghost'));
      body.appendChild(links);
    }

    const footer = document.createElement('div');
    footer.className = 'card-modal-footer';
    const nav = document.createElement('div');
    nav.className = 'card-modal-nav';
    nav.append(
      createActionBtn('◀ Sebelumnya', 'lightbox-nav-btn', () => openProjectModal(idx - 1)),
      createActionBtn('Berikutnya ▶', 'lightbox-nav-btn', () => openProjectModal(idx + 1))
    );
    footer.append(nav, createActionBtn('Tutup', 'btn-secondary', closeCardModal));

    cardModalBox.append(
      createModalHead(`PROYEK #${idx + 1} DARI ${projects.length} · ${proj.date}`, proj.title),
      thumbBtn,
      body,
      footer
    );
    cardModalEl.classList.remove('hidden');
  };

  const openCvModal = () => {
    const profile = STATION_CONTENT.corkboard.profile;
    if (!profile) return;

    hoverTooltip.classList.add('hidden');
    cardModalBox.className = 'card-modal-box cv-modal-card';
    cardModalBox.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'card-modal-head';

    const titleWrap = document.createElement('div');
    const meta = document.createElement('span');
    meta.className = 'card-modal-meta';
    meta.textContent = 'CURRICULUM VITAE · ATS-FRIENDLY PDF';
    const h3 = document.createElement('h3');
    h3.className = 'card-modal-title';
    h3.textContent = `Resume ${profile.name}`;
    titleWrap.append(meta, h3);

    const actions = document.createElement('div');
    actions.className = 'cv-modal-actions';

    const dlLink = document.createElement('a');
    dlLink.className = 'link-btn primary';
    dlLink.href = profile.resumeUrl;
    dlLink.download = profile.resumeFileName;
    dlLink.textContent = 'Unduh PDF';

    const tabLink = document.createElement('a');
    tabLink.className = 'link-btn ghost';
    tabLink.href = profile.resumeUrl;
    tabLink.target = '_blank';
    tabLink.rel = 'noopener noreferrer';
    tabLink.textContent = 'Tab Baru';

    actions.append(dlLink, tabLink, createModalCloseBtn());
    head.append(titleWrap, actions);

    const iframe = document.createElement('iframe');
    iframe.className = 'cv-pdf-frame';
    iframe.src = `${profile.resumeUrl}#toolbar=1&view=FitH`;
    iframe.title = `Resume ${profile.name}`;

    cardModalBox.append(head, iframe);
    cardModalEl.classList.remove('hidden');
  };

  const openProfileModal = (hit: ProfileBoardHit) => {
    if (hit.kind === 'cv') {
      openCvModal();
      return;
    }

    const data = STATION_CONTENT.corkboard;
    const profile = data.profile!;
    const entries = data.entries ?? [];

    hoverTooltip.classList.add('hidden');
    cardModalBox.className = 'card-modal-box';
    cardModalBox.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'card-modal-head';

    const body = document.createElement('div');
    body.className = 'card-modal-body';

    const footer = document.createElement('div');
    footer.className = 'card-modal-footer';

    if (hit.kind === 'bio' || hit.kind === 'story') {
      const titleWrap = document.createElement('div');
      const meta = document.createElement('span');
      meta.className = 'card-modal-meta';
      meta.textContent = hit.kind === 'bio' ? 'PROFIL & IDENTITAS' : 'PERJALANAN KARIER & PENDIDIKAN';
      const h3 = document.createElement('h3');
      h3.className = 'card-modal-title';
      h3.textContent = hit.kind === 'bio' ? profile.name : 'Dari Administrasi Klaim Hingga IT Junior';
      titleWrap.append(meta, h3);
      head.append(titleWrap, createModalCloseBtn());

      // Identity card strip
      const card = document.createElement('div');
      card.className = 'profile-card';
      const img = document.createElement('img');
      img.className = 'profile-avatar';
      img.src = profile.avatarUrl;
      img.alt = profile.name;
      const info = document.createElement('div');
      info.className = 'profile-identity';
      const nEl = document.createElement('h4');
      nEl.className = 'profile-name';
      nEl.textContent = profile.name;
      const rEl = document.createElement('p');
      rEl.className = 'profile-role';
      rEl.textContent = `${profile.role} · ${profile.callsign}`;
      const bEl = document.createElement('span');
      bEl.className = 'profile-motto';
      bEl.textContent = profile.badge;
      info.append(nEl, rEl, bEl);
      card.append(img, info);
      body.appendChild(card);

      const bioP = document.createElement('p');
      bioP.className = 'card-modal-desc';
      bioP.textContent = data.intro;
      body.appendChild(bioP);

      if (entries[0]) {
        const storyBox = document.createElement('div');
        storyBox.className = 'slot-item';
        const sh = document.createElement('div');
        sh.className = 'slot-item-head';
        const st = document.createElement('h3');
        st.textContent = entries[0].title;
        const sm = document.createElement('span');
        sm.className = 'slot-meta';
        sm.textContent = entries[0].meta;
        sh.append(st, sm);
        const sp = document.createElement('p');
        sp.textContent = entries[0].description;
        storyBox.append(sh, sp);
        body.appendChild(storyBox);
      }

      const eduBox = document.createElement('div');
      eduBox.className = 'telemetry-grid';
      const makeInfoCell = (labelText: string, valueText: string, okTone = false) => {
        const cell = document.createElement('div');
        cell.className = 'telemetry-cell';
        const lbl = document.createElement('span');
        lbl.className = 'telemetry-label';
        lbl.textContent = labelText;
        const val = document.createElement('span');
        val.className = `telemetry-value compact${okTone ? ' ok' : ''}`;
        val.textContent = valueText;
        cell.append(lbl, val);
        return cell;
      };
      eduBox.append(
        makeInfoCell('Pendidikan', profile.education),
        makeInfoCell('Kontak Langsung', `${profile.email}`, true)
      );
      body.appendChild(eduBox);

      const cvBtn = document.createElement('button');
      cvBtn.type = 'button';
      cvBtn.className = 'link-btn primary';
      cvBtn.textContent = 'Lihat & Unduh Resume (PDF)';
      cvBtn.addEventListener('click', openCvModal);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn-secondary';
      closeBtn.textContent = 'Tutup';
      closeBtn.addEventListener('click', closeCardModal);

      footer.append(cvBtn, closeBtn);
    } else {
      // Chronological ISOmedik career milestone navigation: [3 (Admin), 2 (Finance), 1 (IT Junior)]
      const order = [3, 2, 1];
      const pos = Math.max(0, order.indexOf(hit.entryIndex));
      const entry = entries[order[pos]] ?? entries[1];

      const titleWrap = document.createElement('div');
      const meta = document.createElement('span');
      meta.className = 'card-modal-meta';
      meta.textContent = `TAHAP 0${pos + 1} / 03  ·  ${entry.meta}`;
      const h3 = document.createElement('h3');
      h3.className = 'card-modal-title';
      h3.textContent = entry.title;
      titleWrap.append(meta, h3);
      head.append(titleWrap, createModalCloseBtn());

      const desc = document.createElement('p');
      desc.className = 'card-modal-desc';
      desc.textContent = entry.description;
      body.appendChild(desc);

      if (entry.tags && entry.tags.length > 0) {
        body.appendChild(createTagRow(entry.tags));
      }

      const nav = document.createElement('div');
      nav.className = 'card-modal-nav';
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'lightbox-nav-btn';
      prevBtn.textContent = '◀ Tahap Lain';
      prevBtn.addEventListener('click', () => {
        const nextEntryIdx = order[(pos + order.length - 1) % order.length];
        const e = entries[nextEntryIdx];
        openProfileModal({ kind: 'career', entryIndex: nextEntryIdx, title: e.title, meta: e.meta });
      });

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'lightbox-nav-btn';
      nextBtn.textContent = 'Tahap Berikutnya ▶';
      nextBtn.addEventListener('click', () => {
        const nextEntryIdx = order[(pos + 1) % order.length];
        const e = entries[nextEntryIdx];
        openProfileModal({ kind: 'career', entryIndex: nextEntryIdx, title: e.title, meta: e.meta });
      });

      const cvBtn = document.createElement('button');
      cvBtn.type = 'button';
      cvBtn.className = 'link-btn primary';
      cvBtn.textContent = 'Buka Resume';
      cvBtn.addEventListener('click', openCvModal);

      nav.append(prevBtn, nextBtn);
      footer.append(nav, cvBtn);
    }

    cardModalBox.append(head, body, footer);
    cardModalEl.classList.remove('hidden');
  };

  const setProgress = (percent: number, message: string) => {
    loaderBarEl.style.width = `${Math.max(5, Math.min(100, percent))}%`;
    loaderStatusEl.textContent = message;
  };

  const revealScene = (_zombieCount: number) => {
    setProgress(100, 'Gubuk siap dijelajahi.');
    window.setTimeout(() => {
      loaderEl.classList.add('fade-out');
      hudEl.classList.remove('hud-hidden');
    }, 260);
  };

  const renderDrawerContent = (station: Exclude<StationId, 'overview'>) => {
    const data = STATION_CONTENT[station];
    drawerTitle.textContent = data.title;
    drawerSubtitle.textContent = data.subtitle;
    drawerBody.innerHTML = '';
    drawerBody.scrollTop = 0;

    if (drawerFooterTag) {
      drawerFooterTag.textContent = data.footerLabel;
    }

    const introP = document.createElement('p');
    introP.className = 'drawer-intro';
    introP.textContent = data.intro;
    drawerBody.appendChild(introP);

    if (data.telemetry && data.telemetry.length > 0) {
      const grid = document.createElement('div');
      grid.className = 'telemetry-grid';
      data.telemetry.forEach((item) => {
        const cell = document.createElement('div');
        cell.className = 'telemetry-cell';
        const lbl = document.createElement('span');
        lbl.className = 'telemetry-label';
        lbl.textContent = item.label;
        const val = document.createElement('span');
        val.className = `telemetry-value ${item.tone ?? ''}`.trim();
        val.textContent = item.value;
        cell.append(lbl, val);
        grid.appendChild(cell);
      });
      drawerBody.appendChild(grid);
    }

    if (data.contact) {
      const { formspreeId, email, githubUrl, githubHandle } = data.contact;
      const form = document.createElement('form');
      form.className = 'contact-form';

      const makeField = (
        id: string,
        labelText: string,
        type: 'text' | 'email' | 'textarea',
        placeholder: string
      ) => {
        const group = document.createElement('div');
        group.className = 'field-group';
        const lbl = document.createElement('label');
        lbl.htmlFor = id;
        lbl.textContent = labelText;

        const input =
          type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
        input.id = id;
        input.name = id.replace('contact-', '');
        input.required = true;
        input.placeholder = placeholder;
        if (input instanceof HTMLInputElement) {
          input.type = type;
        }
        group.append(lbl, input);
        return { group, input };
      };

      const fName = makeField('contact-name', 'Nama', 'text', 'Nama Anda');
      const fEmail = makeField('contact-email', 'Email', 'email', 'anda@contoh.com');
      const fMsg = makeField('contact-message', 'Pesan', 'textarea', 'Tulis pesan atau ajakan kolaborasi...');

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'btn-transmit';
      submitBtn.textContent = 'Kirim Transmisi';

      const statusMsg = document.createElement('p');
      statusMsg.className = 'form-status hidden';
      statusMsg.setAttribute('role', 'status');

      form.append(fName.group, fEmail.group, fMsg.group, submitBtn, statusMsg);

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        submitBtn.disabled = true;
        submitBtn.textContent = 'Mengirim...';
        statusMsg.className = 'form-status hidden';

        try {
          const res = await fetch(`https://formspree.io/f/${formspreeId}`, {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: fName.input.value.trim(),
              email: fEmail.input.value.trim(),
              message: fMsg.input.value.trim(),
            }),
          });
          if (!res.ok) throw new Error('Gagal mengirim');
          form.reset();
          statusMsg.textContent = 'Pesan terkirim. Terima kasih sudah menghubungi, saya akan balas secepatnya.';
          statusMsg.className = 'form-status ok';
        } catch {
          statusMsg.textContent = 'Gagal mengirim pesan. Cek koneksi atau isian formulir lalu coba lagi.';
          statusMsg.className = 'form-status err';
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Kirim Transmisi';
        }
      });

      drawerBody.appendChild(form);

      const linksRow = document.createElement('div');
      linksRow.className = 'contact-links-row';

      const mailLink = document.createElement('a');
      mailLink.className = 'link-btn primary';
      mailLink.href = `mailto:${email}`;
      mailLink.textContent = email;

      const ghLink = document.createElement('a');
      ghLink.className = 'link-btn ghost';
      ghLink.href = githubUrl;
      ghLink.target = '_blank';
      ghLink.rel = 'noopener noreferrer';
      ghLink.textContent = `GitHub (${githubHandle})`;

      linksRow.append(mailLink, ghLink);
      drawerBody.appendChild(linksRow);
    }
  };

  const setActiveStation = (station: StationId) => {
    const dockTarget =
      station === 'windowLeft' || station === 'windowRight' ? 'window' : station;
    dockBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.station === dockTarget);
    });

    closeCardModal();

    if (station === 'overview') {
      drawerEl.classList.remove('open');
      drawerEl.setAttribute('aria-hidden', 'true');
      diegeticBar.classList.add('hidden');
      diegeticScrollGroup.classList.add('hidden');
      touchJoystick.classList.remove('hidden');
      return;
    }

    touchJoystick.classList.add('hidden');
    callbacks.onMoveInput?.(0, 0);
    helpPanel.classList.add('hidden');
    helpBtn.setAttribute('aria-expanded', 'false');

    // Direct 3D Wall & Desk Interaction Mode (NO Sidebar!) for Server/Cert Wall, Meja Dev & Papan Profil
    if (station === 'toolrack' || station === 'workbench' || station === 'corkboard') {
      drawerEl.classList.remove('open');
      drawerEl.setAttribute('aria-hidden', 'true');
      diegeticScrollGroup.classList.toggle('hidden', station === 'corkboard');
      if (station === 'toolrack') {
        diegeticTitle.textContent = 'Dinding Sertifikat & Skill';
        diegeticHint.textContent =
          'Scroll / ketuk ▲ ▼ untuk geser 15 sertifikat · Ketuk sertifikat atau pin note skill';
      } else if (station === 'workbench') {
        diegeticTitle.textContent = 'Meja Dev & Papan Proyek';
        diegeticHint.textContent =
          'Scroll / ketuk ▲ ▼ pada papan untuk 10 proyek · Ketuk kartu atau monitor untuk detail';
      } else {
        diegeticTitle.textContent = 'Papan Profil & Resume';
        diegeticHint.textContent =
          'Ketuk kartu profil, tahap karier ISOmedik, atau lembar Resume (PDF) untuk lihat & unduh';
      }
      diegeticBar.classList.remove('hidden');
      return;
    }

    // Drawer stations (Radio Formspree contact, Window lookout telemetry)
    diegeticBar.classList.add('hidden');
    diegeticScrollGroup.classList.add('hidden');
    renderDrawerContent(station);
    drawerEl.classList.add('open');
    drawerEl.setAttribute('aria-hidden', 'false');
  };

  const setHover = (
    info: HoverTooltipInfo | null,
    clientX: number,
    clientY: number
  ) => {
    if (!info) {
      hoverTooltip.classList.add('hidden');
      return;
    }
    tooltipAction.textContent = info.action ?? 'Klik untuk periksa';
    tooltipTitle.textContent = info.title;
    tooltipSub.textContent = info.sub;

    const clampedX = Math.min(window.innerWidth - 280, Math.max(12, clientX));
    const clampedY = Math.min(window.innerHeight - 104, Math.max(12, clientY));
    hoverTooltip.style.left = `${clampedX}px`;
    hoverTooltip.style.top = `${clampedY}px`;
    hoverTooltip.classList.remove('hidden');
  };

  const syncFlashlightState = (enabled: boolean) => {
    flashlightBtn.setAttribute('aria-pressed', String(enabled));
  };

  const syncRainState = (enabled: boolean) => {
    rainBtn.setAttribute('aria-pressed', String(enabled));
  };

  const syncAudioState = (active: boolean) => {
    audioBtn.setAttribute('aria-pressed', String(active));
    iconAudioOff.classList.toggle('hidden', active);
    iconAudioOn.classList.toggle('hidden', !active);
  };

  const syncPerformanceMode = (low: boolean) => {
    perfBtn.setAttribute('aria-pressed', String(low));
    perfLabel.textContent = low ? 'Ringan' : 'Tinggi';
    perfBtn.title = low
      ? 'Mode Grafis: Ringan (klik untuk beralih ke Tinggi)'
      : 'Mode Grafis: Tinggi (klik untuk beralih ke Ringan)';
  };

  // Event bindings
  const onFlashClick = () => syncFlashlightState(callbacks.onToggleFlashlight());
  const onRainClick = () => syncRainState(callbacks.onToggleRain());
  const onPerfClick = () => syncPerformanceMode(callbacks.onTogglePerformance());
  const onAudioClick = () => syncAudioState(callbacks.onToggleAudio());

  const toggleHelp = () => {
    const open = helpPanel.classList.toggle('hidden');
    helpBtn.setAttribute('aria-expanded', String(!open));
  };

  const closeHelp = () => {
    helpPanel.classList.add('hidden');
    helpBtn.setAttribute('aria-expanded', 'false');
  };

  const closeDrawer = () => callbacks.onSelectStation('overview');
  const onDiegeticUp = () => callbacks.onScrollBoard?.(-1);
  const onDiegeticDown = () => callbacks.onScrollBoard?.(1);

  // Virtual touch joystick for smooth left-thumb interior walking on mobile & tablet
  let joyPointerId: number | null = null;
  const maxJoyRadius = 32;

  const updateJoystick = (clientX: number, clientY: number) => {
    const rect = touchJoystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxJoyRadius, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    touchJoystickKnob.style.transform = `translate(${kx}px, ${ky}px)`;
    callbacks.onMoveInput?.(kx / maxJoyRadius, -ky / maxJoyRadius);
  };

  const resetJoystick = () => {
    joyPointerId = null;
    touchJoystick.classList.remove('active');
    touchJoystickKnob.style.transform = 'translate(0px, 0px)';
    callbacks.onMoveInput?.(0, 0);
  };

  const onJoyDown = (e: PointerEvent) => {
    e.stopPropagation();
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    touchJoystick.setPointerCapture(e.pointerId);
    touchJoystick.classList.add('active');
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyMove = (e: PointerEvent) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyUp = (e: PointerEvent) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    resetJoystick();
  };

  const onLightboxPrev = () => {
    if (activeCertIndex !== null) openCertLightbox(activeCertIndex - 1);
  };
  const onLightboxNext = () => {
    if (activeCertIndex !== null) openCertLightbox(activeCertIndex + 1);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') {
      if (!lightboxEl.classList.contains('hidden')) {
        closeLightbox();
        return;
      }
      if (!cardModalEl.classList.contains('hidden')) {
        closeCardModal();
        return;
      }
      closeHelp();
      callbacks.onSelectStation('overview');
    } else if (e.key === 'ArrowLeft' && activeCertIndex !== null) {
      openCertLightbox(activeCertIndex - 1);
    } else if (e.key === 'ArrowRight' && activeCertIndex !== null) {
      openCertLightbox(activeCertIndex + 1);
    } else if (e.key.toLowerCase() === 'f') {
      syncFlashlightState(callbacks.onToggleFlashlight());
    } else if (e.key.toLowerCase() === 'r') {
      syncRainState(callbacks.onToggleRain());
    } else if (e.key.toLowerCase() === 'm') {
      onAudioClick();
    }
  };

  flashlightBtn.addEventListener('click', onFlashClick);
  rainBtn.addEventListener('click', onRainClick);
  audioBtn.addEventListener('click', onAudioClick);
  perfBtn.addEventListener('click', onPerfClick);
  helpBtn.addEventListener('click', toggleHelp);
  closeHelpBtn.addEventListener('click', closeHelp);
  closeDrawerBtn.addEventListener('click', closeDrawer);
  backRoomBtn.addEventListener('click', closeDrawer);
  diegeticUpBtn.addEventListener('click', onDiegeticUp);
  diegeticDownBtn.addEventListener('click', onDiegeticDown);
  diegeticBackBtn.addEventListener('click', closeDrawer);
  touchJoystick.addEventListener('pointerdown', onJoyDown);
  touchJoystick.addEventListener('pointermove', onJoyMove);
  touchJoystick.addEventListener('pointerup', onJoyUp);
  touchJoystick.addEventListener('pointercancel', onJoyUp);
  cardModalBackdrop.addEventListener('click', closeCardModal);
  closeLightboxBtn.addEventListener('click', closeLightbox);
  lightboxBackdrop.addEventListener('click', closeLightbox);
  lightboxPrevBtn.addEventListener('click', onLightboxPrev);
  lightboxNextBtn.addEventListener('click', onLightboxNext);
  window.addEventListener('keydown', onKeyDown);

  const dockHandlers: Array<[HTMLButtonElement, () => void]> = dockBtns.map((btn) => {
    const handler = () => {
      const station = btn.dataset.station as StationId;
      if (station) callbacks.onSelectStation(station);
    };
    btn.addEventListener('click', handler);
    return [btn, handler];
  });

  return {
    setProgress,
    revealScene,
    setActiveStation,
    setHover,
    syncFlashlightState,
    syncRainState,
    syncAudioState,
    syncPerformanceMode,
    openCertLightbox,
    openProjectModal,
    openSkillNoteModal,
    openProfileModal,
    isModalOpen,
    dispose: () => {
      flashlightBtn.removeEventListener('click', onFlashClick);
      rainBtn.removeEventListener('click', onRainClick);
      audioBtn.removeEventListener('click', onAudioClick);
      perfBtn.removeEventListener('click', onPerfClick);
      helpBtn.removeEventListener('click', toggleHelp);
      closeHelpBtn.removeEventListener('click', closeHelp);
      closeDrawerBtn.removeEventListener('click', closeDrawer);
      backRoomBtn.removeEventListener('click', closeDrawer);
      diegeticUpBtn.removeEventListener('click', onDiegeticUp);
      diegeticDownBtn.removeEventListener('click', onDiegeticDown);
      diegeticBackBtn.removeEventListener('click', closeDrawer);
      touchJoystick.removeEventListener('pointerdown', onJoyDown);
      touchJoystick.removeEventListener('pointermove', onJoyMove);
      touchJoystick.removeEventListener('pointerup', onJoyUp);
      touchJoystick.removeEventListener('pointercancel', onJoyUp);
      cardModalBackdrop.removeEventListener('click', closeCardModal);
      closeLightboxBtn.removeEventListener('click', closeLightbox);
      lightboxBackdrop.removeEventListener('click', closeLightbox);
      lightboxPrevBtn.removeEventListener('click', onLightboxPrev);
      lightboxNextBtn.removeEventListener('click', onLightboxNext);
      window.removeEventListener('keydown', onKeyDown);
      dockHandlers.forEach(([btn, fn]) => btn.removeEventListener('click', fn));
    },
  };
}
