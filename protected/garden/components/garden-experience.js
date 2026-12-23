(() => {
  'use strict';

  const root = document.getElementById('gg-root');
  const stage = document.getElementById('stage');
  const CONTENT = window.GARDEN_CONTENT;
  const QURAN = window.GARDEN_QURAN_SOURCES;
  if (!root || !stage || !CONTENT || !QURAN) return;

  const STORAGE_KEY = 'ayesha_garden_private_journal_v1';

  const state = {
    view: 'intro', // intro | feelings | chapters | always | letter | journal | closing
    activeFeelingId: null,
    feelingStep: 0, // 0 = Quran, 1 = Poetry, 2 = Motivation
    selectedChapterId: 'past',
    letterOpened: false,
    journalUnlocked: false,
    editingEntryId: null,
    draftText: '',
    tamilOpen: {}, // keyed by unique slot id
    about934Open: false,
    clearConfirm: false,
    storageError: ''
  };

  // Safe localStorage wrapper
  function isStorageAvailable() {
    try {
      const k = '__gg_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (_) {
      return false;
    }
  }

  const STORAGE_OK = isStorageAvailable();

  function loadEntries() {
    if (!STORAGE_OK) return [];
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveEntries(entries) {
    if (!STORAGE_OK) {
      state.storageError = 'Browser storage is unavailable on this device, so notes cannot be saved.';
      return false;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
      state.storageError = '';
      return true;
    } catch (_) {
      state.storageError = 'Could not save to browser storage (storage may be full or blocked).';
      return false;
    }
  }

  // DOM helpers
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v === true) {
          node.setAttribute(k, '');
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }
    if (children) {
      const list = Array.isArray(children) ? children : [children];
      for (const child of list) {
        if (child == null || child === false) continue;
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  function buildQuranBlock(quranId, slotKey, opts = {}) {
    const q = QURAN[quranId];
    if (!q) return el('div');
    const isTamilOpen = !!state.tamilOpen[slotKey];

    const tamilBox = el('div', {
      class: 'gg-tamil',
      lang: 'ta',
      hidden: !isTamilOpen,
      text: `${q.tamil}\n— ${q.tamilAttribution}`
    });

    const toggleBtn = el('button', {
      type: 'button',
      class: 'gg-btn-subtle',
      'aria-expanded': String(isTamilOpen),
      text: isTamilOpen ? 'தமிழ் மறைக்க (Hide Tamil)' : 'தமிழில் பொருள்',
      onClick: () => {
        state.tamilOpen[slotKey] = !state.tamilOpen[slotKey];
        const open = state.tamilOpen[slotKey];
        tamilBox.hidden = !open;
        toggleBtn.setAttribute('aria-expanded', String(open));
        toggleBtn.textContent = open ? 'தமிழ் மறைக்க (Hide Tamil)' : 'தமிழில் பொருள்';
      }
    });

    const parts = [
      el('p', { class: 'gg-arabic', lang: 'ar', dir: 'rtl', text: q.arabic }),
      el('p', { class: 'gg-en', text: `“${q.english}”` }),
      el('div', { class: 'gg-source-row' }, [
        el('span', { text: `${q.reference} · ${q.englishAttribution}` }),
        el('a', {
          class: 'gg-source-link',
          href: q.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          text: 'Quran.com ↗'
        })
      ]),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px;' }, [
        toggleBtn,
        opts.showContext && q.contextNote
          ? el('button', {
              type: 'button',
              class: 'gg-btn-subtle',
              'aria-expanded': String(state.about934Open),
              text: state.about934Open ? 'Hide context' : 'About this verse',
              onClick: () => {
                state.about934Open = !state.about934Open;
                render();
              }
            })
          : null
      ]),
      tamilBox
    ];

    if (opts.showContext && q.contextNote) {
      parts.push(el('div', {
        class: 'gg-context-box',
        hidden: !state.about934Open,
        text: q.contextNote
      }));
    }

    if (opts.reflection) {
      parts.push(el('p', { class: 'gg-reflection', text: opts.reflection }));
    }

    return el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, parts);
  }

  // Scaffold static shell
  const veil = el('div', { class: 'gg-veil', 'aria-hidden': 'true' });
  const glowFlash = el('div', { class: 'gg-glow-flash', 'aria-hidden': 'true' });
  const viewport = el('div', { class: 'gg-viewport' });
  const nav = el('nav', { class: 'gg-nav', 'aria-label': 'Golden Garden sections' });
  const bodyHost = el('div', { style: 'width:100%;display:flex;flex-direction:column;align-items:center;margin:auto 0;' });

  // Top-right Close Garden button (returns to Intro card before ENTER THE GARDEN)
  const closeBtn = el('button', {
    type: 'button',
    class: 'gg-close-btn',
    'aria-label': 'Close Garden',
    text: '✕ Close Garden',
    hidden: true,
    onClick: () => {
      state.view = 'intro';
      state.activeFeelingId = null;
      state.clearConfirm = false;
      render();
      viewport.scrollTop = 0;
    }
  });

  const NAV_ITEMS = [
    ['feelings', 'Feelings'],
    ['chapters', 'Chapters'],
    ['always', 'Always'],
    ['letter', 'Letter'],
    ['journal', 'Journal'],
    ['closing', 'Garden']
  ];

  function renderNav() {
    nav.innerHTML = '';
    const showNav = state.view !== 'intro';
    nav.hidden = !showNav;
    closeBtn.hidden = !showNav;
    if (!showNav) return;

    for (const [id, label] of NAV_ITEMS) {
      nav.appendChild(el('button', {
        type: 'button',
        class: 'gg-nav-btn' + (state.view === id ? ' is-active' : ''),
        'aria-current': state.view === id ? 'page' : null,
        text: label,
        onClick: () => {
          state.view = id;
          if (id !== 'feelings') state.activeFeelingId = null;
          state.clearConfirm = false;
          render();
          viewport.scrollTop = 0;
        }
      }));
    }
  }

  function renderIntro() {
    return el('div', { class: 'gg-view' }, [
      el('div', { class: 'gg-intro-card' }, [
        el('h2', { class: 'gg-title', text: CONTENT.intro.title }),
        el('p', { class: 'gg-subtitle', text: CONTENT.intro.subtitle }),
        el('p', { class: 'gg-support', text: CONTENT.intro.supporting }),
        el('button', {
          type: 'button',
          class: 'gg-btn gg-btn-primary',
          text: CONTENT.intro.cta,
          onClick: () => {
            state.view = 'feelings';
            state.activeFeelingId = null;
            render();
            viewport.scrollTop = 0;
          }
        })
      ])
    ]);
  }

  function renderFeelings() {
    if (!state.activeFeelingId) {
      const grid = el('div', { class: 'gg-feeling-grid' },
        CONTENT.feelings.map((f) =>
          el('button', {
            type: 'button',
            class: 'gg-flower-card',
            onClick: () => {
              state.activeFeelingId = f.id;
              state.feelingStep = 0;
              render();
              viewport.scrollTop = 0;
            }
          }, [
            el('span', { class: 'gg-flower-icon', 'aria-hidden': 'true', text: f.icon }),
            el('span', { class: 'gg-flower-name', text: f.label }),
            el('span', { class: 'gg-flower-ref', text: QURAN[f.quranId]?.reference || '' })
          ])
        )
      );

      return el('div', { class: 'gg-view' }, [
        el('div', { class: 'gg-section-head' }, [
          el('h2', { class: 'gg-title', text: 'For Every Feeling' }),
          el('p', { class: 'gg-subtitle', text: 'A gentle reminder for whatever your heart carries.' })
        ]),
        grid
      ]);
    }

    const feeling = CONTENT.feelings.find((f) => f.id === state.activeFeelingId) || CONTENT.feelings[0];
    const step = state.feelingStep;
    const progress = `0${step + 1}/03`;

    let badgeClass = 'gg-badge';
    let badgeText = 'Qur’anic Reminder';
    let contentNode;

    if (step === 0) {
      contentNode = buildQuranBlock(feeling.quranId, `feeling-${feeling.id}-q`, { reflection: feeling.reflection });
    } else if (step === 1) {
      badgeClass = 'gg-badge gg-badge-poetry';
      badgeText = 'Original Poetry (Not Qur’an)';
      const tKey = `feeling-${feeling.id}-p`;
      const open = !!state.tamilOpen[tKey];
      const taBox = el('div', { class: 'gg-tamil', lang: 'ta', hidden: !open, text: feeling.poetry.ta });
      const taBtn = el('button', {
        type: 'button',
        class: 'gg-btn-subtle',
        'aria-expanded': String(open),
        text: open ? 'தமிழ் மறைக்க (Hide Tamil)' : 'தமிழில் பொருள்',
        onClick: () => {
          state.tamilOpen[tKey] = !state.tamilOpen[tKey];
          const v = state.tamilOpen[tKey];
          taBox.hidden = !v;
          taBtn.setAttribute('aria-expanded', String(v));
          taBtn.textContent = v ? 'தமிழ் மறைக்க (Hide Tamil)' : 'தமிழில் பொருள்';
        }
      });
      contentNode = el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, [
        el('h3', { class: 'gg-title', style: 'text-align:left;font-size:22px;', text: feeling.poetry.title }),
        el('p', { class: 'gg-poem', text: feeling.poetry.en }),
        el('div', {}, taBtn),
        taBox
      ]);
    } else {
      badgeClass = 'gg-badge gg-badge-motivation';
      badgeText = 'Gentle Encouragement';
      const tKey = `feeling-${feeling.id}-m`;
      const open = !!state.tamilOpen[tKey];
      const taBox = el('div', { class: 'gg-tamil', lang: 'ta', hidden: !open, text: feeling.motivation.ta });
      const taBtn = el('button', {
        type: 'button',
        class: 'gg-btn-subtle',
        'aria-expanded': String(open),
        text: open ? 'தமிழ் மறைக்க (Hide Tamil)' : 'தமிழில் பொருள்',
        onClick: () => {
          state.tamilOpen[tKey] = !state.tamilOpen[tKey];
          const v = state.tamilOpen[tKey];
          taBox.hidden = !v;
          taBtn.setAttribute('aria-expanded', String(v));
          taBtn.textContent = v ? 'தமிழ் மறைக்க (Hide Tamil)' : 'தமிழில் பொருள்';
        }
      });
      contentNode = el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, [
        el('h3', { class: 'gg-title', style: 'text-align:left;font-size:22px;', text: feeling.motivation.title }),
        el('p', { class: 'gg-en', text: feeling.motivation.en }),
        el('div', {}, taBtn),
        taBox
      ]);
    }

    return el('div', { class: 'gg-view' }, [
      el('div', { class: 'gg-panel' }, [
        el('div', { class: 'gg-card-top' }, [
          el('span', { class: badgeClass, text: badgeText }),
          el('span', { class: 'gg-progress', text: `${feeling.label} · ${progress}` })
        ]),
        contentNode,
        el('div', { class: 'gg-card-actions' }, [
          el('button', {
            type: 'button',
            class: 'gg-btn-subtle',
            text: '← Back to Garden',
            onClick: () => {
              state.activeFeelingId = null;
              render();
              viewport.scrollTop = 0;
            }
          }),
          el('div', { class: 'gg-card-nav-pair' }, [
            el('button', {
              type: 'button',
              class: 'gg-btn-subtle',
              disabled: step === 0,
              text: 'Previous',
              onClick: () => {
                if (state.feelingStep > 0) {
                  state.feelingStep -= 1;
                  render();
                }
              }
            }),
            el('button', {
              type: 'button',
              class: 'gg-btn',
              disabled: step === 2,
              text: step === 2 ? 'Done' : 'Next',
              onClick: () => {
                if (state.feelingStep < 2) {
                  state.feelingStep += 1;
                  render();
                }
              }
            })
          ])
        ])
      ])
    ]);
  }

  function renderChapters() {
    const selected = CONTENT.chapters.find((c) => c.id === state.selectedChapterId) || CONTENT.chapters[0];
    const row = el('div', { class: 'gg-chapters-row', role: 'tablist', 'aria-label': 'Three Chapters of Life' },
      CONTENT.chapters.map((ch) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(ch.id === selected.id),
          class: 'gg-chapter-card' + (ch.id === selected.id ? ' is-selected' : ''),
          onClick: () => {
            state.selectedChapterId = ch.id;
            render();
          }
        }, [
          el('span', { class: 'gg-chapter-icon', 'aria-hidden': 'true', text: ch.icon }),
          el('span', { class: 'gg-chapter-title', text: ch.title }),
          el('span', { class: 'gg-chapter-theme', text: ch.theme })
        ])
      )
    );

    const panel = el('div', { class: 'gg-panel', role: 'tabpanel' }, [
      el('div', { class: 'gg-card-top' }, [
        el('span', { class: 'gg-badge', text: `${selected.title} Chapter` }),
        el('span', { class: 'gg-progress', text: QURAN[selected.quranId]?.reference || '' })
      ]),
      buildQuranBlock(selected.quranId, `chapter-${selected.id}`, { reflection: selected.reflection })
    ]);

    return el('div', { class: 'gg-view' }, [
      el('div', { class: 'gg-section-head' }, [
        el('h2', { class: 'gg-title', text: 'Three Chapters of Life' }),
        el('p', { class: 'gg-subtitle', text: 'Every chapter has something to teach.' })
      ]),
      row,
      panel
    ]);
  }

  function renderAlways() {
    const grid = el('div', { class: 'gg-always-grid' },
      CONTENT.alwaysReminders.map((r) =>
        el('article', { class: 'gg-always-card' }, [
          el('div', { class: 'gg-card-top' }, [
            el('span', { class: 'gg-badge', text: r.title }),
            el('span', { class: 'gg-progress', text: QURAN[r.quranId]?.ayah || '' })
          ]),
          buildQuranBlock(r.quranId, `always-${r.id}`, { reflection: r.reflection })
        ])
      )
    );

    return el('div', { class: 'gg-view' }, [
      el('div', { class: 'gg-section-head' }, [
        el('h2', { class: 'gg-title', text: 'Always & Forever' }),
        el('p', { class: 'gg-subtitle', text: 'Words worth remembering in every season.' })
      ]),
      grid
    ]);
  }

  function renderLetter() {
    const letter = CONTENT.birthdayLetter;
    if (!state.letterOpened) {
      const env = el('button', {
        type: 'button',
        class: 'gg-envelope',
        'aria-label': letter.sealLabel,
        onClick: (e) => {
          const btn = e.currentTarget;
          btn.classList.add('is-opening');
          setTimeout(() => {
            state.letterOpened = true;
            render();
            viewport.scrollTop = 0;
          }, 620);
        }
      }, [
        el('div', { class: 'gg-envelope-flap', 'aria-hidden': 'true' }),
        el('div', { class: 'gg-seal', 'aria-hidden': 'true', text: '❀' }),
        el('span', { class: 'gg-envelope-label', text: letter.sealLabel })
      ]);

      return el('div', { class: 'gg-view' }, [
        el('div', { class: 'gg-section-head' }, [
          el('h2', { class: 'gg-title', text: letter.heading }),
          el('p', { class: 'gg-subtitle', text: 'Tap the golden seal to open your letter.' })
        ]),
        el('div', { class: 'gg-envelope-wrap' }, env)
      ]);
    }

    const reminderPanels = CONTENT.birthdayReminders.map((rem) =>
      el('div', { class: 'gg-panel' }, [
        el('div', { class: 'gg-card-top' }, [
          el('span', { class: 'gg-badge', text: rem.title }),
          el('span', { class: 'gg-progress', text: QURAN[rem.quranId]?.reference || '' })
        ]),
        buildQuranBlock(rem.quranId, `bday-${rem.id}`, { showContext: rem.showContext })
      ])
    );

    return el('div', { class: 'gg-view' }, [
      el('div', { class: 'gg-section-head' }, [
        el('h2', { class: 'gg-title', text: letter.heading }),
        el('p', { class: 'gg-support', text: letter.salutation })
      ]),
      el('article', { class: 'gg-panel' }, [
        el('div', { class: 'gg-letter-body' },
          letter.paragraphs.map((p) => el('p', { text: p }))
        ),
        el('div', { class: 'gg-card-actions' }, [
          el('button', {
            type: 'button',
            class: 'gg-btn-subtle',
            text: 'Close Envelope',
            onClick: () => {
              state.letterOpened = false;
              render();
              viewport.scrollTop = 0;
            }
          }),
          el('button', {
            type: 'button',
            class: 'gg-btn',
            text: 'Private Journal →',
            onClick: () => {
              state.view = 'journal';
              render();
              viewport.scrollTop = 0;
            }
          })
        ])
      ]),
      ...reminderPanels
    ]);
  }

  function renderJournal() {
    const j = CONTENT.journal;

    if (!state.journalUnlocked) {
      return el('div', { class: 'gg-view' }, [
        el('div', { class: 'gg-section-head' }, [
          el('h2', { class: 'gg-title', text: j.heading }),
          el('p', { class: 'gg-subtitle', text: j.subtitle })
        ]),
        el('div', { class: 'gg-panel' }, [
          el('div', { style: 'display:flex;flex-direction:column;gap:10px;font-size:13.5px;line-height:1.75;color:#F5F0E1;' },
            j.intro.map((p) => el('p', { text: p }))
          ),
          el('div', { class: 'gg-prompt-list' },
            j.prompts.map((pr) => el('span', { class: 'gg-prompt-chip', text: pr }))
          ),
          el('div', { class: 'gg-privacy-note' }, [
            el('strong', { style: 'color:#FFD36A;', text: 'Privacy Note' }),
            ...j.privacy.map((line) => el('p', { text: line }))
          ]),
          !STORAGE_OK
            ? el('div', { class: 'gg-storage-warn', text: 'Warning: localStorage is unavailable in this browser. Notes cannot be saved.' })
            : null,
          el('div', { style: 'display:flex;justify-content:center;padding-top:6px;' }, [
            el('button', {
              type: 'button',
              class: 'gg-btn gg-btn-primary',
              text: j.openButton,
              onClick: () => {
                state.journalUnlocked = true;
                render();
                viewport.scrollTop = 0;
              }
            })
          ])
        ])
      ]);
    }

    const entries = loadEntries();
    const textarea = el('textarea', {
      class: 'gg-journal-textarea',
      placeholder: 'Write gently here...',
      'aria-label': 'Journal entry',
      onInput: (e) => { state.draftText = e.target.value; }
    });
    textarea.value = state.draftText;

    const saveBtn = el('button', {
      type: 'button',
      class: 'gg-btn gg-btn-primary',
      text: state.editingEntryId ? 'Update Entry' : 'Save Entry',
      onClick: () => {
        const text = (textarea.value || '').trim();
        if (!text) return;
        const list = loadEntries();
        const nowIso = new Date().toLocaleString();
        if (state.editingEntryId) {
          const target = list.find((it) => it.id === state.editingEntryId);
          if (target) {
            target.text = text;
            target.updatedAt = nowIso;
          }
        } else {
          list.unshift({ id: String(Date.now()), text, createdAt: nowIso });
        }
        if (saveEntries(list)) {
          state.draftText = '';
          state.editingEntryId = null;
        }
        render();
      }
    });

    const entriesList = el('div', { class: 'gg-journal-list' },
      entries.length === 0
        ? el('p', { class: 'gg-subtitle', style: 'text-align:left;', text: 'No saved notes yet. This page belongs only to you.' })
        : entries.map((entry) =>
            el('div', { class: 'gg-journal-item' }, [
              el('p', { class: 'gg-journal-text', text: entry.text }),
              el('div', { class: 'gg-journal-meta' }, [
                el('span', { text: entry.updatedAt ? `Edited ${entry.updatedAt}` : `Saved ${entry.createdAt}` }),
                el('div', { style: 'display:flex;gap:8px;' }, [
                  el('button', {
                    type: 'button',
                    class: 'gg-btn-subtle',
                    text: 'Edit',
                    onClick: () => {
                      state.editingEntryId = entry.id;
                      state.draftText = entry.text;
                      render();
                    }
                  }),
                  el('button', {
                    type: 'button',
                    class: 'gg-btn-subtle gg-btn-danger',
                    text: 'Delete',
                    onClick: () => {
                      const next = loadEntries().filter((it) => it.id !== entry.id);
                      saveEntries(next);
                      if (state.editingEntryId === entry.id) {
                        state.editingEntryId = null;
                        state.draftText = '';
                      }
                      render();
                    }
                  })
                ])
              ])
            ])
          )
    );

    return el('div', { class: 'gg-view' }, [
      el('div', { class: 'gg-section-head' }, [
        el('h2', { class: 'gg-title', text: j.heading }),
        el('p', { class: 'gg-subtitle', text: 'Stored only in this browser on this device.' })
      ]),
      el('div', { class: 'gg-panel' }, [
        state.storageError
          ? el('div', { class: 'gg-storage-warn', text: state.storageError })
          : (!STORAGE_OK ? el('div', { class: 'gg-storage-warn', text: 'Warning: localStorage is unavailable. Your note cannot be saved.' }) : null),
        el('div', { class: 'gg-prompt-list' },
          j.prompts.map((pr) =>
            el('button', {
              type: 'button',
              class: 'gg-prompt-chip',
              text: pr,
              onClick: () => {
                const cur = textarea.value.trim();
                const next = cur ? `${cur}\n${pr} ` : `${pr} `;
                textarea.value = next;
                state.draftText = next;
                textarea.focus();
              }
            })
          )
        ),
        textarea,
        el('div', { class: 'gg-card-actions' }, [
          el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
            saveBtn,
            state.editingEntryId
              ? el('button', {
                  type: 'button',
                  class: 'gg-btn-subtle',
                  text: 'Cancel Edit',
                  onClick: () => {
                    state.editingEntryId = null;
                    state.draftText = '';
                    render();
                  }
                })
              : null
          ]),
          entries.length > 0
            ? (state.clearConfirm
                ? el('div', { style: 'display:flex;gap:8px;align-items:center;' }, [
                    el('button', {
                      type: 'button',
                      class: 'gg-btn-subtle gg-btn-danger',
                      text: 'Confirm Clear All',
                      onClick: () => {
                        saveEntries([]);
                        state.clearConfirm = false;
                        state.editingEntryId = null;
                        state.draftText = '';
                        render();
                      }
                    }),
                    el('button', {
                      type: 'button',
                      class: 'gg-btn-subtle',
                      text: 'Keep Notes',
                      onClick: () => {
                        state.clearConfirm = false;
                        render();
                      }
                    })
                  ])
                : el('button', {
                    type: 'button',
                    class: 'gg-btn-subtle gg-btn-danger',
                    text: 'Clear All',
                    onClick: () => {
                      state.clearConfirm = true;
                      render();
                    }
                  }))
            : null
        ]),
        entriesList
      ])
    ]);
  }

  function renderClosing() {
    return el('div', { class: 'gg-view' }, [
      el('div', { class: 'gg-closing' }, [
        el('h2', { class: 'gg-title', text: CONTENT.closing.mainLine }),
        el('p', { class: 'gg-subtitle', text: CONTENT.closing.subLine }),
        el('button', {
          type: 'button',
          class: 'gg-btn',
          text: 'Revisit Reminders',
          onClick: () => {
            state.view = 'feelings';
            state.activeFeelingId = null;
            render();
            viewport.scrollTop = 0;
          }
        })
      ])
    ]);
  }

  function render() {
    const isDimmed = state.view !== 'intro' && state.view !== 'closing';
    root.classList.toggle('gg-dimmed', isDimmed);
    root.classList.toggle('gg-pass-scroll', state.view === 'intro' || state.view === 'closing');
    renderNav();
    bodyHost.innerHTML = '';

    if (state.view === 'intro') bodyHost.appendChild(renderIntro());
    else if (state.view === 'feelings') bodyHost.appendChild(renderFeelings());
    else if (state.view === 'chapters') bodyHost.appendChild(renderChapters());
    else if (state.view === 'always') bodyHost.appendChild(renderAlways());
    else if (state.view === 'letter') bodyHost.appendChild(renderLetter());
    else if (state.view === 'journal') bodyHost.appendChild(renderJournal());
    else if (state.view === 'closing') bodyHost.appendChild(renderClosing());
  }

  viewport.appendChild(nav);
  viewport.appendChild(bodyHost);
  root.appendChild(veil);
  root.appendChild(glowFlash);
  root.appendChild(closeBtn);
  root.appendChild(viewport);
  render();

  // Smooth transition hook after Section 03's final memory video completes
  let transitionPlayed = false;
  window.addEventListener('memory:finalVideoEnded', () => {
    if (transitionPlayed) return;
    transitionPlayed = true;
    root.classList.add('gg-transitioning');
    stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      root.classList.remove('gg-transitioning');
    }, 1600);
  });

  window.__GOLDEN_GARDEN__ = {
    open(viewName) {
      if (['intro', 'feelings', 'chapters', 'always', 'letter', 'journal', 'closing'].includes(viewName)) {
        state.view = viewName;
        render();
      }
    }
  };
})();
